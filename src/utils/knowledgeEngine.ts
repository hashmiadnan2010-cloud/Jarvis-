// Live Client-Side & Standalone APK Knowledge Engine
// Answers General Knowledge questions directly via Wikipedia, Infobox Incumbent extraction, DuckDuckGo & Instant Facts
// Works inside downloaded Android APKs without relying on AI Studio's cookie-gated dev preview URL.

import { OwnerProfile } from '../types/jarvis';
import { getStoredOwnerProfile } from './androidBridge';
import { solveAdvancedCalculation } from './mathEngine';

export interface KnowledgeAnswer {
  answer: string;
  source: 'curated' | 'wikipedia' | 'duckduckgo' | 'native';
}

const INSTANT_FACTS: Array<{ patterns: RegExp[]; en: string; hi: string }> = [
  {
    patterns: [
      /\b(prime\s*minister|pm)\s+(?:of\s+)?india\b/i,
      /^(?:who\s+is\s+(?:the\s+)?(?:current\s+)?)?(?:prime\s*minister|pm)\b(?!.*\b(?:uk|britain|england|canada|pakistan|japan|australia|israel|france|germany|italy|nepal|bangladesh|sri\s*lanka|china|russia)\b)/i,
      /भारत\s*के?\s*प्रधानमंत्री|प्रधानमंत्री\s*कौन/,
    ],
    en: 'The current Prime Minister of India is Narendra Modi (serving since May 2014).',
    hi: 'भारत के वर्तमान प्रधानमंत्री नरेंद्र मोदी हैं (मई 2014 से)।',
  },
  {
    patterns: [
      /\bpresident\s+(?:of\s+)?india\b/i,
      /^(?:who\s+is\s+(?:the\s+)?(?:current\s+)?)?president\b(?!.*\b(?:us|usa|united\s*states|america|china|russia|france|germany|pakistan|ukraine|brazil|turkey)\b)/i,
      /भारत\s*के?\s*राष्ट्रपति|राष्ट्रपति\s*कौन/,
    ],
    en: 'The current President of India is Droupadi Murmu (serving since July 2022).',
    hi: 'भारत की वर्तमान राष्ट्रपति द्रौपदी मुर्मू हैं।',
  },
  {
    patterns: [/\bcapital\s+(?:of\s+)?india\b/i, /भारत\s*की\s*राजधानी/],
    en: 'The capital of India is New Delhi.',
    hi: 'भारत की राजधानी नई दिल्ली है।',
  },
  {
    patterns: [/\bpresident\s+(?:of\s+)?(?:the\s+)?(?:us|usa|united\s*states|america)\b/i, /अमेरिका\s*के?\s*राष्ट्रपति/],
    en: 'The President of the United States is Donald Trump (inaugurated in January 2025).',
    hi: 'संयुक्त राज्य अमेरिका के राष्ट्रपति डोनाल्ड ट्रंप हैं।',
  },
  {
    patterns: [/\bceo\s+(?:of\s+)?google\b/i, /गूगल\s*के?\s*सीईओ/],
    en: 'The CEO of Google and Alphabet is Sundar Pichai.',
    hi: 'गूगल और अल्फाबेट के सीईओ सुंदर पिचाई हैं।',
  },
  {
    patterns: [/\bwho\s+(?:created|built|made|invented)\s+(?:jarvis|you)\b/i],
    en: 'In Marvel lore Tony Stark built J.A.R.V.I.S., and I am customized here as your personal AI assistant.',
    hi: 'मार्वल में टोनी स्टार्क ने जार्विस को बनाया था, और यहाँ मैं आपका पर्सनल AI असिस्टेंट हूँ।',
  },
  {
    patterns: [/\b(?:gravitation|gravitational\s+force|universal\s+gravitation)\b/i, /गुरुत्वाकर्षण/],
    en: 'Gravitation is the universal force of attraction acting between all objects with mass or energy, keeping planets in orbit and giving objects weight on Earth.',
    hi: 'गुरुत्वाकर्षण वह प्राकृतिक आकर्षण बल है जो द्रव्यमान वाले सभी पिंडों के बीच कार्य करता है और ग्रहों को कक्षा में रखता है।',
  },
  {
    patterns: [/\bgravity\b/i, /गुरुत्व/],
    en: 'Gravity is the natural force by which a planet or massive body pulls objects toward its center.',
    hi: 'गुरुत्व वह प्राकृतिक बल है जिससे पृथ्वी या कोई बड़ा पिंड वस्तुओं को अपने केंद्र की ओर खींचता है।',
  },
  {
    patterns: [/\bphotosynthesis\b/i, /प्रकाश\s*संश्लेषण/],
    en: 'Photosynthesis is the process by which green plants, algae, and some bacteria convert sunlight, water, and carbon dioxide into glucose and oxygen.',
    hi: 'प्रकाश संश्लेषण वह प्रक्रिया है जिससे हरे पौधे सूर्य के प्रकाश, पानी और कार्बन डाइऑक्साइड से भोजन (ग्लूकोज) और ऑक्सीजन बनाते हैं।',
  },
];

