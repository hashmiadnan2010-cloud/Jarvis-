// Live Client-Side & Standalone APK Knowledge Engine
// Answers General Knowledge questions directly via Wikipedia, Infobox Incumbent extraction, DuckDuckGo & Instant Facts
// Works inside downloaded Android APKs without relying on AI Studio's cookie-gated dev preview URL.

export interface KnowledgeAnswer {
  answer: string;
  source: 'curated' | 'wikipedia' | 'duckduckgo' | 'native';
}

const INSTANT_FACTS: Array<{ patterns: RegExp[]; en: string; hi: string }> = [
  {
    patterns: [/\b(prime\s*minister|pm)\s+(?:of\s+)?india\b/i, /भारत\s*के?\s*प्रधानमंत्री/],
    en: 'The current Prime Minister of India is Narendra Modi (serving since May 2014).',
    hi: 'भारत के वर्तमान प्रधानमंत्री नरेंद्र मोदी हैं (मई 2014 से)।',
  },
  {
    patterns: [/\bpresident\s+(?:of\s+)?india\b/i, /भारत\s*के?\s*राष्ट्रपति/],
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
  if (!subjLower || subjLower.length < 2) return true;
  if (/^(?:what|what\s+is|who|who\s+is|where|when|why|how|tell\s+me|my|your|name|is|are|the|a|an)$/i.test(lower)) {
    return true;
  }
  if (/^(?:name|my\s+name|your\s+name|me|i)$/i.test(subjLower)) {
    return true;
  }
  if (/\b(my|mine|me|am\s+i|your|yours)\b/i.test(lower) || /(?:मेरा|मेरी|मेरे|तुम्हारा|तुम्हारी|आपका|मैं\s+कौन)/.test(raw)) {
    return true;
  }
  return false;
}

function isHindiOrHinglishQuery(text: string, langCode: string): boolean {
  if (langCode.toLowerCase().startsWith('hi') || /[\u0900-\u097F]/.test(text)) return true;
  return /\b(?:mera|meri|tumhara|aapka|naam|kya|kaun|kahan|kab|kaise|batao|bataiye|kitne|baj|samay|hai|hain|ho|karo)\b/i.test(text);
}

export function resolveInstantKnowledgeAnswer(
  question: string,
  langCode: string = 'en-US',
  userName: string = ''
): KnowledgeAnswer | null {
  const cleanQ = question.trim();
  if (!cleanQ || cleanQ.length < 3) return null;
  const lower = cleanQ.toLowerCase();
  const isHindi = isHindiOrHinglishQuery(cleanQ, langCode);
  const savedName = (
    userName ||
    (typeof window !== 'undefined' ? (window as any).JarvisAndroid?.getUserName?.() || localStorage.getItem('jarvis_user_name') || '' : '')
  ).trim();

  if (
    /\b(?:what(?:'s|\s+is)?\s+my\s+name|tell\s+me\s+my\s+name|do\s+you\s+know\s+my\s+name|who\s+am\s+i|mera\s+(?:naam|name)\s+kya)\b/i.test(lower) ||
    /मेरा\s*नाम\s*क्या|मैं\s*कौन\s*हूँ/.test(cleanQ)
  ) {
    if (savedName) {
      return {
        answer: isHindi ? `जी सर, आपका नाम ${savedName} है।` : `Your name is ${savedName}, sir.`,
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
  userName: string = ''
): Promise<KnowledgeAnswer | null> {
  const cleanQ = question.trim();
  if (!cleanQ || cleanQ.length < 3) return null;
  const isHindi = isHindiOrHinglishQuery(cleanQ, langCode);

  // 1. Instant deterministic factual & personal answers (0ms, works even offline)
  const instant = resolveInstantKnowledgeAnswer(cleanQ, langCode, userName);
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
        `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodedSubj}&utf8=&format=json&origin=*&srlimit=2`,
        1350
      ),
    ]);

    const ddgAnswer = String(ddgData?.Answer || '').trim();
    if (ddgAnswer && ddgAnswer.length > 3 && !ddgAnswer.startsWith('<')) {
      return { answer: trimToTwoSentences(ddgAnswer), source: 'duckduckgo' };
    }

    const ddgAbstract = String(ddgData?.AbstractText || '').trim();

    const firstTitle: string | undefined = wikiSearchData?.query?.search?.[0]?.title;
    const altTitle: string | undefined = wikiSearchData?.query?.search?.[1]?.title;
    const targetTitle = firstTitle || subject;

    if (targetTitle) {
      const encodedTitle = encodeURIComponent(targetTitle.replace(/\s+/g, '_'));
      const [summaryData, revData] = await Promise.all([
        fetchJsonWithTimeout(
          `https://${wikiHost}/api/rest_v1/page/summary/${encodedTitle}`,
          1700
        ),
        isWhoIsOffice
          ? fetchJsonWithTimeout(
              `https://${wikiHost}/w/api.php?action=query&prop=revisions&rvprop=content&rvsection=0&titles=${encodeURIComponent(
                targetTitle
              )}&format=json&origin=*&rvslots=main`,
              1700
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

      const wikiExtract = String(summaryData?.extract || '').trim();
      if (wikiExtract && summaryData?.type !== 'disambiguation') {
        return {
          answer: trimToTwoSentences(wikiExtract),
          source: 'wikipedia',
        };
      }

      if (altTitle) {
        const altSummary = await fetchJsonWithTimeout(
          `https://${wikiHost}/api/rest_v1/page/summary/${encodeURIComponent(altTitle.replace(/\s+/g, '_'))}`,
          2000
        );
        const altExtract = String(altSummary?.extract || '').trim();
        if (altExtract && altSummary?.type !== 'disambiguation') {
          return {
            answer: trimToTwoSentences(altExtract),
            source: 'wikipedia',
          };
        }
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
