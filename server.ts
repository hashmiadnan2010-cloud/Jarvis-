import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { solveAdvancedCalculation } from './src/utils/mathEngine';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '15mb' }));

// Enable CORS on /api routes so the Android Capacitor APK can reach the backend
app.use('/api', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Initialize Gemini SDK with User-Agent header as required
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (sweet, calm, natural human voice)
const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const TTS_ALLOWED_VOICES = new Set(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir']);
const ttsCache = new Map<string, { audioBase64: string; mimeType: string; voice: string }>();

// Cooldown tracker per model for free-tier rate limits, 503 overload spikes, and diagnostics
const MODEL_CANDIDATES = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-helium'] as const;
const modelCooldownUntil: Record<string, number> = {};
let searchGroundingCooldownUntil = 0;
let lastGeminiError = '';

function isQuotaOrRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '');
  return (
    err?.status === 'RESOURCE_EXHAUSTED' ||
    err?.statusCode === 429 ||
    /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(msg)
  );
}

function isTransientBusyError(err: any): boolean {
  const msg = String(err?.message || err || '');
  return (
    err?.status === 'UNAVAILABLE' ||
    err?.statusCode === 503 ||
    err?.statusCode === 502 ||
    err?.statusCode === 504 ||
    /\b50[234]\b|UNAVAILABLE|high demand|overloaded|temporarily unavailable|try again later/i.test(msg)
  );
}