function stripQuestionFiller(raw: string): string {
  return raw
    .replace(/^(?:hey|hi|ok|please|tell\s+me|can\s+you\s+tell\s+me|do\s+you\s+know)\s+/i, '')
    .replace(/^(?:who\s+is|who\s+was|who\s+are|what\s+is|what\s+are|what\s+was|where\s+is|when\s+was|how\s+does|how\s+to|define|explain|about)\s+(?:the\s+|a\s+|an\s+)?/i, '')
    .replace(/^(?:current|present|new)\s+/i, '')
    .replace(/\b(?:right\s+now|currently|today|at\s+present|please|in\s+short)\b/gi, '')
    .replace(/(?:कौन\s*हैं?|क्या\s*है|कहाँ\s*है|कब\s*हुआ|के\s*बारे\s*में\s*बताओ|बताओ|बताइए)/g, ' ')
    .replace(/[?!।.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanWikiWikitextValue(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<ref[^/]*\/>/gi, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/['"`]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function trimToTwoSentences(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const sentences = clean.match(/[^.!?।]+[.!?।]+/g);
  if (sentences && sentences.length > 0) {
    return sentences.slice(0, 2).join(' ').trim();
  }
  return clean.slice(0, 260).trim();
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number = 2800): Promise<any | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    globalThis.clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    globalThis.clearTimeout(timer);
    return null;
  }
}

function isPersonalOrIncompleteQuery(raw: string, strippedSubject: string): boolean {
  const lower = raw.toLowerCase().trim();
  const subjLower = strippedSubject.toLowerCase().trim();
  if (!subjLower || subjLower.length < 3) return true;
  if (/^(?:what|what\s+is|who|who\s+is|where|when|why|how|tell\s+me|my|your|name|is|are|the|a|an|hai|hain|yeh|ye|matlab|movie\s+hai|song\s+hai|kya|kaun)$/i.test(lower)) {
    return true;
  }
  if (/^(?:name|my\s+name|your\s+name|me|i|hai|yeh|kya|matlab|movie|film|song|thing)$/i.test(subjLower)) {
    return true;
  }
  if (/\b(?:is|are|was|were|the|of|for|to|in|on|ka|ki|ke|hai)$/.test(lower)) {
    return true;
  }
  if (/\b(my|mine|me|am\s+i|your|yours)\b/i.test(lower) || /(?:मेरा|मेरी|मेरे|तुम्हारा|तुम्हारी|आपका|मैं\s+कौन)/.test(raw)) {
    return true;
  }
  return false;
}

function isHindiOrHinglishQuery(text: string, langCode: string): boolean {
  if (langCode.toLowerCase().startsWith('hi') || /[\u0900-\u097F]/.test(text)) return true;
  return /\b(?:mera|meri|mere|khandaan|parivar|tumhara|aapka|naam|kya|kaun|kahan|kab|kaise|batao|bataiye|kitne|baj|samay|hai|hain|ho|karo)\b/i.test(text);
}

export function resolveInstantKnowledgeAnswer(
  question: string,
  langCode: string = 'en-US',
  userName: string = '',
  ownerProfileArg?: OwnerProfile
): KnowledgeAnswer | null {
  const cleanQ = question.trim();
  if (!cleanQ || cleanQ.length < 3) return null;
  const lower = cleanQ.toLowerCase();
  const isHindi = isHindiOrHinglishQuery(cleanQ, langCode);
  const profile = ownerProfileArg || getStoredOwnerProfile();
  const savedName = (userName || profile.fullName || '').trim();

  // 0. Advanced math & unit calculation engine
  const mathAns = solveAdvancedCalculation(cleanQ, isHindi);
  if (mathAns) {
    return { answer: mathAns, source: 'curated' };
  }

  // 1. Family / Khandaan / Lineage queries
  if (
    /\b(?:khandaan|family\s+name|surname|lineage|clan|dynasty|pariva?r|mere\s+khandaan|my\s+family)\b/i.test(lower) ||
    /खानदान|परिवार\s*का\s*नाम/.test(cleanQ)
  ) {
    if (profile.familyName || profile.familyMembers) {
      const parts: string[] = [];
      if (profile.familyName) parts.push(isHindi ? `खानदान: ${profile.familyName}` : `Family/Khandaan: ${profile.familyName}`);
      if (profile.familyMembers) parts.push(isHindi ? `सदस्य: ${profile.familyMembers}` : `Members: ${profile.familyMembers}`);
      return {
        answer: isHindi ? `जी सर, ${parts.join('। ')}।` : `Of course, sir. ${parts.join('. ')}.`,
        source: 'curated',
      };
    }
    return {
      answer: isHindi
        ? 'सर, आपने अभी अपना खानदान या परिवार का नाम सेव नहीं किया है। आप बोलकर या Settings में इसे सेव कर सकते हैं।'
        : 'Sir, your family or khandaan name is not saved yet. Just say "My family name is ..." or add it in Voice Settings.',
      source: 'curated',
    };
  }

  // 2. Full Owner Dossier ("tell me about me", "what do you know about me", "mere baare mein batao")
  if (
    /\b(?:about\s+me|who\s+am\s+i|know\s+about\s+me|my\s+(?:profile|details|info|information)|mere\s+baare\s+mein|mere\s+bare\s+me)\b/i.test(lower) ||
    /मेरे\s*बारे\s*में|मेरी\s*जानकारी|मैं\s*कौन\s*हूँ/.test(cleanQ)
  ) {
    const bits: string[] = [];
    if (savedName) bits.push(isHindi ? `नाम: ${savedName}` : `Name: ${savedName}`);
    if (profile.familyName) bits.push(isHindi ? `खानदान: ${profile.familyName}` : `Family/Khandaan: ${profile.familyName}`);
    if (profile.familyMembers) bits.push(isHindi ? `परिवार: ${profile.familyMembers}` : `Family: ${profile.familyMembers}`);
    if (profile.preferences) bits.push(isHindi ? `पसंद व आदतें: ${profile.preferences}` : `Preferences: ${profile.preferences}`);
    if (profile.notes) bits.push(isHindi ? `नोट्स: ${profile.notes}` : `Notes: ${profile.notes}`);
    if (profile.photos?.length) bits.push(isHindi ? `मेमोरी वॉल्ट में ${profile.photos.length} फोटो सेव हैं` : `${profile.photos.length} owner photo(s) stored in vault`);

    if (bits.length > 0) {
      return {
        answer: isHindi ? `जी सर, आपकी पूरी जानकारी मेरे पास सुरक्षित है — ${bits.join('। ')}।` : `Here is your dossier, sir — ${bits.join('. ')}.`,
        source: 'curated',
      };
    }
  }

  if (
    /\b(?:what(?:'s|\s+is)?\s+my\s+name|tell\s+me\s+my\s+name|do\s+you\s+know\s+my\s+name|mera\s+(?:naam|name)\s+kya)\b/i.test(lower) ||
    /मेरा\s*(?:नाम|नेम)\s*क्या/.test(cleanQ)
  ) {
    if (savedName) {
      const famSuffix = profile.familyName
        ? isHindi
          ? ` (${profile.familyName} खानदान)`
          : ` of the ${profile.familyName} family`
        : '';
      return {
        answer: isHindi ? `जी सर, आपका नाम ${savedName}${famSuffix} है।` : `Your name is ${savedName}${famSuffix}, sir.`,
        source: 'curated',
      };
    }
    return {
      answer: isHindi
        ? 'सर, आपने अभी तक मुझे अपना नाम नहीं बताया है। कृपया बोलें "मेरा नाम ... है", मैं याद रखूँगा।'
        : 'I do not know your name yet, sir. Say "My name is ..." and I will remember it.',
      source: 'curated',
    };
  }

  if (
    /\b(?:what(?:'s|\s+is)?\s+your\s+name|who\s+are\s+you|tumhara\s+(?:naam|name)\s+kya|aap\s+kaun\s+ho)\b/i.test(lower) ||
    /तुम्हारा\s*नाम\s*क्या|आप\s*कौन\s*हैं/.test(cleanQ)
  ) {
    return {
      answer: isHindi
        ? 'मैं जार्विस हूँ, आपका पर्सनल AI असिस्टेंट और दोस्त।'
        : 'I am J.A.R.V.I.S., your personal AI assistant.',
      source: 'curated',
    };
  }

  for (const item of INSTANT_FACTS) {
    if (item.patterns.some((re) => re.test(cleanQ))) {
      return {
        answer: isHindi ? item.hi : item.en,
        source: 'curated',
      };
    }
  }
  return null;
}

export async function resolveLiveKnowledgeAnswer(
  question: string,
  langCode: string = 'en-US',
  userName: string = '',
  ownerProfileArg?: OwnerProfile
): Promise<KnowledgeAnswer | null> {
  const cleanQ = question.trim();
  if (!cleanQ || cleanQ.length < 3) return null;
  const isHindi = isHindiOrHinglishQuery(cleanQ, langCode);

  // 1. Instant deterministic factual & personal answers (0ms, works even offline)
  const instant = resolveInstantKnowledgeAnswer(cleanQ, langCode, userName, ownerProfileArg);
  if (instant) return instant;

  // 2. Live Wikipedia + Infobox Incumbent + DuckDuckGo Instant Answer (when internet is active)
  const subject = stripQuestionFiller(cleanQ);
  if (isPersonalOrIncompleteQuery(cleanQ, subject)) {
    return null;
  }

  const wikiHost = isHindi ? 'hi.wikipedia.org' : 'en.wikipedia.org';
  const encodedSubj = encodeURIComponent(subject);
  const encodedFull = encodeURIComponent(cleanQ);

  const isWhoIsOffice =
    /\b(who\s+is|current|incumbent)\b/i.test(cleanQ) ||
    /कौन\s*हैं?|वर्तमान/.test(cleanQ);

  try {
    const [ddgData, wikiSearchData] = await Promise.all([
      fetchJsonWithTimeout(
        `https://api.duckduckgo.com/?q=${encodedFull}&format=json&no_html=1&skip_disambig=1`,
        1200
      ),
      fetchJsonWithTimeout(
        `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodedSubj}&utf8=&format=json&origin=*&srlimit=4`,
        1350
      ),
    ]);

    const ddgAnswer = String(ddgData?.Answer || '').trim();
    if (ddgAnswer && ddgAnswer.length > 3 && !ddgAnswer.startsWith('<')) {
      return { answer: trimToTwoSentences(ddgAnswer), source: 'duckduckgo' };
    }
    const ddgAbstract = String(ddgData?.AbstractText || '').trim();
    if (ddgAbstract && ddgAbstract.length > 15 && !isWhoIsOffice) {
      return { answer: trimToTwoSentences(ddgAbstract), source: 'duckduckgo' };
    }

    const wantsMediaTopic = /\b(movie|film|cinema|song|album|music|track|web\s*series|tv\s*show|anime|actor|actress|director)\b/i.test(
      cleanQ
    );
    const isFilteredMediaHit = (titleStr: string, extractStr: string = ''): boolean => {
      if (wantsMediaTopic) return false;
      const tLow = titleStr.toLowerCase();
      const eLow = extractStr.toLowerCase();
      return (
        /\((?:[^)]*\b(?:film|movie|song|album|soundtrack|ep|single|tv\s*series|television|video\s*game)\b[^)]*)\)/.test(tLow) ||
        /\bis\s+a\s+(?:\d{4}\s+)?(?:indian|hindi|american|english|british|tamil|telugu|south\s+korean|korean|japanese|streaming|drama|comedy|action|thriller|romance|horror|science\s*fiction)?\s*(?:streaming\s+)?(?:film|movie|song|album|television\s*series|tv\s*series|web\s*series)\b/.test(
          eLow
        )
      );
    };

    const wikiHits: Array<{ title: string }> = Array.isArray(wikiSearchData?.query?.search)
      ? wikiSearchData.query.search
      : [];
    const candidateTitles: string[] = [];
    for (const h of wikiHits) {
      const t = String(h?.title || '').trim();
      if (t && !isFilteredMediaHit(t)) {
        candidateTitles.push(t);
      }
    }
    if (candidateTitles.length === 0) {
      candidateTitles.push(subject);
    }

    const encodedSubjTitle = encodeURIComponent(subject.replace(/\s+/g, '_'));
    const encodedPrimaryTitle = encodeURIComponent(candidateTitles[0].replace(/\s+/g, '_'));
    const [directSummary, searchSummary, revData] = await Promise.all([
      encodedSubjTitle !== encodedPrimaryTitle
        ? fetchJsonWithTimeout(`https://${wikiHost}/api/rest_v1/page/summary/${encodedSubjTitle}`, 1400)
        : Promise.resolve(null),
      fetchJsonWithTimeout(`https://${wikiHost}/api/rest_v1/page/summary/${encodedPrimaryTitle}`, 1500),
      isWhoIsOffice
        ? fetchJsonWithTimeout(
            `https://${wikiHost}/w/api.php?action=query&prop=revisions&rvprop=content&rvsection=0&titles=${encodeURIComponent(
              candidateTitles[0]
            )}&format=json&origin=*&rvslots=main`,
            1500
          )
        : Promise.resolve(null),
    ]);

    // Extract Wikipedia infobox incumbent / officeholder if this is an office/role page
    if (revData?.query?.pages) {
      const pageObj = Object.values(revData.query.pages)[0] as any;
      const wikitext: string =
        pageObj?.revisions?.[0]?.slots?.main?.['*'] ||
        pageObj?.revisions?.[0]?.['*'] ||
        '';
      const incMatch = wikitext.match(/\|\s*(?:incumbent|officeholder|leader_name1|ceo)\s*=\s*([^\n]+)/i);
      if (incMatch && incMatch[1]) {
        const person = cleanWikiWikitextValue(incMatch[1]);
        if (person && person.length >= 3 && person.length <= 60) {
          return {
            answer: isHindi
              ? `${subject}: ${person}।`
              : `The ${subject.replace(/^(?:the\s+)/i, '')} is ${person}.`,
            source: 'wikipedia',
          };
        }
      }
    }

    const directExtract = String(directSummary?.extract || '').trim();
    if (directExtract && directSummary?.type !== 'disambiguation' && !isFilteredMediaHit(subject, directExtract)) {
      return { answer: trimToTwoSentences(directExtract), source: 'wikipedia' };
    }

    const primaryExtract = String(searchSummary?.extract || '').trim();
    if (
      primaryExtract &&
      searchSummary?.type !== 'disambiguation' &&
      !isFilteredMediaHit(candidateTitles[0], primaryExtract)
    ) {
      return { answer: trimToTwoSentences(primaryExtract), source: 'wikipedia' };
    }

    for (let i = 1; i < Math.min(4, candidateTitles.length); i++) {
      const altTitle = candidateTitles[i];
      const altSummary = await fetchJsonWithTimeout(
        `https://${wikiHost}/api/rest_v1/page/summary/${encodeURIComponent(altTitle.replace(/\s+/g, '_'))}`,
        1400
      );
      const altExtract = String(altSummary?.extract || '').trim();
      if (altExtract && altSummary?.type !== 'disambiguation' && !isFilteredMediaHit(altTitle, altExtract)) {
        return { answer: trimToTwoSentences(altExtract), source: 'wikipedia' };
      }
    }

    if (ddgAbstract) {
      return {
        answer: trimToTwoSentences(ddgAbstract),
        source: 'duckduckgo',
      };
    }

    // Fallback: English Wikipedia even if Hindi Wikipedia didn't have an entry
    if (isHindi) {
      const enSearch = await fetchJsonWithTimeout(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodedSubj}&utf8=&format=json&origin=*&srlimit=1`,
        2200
      );
      const enTitle = enSearch?.query?.search?.[0]?.title;
      if (enTitle) {
        const enSummary = await fetchJsonWithTimeout(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(enTitle.replace(/\s+/g, '_'))}`,
          2200
        );
        const enExtract = String(enSummary?.extract || '').trim();
        if (enExtract) {
          return { answer: trimToTwoSentences(enExtract), source: 'wikipedia' };
        }
      }
    }
  } catch {
    // Ignore transient network errors
  }

  // 3. Last resort on Android APK: try native Java knowledge bridge (non-CORS)
  if (typeof window !== 'undefined' && (window.JarvisAndroid as any)?.askKnowledge) {
    try {
      const nativeAns = String((window.JarvisAndroid as any).askKnowledge(cleanQ, langCode) || '').trim();
      if (nativeAns) {
        return { answer: nativeAns, source: 'native' };
      }
    } catch {
      // ignore
    }
  }

  return null;
}