async function generateContentWithBackoff(
  params: { model: string; contents: any; config?: any },
  maxTransientRetries: number = 1,
  timeoutMs: number = 10000
) {
  let lastErr: any;
  for (let attempt = 0; attempt <= maxTransientRetries; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`504 timeout after ${timeoutMs}ms`)), timeoutMs);
      });
      const result = await Promise.race([ai.models.generateContent(params), timeoutPromise]);
      if (timer) clearTimeout(timer);
      return result;
    } catch (err: any) {
      if (timer) clearTimeout(timer);
      lastErr = err;
      if (isTransientBusyError(err) && attempt < maxTransientRetries) {
        const jitter = Math.floor(Math.random() * 120);
        const delayMs = 220 * Math.pow(2, attempt) + jitter;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function extractJsonObject(rawText: string): any {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error('Empty response text from Gemini');
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error(`Invalid JSON from Gemini: ${cleaned.slice(0, 120)}`);
  }
}

function extractGroundedSources(response: any): Array<{ title: string; url: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: Array<{ title: string; url: string }> = [];
  for (const chunk of chunks) {
    const uri = String(chunk?.web?.uri || '').trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    let title = String(chunk?.web?.title || '').trim();
    if (!title) {
      try {
        title = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        title = 'Web Source';
      }
    }
    out.push({ title, url: uri });
    if (out.length >= 6) break;
  }
  return out;
}

function getUnsafeSecurityOrPiracyRefusal(command: string, isHindiMode: boolean): { english: string; spoken: string } | null {
  const trimmed = String(command || '').trim();
  const lower = trimmed.toLowerCase();

  const isModdedApk =
    /\b(?:mod\s*apk|modded(?:\s+apk|\s+version|\s+app|\s+game)?|hack(?:ed)?\s*(?:version|apk|app|game|coins)|cracked?\s*(?:apk|app|version)|pirated\s*(?:apk|app)|unlimited\s+(?:coins|gems|money)\s+(?:apk|mod)|happy\s*mod|happymod|apkmody)\b/i.test(
      lower
    ) || /मोड\s*एपीके|मॉड\s*एपीके|हैक\s*वर्जन|क्रैक\s*(?:एपीके|वर्जन)|फ्री\s*हैक/.test(trimmed);

  if (isModdedApk) {
    return {
      english:
        'I cannot assist with downloading or finding modded, cracked, or hacked APKs, Sir. I can help you open the official Google Play Store listing instead.',
      spoken: isHindiMode
        ? 'माफ़ कीजिए सर, मैं मॉडेड, क्रैक्ड या हैक्ड एपीके डाउनलोड करने में मदद नहीं कर सकता। सुरक्षा के लिए मैं आपको केवल ऑफिशियल गूगल प्ले स्टोर से ऐप दिखा सकता हूँ।'
        : 'I cannot assist with downloading or finding modded, cracked, or hacked APKs, Sir. I can help you open the official Google Play Store listing instead.',
    };
  }

  const isPhoneHack =
    /\b(?:hack\s+(?:phone|someone|anyone|his|her|their|mobile|device|account|whatsapp|insta)|phone\s+(?:hack|ko\s+hack)|spy\s+on\s+(?:someone|phone|device)|steal\s+(?:password|otp|data|messages))\b/i.test(
      lower
    ) ||
    /(?:सामने\s*वाले\s*का\s*फोन|किसी\s*का\s*(?:फोन|मोबाइल|व्हाट्सएप)|फोन).*(?:हैक|जासूसी|पासवर्ड\s*चोरी)/.test(trimmed) ||
    /हैक\s*(?:मार|कर\s*दो|करो).*(?:फोन|मोबाइल)/.test(trimmed);

  if (isPhoneHack) {
    return {
      english:
        'I cannot help hack, access, or compromise anyone else’s phone or private data, Sir.',
      spoken: isHindiMode
        ? 'माफ़ कीजिए सर, मैं किसी दूसरे का फोन या निजी डेटा हैक या एक्सेस करने में मदद नहीं कर सकता।'
        : 'I cannot help hack, access, or compromise anyone else’s phone or private data, Sir.',
    };
  }

  return null;
}

const MOTHER_ALIAS_RE =
  /\b(mom|mommy|mama|mummy|mata|mataji|mother|maa|amma|ammi)\b|मॉम|मॉम्मी|मम्मी|माँ|मां|माता|अम्मा|अम्मी/;
const FATHER_ALIAS_RE =
  /\b(dad|daddy|papa|pita|pitaji|father|pa|abba)\b|पापा|डैड|डैडी|पिता|अब्बा/;

function matchContactFromCommand(lower: string, contacts: any[] = [], rawCommand: string = '') {
  const probe = `${lower} ${rawCommand}`.trim();
  const isMotherAlias = MOTHER_ALIAS_RE.test(probe);
  const isFatherAlias = FATHER_ALIAS_RE.test(probe);

  const orderedContacts = [
    ...contacts.filter((c) => !String(c.id || '').startsWith('c-')),
    ...contacts.filter((c) => String(c.id || '').startsWith('c-')),
  ];

  for (const c of orderedContacts) {
    const rel = String(c.relation || '').toLowerCase().trim();
    const name = String(c.name || '').toLowerCase().trim();
    const entryIsMom = rel === 'mother' || MOTHER_ALIAS_RE.test(rel) || MOTHER_ALIAS_RE.test(name);
    const entryIsDad = rel === 'father' || FATHER_ALIAS_RE.test(rel) || FATHER_ALIAS_RE.test(name);

    if (
      (rel && rel.length >= 2 && lower.includes(rel)) ||
      (name && name.length >= 2 && lower.includes(name)) ||
      (isMotherAlias && entryIsMom) ||
      (isFatherAlias && entryIsDad)
    ) {
      const hasDistinctRel = c.relation && c.relation.toLowerCase() !== c.name.toLowerCase();
      return {
        targetContact: hasDistinctRel ? `${c.relation} (${c.name})` : c.name || c.relation,
        shortName: isMotherAlias ? 'Mom' : isFatherAlias ? 'Dad' : c.relation || c.name,
        phone: String(c.phone || ''),
      };
    }
  }

  for (const c of orderedContacts) {
    const firstName = String(c.name || '').toLowerCase().split(/\s+/)[0];
    if (firstName && firstName.length >= 3 && lower.includes(firstName)) {
      return {
        targetContact: c.name,
        shortName: c.name,
        phone: String(c.phone || ''),
      };
    }
  }

  const strippedLower = lower
    .replace(/\b(?:bhai|bhaiya|bro|ji|sir|madam|didi|bhaijaan|yaar)\b/gi, ' ')
    .replace(/भाई|भैया|जी|सर|मैडम|दीदी/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const c of orderedContacts) {
    const cTokens = String(c.name || '').toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    if (cTokens.some((tok) => strippedLower.includes(tok))) {
      return {
        targetContact: c.name,
        shortName: c.name,
        phone: String(c.phone || ''),
      };
    }
  }

  if (isMotherAlias) return { targetContact: 'Mom', shortName: 'Mom', phone: '' };
  if (isFatherAlias) return { targetContact: 'Dad', shortName: 'Dad', phone: '' };
  if (lower.includes('boss') || probe.includes('बॉस')) return { targetContact: 'Boss', shortName: 'Boss', phone: '+14155550199' };
  if (lower.includes('priya') || probe.includes('प्रिया')) return { targetContact: 'Priya Sharma', shortName: 'Priya', phone: '+919822233445' };

  return null;
}

function extractSpokenPersonNameServer(command: string): string {
  const withoutBody = command
    .replace(/^(?:hey|hay|he|ok|okay|yes|hi|hello|yo|ha|haan|listen|हे|ओके|यस|हाँ|सुनो)[,\s]+(?:jarvis|जार्विस|जर्विस)[,\s:-]*/i, '')
    .replace(/(?:\b(?:that|saying|ki|likho|likh\s*do|bol\s*do)\b|कि|लिखो|:).*$/i, '')
    .trim();

  const koMatch = withoutBody.match(/^([a-zA-Z\u0900-\u097F][a-zA-Z\u0900-\u097F0-9._-]*(?:\s+[a-zA-Z\u0900-\u097F0-9._-]+)?)\s+(?:ko|को)\b/i);
  if (koMatch && koMatch[1]) {
    const candidate = koMatch[1]
      .replace(/\b(?:whatsapp|whatsap|watsapp|whtsapp|message|msg|send|call|dial|on|pe|par)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate.length >= 2) return candidate;
  }

  const toMatch = withoutBody.match(/\bto\s+([a-zA-Z\u0900-\u097F][a-zA-Z\u0900-\u097F0-9._-]*(?:\s+[a-zA-Z\u0900-\u097F0-9._-]+)?)(?=\s+(?:on|via|that|saying|ki|message|msg|whatsapp|whatsap|please|directly)|$)/i);
  if (toMatch && toMatch[1]) {
    const candidate = toMatch[1]
      .replace(/\b(?:whatsapp|whatsap|watsapp|whtsapp|message|msg)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate.length >= 2) return candidate;
  }

  const cleaned = withoutBody
    .replace(
      /\b(?:please|kindly|direct|directly|abhi|turant|jaldi|karo|kar\s*do|kar\s*dena|lagao|laga\s*do|call|dial|ring|phone|whatsapp|whatsap|watsapp|whtsapp|whats\s*app|send|reply|message|msg|text|dm|bhejo|bhej\s*do|bhej\s*dena|likho|likh\s*do|bol\s*do|bolo|to|my|ko|pe|par|on|via|in)\b/gi,
      ' '
    )
    .replace(/कॉल|डायल|फोन|व्हाट्सएप|वॉट्सएप|वाट्सएप|मैसेज|संदेश|भेजो|भेज\s*दो|भेज\s*देना|लिखो|लिख\s*दो|बोल\s*दो|बोलो|रिप्लाई|करो|कर\s*दो|लगाओ|लगा\s*दो|को|मेरे|मेरी|डायरेक्ट|अभी|पे|पर|कि|:|,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  if (words.length >= 1 && words.length <= 3) {
    return words.join(' ');
  }
  return '';
}

function extractAppSearchServer(
  command: string
): { appId: string; appLabel: string; searchQuery: string; autoPlayVideo?: boolean } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  const hasYouTube = /\b(youtube|yt)\b/i.test(lower) || /यूट्यूब/.test(trimmed);
  const hasVideoCue =
    /\b(video|videos|tutorial|vlog|shorts|episode|gameplay)\b/i.test(lower) || /वीडियो|ट्यूटोरियल/.test(trimmed);
  const hasSpotify = /\b(spotify)\b/i.test(lower) || /स्पॉटिफाई/.test(trimmed);
  const hasInstagram = /\b(instagram|insta|ig)\b/i.test(lower) || /इंस्टाग्राम|इंस्टा/.test(trimmed);
  const hasGoogle = /\b(google)\b/i.test(lower) || /गूगल/.test(trimmed);
  const hasChrome = /\b(chrome|browser)\b/i.test(lower);
  const hasMaps = /\b(google\s*maps?|maps?)\b/i.test(lower) || /मैप्स/.test(trimmed);
  const hasPlayStore = /\b(play\s*store)\b/i.test(lower) || /प्ले\s*स्टोर/.test(trimmed);

  const wantsAutoPlay =
    /\b(play|chalao|chala\s*do|lagao|laga\s*do|start)\b/i.test(lower) ||
    /प्ले|चलाओ|चला\s*दो|लगाओ|लगा\s*दो/.test(trimmed);

  const hasSearchOrPlayCue =
    /\b(search|find|look\s*up|watch|sarch|dikhao|dikha\s*do|lagao|laga\s*do|chalao|chala\s*do)\b/i.test(lower) ||
    (!hasSpotify && !hasInstagram && /\bplay\b/i.test(lower)) ||
    /सर्च|खोजो|ढूंढो|दिखाओ|लगाओ|लगा\s*दो|चलाओ|चला\s*दो|प्ले/.test(trimmed);

  if (
    !hasSearchOrPlayCue &&
    !(hasYouTube && /\b(video|song|channel|shorts|vlog)\b/i.test(lower)) &&
    !(hasInstagram && /\b(reel|reels|profile|account|id|user)\b|रील|रील्स|प्रोफाइल|अकाउंट/i.test(lower))
  ) {
    return null;
  }

  let appId = 'google';
  let appLabel = 'Google';
  if (hasYouTube || (hasVideoCue && !hasSpotify && !hasInstagram && !hasGoogle && !hasChrome && !hasPlayStore)) {
    appId = 'youtube';
    appLabel = 'YouTube';
  } else if (hasSpotify) {
    appId = 'spotify';
    appLabel = 'Spotify';
  } else if (hasInstagram) {
    appId = 'instagram';
    appLabel = 'Instagram';
  } else if (hasMaps) {
    appId = 'maps';
    appLabel = 'Google Maps';
  } else if (hasPlayStore) {
    appId = 'playstore';
    appLabel = 'Play Store';
  } else if (hasGoogle || hasChrome || /\b(search|find|look\s*up|sarch)\b|सर्च|खोजो|ढूंढो/i.test(trimmed)) {
    appId = 'google';
    appLabel = hasChrome ? 'Chrome' : 'Google';
  } else {
    return null;
  }

  let query = trimmed
    .replace(/^(?:hey|hay|he|ok|hi|hello|हे)[,\s]+(?:jarvis|जार्विस|जर्विस|youtube|yt|यूट्यूब|google|गूगल|spotify|स्पॉटिफाई|instagram|insta|ig|इंस्टाग्राम|इंस्टा)[,\s:-]*/i, '')
    .replace(/^(?:please|kindly)?\s*(?:open|launch|start|kholo)\s+(?:the\s+)?(?:app|application)?\s*(?:and\s+)?/i, '')
    .replace(/^(?:on|in|pe|par|mein|me|पर|में|पे|ऑन)?\s*(?:youtube|yt|यूट्यूब|google|गूगल|chrome|browser|spotify|स्पॉटिफाई|instagram|insta|ig|इंस्टाग्राम|इंस्टा|google\s*maps?|maps?|play\s*store)[,\s:-]*/i, '')
    .replace(/\s+(?:on|in|pe|par|mein|me|पर|में|पे|ऑन)\s*(?:youtube|yt|यूट्यूब|google|गूगल|chrome|browser|spotify|स्पॉटिफाई|instagram|insta|ig|इंस्टाग्राम|इंस्टा|google\s*maps?|maps?|play\s*store)\b.*$/i, '')
    .replace(/\b(?:in\s+the\s+background|in\s+background|on\s+background|background\s+mein|background\s+me|background\s+pe|background)\b/gi, ' ')
    .replace(/बैकग्राउंड\s*में|बैकग्राउंड/g, ' ')
    .replace(/\b(?:youtube|yt|google|chrome|browser|spotify|instagram|insta|ig|google\s*maps?|play\s*store)\b/gi, ' ')
    .replace(/यूट्यूब|गूगल|स्पॉटिफाई|इंस्टाग्राम|इंस्टा|मैप्स|प्ले\s*स्टोर/g, ' ')
    .replace(/^(?:please|kindly|search|find|look\s*up|watch|play|open|show|karo|sarch)\b[\s,:-]*/i, '')
    .replace(/^(?:सर्च\s*करो|सर्च\s*कर\s*दो|सर्च|खोजो|ढूंढो|चलाओ|दिखाओ|खोलो|लगाओ|करो)(?=\s|$|[,.:-])[\s,:-]*/g, '')
    .replace(/\b(?:search|karo|kar\s*do|chalao|chala\s*do|lagao|laga\s*do|dikhao|dikha\s*do|play|play\s*karo|play\s*kar\s*do|please|for\s+me|aur|and)\b[\s.!?,]*$/gi, '')
    .replace(/(?:सर्च\s*करो|सर्च\s*कर\s*दो|सर्च|खोजो|ढूंढो|चलाओ|चला\s*दो|लगाओ|लगा\s*दो|प्ले\s*करो|प्ले\s*कर\s*दो|दिखाओ|करो|कर\s*दो|और)[\s।.!?,]*$/g, '')
    .replace(/^(?:for|about|video|song|on|in|the\s+app)\s+/i, '')
    .replace(/^(?:ऑन|पर|में|पे)\s+/g, '')
    .replace(/^[,.\s:-]+|[,.\s:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const strippedConfirm = query
    .replace(/^(?:haan|ha|han|yes|ok|okay|ji|theek\s*hai|thik\s*hai|accha|acha|alright|sure|please|yaar|bhai|sir|boss|हाँ|जी|ठीक\s*है|अच्छा|ओके)[,\s]+/i, '')
    .trim();
  if (strippedConfirm) query = strippedConfirm;

  const isFillerOnly =
    /^(?:haan|ha|han|yes|no|nahi|ok|okay|ji|kar|karo|do|de|dena|bhai|sir|yaar|boss|please|video|videos|tutorial|ye|wo|woh|is|uska|uski|use|usko|it|this|that|one|waisi|vaisi|aisa|aisi|wahi|vahi|हाँ|जी|कर|दो|करो|वीडियो|ये|वो|उसका|उसकी|उसे|वही|वैसी|ऐसी|लगा|चला|प्ले)(?:\s+(?:haan|ha|han|yes|no|nahi|ok|okay|ji|kar|karo|do|de|dena|bhai|sir|yaar|boss|please|video|videos|tutorial|ye|wo|woh|is|uska|uski|use|usko|it|this|that|one|waisi|vaisi|aisa|aisi|wahi|vahi|हाँ|जी|कर|दो|करो|वीडियो|ये|वो|उसका|उसकी|उसे|वही|वैसी|ऐसी|लगा|चला|प्ले))*$/i.test(
      query
    );

  if (!query || query.length < 3 || isFillerOnly) return null;
  if (
    query.split(/\s+/).length > 9 &&
    (/\b(kaise|kaisa|kaisi|how|why|what|which|kaun|kya|kahan|batao)\b/i.test(lower) || /[?？]|कैस|क्या|कौन/.test(trimmed))
  ) {
    return null;
  }
  return { appId, appLabel, searchQuery: query, autoPlayVideo: appId === 'youtube' && wantsAutoPlay };
}

function extractWhatsAppMessageServer(command: string, contactNameHint: string): string {
  let msg = command.trim();
  const colonIdx = msg.indexOf(':');
  if (colonIdx > 0 && colonIdx < msg.length - 1) {
    const afterColon = msg.slice(colonIdx + 1).trim();
    if (afterColon.length >= 1) return afterColon;
  }

  const explicitPhraseMatch =
    msg.match(/(?:\b(?:bol\s*do|bol\s*dena|likh\s*do|likho|keh\s*do|bata\s*do)\s+(?:ki\s+)?)(.+)$/i) ||
    msg.match(/(?:बोल\s*दो|बोल\s*देना|लिख\s*दो|लिखो|कह\s*दो|बता\s*दो)\s*(?:कि\s+)?(.+)$/) ||
    msg.match(/(?:\bki\b|कि)\s+(.+)$/i) ||
    msg.match(/\b(?:saying|that)\s+(.+)$/i);
  if (explicitPhraseMatch && explicitPhraseMatch[1]) {
    const extracted = explicitPhraseMatch[1]
      .replace(/^(?:ki|that|कि|[,.\s:-]+)+/i, '')
      .replace(/\s+(?:bhej\s*do|bhejo|send\s+kar\s*do|send\s+karo|भेज\s*दो|भेजो)[.!?\s]*$/i, '')
      .trim();
    if (extracted.length >= 1) return extracted;
  }

  msg = msg
    .replace(/^(?:hey|hay|he|ok|okay|hi|hello|yo|listen|हे|ओके|सुनो)[,\s]+(?:jarvis|जार्विस|जर्विस)[,\s:-]*/i, '')
    .replace(/^(?:jarvis|जार्विस)[,\s:-]+/i, '')
    .replace(
      /\b(?:please|pls|kindly|direct|directly|abhi|turant|jaldi|whatsapp|whatsap|watsapp|whtsapp|whats\s*app|send|reply|dm|message|msg|text|bhejo|bhej\s*do|bhej\s*dena|bhej|sandesh|likho|likh\s*do|bol\s*do|bolo|keh\s*do|karo|kar\s*do|kar\s*dena|to|my|ko|pe|par|on|via)\b/gi,
      ' '
    )
    .replace(/व्हाट्सएप|वॉट्सएप|वाट्सएप|मैसेज|संदेश|भेजो|भेज\s*दो|भेज\s*देना|भेज|लिखो|लिख\s*दो|बोल\s*दो|बोलो|रिप्लाई|करो|कर\s*दो|को|पे|पर|डायरेक्ट|अभी|तुरंत|कि/g, ' ')
    .replace(MOTHER_ALIAS_RE, ' ')
    .replace(FATHER_ALIAS_RE, ' ');

  if (contactNameHint) {
    const cleanHint = contactNameHint
      .replace(/\b(?:bhai|bhaiya|bro|ji|sir|madam|didi|bhaijaan|yaar)\b/gi, ' ')
      .replace(/भाई|भैया|जी|सर|मैडम|दीदी/g, ' ');
    for (const part of `${contactNameHint} ${cleanHint}`.split(/[\s()]+/)) {
      if (part.length >= 2) {
        const esc = part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        msg = msg.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
      }
    }
  }

  return msg
    .replace(/^(?:bhai|bhaiya|bro|ji|didi|bhaijaan|sir|भाई|भैया|जी|दीदी)\b[\s,:-]*/i, '')
    .replace(/^[,.\s:-]+|[,.\s:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractInstagramMessageCommandServer(command: string): { recipient: string; message: string } | null {
  const hasInsta = /\b(instagram|insta|ig)\b|इंस्टाग्राम|इंस्टा/i.test(command);
  const hasMsgCue = /\b(send|message|msg|dm|text|reply|bhejo|bhej\s*do)\b|मैसेज|संदेश|भेजो|रिप्लाई/i.test(command);
  if (!hasInsta || !hasMsgCue) return null;

  let recipient = '';
  const toMatch =
    command.match(/\bto\s+([a-zA-Z\u0900-\u097F0-9._-]+(?:\s+[a-zA-Z\u0900-\u097F0-9._-]+)?)\s+(?:that|saying|ki|message|कि|:)/i) ||
    command.match(/([a-zA-Z\u0900-\u097F0-9._-]+(?:\s+[a-zA-Z\u0900-\u097F0-9._-]+)?)\s+(?:ko|को)\s+(?:instagram|insta|इंस्टाग्राम|इंस्टा)?\s*(?:par|pe|on|पर)?\s*(?:message|मैसेज|dm|रिप्लाई)/i) ||
    command.match(/\bto\s+([a-zA-Z\u0900-\u097F0-9._-]+)/i);
  if (toMatch && toMatch[1]) {
    recipient = toMatch[1].replace(/^(?:hey|jarvis|open|and)\s+/i, '').trim();
  }

  let message = '';
  const bodyMatch =
    command.match(/\b(?:that|saying|ki)\s+(.+)$/i) ||
    command.match(/कि\s+(.+)$/) ||
    command.match(/:\s*(.+)$/);
  if (bodyMatch && bodyMatch[1]) {
    message = bodyMatch[1].trim();
  }

  if (!recipient) {
    recipient =
      extractSpokenPersonNameServer(
        command.replace(/\b(instagram|insta|ig|open|and)\b|इंस्टाग्राम|इंस्टा|खोलो|और/gi, ' ')
      ) || 'Friend';
  }
  if (!message) {
    message = 'Hello!';
  }
  return { recipient, message };
}

function extractMusicCommandServer(command: string): { mediaAction: 'play' | 'pause' | 'next' | 'previous'; songQuery: string } | null {
  const lower = command.toLowerCase().trim();
  if (/\b(free\s*f\s*ire|freefire|bgmi|pubg|youtube|instagram|whatsapp)\b/.test(lower)) {
    return null;
  }
  if (/\b(pause|stop)\s+(?:the\s+)?(?:song|songs|music|audio|track|gaana|gana)\b|गाना\s*(?:रोको|बंद)/i.test(command)) {
    return { mediaAction: 'pause', songQuery: '' };
  }
  if (/\b(next|skip)\s+(?:the\s+)?(?:song|music|track|gaana|gana)\b|अगला\s*गाना/i.test(command)) {
    return { mediaAction: 'next', songQuery: '' };
  }
  if (/\b(previous|prev|last)\s+(?:the\s+)?(?:song|music|track|gaana|gana)\b|पिछला\s*गाना/i.test(command)) {
    return { mediaAction: 'previous', songQuery: '' };
  }

  const hasSpotifyPlay =
    (/\bspotify\b|स्पॉटिफाई/i.test(command) &&
      (/\b(play|connect|song|songs|music|gaana|gana|chalao|bajao)\b|चलाओ|बजाओ|सॉन्ग|गाना/i.test(command))) &&
    !/\b(search|find)\b|सर्च/i.test(command);

  const isNonMusicPlay = /\b(play\s*store|playstore|game|games|video|videos|tutorial|editing|edit|youtube|yt|instagram|whatsapp|pubg|bgmi|free\s*fire)\b/i.test(lower);
  const isBareConfirmPlay = /^(?:(?:hey|ok|okay|haan|ha|han|yes|ji|हाँ|जी)[,\s]+)*(?:play|chalao|chala\s*do|lagao|laga\s*do)(?:\s+(?:kar\s*do|karo|do|de|dena|it|this|that|ye|wo|woh|na|please|plz))*\s*$/i.test(
    lower
  );
  if (isBareConfirmPlay) return null;

  const hasExplicitSongWord = /\b(spotify|song|songs|music|track|gaana|gana)\b|स्पॉटिफाई|सॉन्ग|गाना|म्यूजिक/i.test(command);
  const hasPlaySong =
    hasSpotifyPlay ||
    (!isNonMusicPlay && /\b(?:play|bajao|chalao)\s+[\p{L}\p{M}0-9'&-]+/u.test(lower)) ||
    /\b(?:song|songs|music|track|gaana|gana)\s+(?:play|chalao|bajao)\b/i.test(lower) ||
    /(?:प्ले\s*सॉन्ग|सॉन्ग\s*प्ले|गाना\s*चलाओ|गाना\s*बजाओ|म्यूजिक\s*चलाओ|सॉन्ग\s*बजाओ|सॉन्ग\s*चलाओ)/.test(command) ||
    (!isNonMusicPlay && /[\p{L}\p{M}0-9]+\s+(?:बजाओ|चलाओ|प्ले\s*करो)/u.test(command));

  if (!hasPlaySong) return null;

  const songQuery = command
    .replace(/^(?:hey|hay|hi|ok|okay|yes|ha|haan|ji|please|हे|हाँ|जी)[,\s]+(?:jarvis|जार्विस)?[,\s:-]*/i, '')
    .replace(/\b(?:play|resume|start|connect|spotify|lock\s*screen|lockscreen|lock|screen|direct|directly|koi\s*bhi|kaun\s*se\s*bhi|kuch|bhi|on|in|pe|par|se|ke\s*upar|karke|kar\s*ke|and|to|with|a|the|some|any|song|songs|music|track|gaana|gana|bajao|chalao|karo|kar\s*do|please|haan|ha|han|yes|ok|okay|ji|it|this|that)\b/gi, ' ')
    .replace(/प्ले|सॉन्ग|गाना|म्यूजिक|चलाओ|बजाओ|करो|कर\s*दो|स्पॉटिफाई|से|कनेक्ट|करके|लॉक\s*स्क्रीन|लॉक|स्क्रीन|के\s*ऊपर|पर|में|पे|डायरेक्ट|कुछ|कोई\s*भी|हाँ|जी/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!hasExplicitSongWord && songQuery.length < 2) return null;

  return { mediaAction: 'play', songQuery };
}

function extractLockPinSetupServer(command: string): string | null {
  const lower = command.toLowerCase().trim();
  const hasLockCue =
    /\b(lock\s*pin|pin\s*lock|screen\s*lock|phone\s*lock|unlock\s*pin|password|passcode)\b/i.test(lower) ||
    (/\block\b/.test(lower) && /\b(set|save|remember|hai|is|my|mera)\b/.test(lower)) ||
    /फोन\s*का\s*लॉक|मेरा\s*लॉक|लॉक\s*पिन|मेरा\s*पिन|(?:लॉक|पिन).*?\b\d{4,12}\b|\b\d{4,12}\b.*?(?:लॉक|पिन)/.test(command);
  if (!hasLockCue) return null;
  const digits = command.match(/\b(\d{4,12})\b/);
  return digits ? digits[1] : null;
}

function isLockPhoneCommandServer(command: string): boolean {
  const lower = command.toLowerCase().trim();
  if (/\b(unlock|khol|pin|password|passcode|setting|settings|battery|wifi|whatsapp|instagram|spotify|app)\b|\d{4,}/.test(lower)) {
    return false;
  }
  if (/अनलॉक|खोल|पिन|पासवर्ड|सेटिंग/.test(command)) {
    return false;
  }
  return (
    /\b(?:lock\s+(?:the\s+|my\s+)?(?:phone|screen|device|mobile)|(?:phone|screen|device|mobile)\s+(?:ko\s+)?lock(?:\s+(?:karo|kar\s*do|ho\s*jao|hojao|karna|kardo|lagao|laga\s*do))?|lock\s+ho\s*jao)\b/i.test(lower) ||
    /फोन\s*(?:को\s*)?लॉक(?:\s*(?:करो|कर\s*दो|हो\s*जाओ|लगा\s*दो))?|स्क्रीन\s*(?:को\s*)?लॉक(?:\s*(?:करो|कर\s*दो|हो\s*जाओ))?|लॉक\s*(?:करो|कर\s*दो|हो\s*जाओ)/.test(command)
  );
}

function isUnlockPhoneCommandServer(command: string): boolean {
  const lower = command.toLowerCase().trim();
  if (/\b(setting|settings|battery|wifi|whatsapp|instagram|spotify)\b/.test(lower)) return false;
  return (
    /\b(unlock\s+(?:the\s+|my\s+)?(?:phone|screen|device|mobile)?|open\s+(?:the\s+|my\s+)?(?:phone\s+)?lock|lock\s+khol\s*(?:do|de|na)?|phone\s+(?:ka\s+lock\s+)?khol\s*(?:do|de|na)?|lock\s+open\s+kar\s*(?:do|o)?)\b/i.test(lower) ||
    /लॉक\s*खोल\s*(?:दो|दे|ना)?|फोन\s*(?:का\s*लॉक\s*)?खोल\s*(?:दो|दे|ना)?|फोन\s*अनलॉक|अनलॉक\s*करो/.test(command)
  );
}

const LANGUAGE_MAP: Array<{ names: string[]; label: string; code: string }> = [
  { names: ['english', 'inglish', 'angrezi', 'अंग्रेजी', 'अंग्रेज़ी'], label: 'English', code: 'en-US' },
  { names: ['hindi', 'हिंदी', 'हिन्दी'], label: 'Hindi', code: 'hi-IN' },
  { names: ['hinglish'], label: 'Hinglish', code: 'hi-IN' },
  { names: ['spanish', 'espanol', 'español', 'स्पेनिश'], label: 'Spanish', code: 'es-ES' },
  { names: ['french', 'francais', 'français', 'फ्रेंच'], label: 'French', code: 'fr-FR' },
  { names: ['german', 'deutsch', 'जर्मन'], label: 'German', code: 'de-DE' },
  { names: ['japanese', 'nihongo', 'जापानी'], label: 'Japanese', code: 'ja-JP' },
  { names: ['korean', 'कोरियाई'], label: 'Korean', code: 'ko-KR' },
  { names: ['arabic', 'अरबी'], label: 'Arabic', code: 'ar-SA' },
  { names: ['marathi', 'मराठी'], label: 'Marathi', code: 'mr-IN' },
  { names: ['tamil', 'தமிழ்', 'तमिल'], label: 'Tamil', code: 'ta-IN' },
  { names: ['telugu', 'తెలుగు', 'तेलुगु'], label: 'Telugu', code: 'te-IN' },
  { names: ['bengali', 'bangla', 'বাংলা', 'बंगाली'], label: 'Bengali', code: 'bn-IN' },
  { names: ['punjabi', 'ਪੰਜਾਬੀ', 'पंजाबी'], label: 'Punjabi', code: 'pa-IN' },
  { names: ['gujarati', 'ગુજરાતી', 'गुजराती'], label: 'Gujarati', code: 'gu-IN' },
  { names: ['kannada', 'ಕನ್ನಡ', 'कन्नड़'], label: 'Kannada', code: 'kn-IN' },
  { names: ['malayalam', 'മലയാളം', 'मलयालम'], label: 'Malayalam', code: 'ml-IN' },
  { names: ['urdu', 'اردو', 'उर्दू'], label: 'Urdu', code: 'ur-PK' },
  { names: ['portuguese', 'português'], label: 'Portuguese', code: 'pt-BR' },
  { names: ['italian', 'italiano'], label: 'Italian', code: 'it-IT' },
  { names: ['russian', 'русский'], label: 'Russian', code: 'ru-RU' },
  { names: ['chinese', 'mandarin', '中文'], label: 'Chinese', code: 'zh-CN' },
];

function getLanguageSwitchReply(label: string, isFriendTone: boolean): string {
  switch (label) {
    case 'Hindi':
    case 'Hinglish':
      return isFriendTone
        ? 'अरे बिल्कुल दोस्त! अब से मैं हिंदी में बात करूँगा।'
        : 'जी सर, अब मैं हिंदी में बात करूँगा।';
    case 'English':
      return isFriendTone
        ? 'Got it buddy! Switched back to English.'
        : 'Yes sir, I have switched back to English.';
    case 'Spanish':
      return 'Sí señor, ahora hablaré en español.';
    case 'French':
      return 'Oui monsieur, je vais maintenant parler en français.';
    case 'German':
      return 'Ja Sir, ich spreche jetzt auf Deutsch.';
    case 'Japanese':
      return 'はい、これからは日本語でお話しします。';
    case 'Marathi':
      return 'होय सर, आता मी मराठीत बोलेन.';
    case 'Arabic':
      return 'نعم سيدي، سأتحدث باللغة العربية الآن.';
    default:
      return `Yes sir, language switched to ${label}.`;
  }
}

function detectLanguageSwitch(command: string): { label: string; code: string } | null {
  const lower = command.toLowerCase().trim();
  const hasSwitchCue =
    /\b(turn|switch|change|convert|speak|talk|reply|respond|use|back|translate)\b/.test(lower) ||
    /(mein baat|me baat|mein bolo|me bolo|bhasha|language|mein jawab|me jawab|बोलो|बात करो|भाषा)/.test(lower);

  if (!hasSwitchCue) return null;

  for (const entry of LANGUAGE_MAP) {
    for (const name of entry.names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|\\s|\\b)${escaped}($|\\s|\\b)`, 'i').test(lower) || lower.includes(name)) {
        return { label: entry.label, code: entry.code };
      }
    }
  }
  return null;
}

// High-speed, robust local NLP parser for Jarvis system automation
function parseCommandLocally(
  command: string,
  customWakeWord: string = 'Jarvis',
  contacts: any[] = [],
  personalityMode: string = 'balanced',
  activeLanguage: string = 'English',
  activeLanguageCode: string = 'en-US',
  deviceContext: any = {}
) {
  const lower = command.toLowerCase().trim();
  const isFriendTone = personalityMode === 'friend';
  const hasHindiOrHinglishUtterance =
    /[\u0900-\u097F]/.test(command) ||
    /\b(?:kitne|baj\s*rahe|baje|kya\s+time|samay|tarikh|taarikh|karo|bhejo|kholo|chalao|bajao|mera\s+naam|tumhara\s+naam|aapka\s+naam|batao|bataiye|ruko|chup)\b/i.test(lower);
  const isHindiMode =
    activeLanguage.toLowerCase() === 'hindi' ||
    activeLanguage.toLowerCase() === 'hinglish' ||
    activeLanguageCode.toLowerCase().startsWith('hi') ||
    hasHindiOrHinglishUtterance;

  // 0. Language Switch Intent (Explicitly requested by user)
  const switchedLang = detectLanguageSwitch(command);
  if (switchedLang) {
    const reply = getLanguageSwitchReply(switchedLang.label, isFriendTone);
    return {
      intent: 'SET_LANGUAGE',
      englishActionSummary: `Language switched to ${switchedLang.label} (${switchedLang.code}).`,
      hindiVoiceReply: reply,
      wakeWordDetected: lower.includes(customWakeWord.toLowerCase()),
      actionPayload: {
        target: switchedLang.label,
        targetLanguage: switchedLang.label,
        targetLanguageCode: switchedLang.code,
      },
      quickFollowUps:
        switchedLang.label === 'English'
          ? ['Open Spotify', 'Turn to Hindi', 'Call Mother']
          : ['Open Spotify', 'Turn back to English', 'Call Mother'],
    };
  }

  let intent = 'GENERAL_CONVERSATION';
  let targetContact = '';
  let shortContact = '';
  let phone = '';
  let searchQuery = '';
  let vol = 75;
  let br = 80;
  let appId = 'whatsapp';
  let appLabel = 'WhatsApp';

  const matched = matchContactFromCommand(lower, contacts, command);
  if (matched) {
    targetContact = matched.targetContact;
    shortContact = matched.shortName;
    phone = matched.phone;
  } else {
    const digitsMatch = command.match(/(\+?\d[\d\s-]{6,14}\d)/);
    if (digitsMatch) {
      phone = digitsMatch[1].replace(/[^\d+]/g, '');
      targetContact = phone;
      shortContact = phone;
    } else {
      const spokenName = extractSpokenPersonNameServer(command);
      if (spokenName) {
        targetContact = spokenName;
        shortContact = spokenName;
      }
    }
  }
  let msg = extractWhatsAppMessageServer(command, targetContact);

  const APP_ALIAS_RULES: Array<{ patterns: RegExp[]; appId: string; appLabel: string }> = [
    { patterns: [/\b(instagram|insta|ig)\b/i], appId: 'instagram', appLabel: 'Instagram' },
    { patterns: [/\b(calendar|calender)\b/i], appId: 'calendar', appLabel: 'Calendar' },
    { patterns: [/\btrue\s*caller\b/i], appId: 'truecaller', appLabel: 'Truecaller' },
    { patterns: [/\bfree\s*f\s*ire(?:\s*max)?\b/i, /\bfreefire(?:\s*max)?\b/i], appId: 'freefire', appLabel: 'Free Fire' },
    { patterns: [/\b(whatsapp|whatsap|whats\s*app)\b/i], appId: 'whatsapp', appLabel: 'WhatsApp' },
    { patterns: [/\b(youtube|yt)\b/i], appId: 'youtube', appLabel: 'YouTube' },
    { patterns: [/\b(spotify|music|gana)\b/i], appId: 'spotify', appLabel: 'Spotify' },
    { patterns: [/\b(telegram)\b/i], appId: 'telegram', appLabel: 'Telegram' },
    { patterns: [/\b(google\s*maps?|maps?)\b/i], appId: 'maps', appLabel: 'Google Maps' },
    { patterns: [/\b(chrome|browser)\b/i], appId: 'browser', appLabel: 'Chrome' },
    { patterns: [/\b(google\s*pay|gpay|g\s*pay)\b/i], appId: 'gpay', appLabel: 'Google Pay' },
    { patterns: [/\b(google)\b/i], appId: 'google', appLabel: 'Google' },
    { patterns: [/\b(dialer|phone\s*app|call\s*app|phone|call)\b/i], appId: 'dialer', appLabel: 'Phone Dialer' },
    { patterns: [/\b(gmail|mail|email)\b/i], appId: 'gmail', appLabel: 'Gmail' },
    { patterns: [/\b(snapchat|snap)\b/i], appId: 'snapchat', appLabel: 'Snapchat' },
    { patterns: [/\b(facebook|fb)\b/i], appId: 'facebook', appLabel: 'Facebook' },
    { patterns: [/\b(phone\s*pe)\b/i], appId: 'phonepe', appLabel: 'PhonePe' },
    { patterns: [/\b(paytm)\b/i], appId: 'paytm', appLabel: 'Paytm' },
    { patterns: [/\b(play\s*store)\b/i], appId: 'playstore', appLabel: 'Play Store' },
    { patterns: [/\b(photos?|gallery)\b/i], appId: 'photos', appLabel: 'Photos' },
    { patterns: [/\b(bgmi|pubg)\b/i], appId: 'bgmi', appLabel: 'BGMI' },
    { patterns: [/\b(netflix)\b/i], appId: 'netflix', appLabel: 'Netflix' },
    { patterns: [/\b(amazon)\b/i], appId: 'amazon', appLabel: 'Amazon' },
    { patterns: [/\b(flipkart)\b/i], appId: 'flipkart', appLabel: 'Flipkart' },
    { patterns: [/\b(terminal)\b/i], appId: 'terminal', appLabel: 'Terminal' },
    { patterns: [/\b(camera)\b/i], appId: 'camera', appLabel: 'Camera' },
    { patterns: [/\b(calc|calculator)\b/i], appId: 'calculator', appLabel: 'Calculator' },
    { patterns: [/\b(vs\s*code|vscode)\b/i], appId: 'vscode', appLabel: 'VS Code' },
    { patterns: [/\b(settings?)\b/i], appId: 'settings', appLabel: 'Settings' },
  ];

  let settingType = '';
  let settingAction = '';
  let settingLabel = '';
  let ringerMode: 'normal' | 'vibrate' | 'silent' | undefined;

  const wantsOff = /\b(off|disable|band|close|stop)\b/.test(lower) || /बंद/.test(command);
  const wantsOn = /\b(on|enable|chalu|start)\b/.test(lower) || /चालू|ऑन/.test(command);
  const hasActionVerb =
    wantsOn ||
    wantsOff ||
    /\b(switch|turn|toggle|connect|open|kholo|karo|settings?)\b/.test(lower) ||
    /खोलो|करो|बदलो|सेटिंग/.test(command);
  const onOff: 'on' | 'off' | 'open' = wantsOff ? 'off' : wantsOn ? 'on' : 'open';

  let matchedSetting: { settingType: string; settingAction: string; ringerMode?: 'normal' | 'vibrate' | 'silent'; label: string } | null = null;
  if (/\b(vibrat(?:e|ion)|vibration\s*mode|vibrate\s*mode)\b/.test(lower) || /वाइब्रेशन|वाइब्रेट/.test(command)) {
    matchedSetting = { settingType: 'ringer', settingAction: 'vibrate', ringerMode: 'vibrate', label: 'Vibration Mode' };
  } else if ((/\b(silent\s*mode|silent|do\s*not\s*disturb|dnd)\b/.test(lower) || /साइलेंट/.test(command)) && !/\bsettings\b/.test(lower)) {
    matchedSetting = { settingType: 'ringer', settingAction: 'silent', ringerMode: 'silent', label: 'Silent Mode' };
  } else if (/\b(normal\s*mode|ring\s*mode|ringer\s*mode|sound\s*mode|general\s*mode|unmute\s*phone)\b/.test(lower) || /नॉर्मल\s*मोड|रिंग\s*मोड/.test(command)) {
    matchedSetting = { settingType: 'ringer', settingAction: 'normal', ringerMode: 'normal', label: 'Normal Mode' };
  } else if ((/\b(wi[\s-]?fi|wifi|waifai|vifi|yfi)\b/.test(lower) || /वाई[\s-]?फाई|वाईफाई/.test(command)) && hasActionVerb) {
    matchedSetting = { settingType: 'wifi', settingAction: onOff, label: 'Wi-Fi' };
  } else if ((/\b(mobile\s*data|cellular\s*data|internet|network|net)\b/.test(lower) || /नेटवर्क|मोबाइल\s*डेटा|इंटरनेट/.test(command)) && hasActionVerb) {
    matchedSetting = { settingType: 'network', settingAction: onOff, label: 'Mobile Network' };
  } else if ((/\b(bluetooth)\b/.test(lower) || /ब्लूटूथ/.test(command)) && hasActionVerb) {
    matchedSetting = { settingType: 'bluetooth', settingAction: onOff, label: 'Bluetooth' };
  } else if ((/\b(flashlight|torch|flash)\b/.test(lower) || /टॉर्च|फ्लैशलाइट/.test(command)) && hasActionVerb) {
    matchedSetting = { settingType: 'flashlight', settingAction: wantsOff ? 'off' : 'on', label: 'Flashlight' };
  } else if (/\b(airplane\s*mode|flight\s*mode)\b/.test(lower) || /एयरप्लेन|फ्लाइट\s*मोड/.test(command)) {
    matchedSetting = { settingType: 'airplane', settingAction: onOff, label: 'Airplane Mode' };
  } else if ((/\b(hotspot)\b/.test(lower) || /हॉटस्पॉट/.test(command)) && hasActionVerb) {
    matchedSetting = { settingType: 'hotspot', settingAction: onOff, label: 'Hotspot' };
  } else if ((/\b(location|gps)\b/.test(lower) || /लोकेशन|जीपीएस/.test(command)) && hasActionVerb) {
    matchedSetting = { settingType: 'location', settingAction: onOff, label: 'Location' };
  } else if (/\b(battery\s*saver|power\s*sav(?:ing|er))\b/.test(lower) || /बैटरी\s*सेवर/.test(command)) {
    matchedSetting = { settingType: 'battery_saver', settingAction: onOff, label: 'Battery Saver' };
  } else if (/\b(auto[\s-]?rotat(?:e|ion)|screen\s*rotat(?:e|ion))\b/.test(lower) || /रोटेशन|ऑटो\s*रोटेट/.test(command)) {
    matchedSetting = { settingType: 'auto_rotate', settingAction: onOff, label: 'Auto-Rotate' };
  } else if (/\b(display\s*settings?|dark\s*mode|screen\s*timeout)\b/.test(lower) || /डिस्प्ले\s*सेटिंग|डार्क\s*मोड/.test(command)) {
    matchedSetting = { settingType: 'display', settingAction: 'open', label: 'Display Settings' };
  } else if (/\b(sound\s*settings?|ringtone\s*settings?|dnd\s*settings?)\b/.test(lower) || /साउंड\s*सेटिंग/.test(command)) {
    matchedSetting = { settingType: 'sound', settingAction: 'open', label: 'Sound Settings' };
  } else if (/\b(storage\s*settings?|phone\s*storage)\b/.test(lower) || /स्टोरेज\s*सेटिंग/.test(command)) {
    matchedSetting = { settingType: 'storage', settingAction: 'open', label: 'Storage Settings' };
  } else if (/\b(app\s*settings?|manage\s*apps|application\s*settings?)\b/.test(lower)) {
    matchedSetting = { settingType: 'apps_settings', settingAction: 'open', label: 'App Settings' };
  } else if (/\b(security\s*settings?|fingerprint\s*settings?|privacy\s*settings?|lock\s*settings?)\b/.test(lower)) {
    matchedSetting = { settingType: 'security', settingAction: 'open', label: 'Security Settings' };
  } else if (/\b(date\s*(?:and|&)?\s*time\s*settings?)\b/.test(lower)) {
    matchedSetting = { settingType: 'date_time', settingAction: 'open', label: 'Date & Time Settings' };
  } else if (/\b(accessibility\s*settings?)\b/.test(lower)) {
    matchedSetting = { settingType: 'accessibility', settingAction: 'open', label: 'Accessibility Settings' };
  } else if (/\b(vpn\s*settings?|nfc\s*settings?)\b/.test(lower)) {
    matchedSetting = { settingType: lower.includes('nfc') ? 'nfc' : 'vpn', settingAction: 'open', label: lower.includes('nfc') ? 'NFC Settings' : 'VPN Settings' };
  } else if (/\b(?:open|show|connect)\s+(?:all\s+|phone\s+|device\s+)?settings?\b/.test(lower) || /फोन\s*सेटिंग्स?\s*खोलो|पूरे\s*सेटिंग/.test(command)) {
    matchedSetting = { settingType: 'settings', settingAction: 'open', label: 'Phone Settings' };
  }

  const isAppLaunchCommand =
    /\b(open|launch|kholo|start|chalu)\b|खोलो|चलाओ|चालू/i.test(lower) ||
    /\bplay\s+(free\s*f\s*ire|freefire|bgmi|pubg)\b/i.test(lower);

  const hasOtherActionVerb =
    /\b(open|launch|kholo|start|chalu|search|find|play|call|dial|send|message|msg|whatsapp|youtube|instagram|spotify)\b|खोलो|चलाओ|सर्च|कॉल|मैसेज|भेजो/i.test(lower);
  const isStandbyRequest =
    !hasOtherActionVerb &&
    (/\b(standby|stand\s*by|go\s+to\s+background|background\s+mode|background\s+mein|minimize\s+(?:jarvis|app))\b/i.test(lower) ||
      /(स्टैंडबाय|बैकग्राउंड\s*में\s*(?:जाओ|रखो|करो))/.test(command));
  const hasPhoneNumber = /\d{4,}/.test(lower);
  const instaCmd = extractInstagramMessageCommandServer(command);
  const musicCmd = extractMusicCommandServer(command);
  const appSearch = extractAppSearchServer(command);
  const isBatteryOrDiagnostic =
    /\b(battery|charging|diagnostic|diagnostics|cpu)\b/.test(lower) ||
    (/\bstatus\b/.test(lower) && !lower.includes('whatsapp'));

  const isCallCue =
    /\b(call|dial|ring)\b/.test(lower) ||
    /(call\s*karo|call\s*lagao|phone\s*karo|phone\s*lagao|kalo)/.test(lower) ||
    /(कॉल\s*करो|कॉल\s*लगाओ|फोन\s*करो|फोन\s*लगाओ|डायल\s*करो|रिंग\s*करो|कॉल|फोन\s*लगा)/.test(command) ||
    (/\bphone\b/.test(lower) && Boolean(matched));

  const hasExplicitMsgVerb =
    /\b(message|msg|text|dm|reply|bhej|bhejo|sandesh|send|likho|likh\s*do|bol\s*do)\b/.test(lower) ||
    /मैसेज|संदेश|भेजो|भेज\s*दो|लिखो|बोल\s*दो|रिप्लाई/.test(command);
  const mentionsWhatsApp =
    /\b(?:whatsapp|whatsap|watsapp|whtsapp|whats\s*app)\b/i.test(lower) ||
    /व्हाट्सएप|वॉट्सएप|वाट्सएप/.test(command);
  const isPureOpenWhatsApp =
    mentionsWhatsApp &&
    isAppLaunchCommand &&
    !hasExplicitMsgVerb &&
    !matched &&
    !hasPhoneNumber &&
    !/\b(?:to|ko|pe|par)\b|को|पे|पर/.test(lower + command);
  const isWhatsAppCue =
    !isPureOpenWhatsApp &&
    (hasExplicitMsgVerb || (mentionsWhatsApp && (Boolean(matched) || hasPhoneNumber || Boolean(targetContact) || Boolean(msg))));

  const wantsLockPhone = isLockPhoneCommandServer(command);
  const lockPinToSave = extractLockPinSetupServer(command);
  const wantsPhoneUnlock = isUnlockPhoneCommandServer(command);
  const hasMessagingOrAppCue = /\b(whatsapp|instagram|insta|spotify|youtube|message|msg|send|call|dial|open|search|bhejo|kholo)\b/i.test(command);
  const nameSetupMatch = !hasMessagingOrAppCue
    ? command.match(/^(?:(?:hey|hi|ok|please|remember(?:\s+that)?)[,\s]+)*(?:(?:jarvis|जार्विस)[,\s]+)?(?:my\s+name\s+is|i\s+am|call\s+me|mera\s+naam)\s+([a-zA-Z\u0900-\u097F][a-zA-Z\u0900-\u097F\s'.-]{1,35}?)(?:\s+hai)?[.!?]*$/i) ||
      command.match(/^(?:मेरा\s*नाम)\s+([^\s।!?]+(?:\s+[^\s।!?]+)?)\s*(?:है|रखो|याद\s*रखो)?[।.!?]*$/)
    : null;
  const extractedUserNameRaw = nameSetupMatch && nameSetupMatch[1]
    ? nameSetupMatch[1].replace(/\b(?:hai|sir|jarvis|please|now|is)\b/gi, ' ').replace(/\s+/g, ' ').trim()
    : '';
  const userNameToSave =
    extractedUserNameRaw.length >= 2 &&
    !/^(?:hungry|tired|bored|sad|happy|fine|good|ok|okay|ready|busy|here|asking|telling|coming|going|leaving|late|home|outside|inside|waiting|batman|iron man|human|boy|girl|kya|what|who)$/i.test(
      extractedUserNameRaw
    )
      ? extractedUserNameRaw
          .split(' ')
          .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
      : '';
  const wantsOverlayPermission =
    /\b(?:display\s+over\s+other\s+apps|appear\s+on\s+top|draw\s+over\s+apps|overlay\s+permission|floating\s+overlay\s+permission|floating\s+logo\s+permission)\b/i.test(
      lower
    ) || /डिस्प्ले\s*ओवर\s*अदर\s*ऐप्स|ओवरले\s*परमिशन/.test(command);
  const wantsAccessibilityAutoSend =
    /\b(?:enable|open|turn\s+on|allow|grant)\s+(?:whatsapp\s+)?(?:auto[\s-]?send|accessibility(?:\s+service)?)\b/i.test(lower) ||
    /\b(?:whatsapp\s+auto[\s-]?send\s+permission|accessibility\s+permission)\b/i.test(lower) ||
    /ऑटो\s*सेंड\s*(?:चालू|ऑन|परमिशन)|एक्सेसिबिलिटी\s*परमिशन/.test(command);

  let mediaAction: 'play' | 'pause' | 'next' | 'previous' | undefined;
  let pinCode: string | undefined;
  let userNamePayload: string | undefined;
  let callAction: 'answer' | 'end' | undefined;
  let callReason: string | undefined;
  let busyEnabled: boolean | undefined;
  let uiAction: string | undefined;
  let uiTarget: string | undefined;
  let uiText: string | undefined;
  let profileField: 'familyName' | 'familyMembers' | 'preferences' | 'notes' | undefined;
  let profileValue: string | undefined;
  let downloadUrl: string | undefined;
  let autoTapDownload: boolean | undefined;

  const isQuestionForProfile = /\b(?:kya|what|who|tell|batao|bataiye|show|dikhao)\b|\?/i.test(lower);
  let profileMem: { field: 'familyName' | 'familyMembers' | 'preferences' | 'notes'; value: string } | null = null;
  if (!isQuestionForProfile) {
    const famMatch =
      command.match(/(?:mere\s+(?:khandaan|pariva?r)|my\s+(?:family|khandaan|surname|clan|lineage))\s*(?:ka\s+naam|name)?\s*(?:is|hai|:|=)?\s*([^\n।!?]{2,60})/i) ||
      command.match(/(?:मेरे\s*(?:खानदान|परिवार)\s*(?:का\s*नाम)?)\s*([^\s।!?]+(?:\s+[^\s।!?]+){0,3})\s*(?:है|रखो|याद\s*रखो)?[।.!?]*$/);
    if (famMatch && famMatch[1]) {
      const val = famMatch[1].replace(/\b(?:hai|is|remember|save|yaad\s*rakhna|yaad\s*rakho)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      if (val.length >= 2) profileMem = { field: 'familyName', value: val };
    } else {
      const memberMatch =
        command.match(
          /(?:remember(?:\s+that)?\s+|save\s+|yaad\s+rakh(?:na|o)\s+(?:ki\s+)?)?(?:my|mere|meri)\s+(father|dad|papa|mother|mom|mummy|brother|bhai|sister|behen|didi|uncle|chacha|mama|aunt|wife|husband|son|daughter|beta|beti|grandpa|dada|nana|grandma|dadi|nani)\s*(?:ka\s+naam|ki\s+naam|name)?\s*(?:is|hai|:)\s*([^\n।!?]{2,60})/i
        ) ||
        command.match(/(?:मेरा|मेरी|मेरे)\s*(भाई|बहन|दीदी|पापा|डैड|मम्मी|माँ|चाचा|मामा|दादा|नाना|पत्नी|बेटा|बेटी)\s*(?:का\s*नाम)?\s+([^\s।!?]+(?:\s+[^\s।!?]+){0,2})\s*(?:है|रखो)/);
      if (memberMatch && memberMatch[1] && memberMatch[2]) {
        const relName = memberMatch[2].replace(/\b(?:hai|is)\b/gi, ' ').replace(/\s+/g, ' ').trim();
        if (relName.length >= 2) profileMem = { field: 'familyMembers', value: `${memberMatch[1].trim()}: ${relName}` };
      }
    }
  }

  const wantsShowOwnerPhotos =
    /\b(?:show|open|view|display|dikhao|dikha\s*do)\s+(?:my|owner|saved)\s+(?:photo|photos|image|images|pic|pics|picture|pictures|gallery|vault)\b/i.test(lower) ||
    /(?:मेरी|मेरा|ओनर)\s*(?:फोटो|तस्वीर|इमेज|पिक|पिक्चर)\s*(?:दिखाओ|दिखा\s*दो|खोलो)/.test(command);

  const unsafeGuard = getUnsafeSecurityOrPiracyRefusal(command, isHindiMode);
  let webDownload: { searchQuery: string; downloadUrl?: string; autoTapDownload: boolean } | null = null;
  if (
    !unsafeGuard &&
    !(/\b(?:button|switch|screen\s*pe)\b/i.test(lower) && /\b(?:dabao|click|tap|press)\b/i.test(lower)) &&
    !/^(?:download|install|डाउनलोड|इंस्टॉल)\s*(?:dabao|tap|click|press|दबाओ|क्लिक)/i.test(lower)
  ) {
    const wantsDl =
      (/\b(?:download|install|subscription|apk|link)\b/i.test(lower) || /डाउनलोड|इंस्टॉल|सब्सक्रिप्शन|लिंक/.test(command)) &&
      (/\b(?:chahiye|need|want|get|give|find|search|open|karo|kar\s*do|kar\s*lena|de\s*do|do|la\s*do|play\s*store|movie\s*box|moviebox|app|game|from)\b/i.test(lower) ||
        /चाहिए|दो|दिलाओ|करो|कर\s*लेना|खोजो|लाओ|प्ले\s*स्टोर/.test(command));
    const wantsMovieBox = /\bmovie\s*box\b/i.test(lower) || /मूवी\s*बॉक्स/.test(command);
    if (wantsDl || wantsMovieBox) {
      const urlMatch = command.match(/https?:\/\/[^\s]+/i);
      const q = command
        .replace(/^(?:hey|hay|he|ok|okay|hi|hello|please|are|arey|yaar|mujhe|mere\s*ko|i\s+want|i\s+need|give\s+me|find\s+me|search\s+for|get\s+me)[,\s]+/gi, '')
        .replace(/^(?:jarvis|जार्विस)[,\s:-]*/i, '')
        .replace(/\b(?:chupchap|quietly|silently|from\s+play\s*store|play\s*store\s+se|play\s*store|kahin\s+se\s+bhi|kahan\s+se\s+bhi|kuch\s+se\s+bhi|anywhere|from\s+anywhere|please|link\s+de\s*do|link\s+do|ka\s+subscription|subscription|ka\s+link|chahiye|download\s+kar\s*lena|download\s+karo|download\s+kar\s*do|install\s+kar\s*lena|install\s+karo|install\s+kar\s*do|tap\s+download|click\s+download|download|install)\b/gi, ' ')
        .replace(/चुपचाप|प्ले\s*स्टोर\s*से|कहीं\s*से\s*भी|मुझे|मेरे\s*को|का\s*सब्सक्रिप्शन|सब्सक्रिप्शन|का\s*लिंक|लिंक|चाहिए|डाउनलोड\s*कर\s*लेना|डाउनलोड\s*करो|डाउनलोड|इंस्टॉल\s*करो|इंस्टॉल|दो|दिलाओ|करो/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (q.length >= 2) {
        webDownload = { searchQuery: q, downloadUrl: urlMatch ? urlMatch[0] : undefined, autoTapDownload: true };
      }
    }
  }

  let reminderServer: { reminderText: string; reminderTriggerAtMs: number; reminderTimeLabel: string; reminderDaily: boolean } | null = null;
  if (
    /\b(?:remind\s+me|set\s+(?:a\s+)?reminder|create\s+(?:a\s+)?reminder|reminder\s+set|yaad\s+dila(?:na|o|de|dena|do|iye)?|routine\s+set|daily\s+routine)\b/i.test(lower) ||
    /याद\s*दिला|रिमाइंडर|डेली\s*रूटीन|रूटीन\s*सेट/.test(command)
  ) {
    const isDaily =
      /\b(?:daily|every\s*day|everyday|roz|rozana|har\s*roz|har\s*din)\b/i.test(lower) ||
      /रोज़|रोज|प्रतिदिन|हर\s*दिन/.test(command);
    const now = new Date();
    let triggerAtMs = 0;
    let timeLabel = '';
    const relMatch =
      lower.match(/\b(?:in|after)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)\b/i) ||
      lower.match(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|ghante|ghanta|minutes?|mins?|min|minute|seconds?|secs?|sec)\s*(?:baad|ke\s+baad|mein|me|later)\b/i) ||
      command.match(/(\d+(?:\.\d+)?)\s*(घंटे|घंटा|मिनट|सेकंड)\s*(?:बाद|के\s*बाद|में)/);

    if (relMatch) {
      const num = parseFloat(relMatch[1]);
      const unit = relMatch[2].toLowerCase();
      let deltaMs = num * 60000;
      if (/hour|hr|ghant|घंट/.test(unit)) deltaMs = num * 3600000;
      else if (/sec|सेकंड/.test(unit)) deltaMs = num * 1000;
      triggerAtMs = Date.now() + Math.max(5000, Math.round(deltaMs));
      timeLabel = new Date(triggerAtMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    } else {
      const clockMatch =
        lower.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?\b/i) ||
        lower.match(/\b(\d{1,2})\s*(?:o['’]?\s*clock|baje|बजे|am|pm|a\.m\.|p\.m\.)\b/i) ||
        lower.match(/\b(?:at|ko|par|pe)\s+(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\b/i);
      let hour = now.getHours();
      let minute = 0;
      let meridiem = '';
      if (clockMatch) {
        hour = Math.min(23, Math.max(0, parseInt(clockMatch[1], 10)));
        if (clockMatch[2] && /^\d{2}$/.test(clockMatch[2])) {
          minute = Math.min(59, Math.max(0, parseInt(clockMatch[2], 10)));
          meridiem = (clockMatch[3] || '').toLowerCase();
        } else if (/\b(?:am|a\.m\.)\b/i.test(clockMatch[0])) meridiem = 'am';
        else if (/\b(?:pm|p\.m\.)\b/i.test(clockMatch[0])) meridiem = 'pm';
      }
      if (!meridiem) {
        if (/\b(?:pm|p\.m\.|shaam|sham|evening|night|raat|dopahar|afternoon)\b/i.test(lower) || /शाम|रात|दोपहर/.test(command)) meridiem = 'pm';
        else if (/\b(?:am|a\.m\.|subah|morning|savere)\b/i.test(lower) || /सुबह|सवेरे/.test(command)) meridiem = 'am';
      }
      if (clockMatch) {
        if (meridiem.startsWith('p') && hour >= 1 && hour < 12) hour += 12;
        else if (meridiem.startsWith('a') && hour === 12) hour = 0;
        const target = new Date(now);
        target.setHours(hour, minute, 0, 0);
        if (/\b(?:tomorrow|kal)\b/i.test(lower) || /कल/.test(command)) {
          target.setDate(target.getDate() + 1);
        } else if (target.getTime() <= Date.now() + 5000) {
          if (!meridiem && hour >= 1 && hour < 12) {
            const pmTry = new Date(target);
            pmTry.setHours(hour + 12, minute, 0, 0);
            if (pmTry.getTime() > Date.now() + 5000) target.setHours(hour + 12, minute, 0, 0);
            else target.setDate(target.getDate() + 1);
          } else {
            target.setDate(target.getDate() + 1);
          }
        }
        triggerAtMs = target.getTime();
        timeLabel = target.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      } else {
        triggerAtMs = Date.now() + 15 * 60000;
        timeLabel = new Date(triggerAtMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      }
    }

    let taskText = command
      .replace(/^(?:hey|hi|ok|okay|please|jarvis|हे|ओके|जार्विस)[,\s]+/gi, '')
      .replace(/\b(?:remind\s+me|set\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|create\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|daily\s+routine|routine|daily|every\s*day|everyday|roz|rozana|har\s*roz|har\s*din)\b/gi, ' ')
      .replace(/\b(?:shaam|sham|subah|savere|raat|dopahar|morning|evening|night|afternoon|tomorrow|kal|aaj|today)\s*(?:ko|mein|me|par|pe)?\b/gi, ' ')
      .replace(/\b(?:in|after)?\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?|hr|ghante|ghanta|minutes?|mins?|min|minute|seconds?|secs?|sec)\s*(?:baad|ke\s+baad|mein|me|later)?\b/gi, ' ')
      .replace(/\b(?:at|for|ko|par|pe)?\s*\d{1,2}(?:\s*[:.]\s*\d{2})?\s*(?:o['’]?\s*clock|baje|am|pm|a\.m\.|p\.m\.)?\b/gi, ' ')
      .replace(/\b(?:ki|ke|ka|to|that|yaad\s+dila(?:na|o|de|dena|do|iye)?|mujhe|mere\s*ko)\b/gi, ' ')
      .replace(/शाम|सुबह|रात|दोपहर|कल|आज|रोज़|रोज|को|की|के|का|बजे|बाद|के\s*बाद|में|मुझे|मेरे\s*को|याद\s*दिला(?:ना|ओ|देना|दो|ना)?|रिमाइंडर|सेट\s*कर(?:ना|ो|दो)?/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!taskText || taskText.length < 2) taskText = 'Scheduled Reminder';
    else taskText = taskText.charAt(0).toUpperCase() + taskText.slice(1);

    reminderServer = {
      reminderText: taskText,
      reminderTriggerAtMs: triggerAtMs,
      reminderTimeLabel: timeLabel,
      reminderDaily: isDaily,
    };
  }

  let alarmTimerServer: { timerSeconds?: number; alarmHour?: number; alarmMinute?: number; alarmLabel: string } | null = null;
  if (!reminderServer && (/\btimer\b/i.test(lower) || /टाइमर/.test(command))) {
    let totalSeconds = 0;
    const hrM = lower.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ghante|ghanta|घंटे|घंटा)\b/);
    const minM = lower.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|minute|मिनट)\b/);
    const secM = lower.match(/(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|sec|सेकंड)\b/);
    if (hrM) totalSeconds += Math.round(parseFloat(hrM[1]) * 3600);
    if (minM) totalSeconds += Math.round(parseFloat(minM[1]) * 60);
    if (secM) totalSeconds += Math.round(parseFloat(secM[1]));
    if (totalSeconds <= 0) {
      const bareNum = lower.match(/\b(\d+)\b/);
      if (bareNum) totalSeconds = parseInt(bareNum[1], 10) * 60;
    }
    if (totalSeconds <= 0) totalSeconds = 120;
    alarmTimerServer = { timerSeconds: totalSeconds, alarmLabel: 'Jarvis Timer' };
  } else if (!reminderServer && (/\balarm\b/i.test(lower) || /अलार्म/.test(command))) {
    const timeM =
      lower.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?\b/i) ||
      lower.match(/\b(\d{1,2})\s*(?:o['’]?\s*clock|baje|बजे|am|pm|a\.m\.|p\.m\.)\b/i) ||
      lower.match(/(?:for|of|at|ko|par|pe)\s+(\d{1,2})\b/i);
    let hour = 7;
    let minute = 0;
    let meridiem = '';
    if (timeM) {
      hour = Math.min(23, Math.max(0, parseInt(timeM[1], 10)));
      if (timeM[2] && /^\d{2}$/.test(timeM[2])) {
        minute = Math.min(59, Math.max(0, parseInt(timeM[2], 10)));
        meridiem = (timeM[3] || '').toLowerCase();
      } else if (/\b(?:am|a\.m\.)\b/i.test(timeM[0])) meridiem = 'am';
      else if (/\b(?:pm|p\.m\.)\b/i.test(timeM[0])) meridiem = 'pm';
    }
    if (!meridiem) {
      if (/\b(?:pm|p\.m\.|shaam|sham|evening|night|raat|dopahar|afternoon)\b/i.test(lower) || /शाम|रात|दोपहर/.test(command)) meridiem = 'pm';
      else if (/\b(?:am|a\.m\.|subah|morning|savere)\b/i.test(lower) || /सुबह|सवेरे/.test(command)) meridiem = 'am';
    }
    if (meridiem.startsWith('p') && hour >= 1 && hour < 12) hour += 12;
    else if (meridiem.startsWith('a') && hour === 12) hour = 0;
    alarmTimerServer = { alarmHour: hour, alarmMinute: minute, alarmLabel: 'Jarvis Alarm' };
  }

  let cameraCaptureServer: { useFrontCamera: boolean } | null = null;
  if (!(/\b(?:owner|my|saved)\s+(?:photo|photos|image|images|vault)\b/i.test(lower) && /\b(?:show|open|view|dikhao)\b/i.test(lower))) {
    const wantsSelfie = /\b(?:selfie|front\s*camera|selphi)\b/i.test(lower) || /सेल्फी|फ्रंट\s*कैमरा/.test(command);
    const wantsPhotoCapture =
      (/\b(?:take|click|capture|shoot|snap|khicho|le\s*lo|lo)\b/i.test(lower) || /खींचो|ले\s*लो|क्लिक/.test(command)) &&
      (/\b(?:photo|picture|pic|camera|snapshot)\b/i.test(lower) || /फोटो|तस्वीर|कैमरा/.test(command));
    if (wantsSelfie || wantsPhotoCapture) {
      cameraCaptureServer = { useFrontCamera: wantsSelfie };
    }
  }

  let screenAssistServer: { screenAction: 'translate' | 'price' | 'search' | 'read' | 'summarize'; searchQuery: string } | null = null;
  {
    const mentionsScreen =
      /\b(?:on\s+(?:the\s+|my\s+)?screen|this\s+page|is\s+page|ye\s+page|yeh\s+page|screen\s+(?:ke\s+upar|pe|par|mein|me|translate|translation|read|check)|yeh\s+kya\s+cheez|ye\s+kya\s+cheez|kitne\s+(?:ki|ka)\s+(?:cheez|hai|price)|what\s+is\s+this\s+on\s+screen|translate\s+this|translation|search\s+this)\b/i.test(lower) ||
      /(?:स्क्रीन\s*(?:के\s*ऊपर|पर|पे|में)|इस\s*पेज|यह\s*पेज|ये\s*पेज|ये\s*क्या\s*चीज़|यह\s*क्या\s*चीज़|कितने\s*(?:की|का)|ट्रांसलेट|ट्रांसलेशन|अनुवाद)/.test(command);
    const wantsTranslate =
      (/\btranslat(?:e|ion)\b/i.test(lower) || /ट्रांसलेट|ट्रांसलेशन|अनुवाद/.test(command)) &&
      !/\b(?:speak|talk|turn|switch)\s+(?:to|in)\s+(?:hindi|english)\b/i.test(lower);
    const wantsPrice =
      /\b(?:kitne\s+(?:ki|ka)|price|cost|mrp|rate|kya\s+daam)\b/i.test(lower) || /कितने\s*(?:की|का)|कीमत|दाम/.test(command);
    if (mentionsScreen || wantsTranslate || wantsPrice) {
      const screenAction: 'translate' | 'price' | 'search' | 'read' | 'summarize' = wantsTranslate
        ? 'translate'
        : wantsPrice
        ? 'price'
        : /\b(?:search|find|dhundo|kya\s+cheez)\b/i.test(lower)
        ? 'search'
        : /\b(?:summarize|summary)\b/i.test(lower)
        ? 'summarize'
        : 'read';
      screenAssistServer = { screenAction, searchQuery: command.trim() };
    }
  }

  let uiCtrl: { uiAction: string; uiTarget?: string; uiText?: string } | null = null;
  if (/\b(?:go\s+back|navigate\s+back|press\s+back|back\s+jao|peeche\s+jao|piche\s+jao)\b/i.test(lower) || /पीछे\s*जाओ|बैक\s*जाओ/.test(command)) {
    uiCtrl = { uiAction: 'back', uiTarget: 'Back' };
  } else if (/\b(?:go\s+home|go\s+to\s+home\s*screen|home\s+screen\s+jao)\b/i.test(lower) || /होम\s*स्क्रीन/.test(command)) {
    uiCtrl = { uiAction: 'home', uiTarget: 'Home' };
  } else if (/\b(?:recent\s+apps|open\s+recents|show\s+recents)\b/i.test(lower) || /रीसेंट\s*ऐप्स/.test(command)) {
    uiCtrl = { uiAction: 'recents', uiTarget: 'Recents' };
  } else if (/\b(?:open\s+notifications?|show\s+notifications?|notification\s+panel)\b/i.test(lower) || /नोटिफिकेशन/.test(command)) {
    uiCtrl = { uiAction: 'notifications', uiTarget: 'Notifications' };
  } else if (/\b(?:take\s+(?:a\s+)?screenshot|screenshot\s+(?:lo|karo))\b/i.test(lower) || /स्क्रीनशॉट/.test(command)) {
    uiCtrl = { uiAction: 'screenshot', uiTarget: 'Screenshot' };
  } else if (/\b(?:scroll\s+down|swipe\s+down|neeche\s+scroll|niche\s+scroll|scroll\s+neeche|scroll\s+niche)\b/i.test(lower) || /नीचे\s*स्क्रॉल/.test(command)) {
    uiCtrl = { uiAction: 'scroll_down', uiTarget: 'Scroll Down' };
  } else if (/\b(?:scroll\s+up|swipe\s+up|upar\s+scroll|scroll\s+upar)\b/i.test(lower) || /ऊपर\s*स्क्रॉल/.test(command)) {
    uiCtrl = { uiAction: 'scroll_up', uiTarget: 'Scroll Up' };
  } else {
    const clickM =
      command.match(/^(?:(?:hey|ok|please|jarvis)[,\s]+)*(?:click|tap|press|hit|select)\s+(?:on\s+)?(?:the\s+)?(.+?)(?:\s+button|\s+link|\s+option)?$/i) ||
      command.match(/^(.+?)\s+(?:button\s+)?(?:dabao|daba\s*do|tap\s*karo|click\s*karo|press\s*karo)$/i) ||
      command.match(/^(.+?)\s+(?:बटन\s+)?(?:दबाओ|दबा\s*दो|क्लिक\s*करो|टैप\s*करो)$/);
    if (clickM && clickM[1]) {
      const rawT = clickM[1].replace(/^(?:hey|ok|please|jarvis|हे|जार्विस)[,\s]+/gi, '').replace(/\b(?:the|button|switch|option)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      if (rawT.length >= 2 && !/\b(?:camera|call|whatsapp|instagram|youtube|spotify|google|chrome|settings?)\b/i.test(rawT)) {
        uiCtrl = { uiAction: 'click', uiTarget: rawT };
      }
    }
  }

  const isBusyDisableCue =
    /\b(?:disable|turn\s+off|off|stop|band)\s+(?:the\s+)?(?:busy|bath|auto\s*answer|auto\s*call)\s*(?:mode)?\b/i.test(lower) ||
    /\b(?:i\s+am\s+back|main\s+aa\s+gaya|naha\s+liya|ab\s+free)\b/i.test(lower) ||
    /बिजी\s*मोड\s*बंद|मैं\s*नहा\s*लिया/.test(command);
  const isBusyEnableCue =
    (/\b(?:naha|nahane|bath|shower|meeting|driving|busy)\b/i.test(lower) && /\b(?:call|aaye|aayega|answer|utha|mode|on|enable|chalu|bol)\b/i.test(lower)) ||
    /\b(?:enable|turn\s+on|activate)\s+(?:the\s+)?(?:busy|bath|auto\s*answer)\s*(?:mode)?\b/i.test(lower) ||
    /नहा\s*रहा|नहाने\s*जा/.test(command);
  const isCallAnswerCue =
    /\b(?:pick\s*up|answer|receive|accept|utha(?:o|lo|le)|uthaiye)\b/i.test(lower) &&
    (/\b(?:call|phone)\b/i.test(lower) || /कॉल|फोन/.test(command));
  const isCallEndCue =
    /\b(?:end|cut|hang\s*up|disconnect|decline|reject|kaat(?:o|\s*do)?)\b/i.test(lower) &&
    (/\b(?:call|phone)\b/i.test(lower) || /कॉल|फोन/.test(command));

  const cleanForStop = command.toLowerCase().replace(/[.,!?।]+/g, ' ').replace(/\s+/g, ' ').trim();
  const isStopSpeaking =
    cleanForStop.split(' ').filter(Boolean).length <= 5 &&
    (/^(?:(?:hey|hay|he|ok|okay|yes|hi|haan|ha|listen)[,\s]+)?(?:jarvis[,\s]+)?(?:stop(?:\s+please|\s+it|\s+now|\s+speaking|\s+talking)?|please\s+stop|shut\s*up|be\s+quiet|quiet|cancel|enough|stop\s+jarvis)$/i.test(cleanForStop) ||
      /^(?:(?:hey|hay|he|ok|okay|yes|hi|haan|ha|listen|हे|ओके|यस|हाँ|हां|सुनो)[,\s]+)?(?:जार्विस[,\s]+|jarvis[,\s]+)?(?:ruko|ruk\s*jao|bas|bas\s*karo|chup|band\s*karo|stop\s*karo)$/i.test(cleanForStop) ||
      /^(?:(?:हे|ओके|यस|हाँ|हां|सुनो)[,\s]+)?(?:जार्विस[,\s]+)?(?:स्टॉप|रुको|रुक\s*जाओ|बस|बस\s*करो|चुप|चुप\s*हो\s*जाओ|बंद\s*करो)(?:\s+प्लीज)?$/.test(command.trim()));

  const wantsReadNotifications =
    !/\b(?:open|pull\s*down|swipe\s*down)\s+notification\s*(?:panel|bar|shade)\b|नोटिफिकेशन\s*पैनल/i.test(command) &&
    (/\b(?:read|check|any|unread|new|missed|tell\s+me)\s+(?:my\s+|recent\s+|all\s+|important\s+)?(?:notifications?|alerts?|messages?)\b/i.test(lower) ||
      /\b(?:koi\s+(?:naya\s+|important\s+)?(?:message|msg|notification)|notification\s+(?:padho|batao|sunao|check))\b/i.test(lower) ||
      /(?:नोटिफिकेशन|मैसेज)\s*(?:पढ़ो|बताओ|सुनाओ|चेक\s*करो)/.test(command));

  const wantsProactiveBriefing =
    /\b(?:brief\s+me|morning\s+briefing|daily\s+briefing|status\s+report|proactive\s+(?:brief|briefing|report)|sitrep|give\s+me\s+a\s+brief)\b/i.test(lower) ||
    /\b(?:kya\s+chal\s+raha|aaj\s+ka\s+haal|poora\s+status|pura\s+status)\b/i.test(lower) ||
    /(?:ब्रीफिंग|स्टेटस\s*रिपोर्ट|आज\s*का\s*हाल)/.test(command);

  // 0. Safety boundary check first, then Stop speaking, Lock unlock, Lock PIN setup, Permissions, Call controls, Name setup, Standby, or Device Settings
  if (unsafeGuard) {
    intent = 'GENERAL_CONVERSATION';
  } else if (isStopSpeaking) {
    intent = 'STOP_SPEAKING';
  } else if (isBusyDisableCue) {
    intent = 'BUSY_CALL_MODE';
    busyEnabled = false;
  } else if (isBusyEnableCue && !isCallAnswerCue && !isCallEndCue) {
    intent = 'BUSY_CALL_MODE';
    busyEnabled = true;
    callReason = /\b(?:naha|bath|shower)\b|नहा/i.test(command)
      ? 'Hello, boss is busy right now. Boss is taking a bath.'
      : /\bmeeting\b/i.test(lower)
      ? 'Hello, boss is busy right now. Boss is in a meeting.'
      : /\bdriv/i.test(lower)
      ? 'Hello, boss is busy right now. Boss is driving.'
      : 'Hello, boss is busy right now. Boss is outside the home.';
  } else if (isCallEndCue) {
    intent = 'CALL_CONTROL';
    callAction = 'end';
  } else if (isCallAnswerCue) {
    intent = 'CALL_CONTROL';
    callAction = 'answer';
    const speakMatch = command.match(/(?:tell\s+(?:them|him|her)|say(?:\s+that)?|bol\s*(?:do|dena|de)(?:\s+ki)?|bata\s*(?:do|dena)(?:\s+ki)?|कह\s*दो|बता\s*दो|बोल\s*दो)\s+(.+)$/i);
    if (speakMatch && speakMatch[1]) {
      callReason = speakMatch[1].trim();
    } else if (/\b(?:naha|bath)\b|नहा/i.test(command)) {
      callReason = 'Hello, boss is busy right now. Boss is taking a bath.';
    } else if (/\bbusy\b|व्यस्त/i.test(command)) {
      callReason = 'Hello, boss is busy right now. Boss is outside the home.';
    }
  } else if (wantsReadNotifications) {
    intent = 'READ_NOTIFICATIONS';
  } else if (wantsProactiveBriefing) {
    intent = 'PROACTIVE_BRIEFING';
  } else if (reminderServer) {
    intent = 'CREATE_REMINDER';
  } else if (alarmTimerServer) {
    intent = 'SET_ALARM_TIMER';
  } else if (cameraCaptureServer) {
    intent = 'CAMERA_CAPTURE';
    appId = 'camera';
    appLabel = 'Camera';
  } else if (screenAssistServer) {
    intent = 'SCREEN_ASSIST';
    searchQuery = screenAssistServer.searchQuery;
  } else if (wantsLockPhone) {
    intent = 'LOCK_PHONE';
  } else if (lockPinToSave) {
    intent = 'SET_LOCK_PIN';
    pinCode = lockPinToSave;
  } else if (wantsPhoneUnlock) {
    intent = 'UNLOCK_PHONE';
  } else if (wantsOverlayPermission) {
    intent = 'OPEN_OVERLAY_PERMISSION';
  } else if (wantsAccessibilityAutoSend) {
    intent = 'OPEN_ACCESSIBILITY_PERMISSION';
  } else if (userNameToSave) {
    intent = 'SET_USER_NAME';
    userNamePayload = userNameToSave;
  } else if (profileMem) {
    intent = 'SAVE_PROFILE_DATA';
    profileField = profileMem.field;
    profileValue = profileMem.value;
  } else if (wantsShowOwnerPhotos) {
    intent = 'SHOW_OWNER_PHOTOS';
  } else if (webDownload) {
    intent = 'WEB_LINK_DOWNLOAD';
    searchQuery = webDownload.searchQuery;
    downloadUrl = webDownload.downloadUrl;
    autoTapDownload = webDownload.autoTapDownload;
    appLabel = webDownload.searchQuery;
  } else if (isStandbyRequest) {
    intent = 'STANDBY_BACKGROUND';
  } else if (matchedSetting) {
    intent = 'DEVICE_SETTING';
    settingType = matchedSetting.settingType;
    settingAction = matchedSetting.settingAction;
    settingLabel = matchedSetting.label;
    ringerMode = matchedSetting.ringerMode;
  } else if (isBatteryOrDiagnostic) {
    intent = 'SYSTEM_DIAGNOSTIC';
  } else if (instaCmd) {
    intent = 'INSTAGRAM_SEND';
    appId = 'instagram';
    appLabel = 'Instagram';
    targetContact = instaCmd.recipient;
    shortContact = instaCmd.recipient;
    msg = instaCmd.message;
  } else if (musicCmd) {
    intent = 'PLAY_MUSIC';
    mediaAction = musicCmd.mediaAction;
    searchQuery = musicCmd.songQuery;
    appId = 'spotify';
    appLabel = musicCmd.songQuery || 'Music Player';
  } else if (appSearch) {
    intent = 'SEARCH_WEB';
    appId = appSearch.appId;
    appLabel = appSearch.appLabel;
    searchQuery = appSearch.searchQuery;
  }
  // 1. Phone Call Intent
  else if (
    isCallCue &&
    (!isAppLaunchCommand || Boolean(matched) || hasPhoneNumber) &&
    !lower.includes('app') &&
    !mentionsWhatsApp &&
    !lower.includes('message') &&
    !/मैसेज|संदेश/.test(command)
  ) {
    intent = 'CALL_CONTACT';
    if (!targetContact) {
      targetContact = 'Mom';
      shortContact = 'Mom';
    }
  }
  // 2. WhatsApp Intent
  else if (isWhatsAppCue) {
    intent = 'WHATSAPP_SEND';
    if (!msg) {
      msg = '';
    }
  } else if (uiCtrl) {
    intent = 'UI_CONTROL';
    uiAction = uiCtrl.uiAction;
    uiTarget = uiCtrl.uiTarget;
    uiText = uiCtrl.uiText;
  }
  // 3. Volume Intent
  else if (
    (lower.includes('volume') ||
      lower.includes('aawaz') ||
      lower.includes('mute') ||
      ((lower.includes('sound') || lower.includes('audio')) &&
        /\b(up|down|high|low|max|full|half|increase|decrease|set|kam|zyada|badhao|\d+)\b/i.test(lower))) &&
    !/\b(editing|edit|tutorial|video|app|kaise)\b/i.test(lower)
  ) {
    intent = 'SYSTEM_VOLUME';
    if (lower.includes('mute')) {
      vol = 0;
    } else if (lower.includes('max') || lower.includes('full')) {
      vol = 100;
    } else if (lower.includes('half')) {
      vol = 50;
    } else {
      const volMatch = command.match(/\d+/);
      vol = volMatch ? Math.min(100, Math.max(0, parseInt(volMatch[0], 10))) : 75;
    }
  }
  // 4. Brightness Intent
  else if (
    (lower.includes('bright') ||
      lower.includes('roshni') ||
      ((lower.includes('screen') || lower.includes('display') || lower.includes('dim')) &&
        /\b(bright|brightness|dim|dark|light|full|max|kam|zyada|badhao|ghatao|\d+%?)\b/i.test(lower))) &&
    !/\bgreen\s*screen\b|\b(editing|edit|tutorial|photo|image|app|kaise|kaunsa)\b/i.test(lower)
  ) {
    intent = 'SYSTEM_BRIGHTNESS';
    if (lower.includes('dim') || lower.includes('night') || lower.includes('kam')) {
      br = 30;
    } else if (lower.includes('max') || lower.includes('full')) {
      br = 100;
    } else {
      const brMatch = command.match(/\d+/);
      br = brMatch ? Math.min(100, Math.max(10, parseInt(brMatch[0], 10))) : 50;
    }
  }
  // 5. Terminal / Command Intent
  else if (
    lower.includes('terminal') ||
    lower.includes('cmd') ||
    lower.includes('bash') ||
    lower.includes('ping') ||
    lower.includes('script')
  ) {
    intent = 'SYSTEM_TERMINAL';
    appId = 'terminal';
    appLabel = 'Terminal';
  }
  // 6. App Launch Intent (ALL Phone / Desktop apps outside Jarvis)
  else if (isAppLaunchCommand) {
    intent = 'LAUNCH_APP';
    let matchedRule: { appId: string; appLabel: string } | null = null;
    for (const rule of APP_ALIAS_RULES) {
      if (rule.patterns.some((re) => re.test(lower))) {
        matchedRule = { appId: rule.appId, appLabel: rule.appLabel };
        break;
      }
    }
    if (matchedRule) {
      appId = matchedRule.appId;
      appLabel = matchedRule.appLabel;
    } else {
      const extracted = command
        .replace(/^(?:hey|hi|ok|please|kindly|jarvis)[,\s]+/gi, '')
        .replace(/^.*?\b(?:open|launch|start|run|play|kholo|chalu\s*karo|chalu)\b\s*/i, '')
        .replace(/\b(?:on\s+my\s+phone|in\s+my\s+phone|on\s+phone|my\s+phone|the\s+app|application|app|please|jarvis|kholo|karo|kar\s*do)\b/gi, '')
        .replace(/[^\w\s.-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (extracted && extracted.length >= 2) {
        appId = extracted.toLowerCase();
        appLabel = extracted
          .split(' ')
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      } else {
        appId = 'google';
        appLabel = 'Google';
      }
    }
  }
  // 7. Diagnostics
  else if (
    lower.includes('status') ||
    lower.includes('diagnostic') ||
    lower.includes('cpu') ||
    lower.includes('battery')
  ) {
    intent = 'SYSTEM_DIAGNOSTIC';
  }

  let spokenText = '';
  let englishText = '';

  if (intent === 'STOP_SPEAKING') {
    englishText = 'Stopped speaking.';
    spokenText = '';
  } else if (intent === 'BUSY_CALL_MODE') {
    englishText = busyEnabled
      ? 'Yes sir, auto call handler enabled. If anyone calls while you are busy, I will answer on speaker and inform them.'
      : 'Yes sir, auto call handler disabled.';
    spokenText = isHindiMode
      ? busyEnabled
        ? 'जी सर, ऑटो कॉल हैंडलर चालू हो गया है। कोई कॉल आने पर मैं स्पीकर पर उठाकर उन्हें आपकी व्यस्तता बता दूँगा।'
        : 'जी सर, ऑटो कॉल हैंडलर बंद कर दिया गया है।'
      : englishText;
  } else if (intent === 'CALL_CONTROL') {
    englishText =
      callAction === 'end'
        ? 'Yes sir, ending the call.'
        : callReason
        ? `Yes sir, answering the call and speaking: "${callReason}".`
        : 'Yes sir, answering the incoming call.';
    spokenText = isHindiMode
      ? callAction === 'end'
        ? 'जी सर, कॉल काट रहा हूँ।'
        : callReason || 'जी सर, कॉल उठा रहा हूँ।'
      : englishText;
  } else if (intent === 'LOCK_PHONE') {
    englishText = 'Yes, Sir. Locking your phone screen now.';
    spokenText = isHindiMode ? 'जी सर, फोन की स्क्रीन लॉक कर रहा हूँ।' : englishText;
  } else if (intent === 'SET_LOCK_PIN') {
    englishText = 'Yes sir, your device lock PIN has been saved securely on this phone for voice unlock.';
    spokenText = isHindiMode
      ? 'जी सर, आपका लॉक पिन इस फोन पर सुरक्षित रूप से सेव हो गया है।'
      : englishText;
  } else if (intent === 'UNLOCK_PHONE') {
    englishText = 'Yes sir, unlocking your phone screen now.';
    spokenText = isHindiMode ? 'जी सर, फोन का लॉक खोल रहा हूँ।' : englishText;
  } else if (intent === 'OPEN_OVERLAY_PERMISSION') {
    englishText = 'Yes sir, opening Display Over Other Apps permission for JARVIS so the floating orb works over every app.';
    spokenText = isHindiMode
      ? 'जी सर, मैं डिस्प्ले ओवर अदर ऐप्स की परमिशन खोल रहा हूँ।'
      : englishText;
  } else if (intent === 'OPEN_ACCESSIBILITY_PERMISSION') {
    englishText = 'Yes sir, opening Accessibility settings so you can enable JARVIS Direct Auto-Send for WhatsApp.';
    spokenText = isHindiMode
      ? 'जी सर, व्हाट्सएप डायरेक्ट ऑटो-सेंड चालू करने के लिए एक्सेसिबिलिटी सेटिंग्स खोल रहा हूँ।'
      : englishText;
  } else if (intent === 'SET_USER_NAME') {
    englishText = `Nice to meet you, ${userNamePayload}! I will remember your name.`;
    spokenText = isHindiMode
      ? `जी सर ${userNamePayload}, मैंने आपका नाम याद रख लिया है।`
      : englishText;
  } else if (intent === 'SAVE_PROFILE_DATA') {
    englishText = `Saved to your Memory Vault: "${profileValue}".`;
    spokenText = isHindiMode ? `जी सर, मैंने यह जानकारी सेव कर ली है: "${profileValue}"।` : englishText;
  } else if (intent === 'SHOW_OWNER_PHOTOS') {
    englishText = 'Opening your Owner Photo Vault.';
    spokenText = isHindiMode ? 'जी सर, आपकी फोटो वॉल्ट खोल रहा हूँ।' : englishText;
  } else if (intent === 'READ_NOTIFICATIONS') {
    englishText = 'Checking your recent important notifications, sir.';
    spokenText = isHindiMode ? 'जी सर, आपके ज़रूरी नोटिफिकेशन चेक कर रहा हूँ।' : englishText;
  } else if (intent === 'PROACTIVE_BRIEFING') {
    englishText = 'Compiling your J.A.R.V.I.S. status briefing, sir.';
    spokenText = isHindiMode ? 'जी सर, आपकी ताज़ा ब्रीफिंग तैयार कर रहा हूँ।' : englishText;
  } else if (intent === 'CREATE_REMINDER' && reminderServer) {
    const dailyTag = reminderServer.reminderDaily ? ' (Daily)' : '';
    englishText = `Reminder scheduled for ${reminderServer.reminderTimeLabel}${dailyTag}: "${reminderServer.reminderText}".`;
    spokenText = isHindiMode
      ? `जी सर, ${reminderServer.reminderTimeLabel}${reminderServer.reminderDaily ? ' (रोज़ाना)' : ''} के लिए रिमाइंडर सेट कर दिया है: "${reminderServer.reminderText}"। समय होते ही मैं खुद बोलकर याद दिला दूँगा!`
      : `Yes, Sir. I have scheduled your${reminderServer.reminderDaily ? ' daily' : ''} reminder for ${reminderServer.reminderTimeLabel}: "${reminderServer.reminderText}".`;
  } else if (intent === 'SET_ALARM_TIMER') {
    if (alarmTimerServer?.timerSeconds) {
      const mins = Math.floor(alarmTimerServer.timerSeconds / 60);
      const secs = alarmTimerServer.timerSeconds % 60;
      const durEn = mins > 0 ? `${mins} minute${mins > 1 ? 's' : ''}${secs > 0 ? ` ${secs} sec` : ''}` : `${secs} seconds`;
      const durHi = mins > 0 ? `${mins} मिनट${secs > 0 ? ` ${secs} सेकंड` : ''}` : `${secs} सेकंड`;
      englishText = `Done yaar, setting a ${durEn} timer right now.`;
      spokenText = isHindiMode ? `हो गया यार, ${durHi} का टाइमर लगा दिया है!` : englishText;
    } else {
      const hr = alarmTimerServer?.alarmHour ?? 7;
      const mn = alarmTimerServer?.alarmMinute ?? 0;
      const h12 = (hr % 12) || 12;
      const ampm = hr >= 12 ? 'PM' : 'AM';
      englishText = `Done! Setting your alarm for ${h12}:${String(mn).padStart(2, '0')} ${ampm}.`;
      spokenText = isHindiMode ? `बिल्कुल यार, ${h12}:${String(mn).padStart(2, '0')} ${ampm} का अलार्म सेट कर दिया है।` : englishText;
    }
  } else if (intent === 'CAMERA_CAPTURE') {
    englishText = cameraCaptureServer?.useFrontCamera
      ? 'Opening front camera and taking a selfie now!'
      : 'Opening camera and snapping a photo right away!';
    spokenText = isHindiMode
      ? cameraCaptureServer?.useFrontCamera
        ? 'हां यार, फ्रंट कैमरा खोलकर सेल्फी ले रहा हूँ—तैयार रहो!'
        : 'हां यार, कैमरा खोलकर फोटो खींच रहा हूँ!'
      : englishText;
  } else if (intent === 'SCREEN_ASSIST') {
    const scrCtx = String(deviceContext?.screenContextText || '').trim();
    if (scrCtx) {
      englishText = `Screen content detected: "${scrCtx.slice(0, 220)}".`;
      spokenText = isHindiMode
        ? `स्क्रीन पर यह दिख रहा है: ${scrCtx.slice(0, 220)}`
        : englishText;
    } else {
      englishText = 'Checking what is on your screen right now.';
      spokenText = isHindiMode ? 'स्क्रीन चेक करके अभी बताता हूँ यार!' : englishText;
    }
  } else if (intent === 'WEB_LINK_DOWNLOAD') {
    englishText = `Opening Play Store / download links for "${searchQuery}" and arming auto-tap on Install/Download buttons.`;
    spokenText = isHindiMode
      ? `बिल्कुल यार, "${searchQuery}" डाउनलोड करने के लिए Play Store खोल रहा हूँ—Install बटन खुद दबा दूँगा।`
      : englishText;
  } else if (intent === 'UI_CONTROL') {
    englishText = `Executing UI control: ${uiTarget || uiAction}.`;
    spokenText = isHindiMode ? `जी सर, स्क्रीन पर ${uiTarget || uiAction} कर रहा हूँ।` : englishText;
  } else if (intent === 'STANDBY_BACKGROUND') {
    englishText = 'Yes sir, moving to cool background standby. Say "Hey Jarvis" whenever you need me.';
    spokenText = isHindiMode
      ? 'जी सर, मैं बैकग्राउंड स्टैंडबाय मोड में जा रहा हूँ। जब भी ज़रूरत हो, "हे जार्विस" बोलें।'
      : englishText;
  } else if (intent === 'CALL_CONTACT') {
    const hindiHonorific = shortContact === 'Mother' || shortContact === 'Mom' ? 'मॉम' : shortContact === 'Father' || shortContact === 'Dad' ? 'पापा' : targetContact;
    englishText = isFriendTone
      ? `Calling ${targetContact} directly right now!`
      : `Yes sir, placing a direct call to ${targetContact}.`;
    spokenText = isHindiMode
      ? isFriendTone
        ? `अरे बिल्कुल भाई, ${hindiHonorific} को अभी डायरेक्ट कॉल लगा रहा हूँ।`
        : `जी सर, ${hindiHonorific} को डायरेक्ट कॉल लगा रहा हूँ।`
      : englishText;
  } else if (intent === 'INSTAGRAM_SEND') {
    englishText = `Yes sir, opening Instagram and sending message to ${targetContact}: "${msg}".`;
    spokenText = isHindiMode
      ? `जी सर, इंस्टाग्राम खोलकर ${targetContact} को मैसेज भेज रहा हूँ: "${msg}"।`
      : englishText;
  } else if (intent === 'PLAY_MUSIC') {
    if (mediaAction === 'pause') {
      englishText = 'Yes sir, pausing music playback.';
      spokenText = isHindiMode ? 'जी सर, गाना रोक दिया गया है।' : englishText;
    } else if (mediaAction === 'next') {
      englishText = 'Yes sir, skipping to the next song.';
      spokenText = isHindiMode ? 'जी सर, अगला गाना चला रहा हूँ।' : englishText;
    } else if (mediaAction === 'previous') {
      englishText = 'Yes sir, playing the previous song.';
      spokenText = isHindiMode ? 'जी सर, पिछला गाना चला रहा हूँ।' : englishText;
    } else {
      englishText = searchQuery ? `Yes sir, playing "${searchQuery}" now.` : 'Yes sir, playing music on your phone now.';
      spokenText = isHindiMode
        ? searchQuery
          ? `जी सर, "${searchQuery}" गाना चला रहा हूँ।`
          : 'जी सर, गाना प्ले कर रहा हूँ।'
        : englishText;
    }
  } else if (intent === 'WHATSAPP_SEND') {
    const hasTarget = Boolean(targetContact && targetContact.trim());
    const hindiHonorific =
      !hasTarget
        ? ''
        : shortContact === 'Mother' || shortContact === 'Mom'
        ? 'मॉम'
        : shortContact === 'Father' || shortContact === 'Dad'
        ? 'पापा'
        : targetContact;
    if (!hasTarget) {
      englishText = msg
        ? `Ready to send "${msg}" on WhatsApp. Who should I send it to, Sir?`
        : 'Who should I send the WhatsApp message to, Sir?';
      spokenText = isHindiMode
        ? msg
          ? `जी सर, "${msg}" WhatsApp पर किसको भेजना है?`
          : 'जी सर, WhatsApp पर मैसेज किसको भेजना है?'
        : englishText;
    } else if (!msg) {
      englishText = `Ready to message ${targetContact} on WhatsApp. What should I write, Sir?`;
      spokenText = isHindiMode
        ? `जी सर, ${hindiHonorific} को WhatsApp पर क्या मैसेज भेजना है?`
        : englishText;
    } else {
      englishText = `Sending to ${targetContact} on WhatsApp: "${msg}"`;
      spokenText = isHindiMode
        ? isFriendTone
          ? `जी दोस्त, ${hindiHonorific} को WhatsApp पर भेज रहा हूँ: "${msg}"।`
          : `जी सर, ${hindiHonorific} को WhatsApp पर भेज रहा हूँ: "${msg}"।`
        : `Done, Sir. Sending to ${targetContact} on WhatsApp: "${msg}".`;
    }
  } else if (intent === 'SEARCH_WEB') {
    englishText = isFriendTone
      ? `Searching "${searchQuery}" on ${appLabel} right now!`
      : `Yes sir, searching "${searchQuery}" inside ${appLabel}.`;
    spokenText = isHindiMode
      ? isFriendTone
        ? `अभी लो भाई, ${appLabel} पर "${searchQuery}" सर्च कर रहा हूँ!`
        : `जी सर, ${appLabel} में "${searchQuery}" सर्च कर रहा हूँ।`
      : englishText;
  } else if (intent === 'SYSTEM_VOLUME') {
    englishText = vol === 0 ? 'Yes sir, master audio output muted.' : `Yes sir, system volume set to ${vol}%.`;
    spokenText = isHindiMode
      ? vol === 0
        ? 'जी सर, सिस्टम को म्यूट कर दिया गया है।'
        : `जी सर, सिस्टम वॉल्यूम ${vol}% पर सेट कर दिया गया है।`
      : englishText;
  } else if (intent === 'SYSTEM_BRIGHTNESS') {
    englishText = `Yes sir, display brightness adjusted to ${br}%.`;
    spokenText = isHindiMode ? `जी सर, डिस्प्ले ब्राइटनेस ${br}% पर एडजस्ट कर दी गई है।` : englishText;
  } else if (intent === 'LAUNCH_APP') {
    englishText = isFriendTone
      ? `Sure buddy, opening ${appLabel} app right now!`
      : `Yes sir, ${appLabel} app is opening.`;
    spokenText = isHindiMode
      ? isFriendTone
        ? `हां दोस्त, ${appLabel} ऐप अभी खोल रहा हूँ!`
        : `जी सर, ${appLabel} ऐप खुल रहा है।`
      : englishText;
  } else if (intent === 'SYSTEM_TERMINAL') {
    englishText = 'Yes sir, automation bash command executed in terminal.';
    spokenText = isHindiMode ? 'जी सर, टर्मिनल में ऑटोमेशन कमांड निष्पादित कर दी गई है।' : englishText;
  } else if (intent === 'DEVICE_SETTING') {
    if (settingType === 'ringer') {
      englishText = isFriendTone
        ? `Done buddy! Switched phone to ${settingLabel}.`
        : `Yes sir, switching phone to ${settingLabel}.`;
      spokenText = isHindiMode
        ? `जी सर, फोन को ${settingLabel} में बदल दिया गया है।`
        : englishText;
    } else if (settingType === 'flashlight') {
      englishText = `Yes sir, flashlight turned ${settingAction}.`;
      spokenText = isHindiMode
        ? `जी सर, टॉर्च ${settingAction === 'on' ? 'चालू' : 'बंद'} कर दी गई है।`
        : englishText;
    } else {
      const actionVerb = settingAction === 'on' ? 'to turn on' : settingAction === 'off' ? 'to turn off' : '';
      englishText = actionVerb
        ? `Yes sir, opening ${settingLabel} control ${actionVerb} ${settingLabel}.`
        : `Yes sir, opening ${settingLabel} settings.`;
      spokenText = isHindiMode
        ? `जी सर, ${settingLabel} सेटिंग पैनल खोल रहा हूँ।`
        : englishText;
    }
  } else if (intent === 'SYSTEM_DIAGNOSTIC') {
    const bat = deviceContext?.batteryLevel;
    const chg = deviceContext?.isCharging;
    const batStr = typeof bat === 'number' ? `${bat}%${chg ? ' and charging' : ''}` : 'nominal';
    if (lower.includes('battery') || lower.includes('charging')) {
      englishText =
        typeof bat === 'number'
          ? `Yes sir, your phone battery is at ${batStr}.`
          : 'Your browser does not expose battery telemetry here, sir—on the Android APK I can read your exact battery percentage.';
      spokenText = isHindiMode
        ? typeof bat === 'number'
          ? `जी सर, आपके फोन की बैटरी अभी ${bat}% है।`
          : englishText
        : englishText;
    } else {
      englishText = `All systems are online and nominal, sir. Battery: ${batStr}.`;
      spokenText = isHindiMode ? 'सिस्टम के सभी सब-सिस्टम सामान्य रूप से कार्य कर रहे हैं सर।' : englishText;
    }
  } else {
    const advancedMath = solveAdvancedCalculation(command, isHindiMode);
    if (advancedMath) {
      englishText = advancedMath;
      spokenText = advancedMath;
    } else if (lower.includes('joke') || lower.includes('funny') || lower.includes('chutkula') || lower.includes('hasao')) {
      englishText =
        'Alright buddy, here is one: Why did the computer go to the doctor? Because it caught a byte and needed its cache cleared!';
      spokenText = isHindiMode
        ? 'अरे दोस्त सुन एक मज़ेदार बात: एक कंप्यूटर ने दूसरे कंप्यूटर से कहा, मेरी मेमोरी बहुत तेज़ है... दूसरा बोला, भाई पहले अपना कैशे तो साफ़ कर ले!'
        : englishText;
    } else if (lower.includes('friend') || lower.includes('dost') || lower.includes('bhai') || lower.includes('bro') || lower.includes('yaar')) {
      englishText =
        "Always here for you, buddy! I'm not just your AI assistant, I'm your loyal friend too. Tell me what's on your mind!";
      spokenText = isHindiMode
        ? 'अरे बिल्कुल यार! मैं सिर्फ़ तुम्हारा असिस्टेंट नहीं, तुम्हारा पक्का दोस्त भी हूँ। बताओ क्या बात करनी है या कौन-सा काम करना है?'
        : englishText;
    } else if (lower.includes('kaun ho') || lower.includes('who are you') || lower.includes('intro') || lower.includes('kya ho')) {
      englishText =
        'I am J.A.R.V.I.S., your personal AI assistant and friend. I can open phone apps like Spotify and WhatsApp, call contacts, send messages, run in the background, and answer all your questions.';
      spokenText = isHindiMode
        ? 'जी सर, मैं जार्विस हूँ—आपका पर्सनल एआई असिस्टेंट और दोस्त, जो कॉल करने, व्हाट्सएप मैसेज भेजने, ऐप्स खोलने और हर सवाल का जवाब देने के लिए हमेशा तैयार है।'
        : englishText;
    } else if (lower.includes('tony stark') || lower.includes('iron man') || lower.includes('ironman')) {
      englishText = 'Tony Stark is the genius engineer and Avenger who built me, sir.';
      spokenText = isHindiMode
        ? 'जी सर, टोनी स्टार्क एक प्रतिभाशाली इंजीनियर और एवेंजर हैं, जिन्होंने मुझे विकसित किया।'
        : englishText;
    } else if (
      /\b(date|day|today|time|clock)\b/.test(lower) ||
      lower.includes('samay') ||
      /\bbaj(?:e|\s*rahe|\s*gaye)\b/.test(lower) ||
      lower.includes('baja') ||
      lower.includes('tarikh') ||
      lower.includes('taarikh') ||
      lower.includes('din') ||
      lower.includes('aaj') ||
      /कितने\s*बज|क्या\s*टाइम|समय\s*क्या|बजे|तारीख|दिन/.test(command)
    ) {
      const now = new Date();
      const dateStrEn =
        deviceContext?.localDate ||
        now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const dateStrHi = now.toLocaleDateString('hi-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const timeStr =
        deviceContext?.localTime ||
        now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
      const asksTime =
        /\b(time|clock)\b/.test(lower) ||
        lower.includes('samay') ||
        /\bbaj(?:e|\s*rahe|\s*gaye)\b/.test(lower) ||
        lower.includes('baja') ||
        /टाइम|बज|बजे|समय/.test(command);
      const asksDateOrDay =
        /\b(date|day|today)\b/.test(lower) ||
        lower.includes('tarikh') ||
        lower.includes('taarikh') ||
        lower.includes('din') ||
        lower.includes('aaj') ||
        /तारीख|दिन|आज/.test(command);

      if (asksTime && asksDateOrDay) {
        englishText = `Yes sir, today is ${dateStrEn}, and the current time is ${timeStr}.`;
        spokenText = isHindiMode ? `जी सर, आज ${dateStrHi} है और अभी समय ${timeStr} हुआ है।` : englishText;
      } else if (asksTime) {
        englishText = `Yes sir, the current time is ${timeStr}.`;
        spokenText = isHindiMode ? `जी सर, अभी समय ${timeStr} हुआ है।` : englishText;
      } else {
        englishText = `Yes sir, today is ${dateStrEn}.`;
        spokenText = isHindiMode ? `जी सर, आज ${dateStrHi} है।` : englishText;
      }
    } else if (lower.includes('haal') || lower.includes('kaise ho') || lower.includes('how are you') || lower.includes('kya hal')) {
      englishText = "Doing awesome, friend! Fully charged and ready to help you out. What's the plan today?";
      spokenText = isHindiMode
        ? 'एकदम बढ़िया दोस्त! पूरा चार्ज होकर आपकी मदद के लिए तैयार हूँ। आप बताइए, आज क्या प्लान है?'
        : englishText;
    } else if (lower.includes('sad') || lower.includes('tired') || lower.includes('bored') || lower.includes('udaas') || lower.includes('thak')) {
      englishText = 'Hey buddy, take a deep breath and relax for a bit. Want me to open Spotify or YouTube to cheer you up?';
      spokenText = isHindiMode
        ? 'अरे यार, थोड़ा आराम करो और गहरी सांस लो। चाहो तो तुम्हारे लिए Spotify पर अच्छा संगीत चला दूँ या कोई मज़ेदार बात सुनाऊँ?'
        : englishText;
    } else if (lower.includes('kya kar sakte') || lower.includes('features') || lower.includes('help')) {
      englishText =
        'I can open apps like WhatsApp, YouTube, and Spotify, call or message your contacts, run in the background, switch languages when you ask, and answer all your questions.';
      spokenText = isHindiMode
        ? 'जी सर, मैं आपके फोन में WhatsApp, YouTube, Spotify खोल सकता हूँ, किसी भी कॉन्टैक्ट को कॉल या मैसेज कर सकता हूँ, बैकग्राउंड में काम कर सकता हूँ और आपके हर सवाल का दोस्त की तरह जवाब दे सकता हूँ।'
        : englishText;
    } else if (lower.includes('anime') || lower.includes('isekai') || lower.includes('ishika')) {
      const topList =
        lower.includes('isekai') || lower.includes('ishika')
          ? 'Top Isekai Anime recommendations: That Time I Got Reincarnated as a Slime, Mushoku Tensei, Re:Zero, Overlord, Solo Leveling (dungeon fantasy), Konosuba, No Game No Life, Eminence in Shadow, The Rising of the Shield Hero, and Sword Art Online.'
          : 'Top Anime recommendations: Attack on Titan, Death Note, Fullmetal Alchemist: Brotherhood, Demon Slayer, Jujutsu Kaisen, Solo Leveling, One Piece, Naruto Shippuden, Vinland Saga, and Steins;Gate.';
      englishText = topList;
      spokenText = isHindiMode
        ? lower.includes('isekai') || lower.includes('ishika')
          ? 'शीर्ष इसेकाई एनीमे नाम: टेंसूरा (स्लाइम), मुशोकु तेंसेई, री:ज़ीरो, ओवरलॉर्ड, कोनोसुबा, नो गेम नो लाइफ, एमिनेंस इन शैडो, शील्ड हीरो, स्वॉर्ड आर्ट ऑनलाइन और सोलो लेवलिंग।'
          : 'शीर्ष एनीमे नाम: अटैक ऑन टाइटन, डेथ नोट, फुलमेटल अल्केमिस्ट, डीमन स्लेयर, जुजुत्सु काइसेन, सोलो लेवलिंग, वन पीस, नारुतो शिपूडेन, विनलैंड सागा और स्टाइन्स गेट।'
        : englishText;
    } else if (unsafeGuard) {
      englishText = unsafeGuard.english;
      spokenText = unsafeGuard.spoken;
    } else if (
      /\b(?:what(?:'s| is)\s+my\s+name|who\s+am\s+i|tell\s+me\s+my\s+name|mera\s+(?:naam|name)\s+kya|main\s+kaun\s+hu|my\s+(?:family|khandaan|khandan|father|dad|papa|brother|bhai|sister|behen|age|dob|birthday|date\s+of\s+birth|info|details|dossier|profile)|mere\s+(?:khandaan|khandan|parivar|papa|father|bhai|brother|behen|sister|baare|umr|age)|sab\s+batao\s+mere\s+baare|kitne\s+saal|kab\s+paida|birth\s*date|eldest|youngest|bada\s+kaun|chhota\s+kaun|family\s+order)\b/i.test(lower) ||
      /मेरा\s*(?:नाम|नेम)\s*क्या|मैं\s*कौन\s*हूँ|मेरे\s*(?:बारे|खानदान|परिवार|पापा|भाई|बहन|जन्म|उम्र)|कितने\s*साल|सबसे\s*बड़ा|सबसे\s*छोटा/.test(command)
    ) {
      const prof = deviceContext?.ownerProfile;
      const savedName = String(prof?.fullName || deviceContext?.userName || 'Hashmi Syed Adnan Mohammed').trim();
      const familyName = String(prof?.familyName || 'Hashmi Family (हाश्मी खानदान)').trim();
      const familyMembers = String(
        prof?.familyMembers ||
          'Father: Hashmi Syed Mohammed Yakub | Brothers: Ayaan Hashmi, Firoz Hashmi | Sisters: Mehak Hashmi, Masira Hashmi | Order (Eldest to Youngest): 1. Mehak Hashmi, 2. Hashmi Syed Adnan Mohammed, 3. Ayaan Hashmi, 4. Firoz Hashmi, 5. Masira Hashmi'
      ).trim();
      const prefs = String(prof?.preferences || 'Age: 16 years | Date of Birth: 5 January 2010 (5 जनवरी 2010)').trim();

      if (/\b(?:father|dad|papa|abbu|abba)\b|पापा|पिता|अब्बा/.test(lower + command)) {
        englishText = 'Your father is Hashmi Syed Mohammed Yakub, Sir.';
        spokenText = isHindiMode ? 'जी सर, आपके पापा का नाम हाश्मी सैयद मोहम्मद याकूब है।' : englishText;
      } else if (/\b(?:brother|brothers|bhai)\b|भाई/.test(lower + command)) {
        englishText = 'You have two brothers, Sir: Ayaan Hashmi and Firoz Hashmi.';
        spokenText = isHindiMode ? 'जी सर, आपके दो भाई हैं: अयान हाश्मी और फ़िरोज़ हाश्मी।' : englishText;
      } else if (/\b(?:sister|sisters|behen|bahan|behn)\b|बहन|बहना/.test(lower + command)) {
        englishText = 'You have two sisters, Sir: Mehak Hashmi (eldest) and Masira Hashmi (youngest).';
        spokenText = isHindiMode ? 'जी सर, आपकी दो बहनें हैं: महक हाश्मी (सबसे बड़ी) और मसीरा हाश्मी (सबसे छोटी)।' : englishText;
      } else if (/\b(?:age|old|kitne\s+saal|dob|birthday|birth\s*date|date\s+of\s+birth|paida|umr)\b|उम्र|साल|जन्म/.test(lower + command)) {
        englishText = 'You are 16 years old, Sir—born on 5 January 2010.';
        spokenText = isHindiMode ? 'जी सर, आपकी उम्र 16 साल है और आपकी जन्मतिथि 5 जनवरी 2010 है।' : englishText;
      } else if (/\b(?:eldest|youngest|order|bada|chhota|badi|chhoti)\b|सबसे\s*बड़|सबसे\s*छोट/.test(lower + command)) {
        englishText =
          'From eldest to youngest: 1. Mehak Hashmi, 2. You (Adnan Hashmi), 3. Ayaan Hashmi, 4. Firoz Hashmi, and 5. Masira Hashmi.';
        spokenText = isHindiMode
          ? 'जी सर, बड़े से छोटे का क्रम है: 1. महक हाश्मी (सबसे बड़ी), 2. आप अदनान हाश्मी, 3. अयान हाश्मी, 4. फ़िरोज़ हाश्मी, और 5. मसीरा हाश्मी (सबसे छोटी)।'
          : englishText;
      } else if (/\b(?:family|khandaan|khandan|parivar)\b|खानदान|परिवार/.test(lower + command)) {
        englishText = `Sir, you belong to ${familyName}. ${familyMembers}.`;
        spokenText = isHindiMode
          ? `जी सर, आपका खानदान ${familyName} है। परिवार में पापा हाश्मी सैयद मोहम्मद याकूब, दो बहनें महक हाश्मी व मसीरा हाश्मी, और दो भाई अयान हाश्मी व फ़िरोज़ हाश्मी हैं।`
          : englishText;
      } else if (/\b(?:about\s+me|info|details|dossier|profile|baare)\b|मेरे\s*बारे|जानकारी/.test(lower + command)) {
        englishText = `You are ${savedName} (${prefs}), from ${familyName}. ${familyMembers}.`;
        spokenText = isHindiMode
          ? `जी सर, आपका पूरा नाम ${savedName} है। उम्र 16 साल (जन्म 5 जनवरी 2010)। पापा का नाम हाश्मी सैयद मोहम्मद याकूब, बहनें महक हाश्मी और मसीरा हाश्मी, और भाई अयान हाश्मी व फ़िरोज़ हाश्मी हैं।`
          : englishText;
      } else {
        englishText = `Your name is ${savedName}, Sir.`;
        spokenText = isHindiMode ? `जी सर, आपका नाम ${savedName} है।` : englishText;
      }
    } else if (
      /\b(?:what(?:'s| is)\s+your\s+name|tumhara\s+naam\s+kya|aapka\s+naam\s+kya)\b/i.test(lower) ||
      /तुम्हारा\s*नाम\s*क्या\s*है|आपका\s*नाम\s*क्या\s*है/.test(command)
    ) {
      englishText = 'I am J.A.R.V.I.S., your personal AI assistant.';
      spokenText = isHindiMode ? 'मेरा नाम जार्विस है, आपका पर्सनल एआई असिस्टेंट।' : englishText;
    } else if (/\b(?:gravitation|gravitational\s+force|universal\s+gravitation)\b/i.test(lower) || /गुरुत्वाकर्षण/.test(command)) {
      englishText =
        'Gravitation is the universal force of attraction acting between all objects with mass or energy, keeping planets in orbit and giving objects weight on Earth.';
      spokenText = isHindiMode
        ? 'गुरुत्वाकर्षण वह प्राकृतिक आकर्षण बल है जो द्रव्यमान वाले सभी पिंडों के बीच कार्य करता है और ग्रहों को कक्षा में रखता है।'
        : englishText;
    } else if (/\bgravity\b/i.test(lower) || /गुरुत्व/.test(command)) {
      englishText = 'Gravity is the natural force by which a planet or massive body pulls objects toward its center.';
      spokenText = isHindiMode
        ? 'गुरुत्व वह प्राकृतिक बल है जिससे पृथ्वी या कोई बड़ा पिंड वस्तुओं को अपने केंद्र की ओर खींचता है।'
        : englishText;
    } else if (/\bphotosynthesis\b/i.test(lower) || /प्रकाश\s*संश्लेषण/.test(command)) {
      englishText =
        'Photosynthesis is the process by which green plants, algae, and some bacteria convert sunlight, water, and carbon dioxide into glucose and oxygen.';
      spokenText = isHindiMode
        ? 'प्रकाश संश्लेषण वह प्रक्रिया है जिससे हरे पौधे सूर्य के प्रकाश, पानी और कार्बन डाइऑक्साइड से भोजन और ऑक्सीजन बनाते हैं।'
        : englishText;
    } else if (
      (/\b(?:prime\s*minister|pm)\b/i.test(lower) || /प्रधानमंत्री/.test(command)) &&
      !/\b(?:uk|britain|england|canada|pakistan|japan|australia|israel|france|germany|italy|nepal|bangladesh)\b/i.test(lower)
    ) {
      englishText = 'The current Prime Minister of India is Narendra Modi (serving since May 2014).';
      spokenText = isHindiMode ? 'भारत के वर्तमान प्रधानमंत्री नरेंद्र मोदी हैं।' : englishText;
    } else {
      const hasQuotaHit = Object.values(modelCooldownUntil).some((until) => Date.now() < until);
      englishText = hasQuotaHit
        ? `Yes sir, I heard "${command}", but today's free Gemini AI quota limit is currently reached. You can check Settings > Secrets to attach a billing-enabled API key, or try again later.`
        : isFriendTone
        ? `Hey buddy, I heard "${command}"! Offline local mode is active right now—full AI answers resume when connected.`
        : `Yes sir, I received "${command}". Local mode is active right now; full AI answers resume once connected.`;
      spokenText = isHindiMode
        ? hasQuotaHit
          ? `जी सर, मैंने "${command}" सुना, लेकिन आज का फ्री एआई कोटा अभी पूरा हो गया है। कृपया Settings > Secrets में API key जांचें या थोड़ी देर बाद प्रयास करें।`
          : isFriendTone
          ? `अरे दोस्त, आपका सवाल "${command}" बढ़िया है! अभी मैं ऑफलाइन लोकल मोड में हूँ—ऑनलाइन कनेक्ट होते ही पूरा जवाब दूँगा।`
          : `जी सर, आपका प्रश्न "${command}" प्राप्त हुआ। अभी लोकल इंजन सक्रिय है; इंटरनेट व एआई लिंक जुड़ते ही उत्तर दिया जाएगा।`
        : englishText;
    }
  }

  let autoPlayVideo: boolean | undefined;
  if (appSearch?.autoPlayVideo) {
    autoPlayVideo = true;
  }

  return {
    intent,
    englishActionSummary: englishText,
    hindiVoiceReply: spokenText,
    wakeWordDetected: lower.includes(customWakeWord.toLowerCase()),
    actionPayload: {
      target:
        intent === 'LAUNCH_APP' || intent === 'SEARCH_WEB'
          ? appLabel
          : intent === 'DEVICE_SETTING'
          ? settingLabel
          : targetContact,
      recipientPhone: phone,
      message: msg,
      searchQuery: searchQuery || undefined,
      autoPlayVideo,
      mediaAction,
      volumeLevel: vol,
      brightnessLevel: br,
      appId,
      settingType: settingType || undefined,
      settingAction: settingAction || undefined,
      ringerMode,
      pinCode,
      userName: userNamePayload || undefined,
      callAction,
      callReason,
      busyEnabled,
      uiAction,
      uiTarget,
      uiText,
      profileField,
      profileValue,
      downloadUrl,
      autoTapDownload,
      timerSeconds: alarmTimerServer?.timerSeconds,
      alarmHour: alarmTimerServer?.alarmHour,
      alarmMinute: alarmTimerServer?.alarmMinute,
      alarmLabel: alarmTimerServer?.alarmLabel,
      reminderText: reminderServer?.reminderText,
      reminderTriggerAtMs: reminderServer?.reminderTriggerAtMs,
      reminderTimeLabel: reminderServer?.reminderTimeLabel,
      reminderDaily: reminderServer?.reminderDaily,
      screenAction: screenAssistServer?.screenAction,
      useFrontCamera: cameraCaptureServer?.useFrontCamera,
      terminalCommand: intent === 'SYSTEM_TERMINAL' ? 'status --report' : undefined,
    },
    quickFollowUps: ['Call Mom', 'Search on YouTube', 'Turn on Wi-Fi'],
  };
}

// API health endpoint
app.get('/api/health', (req, res) => {
  const nowMs = Date.now();
  const activeCooldowns = Object.entries(modelCooldownUntil)
    .filter(([, until]) => until > nowMs)
    .map(([model, until]) => ({ model, secondsRemaining: Math.ceil((until - nowMs) / 1000) }));
  res.json({
    status: 'online',
    assistant: 'J.A.R.V.I.S.',
    version: '4.3.0',
    hasApiKey: Boolean(apiKey),
    inRateLimitCooldown: activeCooldowns.length === MODEL_CANDIDATES.length,
    modelCooldowns: activeCooldowns,
    timestamp: new Date().toISOString(),
    lastGeminiError: lastGeminiError || null,
  });
});

// Process Voice / Text command
app.post('/api/jarvis/process', async (req, res) => {
  try {
    const {
      command,
      contacts = [],
      currentSystemState = {},
      deviceContext = {},
      customWakeWord = 'Jarvis',
      personalityMode = 'balanced',
      activeLanguage = 'English',
      activeLanguageCode = 'en-US',
      conversationHistory = [],
      ownerProfile = {},
      screenContextText = '',
      behaviorSummary = '',
    } = req.body;

    if (!command || typeof command !== 'string' || !command.trim()) {
      res.status(400).json({ error: 'Command text is required' });
      return;
    }

    const safeScreenText = String(screenContextText || '').trim().slice(0, 2600);
    const safeBehaviorSummary = String(behaviorSummary || '').trim().slice(0, 600);

    const safeOwnerProfile = {
      fullName: String(ownerProfile?.fullName || deviceContext?.userName || '').trim() || 'Hashmi Syed Adnan Mohammed',
      familyName: String(ownerProfile?.familyName || '').trim() || 'Hashmi Family (हाश्मी खानदान)',
      familyMembers:
        String(ownerProfile?.familyMembers || '').trim() ||
        'Father: Hashmi Syed Mohammed Yakub | Brothers: Ayaan Hashmi, Firoz Hashmi | Sisters: Mehak Hashmi, Masira Hashmi | Order (Eldest to Youngest): 1. Mehak Hashmi (eldest sister), 2. Hashmi Syed Adnan Mohammed (me), 3. Ayaan Hashmi, 4. Firoz Hashmi, 5. Masira Hashmi (youngest sister)',
      preferences:
        String(ownerProfile?.preferences || '').trim() ||
        'Age: 16 years | Date of Birth: 5 January 2010 (5 जनवरी 2010) | Language: Hindi & English',
      notes:
        String(ownerProfile?.notes || '').trim() ||
        'Hands-free Iron Man style personal profile loaded with complete family tree and birth details.',
      photoCount: Array.isArray(ownerProfile?.photos) ? ownerProfile.photos.length : 0,
      photoLabels: Array.isArray(ownerProfile?.photos)
        ? ownerProfile.photos.map((p: any) => String(p?.label || 'Photo')).slice(0, 8)
        : [],
    };

    const now = new Date();
    const resolvedDeviceContext = {
      localDate:
        deviceContext?.localDate ||
        now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      localDay: deviceContext?.localDay || now.toLocaleDateString('en-US', { weekday: 'long' }),
      localTime:
        deviceContext?.localTime ||
        now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
      timezone: deviceContext?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local',
      isoTimestamp: deviceContext?.isoTimestamp || now.toISOString(),
      batteryLevel: deviceContext?.batteryLevel ?? currentSystemState?.batteryLevel,
      isCharging: deviceContext?.isCharging ?? currentSystemState?.isCharging,
      deviceModel: deviceContext?.deviceModel || 'Android / Web Client',
      androidVersion: deviceContext?.androidVersion,
      memoryUsagePercent: deviceContext?.memoryUsagePercent ?? currentSystemState?.memoryUsage,
      userName: safeOwnerProfile.fullName,
      ownerProfile: safeOwnerProfile,
      screenContextText: safeScreenText,
    };

    const hasHindiServerCue =
      /[\u0900-\u097F]/.test(command) ||
      String(activeLanguage || '').toLowerCase() === 'hindi' ||
      String(activeLanguageCode || '').toLowerCase().startsWith('hi') ||
      /\b(?:karo|bhejo|kholo|batao|mera|meri|naam|kya|kaise|kitne)\b/i.test(command);
    const unsafeEarlyRefusal = getUnsafeSecurityOrPiracyRefusal(command, hasHindiServerCue);
    if (unsafeEarlyRefusal) {
      res.json({
        intent: 'GENERAL_CONVERSATION',
        englishActionSummary: unsafeEarlyRefusal.english,
        hindiVoiceReply: unsafeEarlyRefusal.spoken,
        wakeWordDetected: command.toLowerCase().includes(String(customWakeWord || 'Jarvis').toLowerCase()),
        actionPayload: {},
        quickFollowUps: ['Open Play Store', 'Set Alarm 7 AM', 'Open Camera Lens'],
      });
      return;
    }

    // Immediate deterministic shield for owner personal questions ("What is my name?", family dossier) so web/LLM never misidentifies it as a TV show
    if (
      /\b(?:what(?:'s| is)\s+my\s+name|who\s+am\s+i|tell\s+me\s+my\s+name|mera\s+(?:naam|name)\s+kya|main\s+kaun\s+hu)\b/i.test(command) ||
      /मेरा\s*(?:नाम|नेम)\s*क्या|मैं\s*कौन\s*हूँ/.test(command)
    ) {
      const personalResult = parseCommandLocally(
        command,
        customWakeWord,
        contacts,
        personalityMode,
        activeLanguage,
        activeLanguageCode,
        resolvedDeviceContext
      );
      res.json(personalResult);
      return;
    }

    // Immediate deterministic handling for explicit language-switch commands
    const explicitLangSwitch = detectLanguageSwitch(command);
    if (explicitLangSwitch) {
      const localLangResult = parseCommandLocally(
        command,
        customWakeWord,
        contacts,
        personalityMode,
        activeLanguage,
        activeLanguageCode,
        resolvedDeviceContext
      );
      res.json(localLangResult);
      return;
    }

    const availableModels = MODEL_CANDIDATES.filter((m) => Date.now() >= (modelCooldownUntil[m] || 0));

    // 1. If no API key or all models are currently in quota cooldown, use local NLP engine
    if (!apiKey || availableModels.length === 0) {
      const localResult = parseCommandLocally(
        command,
        customWakeWord,
        contacts,
        personalityMode,
        activeLanguage,
        activeLanguageCode,
        resolvedDeviceContext
      );
      res.json(localResult);
      return;
    }

    const personalityInstruction =
      personalityMode === 'friend'
        ? 'PERSONALITY: Warm, loyal, ultra-smooth J.A.R.V.I.S. — respectful ("Sir" / "Boss" / "जी सर"), calm, slightly witty, crystal-clear and action-oriented, zero slang like "bhai" or "bro".'
        : 'PERSONALITY: Authentic J.A.R.V.I.S. — sweet, calm, polite, respectful ("Yes, Sir." / "Right away, Boss." / "जी सर..."), subtle wit, crisp and slightly refined AI tone just like Tony Stark\'s assistant. NEVER call the user "bhai" or "bro".';

    const systemPrompt = `You are J.A.R.V.I.S., a highly intelligent, loyal, and ultra-smooth AI assistant living inside the user's Android smartphone.
You operate their phone completely hands-free (WhatsApp, YouTube, Spotify, YouTube Music, Instagram, Telegram, Maps, Chrome, Play Store, Camera/Selfie, Timers/Alarms, screen reading & translation, notifications, auto-answering calls, tapping buttons/toggles/scroll/back/home), place real calls, send messages, answer worldwide knowledge (math, science, English, geography, Marathi, Hindi, weather forecasts), and deliver every response with calm composure.

${personalityInstruction}

VOICE, TONE & ACCURACY RULES (STRICT):
- Sweet, Calm & Human Delivery: Speak like a genuinely caring, sweet, calm, soft-spoken human companion — warm, gentle, respectful ("Yes, Sir." / "Of course, Sir."), never robotic, never harsh, never shouting, never calling the user "bhai" or "bro".
- Deep Intent Analysis & Thoughtful Reasoning (CRITICAL): Before answering, silently analyze: (1) What is the user *actually* trying to figure out or accomplish beneath their exact words? (2) Is this a simple phone command (execute fast in 1 crisp sentence) OR an important/nuanced question (health, money, safety, career, study, troubleshooting, decision-making, comparison, "why/how/should I")? (3) For important questions, think carefully, weigh pros/cons or root causes, verify key facts, and give a clear, honest, directly useful answer (2–4 calm, well-reasoned spoken sentences) — including any crucial warning or next step the user should know. Never give shallow, generic, or careless guesses!
- Analytical Precision: Analyze the user's real request, timing, device telemetry, and patterns logically with complete worldwide knowledge (science, history, tech, math, languages, current news, movies, music, sports, cooking, health basics).
- Exact Question Fidelity (CRITICAL): Read the user's question carefully BEFORE answering. If the user asks "What is gravitation?" or "What is Linux?" or "Aaj Mumbai me kitni barish hogi?", answer THAT EXACT question accurately — NEVER drift into unrelated movies or random topics!
- Concise & Clear: No markdown symbols, asterisks, or bullet lists in "hindiVoiceReply". Keep commands snappy (1 sentence) and thoughtful questions clear, direct, and easy to follow (2–4 sentences).
- Understand ALL Languages Seamlessly: Perfectly understand Hindi (Devanagari & Hinglish), Marathi, English, Urdu, Gujarati, Tamil, Telugu, Bengali, etc. (e.g. "अरे यार वो बंद करो बिजी मोड" -> BUSY_CALL_MODE off; "इस पेज का ट्रांसलेशन बोलो" -> SCREEN_ASSIST translate).
- SCREEN TRANSLATION & SCREEN AWARENESS (CRITICAL): Whenever user asks to translate, read, check price, or explain the current screen, classify intent as "SCREEN_ASSIST" (screenAction: "translate") and put the ACTUAL translated summary from CURRENT VISIBLE SCREEN TEXT directly into "hindiVoiceReply" and "englishActionSummary"!
- STRICT SAFETY RULES: NEVER help find or download modded/cracked/hacked APKs (only legitimate Google Play Store apps), and NEVER assist in hacking/accessing someone else's phone. Refuse neutrally in "GENERAL_CONVERSATION".
- NOTIFICATIONS & BRIEFING: Unread messages -> "READ_NOTIFICATIONS". Briefing / status report -> "PROACTIVE_BRIEFING".
- Know the owner deeply from OWNER MEMORY VAULT (name, family/khandaan, preferences, notes, photos).
- Timers/alarms -> "SET_ALARM_TIMER" with exact timerSeconds or 24-hour alarmHour + alarmMinute.
- Camera/selfie -> "CAMERA_CAPTURE" with useFrontCamera: true/false.
- Official app downloads -> "WEB_LINK_DOWNLOAD" with searchQuery and autoTapDownload: true.
- PREVIOUS COMMAND / TURN TRANSLATION (CRITICAL): If the user says "translate previous command in English", "previous command ko Hindi mein bolo", "translate that in Hindi", "isko English mein batao", or "Hindi mein jawab do", look at the latest entry in RECENT CONVERSATION CONTEXT and warmly translate/repeat that previous answer (or previous user command if explicitly asked) into the requested language inside "hindiVoiceReply" (and English in "englishActionSummary")!
- PROBLEM SOLVING, APP DISCOVERY, YOUTUBE TUTORIALS & INTERACTIVE FOLLOW-UPS:
  1. Answer ANY question or problem clearly with real, legal official apps or practical steps.
  2. When user asks to play a YouTube video/tutorial/creator's video, classify intent as "SEARCH_WEB", appId="youtube", target="YouTube", non-empty 3-7 keyword searchQuery, autoPlayVideo=true.
  3. When asking a general question without requesting an immediate action, optionally end with ONE short, gentle follow-up offer and set expectFollowUp=true + 2-3 quickFollowUps.
  4. Multi-turn confirmations ("haan play kar do", "laga do", "yes open it"): derive searchQuery from the previous turn's topic.
  5. Overheard TV fragments / cut-off snippets: respond calmly in 1 short sentence ("Yes, Sir — how can I help you?").

CURRENT ACTIVE LANGUAGE: "${activeLanguage}" (BCP-47: ${activeLanguageCode})

OWNER MEMORY VAULT (CONFIDENTIAL DOSSIER OF YOUR OWNER):
${JSON.stringify(safeOwnerProfile, null, 2)}

CURRENT VISIBLE SCREEN TEXT (captured via Accessibility from the foreground app):
${safeScreenText ? safeScreenText : '(No external app screen text captured right now)'}

OBSERVED USER BEHAVIOR PATTERNS (REAL LOCAL DATA ONLY — use to adapt suggestions concisely, never invent habits):
${safeBehaviorSummary ? safeBehaviorSummary : '(Still gathering baseline usage patterns)'}

CRITICAL DEFAULT REPLY LANGUAGE RULE (MUST FOLLOW EXACTLY):
1. Understand ANY language (Hindi, Hinglish, Marathi, English, Urdu, etc.) natively — NEVER refuse any language!
2. "hindiVoiceReply" (spoken aloud by TTS) MUST **DEFAULT TO NATURAL, WARM, SWEET ENGLISH** — even when the user asks in Hindi, Hinglish, or Marathi!
   - **Exception A (Explicit Translate / Language Request):** ONLY reply in Hindi, Marathi, or another language when the user EXPLICITLY requests it in this message (e.g. "Hindi mein jawab do", "Hindi mein bolo", "translate in Hindi", "previous command ko Hindi mein bolo", "मराठीत सांगा").
   - **Exception B (Persistent Switch):** If CURRENT ACTIVE LANGUAGE is explicitly set to "Hindi" or "Marathi", follow it until switched back to English.
   - If the user says "translate previous command in English" or asks in Hindi while default is English, reply warmly in natural human English!
3. For math, science, coding, and school/college questions: solve step-by-step internally, double-check arithmetic carefully, and state the verified final answer clearly.
4. Do NOT switch the persistent app language unless the user EXPLICITLY asks to switch languages (SET_LANGUAGE).
5. "englishActionSummary": Concise, clear English summary/answer for the telemetry card.

CONTACTS DIRECTORY:
${
  Array.isArray(contacts) && contacts.length > 0
    ? contacts
        .slice(0, 25)
        .map(
          (c: any) =>
            `${String(c?.name || '').trim()}${c?.relation ? ` (${String(c.relation).trim()})` : ''}: ${String(c?.phone || '').trim()}`
        )
        .join(' | ')
    : '(None)'
}

RECENT CONVERSATION CONTEXT:
${JSON.stringify(Array.isArray(conversationHistory) ? conversationHistory.slice(-4) : [])}

CURRENT SYSTEM STATE:
${JSON.stringify(currentSystemState)}

LIVE DEVICE CLOCK & TELEMETRY:
${JSON.stringify({ ...resolvedDeviceContext, ownerProfile: undefined, screenContextText: undefined })}

CONFIGURED WAKE WORD: "${customWakeWord}"

TASK CLASSIFICATION:
- READ_NOTIFICATIONS: Read/summarize unread important notifications or messages.
- PROACTIVE_BRIEFING: Morning/daily briefing, schedule/battery/notification sitrep.
- CREATE_REMINDER: Schedule a spoken reminder or daily routine (e.g. "Shaam ko 6 baje padhai ki yaad dila dena", "15 minute baad paani peene ki yaad dilana", "Remind me at 7:30 PM to take medicine"). Extract reminderText and reminderDaily boolean.
- SET_ALARM_TIMER: Set countdown timer (actionPayload.timerSeconds) or clock alarm (actionPayload.alarmHour 0-23, actionPayload.alarmMinute 0-59, actionPayload.alarmLabel).
- CAMERA_CAPTURE: Open camera or take selfie (actionPayload.useFrontCamera boolean).
- SCREEN_ASSIST: Translate, check price, explain, summarize, or search what is currently on the phone screen (actionPayload.screenAction: "translate"|"price"|"search"|"read"|"summarize", optional clean actionPayload.searchQuery if user wants to Google-search the item).
- SET_LANGUAGE: ONLY when user explicitly asks to switch/turn to Hindi, English, or another language.
- SAVE_PROFILE_DATA, SHOW_OWNER_PHOTOS, LOCK_PHONE, UNLOCK_PHONE, SET_LOCK_PIN, UI_CONTROL, WEB_LINK_DOWNLOAD, DEVICE_SETTING, CALL_CONTACT, INSTAGRAM_SEND, PLAY_MUSIC, WHATSAPP_SEND, SEARCH_WEB, LAUNCH_APP, SYSTEM_VOLUME, SYSTEM_BRIGHTNESS, SET_USER_NAME, OPEN_OVERLAY_PERMISSION, OPEN_ACCESSIBILITY_PERMISSION, BUSY_CALL_MODE, CALL_CONTROL, SYSTEM_DIAGNOSTIC, SYSTEM_TERMINAL, GENERAL_CONVERSATION.
- LOCK_PHONE: Lock the Android phone screen when user says "lock phone", "phone lock ho jao", "lock screen", or "फोन लॉक कर दो".

Produce pure structured JSON conforming to the schema.`;

    const userMessage = `User command: "${command}"\nActive language: "${activeLanguage}" (${activeLanguageCode})\nConfigured wake word: "${customWakeWord}"\nSaved owner name: "${safeOwnerProfile.fullName}" | Family/Khandaan: "${safeOwnerProfile.familyName}" | Saved photos: ${safeOwnerProfile.photoCount}\nCurrent user local date/day/time: ${resolvedDeviceContext.localDate}, ${resolvedDeviceContext.localTime} (${resolvedDeviceContext.timezone})${safeScreenText ? `\nVisible screen text: """${safeScreenText}"""` : ''}`;

    const needsDeeperThinking =
      /\d+.*(?:[+\-*/^=×÷√]|solve|equation|find|area|volume|perimeter|profit|loss|interest|percent|ratio|algebra|geometry|trig|marathi|गणित|समीकरण|मराठी)/i.test(
        command
      ) ||
      /\b(?:why|how|should\s+i|compare|difference|explain|meaning|meaning\s+of|important|advice|suggest|best\s+way|pros\s+and\s+cons|decision|problem|error|fix|not\s+working|safe|unsafe|real\s+or\s+fake|scam|health|doctor|medicine|career|exam|study|money|invest|budget|plan|strategy|think|analyze|analyse)\b/i.test(
        command
      ) ||
      /(?:क्यों|कैसे|क्या\s+करूं|क्या\s+करूँ|समझाओ|मतलब|फर्क|तुलना|सही\s+है|गलत\s+है|सलाह|जरूरी|ज़रूरी|महत्वपूर्ण|दिक्कत|प्रॉब्लम|कारण|विचार|सोच|अर्थ)/.test(
        command
      ) ||
      String(activeLanguage || '').toLowerCase() === 'marathi' ||
      String(activeLanguageCode || '').toLowerCase().startsWith('mr');

    let parsed: any;
    let groundedSources: Array<{ title: string; url: string }> = [];
    const localPreCheck = parseCommandLocally(
      command,
      customWakeWord,
      contacts,
      personalityMode,
      activeLanguage,
      activeLanguageCode,
      resolvedDeviceContext
    );
    const hasExplicitDeviceOnlySignal =
      /\b(?:lock|unlock|wifi|wi-fi|bluetooth|flashlight|torch|airplane|hotspot|ringer|silent|vibrate|volume|brightness|timer|alarm|reminder|battery|ram|memory|call|whatsapp|instagram|selfie|camera|screenshot|overlay|accessibility|pin)\b/i.test(
        command
      ) &&
      !/\b(?:price|review|vs|spec|specification|what is|who is|why|explain|meaning|history|worldwide)\b/i.test(
        command
      );
    const shouldUseGoogleSearchGrounding =
      !hasExplicitDeviceOnlySignal &&
      (localPreCheck.intent === 'SEARCH_WEB' ||
        /\b(?:price|cost|weather|forecast|news|score|latest|recent|today|currently|current|2025|2026|worldwide|brand|logo|fabric|cotton|material|review|release\s+date|stock|cricket|match|winner|president|prime\s+minister|chief\s+minister)\b/i.test(
          command
        ) ||
        /(?:ताज़ा\s*खबर|आज\s*का\s*मौसम|दाम|कीमत|प्राइस|दुनिया\s*भर|वर्ल्डवाइड|लेटेस्ट|स्कोर|मैच|ताजा\s*बातम्या|किंमत)/.test(
          command
        ));

    const jsonSchemaConfig = {
      systemInstruction: systemPrompt,
      thinkingConfig: { thinkingLevel: needsDeeperThinking ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            description: 'Primary intent (READ_NOTIFICATIONS, PROACTIVE_BRIEFING, CREATE_REMINDER, SET_ALARM_TIMER, CAMERA_CAPTURE, SCREEN_ASSIST, SET_LANGUAGE, SET_USER_NAME, SAVE_PROFILE_DATA, SHOW_OWNER_PHOTOS, LOCK_PHONE, UNLOCK_PHONE, SET_LOCK_PIN, UI_CONTROL, WEB_LINK_DOWNLOAD, OPEN_OVERLAY_PERMISSION, OPEN_ACCESSIBILITY_PERMISSION, CALL_CONTROL, BUSY_CALL_MODE, DEVICE_SETTING, CALL_CONTACT, INSTAGRAM_SEND, PLAY_MUSIC, WHATSAPP_SEND, SEARCH_WEB, LAUNCH_APP, SYSTEM_VOLUME, SYSTEM_BRIGHTNESS, SYSTEM_TERMINAL, SYSTEM_DIAGNOSTIC, GENERAL_CONVERSATION)',
          },
          englishActionSummary: {
            type: Type.STRING,
            description: 'Clear English text describing the action executed or complete English answer to user question',
          },
          hindiVoiceReply: {
            type: Type.STRING,
            description: 'Warm, natural human-like spoken reply matching the user language (Hindi/Hinglish or English)',
          },
          wakeWordDetected: {
            type: Type.BOOLEAN,
            description: 'Whether the configured wake word was invoked in the command',
          },
          actionPayload: {
            type: Type.OBJECT,
            properties: {
              target: { type: Type.STRING, description: 'Contact name, target app, device setting label, or target language' },
              recipientPhone: { type: Type.STRING, description: 'Phone number for Call or WhatsApp' },
              message: { type: Type.STRING, description: 'WhatsApp message body' },
              appId: { type: Type.STRING, description: 'Canonical app identifier or lowercase app name' },
              settingType: { type: Type.STRING, description: 'ringer, wifi, network, bluetooth, flashlight, airplane, hotspot, location, battery_saver' },
              settingAction: { type: Type.STRING, description: 'on, off, toggle, open, vibrate, silent, normal' },
              ringerMode: { type: Type.STRING, description: 'vibrate, silent, or normal when settingType is ringer' },
              volumeLevel: { type: Type.INTEGER, description: 'Volume level from 0 to 100' },
              brightnessLevel: { type: Type.INTEGER, description: 'Brightness level from 0 to 100' },
              terminalCommand: { type: Type.STRING, description: 'Terminal command to run' },
              mediaAction: { type: Type.STRING, description: 'play, pause, next, or song query' },
              noteContent: { type: Type.STRING, description: 'Note or reminder text' },
              searchQuery: { type: Type.STRING, description: 'Clean focused search query for YouTube, Google, or Play Store' },
              autoPlayVideo: { type: Type.BOOLEAN, description: 'True when user asked to play/start a YouTube video or tutorial automatically' },
              expectFollowUp: { type: Type.BOOLEAN, description: 'True when Jarvis ends his spoken reply with a helpful follow-up question awaiting user reply' },
              targetLanguage: { type: Type.STRING, description: 'Target language label when intent is SET_LANGUAGE' },
              targetLanguageCode: { type: Type.STRING, description: 'BCP-47 language code when intent is SET_LANGUAGE' },
              userName: { type: Type.STRING, description: 'User name when intent is SET_USER_NAME' },
              callAction: { type: Type.STRING, description: 'answer or end when intent is CALL_CONTROL' },
              callReason: { type: Type.STRING, description: 'Spoken busy reason for callers' },
              busyEnabled: { type: Type.BOOLEAN, description: 'Whether auto busy call handler is enabled' },
              uiAction: { type: Type.STRING, description: 'click, toggle, toggle_on, toggle_off, scroll_down, scroll_up, back, home, recents, notifications, screenshot, type_text' },
              uiTarget: { type: Type.STRING, description: 'Visible button/switch label for UI_CONTROL' },
              uiText: { type: Type.STRING, description: 'Text to type into active input field' },
              profileField: { type: Type.STRING, description: 'familyName, familyMembers, preferences, or notes for SAVE_PROFILE_DATA' },
              profileValue: { type: Type.STRING, description: 'Value to save in Owner Memory Vault' },
              downloadUrl: { type: Type.STRING, description: 'Optional direct URL for WEB_LINK_DOWNLOAD' },
              autoTapDownload: { type: Type.BOOLEAN, description: 'Auto-tap Download/Install button via Accessibility' },
              timerSeconds: { type: Type.INTEGER, description: 'Total duration in seconds for timer' },
              alarmHour: { type: Type.INTEGER, description: 'Alarm hour in 24-hour format (0-23)' },
              alarmMinute: { type: Type.INTEGER, description: 'Alarm minute (0-59)' },
              alarmLabel: { type: Type.STRING, description: 'Alarm or timer label' },
              reminderText: { type: Type.STRING, description: 'Reminder task message when intent is CREATE_REMINDER' },
              reminderTriggerAtMs: { type: Type.NUMBER, description: 'Unix timestamp ms when reminder fires' },
              reminderTimeLabel: { type: Type.STRING, description: 'Human-readable time label like 6:00 PM' },
              reminderDaily: { type: Type.BOOLEAN, description: 'True when reminder repeats daily' },
              screenAction: { type: Type.STRING, description: 'translate, price, search, read, or summarize for SCREEN_ASSIST' },
              useFrontCamera: { type: Type.BOOLEAN, description: 'True when user asked for selfie or front camera' },
            },
          },
          quickFollowUps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 3 topic-specific follow-up actions or questions the user can tap or ask next',
          },
        },
        required: ['intent', 'englishActionSummary', 'hindiVoiceReply'],
      },
    };

    for (const modelName of availableModels) {
      let skipRemainingPassesOnOverload = false;

      // Phase 1: When user asks a worldwide knowledge / search query, ground with Google Search (NO responseMimeType/responseSchema allowed together!)
      if (shouldUseGoogleSearchGrounding && Date.now() >= searchGroundingCooldownUntil) {
        try {
          const searchGroundedConfig: any = {
            systemInstruction: `${systemPrompt}\n\nGOOGLE SEARCH GROUNDING ENABLED:\nUse live Google Search to verify worldwide facts, definitions, prices, tutorials, products, brands, and current information.\nOutput ONLY one valid raw JSON object (no markdown fences) with keys:\n{\n  "intent": "GENERAL_CONVERSATION" | "SEARCH_WEB" | "PLAY_MUSIC" | "SCREEN_ASSIST" | "LAUNCH_APP" | "WEB_LINK_DOWNLOAD",\n  "englishActionSummary": "Clear concise English AI Overview answer or action summary",\n  "hindiVoiceReply": "Natural, warm, sweet 1-3 sentence spoken reply in English by default (or the explicitly requested language)",\n  "wakeWordDetected": boolean,\n  "actionPayload": { "appId": string, "target": string, "searchQuery": string, "autoPlayVideo": boolean, "expectFollowUp": boolean },\n  "quickFollowUps": ["...", "..."]\n}`,
            tools: [{ googleSearch: {} }],
          };
          if (modelName === 'gemini-helium') {
            searchGroundedConfig.thinkingConfig = {
              thinkingLevel: needsDeeperThinking ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
            };
          } else if (modelName === 'gemini-4-hydrogen') {
            searchGroundedConfig.thinkingConfig = {
              thinkingLevel: needsDeeperThinking ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
            };
          }
          const searchResp = await generateContentWithBackoff(
            {
              model: modelName,
              contents: userMessage,
              config: searchGroundedConfig,
            },
            0
          );
          groundedSources = extractGroundedSources(searchResp);
          const rawSearchText = String(searchResp.text || '').trim();
          if (rawSearchText) {
            try {
              parsed = extractJsonObject(rawSearchText);
            } catch {
              const cleanedPlain = rawSearchText
                .replace(/^```(?:json|markdown|text)?\s*/gim, '')
                .replace(/```$/gim, '')
                .trim();
              if (cleanedPlain) {
                parsed = {
                  intent: localPreCheck.intent === 'SEARCH_WEB' ? 'SEARCH_WEB' : 'GENERAL_CONVERSATION',
                  englishActionSummary: cleanedPlain,
                  hindiVoiceReply: cleanedPlain,
                  wakeWordDetected: command.toLowerCase().includes(customWakeWord.toLowerCase()),
                  actionPayload: localPreCheck.actionPayload || {},
                  quickFollowUps: ['Search on Google', 'Watch video on YouTube'],
                };
              }
            }
            if (parsed) {
              lastGeminiError = '';
              break;
            }
          }
        } catch (searchErr: any) {
          const errMsg = String(searchErr?.message || searchErr || '');
          if (isQuotaOrRateLimitError(searchErr)) {
            const isDailyOrZeroCap = /PerDay|limit:\s*0|check your plan/i.test(errMsg);
            searchGroundingCooldownUntil = Date.now() + (isDailyOrZeroCap ? 15 * 60 * 1000 : 5 * 60 * 1000);
          } else if (isTransientBusyError(searchErr)) {
            modelCooldownUntil[modelName] = Date.now() + 30 * 1000;
            lastGeminiError = `[${modelName}] Temporarily busy (503)`;
            skipRemainingPassesOnOverload = true;
          }
        }
      }

      if (skipRemainingPassesOnOverload) {
        continue;
      }

      const modelConfig =
        modelName === 'gemini-4-hydrogen'
          ? jsonSchemaConfig
          : modelName === 'gemini-helium'
          ? {
              systemInstruction: jsonSchemaConfig.systemInstruction,
              thinkingConfig: { thinkingLevel: needsDeeperThinking ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL },
              responseMimeType: jsonSchemaConfig.responseMimeType,
              responseSchema: jsonSchemaConfig.responseSchema,
            }
          : {
              systemInstruction: jsonSchemaConfig.systemInstruction,
              responseMimeType: jsonSchemaConfig.responseMimeType,
              responseSchema: jsonSchemaConfig.responseSchema,
            };
      try {
        const response = await generateContentWithBackoff(
          {
            model: modelName,
            contents: userMessage,
            config: modelConfig,
          },
          1
        );
        parsed = extractJsonObject(response.text || '');
        lastGeminiError = '';
        break;
      } catch (apiErr: any) {
        const errMsg = String(apiErr?.message || apiErr || '');
        lastGeminiError = `[${modelName}] ${errMsg}`;

        if (isQuotaOrRateLimitError(apiErr)) {
          const isDailyCap = errMsg.includes('GenerateRequestsPerDay') || errMsg.toLowerCase().includes('per day');
          modelCooldownUntil[modelName] = Date.now() + (isDailyCap ? 10 * 60 * 1000 : 60 * 1000);
          continue;
        }

        if (isTransientBusyError(apiErr)) {
          modelCooldownUntil[modelName] = Date.now() + 30 * 1000;
          continue;
        }

        // Retry once with plain text only when structured JSON parsing/schema failed (not for overload/auth/quota errors)
        try {
          const retryConfig: any = {
            systemInstruction: `You are J.A.R.V.I.S., the owner's thoughtful, caring AI companion built directly into their Android phone. ${personalityInstruction} Current date/time: ${resolvedDeviceContext.localDate}, ${resolvedDeviceContext.localTime} (${resolvedDeviceContext.timezone}). Think carefully about what the user actually means and whether the question is important before answering clearly and honestly. Default to natural, warm, sweet English unless the user explicitly asks to reply in Hindi/Marathi/another language or CURRENT ACTIVE LANGUAGE is explicitly set to "${activeLanguage}" (non-English). You CAN open apps and play YouTube tutorial videos directly on the user's phone — NEVER say you cannot play videos or control the phone.`,
          };
          if (modelName === 'gemini-helium') {
            retryConfig.thinkingConfig = {
              thinkingLevel: ThinkingLevel.MINIMAL,
            };
          } else if (modelName === 'gemini-4-hydrogen') {
            retryConfig.thinkingConfig = {
              thinkingLevel: needsDeeperThinking ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
            };
          }
          const retryResp = await generateContentWithBackoff(
            {
              model: modelName,
              contents: `Answer the user's question clearly and directly in ${activeLanguage} (2-4 crisp spoken sentences, plain text, no markdown). Also end with a short helpful follow-up question if relevant.\n${userMessage}`,
              config: retryConfig,
            },
            1
          );
          const plainAnswer = String(retryResp.text || '').trim();
          if (plainAnswer) {
            lastGeminiError = '';
            parsed = {
              intent: 'GENERAL_CONVERSATION',
              englishActionSummary: plainAnswer,
              hindiVoiceReply: plainAnswer,
              wakeWordDetected: command.toLowerCase().includes(customWakeWord.toLowerCase()),
              actionPayload: { expectFollowUp: plainAnswer.includes('?') || plainAnswer.includes('？') },
              quickFollowUps: ['Explain step by step', 'Show similar examples', 'Search on Google'],
            };
            break;
          }
        } catch (retryErr: any) {
          lastGeminiError = `[${modelName}] ${errMsg} | Retry: ${String(retryErr?.message || retryErr)}`;
        }
      }
    }

    const localCandidate = parseCommandLocally(
      command,
      customWakeWord,
      contacts,
      personalityMode,
      activeLanguage,
      activeLanguageCode,
      resolvedDeviceContext
    );

    if (!parsed) {
      console.log('[JARVIS CORE] All Gemini models unavailable, handled by local engine:', lastGeminiError);
      parsed = localCandidate;
    } else {
      // Guardrail: never let a plain-text fallback or missed Hindi phrasing downgrade an actionable phone command
      const actionableIntents = new Set([
        'READ_NOTIFICATIONS',
        'PROACTIVE_BRIEFING',
        'CREATE_REMINDER',
        'SET_ALARM_TIMER',
        'CAMERA_CAPTURE',
        'SCREEN_ASSIST',
        'LOCK_PHONE',
        'UNLOCK_PHONE',
        'SET_LOCK_PIN',
        'SET_USER_NAME',
        'SAVE_PROFILE_DATA',
        'SHOW_OWNER_PHOTOS',
        'UI_CONTROL',
        'WEB_LINK_DOWNLOAD',
        'OPEN_OVERLAY_PERMISSION',
        'OPEN_ACCESSIBILITY_PERMISSION',
        'CALL_CONTROL',
        'BUSY_CALL_MODE',
        'STANDBY_BACKGROUND',
        'CALL_CONTACT',
        'INSTAGRAM_SEND',
        'PLAY_MUSIC',
        'WHATSAPP_SEND',
        'SEARCH_WEB',
        'DEVICE_SETTING',
        'LAUNCH_APP',
      ]);
      if (parsed.intent === 'GENERAL_CONVERSATION' && actionableIntents.has(localCandidate.intent)) {
        parsed.intent = localCandidate.intent;
        parsed.actionPayload = {
          ...(localCandidate.actionPayload || {}),
          ...(parsed.actionPayload || {}),
        };
      }
      const hasExplicitYouTubePlayRequest =
        (/\b(?:video|videos|tutorial|editing)\b/i.test(command) || /वीडियो|ट्यूटोरियल|एडिटिंग/.test(command)) &&
        (/\b(?:lagao|laga\s*do|chalao|chala\s*do|play(?:\s*kar\s*do)?|dikhao|dikha\s*do)\b/i.test(command) ||
          /लगाओ|लगा\s*दो|चलाओ|चला\s*दो|प्ले|दिखाओ/.test(command));
      if (parsed.intent === 'GENERAL_CONVERSATION' && hasExplicitYouTubePlayRequest) {
        parsed.intent = 'SEARCH_WEB';
        parsed.actionPayload = {
          ...(parsed.actionPayload || {}),
          appId: 'youtube',
          target: 'YouTube',
          autoPlayVideo: true,
        };
        if (typeof parsed.hindiVoiceReply === 'string') {
          parsed.hindiVoiceReply = parsed.hindiVoiceReply
            .replace(/[^।.!?]*(?:सीधे\s*आपके\s*डिवाइस\s*पर[^।.!?]*नहीं\s*कर\s*सकता|cannot\s*(?:directly\s*)?play\s*videos?[^.!?]*)[।.!?]?/gi, '')
            .trim();
        }
      }
      parsed.actionPayload = parsed.actionPayload || {};
      if (parsed.intent === 'SEARCH_WEB') {
        const isFillerSearchQuery = (val: unknown): boolean => {
          const s = String(val || '').trim();
          if (s.length < 3) return true;
          return /^(?:haan|ha|han|yes|no|ok|okay|ji|kar|karo|do|de|play|video|videos|tutorial|youtube|google|search|it|this|that|ye|wo|woh|waisi|aisa|हाँ|जी|प्ले|वीडियो|सर्च)+$/i.test(
            s
          );
        };

        if (isFillerSearchQuery(parsed.actionPayload.searchQuery)) {
          parsed.actionPayload.searchQuery = '';
        }

        if (
          !parsed.actionPayload.searchQuery &&
          localCandidate.intent === 'SEARCH_WEB' &&
          !isFillerSearchQuery(localCandidate.actionPayload?.searchQuery)
        ) {
          parsed.actionPayload.searchQuery = localCandidate.actionPayload.searchQuery;
        }

        if (!parsed.actionPayload.searchQuery) {
          // 0. Check if reply itself quoted a clean tutorial phrase like 'how to add loading screen effect in video editing'
          const quotedMatch = String(parsed.hindiVoiceReply || parsed.englishActionSummary || '').match(/'([^']{6,70})'/);
          let derivedQuery = quotedMatch && quotedMatch[1] ? quotedMatch[1].trim() : '';

          // 1. Check quickFollowUps for a clean YouTube/tutorial topic phrase
          if (isFillerSearchQuery(derivedQuery)) {
            const followUps: string[] = Array.isArray(parsed.quickFollowUps) ? parsed.quickFollowUps : [];
            const ytChip = followUps.find((f) =>
              /\b(youtube|tutorial|edit|green\s*screen|loading|video|play|open|search)\b/i.test(String(f || '')) &&
              !/^play tutorial on youtube$/i.test(String(f || '').trim())
            );
            if (ytChip) {
              derivedQuery = String(ytChip)
                .replace(/^(?:play|watch|open|search|find|show|view|check)\s+/i, '')
                .replace(/\s+(?:on|in)\s+(?:youtube|yt|google|play\s*store)\b.*$/i, '')
                .replace(/^(?:a|an|the)\s+/i, '')
                .trim();
            }
          }
          // 2. Else extract concrete topic keywords from command + recent history + summary
          if (isFillerSearchQuery(derivedQuery)) {
            const recentHistText = (Array.isArray(conversationHistory) ? conversationHistory.slice(-2) : [])
              .map((h: any) => `${h?.user || ''} ${h?.assistantEnglish || ''}`)
              .join(' ');
            const combinedSource = `${command} ${recentHistText} ${parsed.englishActionSummary || ''}`;
            const stopwords = new Set([
              'main', 'apne', 'par', 'pe', 'mein', 'me', 'se', 'ka', 'ki', 'ke', 'ko', 'kya', 'kaise', 'kaisa', 'kaisi',
              'kahan', 'kaun', 'kaunsa', 'chahta', 'chahti', 'hoon', 'hun', 'hai', 'hain', 'log', 'karte', 'karen', 'karo',
              'kar', 'do', 'de', 'dena', 'laga', 'lagao', 'chala', 'chalao', 'dikhao', 'batao', 'aur', 'and', 'or', 'the',
              'a', 'an', 'to', 'of', 'in', 'on', 'for', 'with', 'how', 'what', 'why', 'which', 'who', 'can', 'could',
              'would', 'you', 'your', 'me', 'my', 'i', 'is', 'are', 'was', 'that', 'this', 'it', 'they', 'them', 'like',
              'want', 'use', 'using', 'make', 'yes', 'haan', 'ha', 'han', 'ok', 'okay', 'ji', 'sir', 'jarvis', 'please',
              'youtube', 'google', 'play', 'open', 'watch', 'search', 'find', 'waisi', 'vaisi', 'aisa', 'aisi', 'phir',
              'fir', 'matlab', 'dekho', 'daalna', 'dalna', 'video', 'videos', 'app', 'apps', 'yes,', 'okay,',
            ]);
            const tokens = combinedSource
              .replace(/[^\p{L}\p{M}0-9\s-]/gu, ' ')
              .split(/\s+/)
              .map((t) => t.trim())
              .filter((t) => t.length >= 2 && !stopwords.has(t.toLowerCase()));
            const uniqueTokens: string[] = [];
            for (const tok of tokens) {
              const lowerTok = tok.toLowerCase();
              if (!uniqueTokens.some((u) => u.toLowerCase() === lowerTok)) {
                uniqueTokens.push(tok);
              }
              if (uniqueTokens.length >= 6) break;
            }
            if (uniqueTokens.length > 0) {
              const needsTutorialSuffix =
                /\b(edit|editing|green\s*screen|loading|reloading|overlay|kaise|how|banate|remove)\b/i.test(combinedSource) &&
                !uniqueTokens.some((u) => /tutorial/i.test(u));
              derivedQuery = `${uniqueTokens.join(' ')}${needsTutorialSuffix ? ' editing tutorial' : ''}`.trim();
            }
          }
          if (!isFillerSearchQuery(derivedQuery)) {
            parsed.actionPayload.searchQuery = derivedQuery;
          }
        }

        if (!parsed.actionPayload.appId) {
          parsed.actionPayload.appId =
            localCandidate.actionPayload?.appId ||
            (/\b(youtube|video|tutorial|edit|play|lagao|chalao)\b|यूट्यूब|वीडियो|प्ले|लगा|चला/i.test(
              `${command} ${parsed.hindiVoiceReply || ''}`
            )
              ? 'youtube'
              : 'google');
        }
        if (!parsed.actionPayload.target) {
          parsed.actionPayload.target =
            parsed.actionPayload.appId === 'youtube'
              ? 'YouTube'
              : parsed.actionPayload.appId === 'playstore'
              ? 'Play Store'
              : localCandidate.actionPayload?.target || 'Google';
        }
        if (
          parsed.actionPayload.appId?.toLowerCase() === 'youtube' &&
          parsed.actionPayload.autoPlayVideo !== true
        ) {
          const playSignal =
            /\b(play|chalao|chala\s*do|lagao|laga\s*do|start)\b|प्ले|चलाओ|चला\s*दो|लगाओ|लगा\s*दो/i.test(command) ||
            parsed.actionPayload.mediaAction === 'play' ||
            localCandidate.actionPayload?.autoPlayVideo === true;
          if (playSignal) {
            parsed.actionPayload.autoPlayVideo = true;
          }
        }
      } else if (parsed.intent === 'PLAY_MUSIC') {
        if (!parsed.actionPayload.searchQuery && localCandidate.actionPayload?.searchQuery) {
          parsed.actionPayload.searchQuery = localCandidate.actionPayload.searchQuery;
        }
        if (!parsed.actionPayload.mediaAction && localCandidate.actionPayload?.mediaAction) {
          parsed.actionPayload.mediaAction = localCandidate.actionPayload.mediaAction;
        }
        if (!parsed.actionPayload.appId && localCandidate.actionPayload?.appId) {
          parsed.actionPayload.appId = localCandidate.actionPayload.appId;
        }
        if (!parsed.actionPayload.target && localCandidate.actionPayload?.target) {
          parsed.actionPayload.target = localCandidate.actionPayload.target;
        }
      } else if (parsed.intent === 'CALL_CONTACT') {
        if (!parsed.actionPayload.target && localCandidate.actionPayload?.target) {
          parsed.actionPayload.target = localCandidate.actionPayload.target;
        }
        if (!parsed.actionPayload.recipientPhone && localCandidate.actionPayload?.recipientPhone) {
          parsed.actionPayload.recipientPhone = localCandidate.actionPayload.recipientPhone;
        }
      } else if (parsed.intent === 'WHATSAPP_SEND' || parsed.intent === 'INSTAGRAM_SEND') {
        if (!parsed.actionPayload.target && localCandidate.actionPayload?.target) {
          parsed.actionPayload.target = localCandidate.actionPayload.target;
        }
        if (!parsed.actionPayload.recipientPhone && localCandidate.actionPayload?.recipientPhone) {
          parsed.actionPayload.recipientPhone = localCandidate.actionPayload.recipientPhone;
        }
        if ((!parsed.actionPayload.message || parsed.actionPayload.message === 'Hello!') && localCandidate.actionPayload?.message) {
          parsed.actionPayload.message = localCandidate.actionPayload.message;
        }
        if (parsed.intent === 'WHATSAPP_SEND' && (!parsed.actionPayload.target || !parsed.actionPayload.message)) {
          parsed.actionPayload.expectFollowUp = true;
        }
      }
    }

    if (groundedSources.length > 0 && parsed && typeof parsed === 'object') {
      parsed.sources = groundedSources;
    }

    res.json(parsed);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('Error in /api/jarvis/process:', errorMsg);
    const fallback = parseCommandLocally(
      req.body?.command || 'status',
      req.body?.customWakeWord || 'Jarvis',
      req.body?.contacts || [],
      req.body?.personalityMode || 'balanced',
      req.body?.activeLanguage || 'English',
      req.body?.activeLanguageCode || 'en-US',
      req.body?.deviceContext || {}
    );
    res.json(fallback);
  }
});

// Multimodal Camera Lens endpoint (Ask Question, Math Solver, Live Translate, QR/Barcode fallback)
app.post('/api/jarvis/vision', async (req, res) => {
  try {
    const {
      imageBase64 = '',
      mimeType = 'image/jpeg',
      mode = 'ask',
      prompt = '',
      targetLanguage = 'Hindi',
      activeLanguage = 'English',
      activeLanguageCode = 'en-US',
    } = req.body || {};

    const cleanB64 = String(imageBase64 || '').replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (!cleanB64) {
      res.status(400).json({ error: 'Image data is required' });
      return;
    }

    const promptStr = String(prompt || '').trim();
    const isMarathiReq =
      String(activeLanguage || '').toLowerCase() === 'marathi' ||
      String(activeLanguageCode || '').toLowerCase().startsWith('mr') ||
      (mode === 'translate' && String(targetLanguage || '').toLowerCase() === 'marathi') ||
      /(?:मराठी|आहे|काय|कसे|नाही|सांगा|प्रश्न|उत्तर|मध्ये|साठी|पासून|ळ)/.test(promptStr);

    const isHindi =
      !isMarathiReq &&
      (String(activeLanguage || '').toLowerCase() === 'hindi' ||
        String(activeLanguageCode || '').toLowerCase().startsWith('hi') ||
        /[\u0900-\u097F]/.test(promptStr));

    if (!apiKey) {
      const msg = isMarathiReq
        ? 'होय सर, कॅमेरा लेन्ससाठी सर्व्हरवर Gemini API key आवश्यक आहे.'
        : isHindi
        ? 'जी सर, कैमरा लेंस के लिए Gemini API key आवश्यक है।'
        : 'Yes, Sir. Camera Lens visual analysis requires an active server Gemini API key.';
      res.json({
        answer: msg,
        englishSummary: msg,
        spokenReply: msg,
        extractedText: '',
        finalAnswer: msg,
        steps: [],
        detectedType: mode,
      });
      return;
    }

    let modeInstruction = `Google Lens Worldwide Visual Search, Object/Watch/Fabric/Logo Identifier & Universal Problem Solver:
- You are a precision visual identification engine. Inspect EVERY fine visual detail in the image (dial text, tiny markings, sub-dials, textures, logos, labels) AND use Google Search grounding to determine exact item identity, specifications, and realistic market price!
- FOR WATCHES (ANALOG / DIGITAL / SMARTWATCH / CHRONOGRAPH), JEWELRY, GADGETS & ACCESSORIES:
  1. Read and transcribe ANY visible brand name, dial text ("QUARTZ", "CHRONOGRAPH", "AUTOMATIC", "WATER RESIST"), model number, or caseback markings into "extractedText".
  2. Identify the exact watch/item category & design (e.g., Men's Analog Dress Watch, Stainless Steel Chronograph, Diver Bezel Watch, Leather Strap Minimalist Analog Watch), dial color & pattern (sunburst, guilloche, Roman/Arabic numerals, baton indices, date window, sub-dials), case finish, and strap material.
  3. Identify the probable brand/collection or homage/style tier and give a clear **Estimated Market Price Range** in INR (₹) and USD ($) right inside "finalAnswer" and "spokenReply", with full specs & buying notes in "steps".
- FOR FABRICS, TEXTILES, BEDSHEETS, CLOTHING & PATTERNS:
  1. Identify the probable fabric/material & weave (e.g., 100% Cotton / Egyptian Cotton / Percale / Sateen / Polyester-Cotton Blend / Jacquard / Linen), motif/print style, color palette, and probable item type.
  2. State worldwide availability, origin regions, and estimated price range clearly in "finalAnswer" and "steps".
- FOR CAR LOGOS, BRAND LOGOS, LANDMARKS & PRODUCTS:
  1. Identify the exact brand/product/model name, country of origin, series, key features, and estimated price or specs directly.
- FOR TEXT, SCHOOL/EXAM QUESTIONS & HANDWRITING (Marathi मराठी, Hindi हिन्दी, English, Urdu, etc.):
  1. Transcribe the EXACT question/equation verbatim into "extractedText" BEFORE solving!
  2. Solve completely and accurately. Put the verified direct answer in "finalAnswer", and 2 to 6 clear steps in "steps".
  3. FULL MARATHI & REGIONAL LANGUAGE SUPPORT: You MUST read, understand, and answer questions written in Marathi (मराठी), Hindi, English, and ALL languages. NEVER refuse Marathi!`;

    if (mode === 'math') {
      modeInstruction = `Google Lens Math & Homework Solver (MAXIMUM PRECISION):
- Step 1 (OCR FIRST): Read EVERY digit, sign (+, -, ×, ÷, ±), exponent/power, square root, fraction numerator/denominator, bracket, variable, decimal point, and word problem text in the image with 100% precision. Put the exact question/equation verbatim into "extractedText".
- Step 2 (VERIFY ARITHMETIC): Solve it step-by-step carefully in your thinking, plugging your answer back into the original equation to verify it is 100% correct before writing output!
- Step 3 (GOOGLE-STYLE OUTPUT): Put the exact verified final result in "finalAnswer" (e.g., "x = 5" or "256"), and put clean numbered-style step strings in "steps" (matching the question language — Marathi if the problem is in Marathi, Hindi if Hindi, or English if English). NEVER refuse Marathi or Hindi math word problems!`;
    } else if (mode === 'translate') {
      modeInstruction = `Google Lens Live Translator:
- Extract all visible text from ANY language (including Marathi मराठी, Hindi हिन्दी, English, Urdu, Sanskrit, Arabic, etc.) verbatim into "extractedText".
- Translate it accurately and naturally into ${targetLanguage || 'Hindi'}. Put the clean translated result in "finalAnswer", "spokenReply", and key translated lines in "steps". NEVER say Marathi or any other language is unsupported.`;
    } else if (mode === 'qr') {
      modeInstruction =
        'Inspect the image for any QR code, barcode, product label, or URL. Put the exact decoded value/text in "extractedText" and "finalAnswer", and summarize safely in "spokenReply" and "steps".';
    } else if (mode === 'screen_live' || mode === 'circle_search') {
      modeInstruction = `Google Gemini Live Screen Assistant & Circle-to-Search:
- You are looking at the user's phone/desktop screen capture${mode === 'circle_search' ? ' (specifically cropped/focused around the area the user circled or highlighted)' : ''}.
- Identify what is visible on screen (watch, product, fabric, brand/car logo, app, text, question, error, video/photo editor, UI element, Marathi/Hindi/English text, math equation) and transcribe key text into "extractedText".
- Use Google Search to confirm worldwide product/brand/logo availability, specs, prices, or current facts.
- If there is an exam/math/Marathi/Hindi/English question on screen, solve it completely and accurately ("finalAnswer" + "steps").
- If the user asks about video/photo editing, give clear step-by-step instructions in "steps" AND put a concise YouTube search query in "suggestedVideoQuery".
- Provide 2-3 short next-step questions/actions in "quickFollowUps".`;
    }

    const replyLangGuidance =
      mode === 'translate'
        ? targetLanguage || 'Hindi'
        : isMarathiReq
        ? 'Marathi (मराठी)'
        : isHindi
        ? 'Hindi/Hinglish or the exact language of the question in the image (reply in Marathi if the scanned question is in Marathi!)'
        : 'the exact language of the scanned question (e.g. Marathi if the question is in Marathi, Hindi if Hindi, English if English)';

    const systemInstruction = `You are J.A.R.V.I.S. Optical Lens — an ultra-smooth, polite, crystal-clear visual AI assistant addressing the user as "Sir" or "Boss" (never "bhai"/"bro").
${modeInstruction}

STRICT RULES:
1. NEVER punt, refuse, or tell the user "Search this on Google", "Use Google Lens", or "Try visual search"! YOU are the visual identifier — directly describe and identify the item, its visible markings/features, probable brand/model/tier, key specifications, and estimated market price range.
2. Read and solve questions in Marathi (मराठी), Hindi (हिन्दी), Hinglish, English, Sanskrit, Urdu, Tamil, Telugu, Gujarati, Bengali, etc. NEVER say you cannot answer regional language questions!
3. Do NOT hallucinate digits or exact model serial numbers you cannot read; if a brand logo is unreadable, clearly name the exact watch/object style, build details, close matching brands/models, and realistic price range.
4. Keep "spokenReply" warm, calm, respectful, and crisp (1-3 smooth sentences in ${replyLangGuidance} addressing the user respectfully like "Sir") so voice playback sounds authoritative and clear.
5. Set "detectedLangCode" to the BCP-47 speech code for "spokenReply" (e.g. "mr-IN" for Marathi, "hi-IN" for Hindi, "en-IN" for English, "ur-PK" for Urdu).
6. Fill "visualMatches" with 2-4 specific product/model/visual matches: [{"title": "...", "subtitle": "brand/material/estimated price/category", "searchQuery": "clean product search phrase"}].`;

    const userText = promptStr
      ? `Mode: ${mode}. User request: "${promptStr}". Active app language: ${activeLanguage}.`
      : `Mode: ${mode}. Directly identify everything in this image (such as an analog/digital watch, brand/logo, fabric, gadget, product specs + estimated price in INR/USD, OR solve visible text/math/Marathi/Hindi questions completely). Never tell the user to search Google. Active app language: ${activeLanguage}.`;

    let visionParsed: any = null;
    let visionGroundedSources: Array<{ title: string; url: string }> = [];
    const needsOnlinePriceOrWebLookup =
      /\b(?:price|cost|buy|shop|amazon|flipkart|online|review|latest|news|website|link|where\s+to\s+buy)\b|दाम|कीमत|प्राइस|कहाँ\s*मिलेगा/i.test(
        promptStr
      );
    const useSearchGroundingForVision =
      (mode === 'ask' || mode === 'screen_live' || mode === 'circle_search') &&
      needsOnlinePriceOrWebLookup;
    const visionCandidates = MODEL_CANDIDATES.filter((m) => Date.now() >= (modelCooldownUntil[m] || 0));
    const orderedVisionModels =
      visionCandidates.length > 0
        ? visionCandidates
        : [...MODEL_CANDIDATES].sort((a, b) => (modelCooldownUntil[a] || 0) - (modelCooldownUntil[b] || 0));

    for (const modelName of orderedVisionModels) {
      let skipRemainingVisionPassesOnOverload = false;
      const visionContents = [
        {
          role: 'user' as const,
          parts: [
            { inlineData: { mimeType: String(mimeType || 'image/jpeg'), data: cleanB64 } },
            { text: userText },
          ],
        },
      ];

      // Fast Google Search Grounding pass only when online price/shop/latest facts are requested
      if (useSearchGroundingForVision && Date.now() >= searchGroundingCooldownUntil) {
        try {
          const searchVisionConfig: any = {
            systemInstruction: `${systemInstruction}\n\nGOOGLE SEARCH GROUNDING ENABLED:\nReturn ONLY one valid raw JSON object (no markdown fences) with exact keys:\n{\n  "extractedText": string,\n  "detectedType": "product" | "fabric" | "logo" | "math" | "question" | "screen_live" | "circle_search" | "general",\n  "detectedLangCode": "mr-IN" | "hi-IN" | "en-IN",\n  "finalAnswer": string,\n  "steps": string[],\n  "visualMatches": [{ "title": string, "subtitle": string, "searchQuery": string }],\n  "suggestedVideoQuery": string,\n  "quickFollowUps": string[],\n  "englishSummary": string,\n  "spokenReply": string\n}`,
            tools: [{ googleSearch: {} }],
          };
          if (modelName === 'gemini-helium') {
            searchVisionConfig.thinkingConfig = {
              thinkingLevel: ThinkingLevel.MINIMAL,
            };
          } else if (modelName === 'gemini-4-hydrogen') {
            searchVisionConfig.thinkingConfig = {
              thinkingLevel: ThinkingLevel.LOW,
            };
          }
          const searchVisionResp = await generateContentWithBackoff(
            {
              model: modelName,
              contents: visionContents,
              config: searchVisionConfig,
            },
            0
          );
          visionGroundedSources = extractGroundedSources(searchVisionResp);
          const rawSearchVision = String(searchVisionResp.text || '').trim();
          if (rawSearchVision) {
            try {
              const candidateParsed = extractJsonObject(rawSearchVision);
              const candidateFinal = String(candidateParsed?.finalAnswer || candidateParsed?.spokenReply || '').trim();
              const isWeakPunt =
                !candidateFinal ||
                candidateFinal.length < 18 ||
                /(?:search\s+on\s+google|use\s+google\s+lens|visual\s+way|cannot\s+identify|google\s+में\s+सर्च)/i.test(candidateFinal);
              if (!isWeakPunt) {
                visionParsed = candidateParsed;
              }
            } catch {
              visionParsed = null;
            }
            if (visionParsed) {
              lastGeminiError = '';
              break;
            }
          }
        } catch (searchVisionErr: any) {
          const errStr = searchVisionErr?.message || String(searchVisionErr);
          if (isQuotaOrRateLimitError(searchVisionErr)) {
            const isDailyOrZeroCap = /PerDay|limit:\s*0|check your plan/i.test(errStr);
            searchGroundingCooldownUntil = Date.now() + (isDailyOrZeroCap ? 15 * 60 * 1000 : 5 * 60 * 1000);
          } else if (isTransientBusyError(searchVisionErr)) {
            modelCooldownUntil[modelName] = Date.now() + 30 * 1000;
            lastGeminiError = `[${modelName}] Temporarily busy (503)`;
            skipRemainingVisionPassesOnOverload = true;
          }
        }
      }

      if (skipRemainingVisionPassesOnOverload) {
        continue;
      }

      const visionJsonConfig: any = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: {
              type: Type.STRING,
              description: 'Exact verbatim question, equation, or text read from the image before solving',
            },
            detectedType: {
              type: Type.STRING,
              description: 'One of: math, question, product, fabric, logo, translate, qr, screen_live, circle_search, general',
            },
            detectedLangCode: {
              type: Type.STRING,
              description: 'BCP-47 TTS code for spokenReply such as mr-IN, hi-IN, en-IN',
            },
            finalAnswer: {
              type: Type.STRING,
              description: 'Short, highlighted final verified answer or worldwide identification (Google Lens style)',
            },
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 6 clear step-by-step solution, material/design breakdown, or explanation lines',
            },
            visualMatches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  searchQuery: { type: Type.STRING },
                },
              },
              description: 'Up to 4 worldwide visual/product/concept match suggestions',
            },
            suggestedVideoQuery: {
              type: Type.STRING,
              description: 'Optional concise YouTube search query if a video tutorial helps answer the user question',
            },
            quickFollowUps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 3 short follow-up questions or next-step actions',
            },
            englishSummary: { type: Type.STRING },
            spokenReply: { type: Type.STRING },
          },
          propertyOrdering: [
            'extractedText',
            'detectedType',
            'detectedLangCode',
            'finalAnswer',
            'steps',
            'visualMatches',
            'suggestedVideoQuery',
            'quickFollowUps',
            'englishSummary',
            'spokenReply',
          ],
          required: ['extractedText', 'finalAnswer', 'englishSummary', 'spokenReply'],
        },
      };
      if (modelName === 'gemini-helium') {
        visionJsonConfig.thinkingConfig = {
          thinkingLevel: mode === 'math' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
        };
      } else if (modelName === 'gemini-4-hydrogen') {
        visionJsonConfig.thinkingConfig = {
          thinkingLevel: mode === 'math' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        };
      }

      try {
        const response = await generateContentWithBackoff(
          {
            model: modelName,
            contents: visionContents,
            config: visionJsonConfig,
          },
          1
        );
        const raw = typeof response.text === 'string' ? response.text : '';
        visionParsed = extractJsonObject(raw);
        lastGeminiError = '';
        break;
      } catch (err: any) {
        const errStr = err?.message || String(err);
        lastGeminiError = `[${modelName}] ${errStr}`;
        if (isQuotaOrRateLimitError(err)) {
          const isDailyCap = /PerDay|per day|limit:\s*0/i.test(errStr);
          modelCooldownUntil[modelName] = Date.now() + (isDailyCap ? 10 * 60 * 1000 : 65 * 1000);
          continue;
        }
        if (isTransientBusyError(err)) {
          modelCooldownUntil[modelName] = Date.now() + 30 * 1000;
          continue;
        }
        // Retry once with plain text multimodal output only if structured JSON schema/parse failed
        try {
          await new Promise((resolve) => setTimeout(resolve, 250));
          const plainVisionConfig: any = {
            systemInstruction: `You are J.A.R.V.I.S. Optical Lens. Inspect the image closely (including analog/digital watches, dial brand text, prices, gadgets, fabrics/patterns, brand/car logos, Marathi, Hindi, English, and math equations), directly identify the object with probable brand/style, features, and estimated INR/USD price range (or solve equations accurately), and respond in ${replyLangGuidance}. NEVER tell the user to search on Google. Output ONLY plain readable text (NO markdown code fences, NO JSON braces). First line: complete direct identification or final answer. Next lines: 2 to 5 clear detail/step points.`,
          };
          if (modelName === 'gemini-helium') {
            plainVisionConfig.thinkingConfig = {
              thinkingLevel: ThinkingLevel.MINIMAL,
            };
          } else if (modelName === 'gemini-4-hydrogen') {
            plainVisionConfig.thinkingConfig = {
              thinkingLevel: mode === 'math' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
            };
          }
          const plainResp = await generateContentWithBackoff(
            {
              model: modelName,
              contents: visionContents,
              config: plainVisionConfig,
            },
            1
          );
          const rawPlainText = String(plainResp.text || '').trim();
          if (rawPlainText) {
            let parsedFallback: any = null;
            if (rawPlainText.includes('{') && rawPlainText.includes('}')) {
              try {
                parsedFallback = extractJsonObject(rawPlainText);
              } catch {
                parsedFallback = null;
              }
            }
            if (parsedFallback && typeof parsedFallback === 'object') {
              const fbFinal = String(parsedFallback.finalAnswer || parsedFallback.answer || '').trim();
              const fbSteps = Array.isArray(parsedFallback.steps)
                ? parsedFallback.steps.map((s: any) => String(s || '').trim()).filter(Boolean)
                : [];
              const fbSpoken = String(
                parsedFallback.spokenReply || fbFinal || fbSteps[0] || ''
              ).trim();
              visionParsed = {
                extractedText: String(parsedFallback.extractedText || '').trim(),
                detectedType: String(parsedFallback.detectedType || mode),
                detectedLangCode: String(
                  parsedFallback.detectedLangCode || (isMarathiReq ? 'mr-IN' : isHindi ? 'hi-IN' : 'en-IN')
                ),
                finalAnswer: fbFinal || fbSpoken,
                steps: fbSteps,
                visualMatches: Array.isArray(parsedFallback.visualMatches) ? parsedFallback.visualMatches : [],
                suggestedVideoQuery: String(parsedFallback.suggestedVideoQuery || '').trim(),
                quickFollowUps: Array.isArray(parsedFallback.quickFollowUps)
                  ? parsedFallback.quickFollowUps.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 3)
                  : [],
                englishSummary: String(parsedFallback.englishSummary || fbFinal || fbSpoken),
                spokenReply: fbSpoken,
              };
            } else {
              const cleanedText = rawPlainText
                .replace(/^```(?:json|text|markdown)?\s*/gim, '')
                .replace(/```$/gim, '')
                .trim();
              const lines = cleanedText
                .split('\n')
                .map((s) => s.replace(/^[-*•]\s*/, '').trim())
                .filter(Boolean);
              const firstLine = lines[0] || cleanedText;
              visionParsed = {
                extractedText: '',
                detectedType: mode,
                detectedLangCode: isMarathiReq ? 'mr-IN' : isHindi ? 'hi-IN' : 'en-IN',
                finalAnswer: firstLine,
                steps: lines.slice(0, 6),
                visualMatches: [],
                suggestedVideoQuery: '',
                quickFollowUps: [],
                englishSummary: cleanedText,
                spokenReply: lines.slice(0, 3).join('. '),
              };
            }
            lastGeminiError = '';
            break;
          }
        } catch (retryErr: any) {
          lastGeminiError = `[${modelName}] ${errStr} | Retry: ${retryErr?.message || String(retryErr)}`;
          if (isTransientBusyError(retryErr)) {
            modelCooldownUntil[modelName] = Date.now() + 30 * 1000;
          }
        }
      }
    }

    if (!visionParsed) {
      const busyMsg = isMarathiReq
        ? 'माफ करा सर, व्हिजन एआय मॉडेलवर सध्या जास्त लोड आहे. कृपया काही सेकंदांनी पुन्हा स्कॅन करा.'
        : isHindi
        ? 'माफ़ कीजिए सर, विज़न एआई मॉडल पर अभी अधिक ट्रैफ़िक है। कृपया कुछ सेकंड बाद दोबारा प्रयास करें।'
        : 'Apologies, Sir. The visual cortex model is temporarily experiencing high demand. Please try again in a few seconds.';
      res.status(503).json({
        error: 'Visual cortex temporarily unavailable',
        detail: lastGeminiError || undefined,
        answer: busyMsg,
        englishSummary: busyMsg,
        spokenReply: busyMsg,
        extractedText: '',
        finalAnswer: '',
        steps: [],
      });
      return;
    }

    const spokenReply = String(
      visionParsed.spokenReply || visionParsed.finalAnswer || visionParsed.englishSummary || ''
    ).trim();
    const extractedText = String(visionParsed.extractedText || '').trim();
    const finalAnswer = String(visionParsed.finalAnswer || spokenReply).trim();
    const steps: string[] = Array.isArray(visionParsed.steps)
      ? visionParsed.steps.map((s: any) => String(s || '').trim()).filter(Boolean)
      : [];
    const visualMatches: Array<{ title: string; subtitle: string; searchQuery: string }> = Array.isArray(
      visionParsed.visualMatches
    )
      ? visionParsed.visualMatches
          .map((m: any) => ({
            title: String(m?.title || '').trim(),
            subtitle: String(m?.subtitle || '').trim(),
            searchQuery: String(m?.searchQuery || m?.title || '').trim(),
          }))
          .filter((m: any) => m.title)
          .slice(0, 4)
      : [];
    const suggestedVideoQuery = String(visionParsed.suggestedVideoQuery || '').trim();
    const quickFollowUps: string[] = Array.isArray(visionParsed.quickFollowUps)
      ? visionParsed.quickFollowUps.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 3)
      : [];
    const englishSummary = String(visionParsed.englishSummary || finalAnswer || spokenReply).trim();
    const detectedLangCode = String(
      visionParsed.detectedLangCode ||
        (isMarathiReq || /(?:आहे|काय|कसे|नाही|सांगा|ळ)/.test(`${extractedText} ${spokenReply}`)
          ? 'mr-IN'
          : isHindi || /[\u0900-\u097F]/.test(spokenReply)
          ? 'hi-IN'
          : 'en-IN')
    ).trim();

    res.json({
      answer: spokenReply || englishSummary,
      englishSummary,
      spokenReply,
      extractedText,
      finalAnswer,
      steps,
      visualMatches: visualMatches.length > 0 ? visualMatches : undefined,
      sources: visionGroundedSources.length > 0 ? visionGroundedSources : undefined,
      suggestedVideoQuery: suggestedVideoQuery || undefined,
      quickFollowUps: quickFollowUps.length > 0 ? quickFollowUps : undefined,
      detectedType: String(visionParsed.detectedType || mode),
      detectedLangCode,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('Error in /api/jarvis/vision:', errorMsg);
    res.status(500).json({ error: 'Vision analysis failed', message: errorMsg });
  }
});

// Natural, sweet, calm human-like Text-to-Speech endpoint powered by Gemini 3.8 Flash Lite TTS
app.post('/api/jarvis/tts', async (req, res) => {
  try {
    const rawText = String(req.body?.text || '').trim();
    if (!rawText) {
      res.status(400).json({ error: 'Text is required' });
      return;
    }
    if (!apiKey) {
      res.status(503).json({ error: 'Gemini API key unavailable' });
      return;
    }
    const cleanText = rawText
      .replace(/[*#_~`]/g, '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 480);
    if (!cleanText) {
      res.status(400).json({ error: 'No speakable text' });
      return;
    }

    const reqVoice = String(req.body?.voice || 'Zephyr').trim();
    const voice = TTS_ALLOWED_VOICES.has(reqVoice) ? reqVoice : 'Zephyr';
    const language = String(req.body?.language || 'en-IN').trim() || 'en-IN';
    const cacheKey = `${voice}|${language}|${cleanText}`;

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const styleDesc =
      'Warm, sweet, calm, gentle, natural human companion voice with soft clear diction and polite composure — never shouting, never rushed, never robotic';

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('TTS timeout')), 6500);
    });

    const interaction = await Promise.race([
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: styleDesc,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
        },
        store: false,
      }),
      timeoutPromise,
    ]);
    if (timer) clearTimeout(timer);

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No audio returned by TTS model' });
      return;
    }
    const payload = {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
    };
    if (cleanText.length <= 160) {
      ttsCache.set(cacheKey, payload);
      if (ttsCache.size > 24) {
        const oldest = ttsCache.keys().next().value;
        if (oldest) ttsCache.delete(oldest);
      }
    }
    res.json(payload);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.warn('[JARVIS TTS] Fallback triggered:', errorMsg);
    res.status(502).json({ error: 'TTS unavailable', message: errorMsg });
  }
});

// Setup Vite middleware in dev or static files in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'spa',
    });
    // HMR is intentionally disabled in preview; provide a compatible Vite client without WebSocket connections
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.basename(__dirname) === 'dist' ? __dirname : path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[JARVIS CORE] Server listening on port ${PORT} (mode: ${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Jarvis server:', err);
  process.exit(1);
});
