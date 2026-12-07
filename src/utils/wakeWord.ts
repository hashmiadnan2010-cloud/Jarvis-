const WAKE_PREFIX_PATTERN =
  '(?:hey|hay|he|ey|a|o|ok|okay|o\\s+k|yes|hi|hello|halo|helo|hullo|yo|ha|haan|oye|arre|arey|listen|sun|suno|bro|bhai|mr|mister|हे|है|हैं|ये|ऐ|अरे|ओ|ओके|ओ\\s+के|यस|हाँ|हां|सुनो|सुन|भाई|हेलो|हैलो)';

const BUILTIN_JARVIS_ALIASES = [
  'jarvis',
  'jarvish',
  'jarvesh',
  "jarvis's",
  'jarvas',
  'jarvice',
  'jarves',
  'jarviz',
  'javis',
  'jervis',
  'charvis',
  'jarwis',
  'jarvisss',
  'jar vs',
  'jar-vs',
  'jar vis',
  'jar wis',
  'जार्विस',
  'जारविस',
  'जारवीस',
  'जर्विस',
  'जरविस',
  'जरवीस',
  'जार्विश',
  'जारवेश',
  'जॉर्विस',
  'जाविस',
  'जार्बिस',
  'जरबिस',
  'जावेस',
  'जार्वेस',
  'जा विस',
  'जार विस',
];

const PREFIXED_ASR_FALLBACK_ALIASES = ['service', 'sarvis', 'chavis', 'george', 'सर्विस'];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getPrimaryWakeDisplay(wakeWordInput?: string): string {
  const raw = (wakeWordInput || 'Jarvis').trim();
  if (!raw) return 'Hey Jarvis';
  const first = raw
    .split(/[,;|/\n]+/)
    .map((s) => s.trim())
    .find(Boolean) || 'Jarvis';
  const hasPrefix = new RegExp(`^${WAKE_PREFIX_PATTERN}[,\\s]+`, 'i').test(first);
  return hasPrefix ? first : `Hey ${first}`;
}

export function parseWakeWordAliases(wakeWordInput?: string): string[] {
  const raw = (wakeWordInput || 'Jarvis').trim();
  const parts = (raw || 'Jarvis')
    .split(/[,;|/\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const aliases = new Set<string>();
  const prefixStripRe = new RegExp(`^${WAKE_PREFIX_PATTERN}[,\\s:-]+`, 'i');

  for (const part of parts) {
    const clean = part.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    aliases.add(clean.toLowerCase());
    const stripped = clean.replace(prefixStripRe, '').replace(/\s+/g, ' ').trim();
    if (stripped) {
      aliases.add(stripped.toLowerCase());
    }
  }

  if (aliases.size === 0) {
    aliases.add('jarvis');
  }

  return Array.from(aliases);
}

export function matchesDirectAppCommandWake(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  const hasAppWake =
    /^(?:hey|hay|he|ey|a|o|ok|okay|o\s+k|yes|hi|hello|yo|ha|haan|listen)[,\s]+(?:youtube|yt|google|spotify|instagram|insta)\b/i.test(
      trimmed
    ) ||
    /(?:^|[\s,])(?:hey|hay|he|ey|a|o|ok|okay|yes|hi|hello|listen)[,\s]+(?:youtube|yt|google|spotify|instagram|insta)\b/i.test(
      trimmed
    ) ||
    /(?:हे|ऐ|ओ|ओके|यस|हाँ|हां|सुनो)[\s,]+(?:youtube|यूट्यूब|google|गूगल|spotify|स्पॉटिफाई|instagram|इंस्टाग्राम|इंस्टा)/i.test(
      trimmed
    );
  if (!hasAppWake) return false;
  return /\b(?:search|find|watch|play|open|show|karo|chalao|kholo|dikhao|dhundo|khojo)\b|सर्च|खोजो|ढूंढो|चलाओ|दिखाओ|खोलो|करो/i.test(
    trimmed
  );
}

export function matchesWakeWord(text: string, wakeWordInput: string = 'Jarvis'): boolean {
  const trimmed = String(text || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  try {
    const userAliases = parseWakeWordAliases(wakeWordInput);
    const allStandaloneAliases = Array.from(new Set([...userAliases, ...BUILTIN_JARVIS_ALIASES])).filter(Boolean);
    if (allStandaloneAliases.length > 0) {
      const aliasAlternation = allStandaloneAliases.map(escapeRegex).join('|');
      // Unicode-safe word boundary check (handles Devanagari & custom multi-word wake phrases reliably)
      const customOrJarvisRe = new RegExp(
        `(?:^|[\\s,.;:!?'\\"()-])(?:${WAKE_PREFIX_PATTERN}[,\\s:-]+)?(?:${aliasAlternation})(?=$|[\\s,.;:!?'\\"()।-]|'s)`,
        'iu'
      );
      if (customOrJarvisRe.test(lower) || customOrJarvisRe.test(trimmed)) {
        return true;
      }
    }

    const fallbackAlt = PREFIXED_ASR_FALLBACK_ALIASES.map(escapeRegex).join('|');
    const prefixedFallbackRe = new RegExp(
      `(?:^|[\\s,.;:!?'\\"()-])${WAKE_PREFIX_PATTERN}[,\\s:-]+(?:${fallbackAlt})(?=$|[\\s,.;:!?'\\"()।-])`,
      'iu'
    );
    if (prefixedFallbackRe.test(lower) || prefixedFallbackRe.test(trimmed)) {
      return true;
    }
  } catch {
    const userAliases = parseWakeWordAliases(wakeWordInput);
    if (userAliases.some((a) => a && lower.includes(a)) || lower.includes('jarvis')) {
      return true;
    }
  }

  return matchesDirectAppCommandWake(trimmed);
}

export function stripWakeWordPrefixes(text: string, wakeWordInput: string = 'Jarvis'): string {
  let out = String(text || '').trim();
  if (!out) return '';

  try {
    if (matchesDirectAppCommandWake(out)) {
      return out
        .replace(new RegExp(`^${WAKE_PREFIX_PATTERN}[,\\s:-]+`, 'i'), '')
        .trim();
    }

    const allAliases = Array.from(
      new Set([...parseWakeWordAliases(wakeWordInput), ...BUILTIN_JARVIS_ALIASES, ...PREFIXED_ASR_FALLBACK_ALIASES])
    )
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);

    if (allAliases.length === 0) return out;
    const aliasAlt = allAliases.map(escapeRegex).join('|');
    const singleWakeRe = new RegExp(
      `^(?:${WAKE_PREFIX_PATTERN}[,\\s:-]+)?(?:${aliasAlt})(?=$|[\\s,.;:!?'\\"()।-]|'s)(?:'s)?[,\\s:-]*`,
      'iu'
    );
    const trailingWakeRe = new RegExp(
      `[,\\s:-]+(?:${WAKE_PREFIX_PATTERN}[,\\s:-]+)?(?:${aliasAlt})(?:'s)?[\\s,.;:!?'\\"()।-]*$`,
      'iu'
    );

    for (let i = 0; i < 4; i++) {
      const strippedLead = out.replace(singleWakeRe, '').trim();
      const next = strippedLead.replace(trailingWakeRe, '').trim();
      if (next === out) break;
      out = next;
    }
  } catch {
    const aliases = parseWakeWordAliases(wakeWordInput);
    for (const alias of aliases) {
      if (alias && out.toLowerCase().startsWith(alias)) {
        out = out.slice(alias.length).replace(/^[,.\s:-]+/, '').trim();
      }
    }
  }
  return out;
}

export function isHelloJarvisWake(text: string, wakeWordInput: string = 'Jarvis'): boolean {
  const trimmed = String(text || '').trim();
  if (!trimmed) return false;
  if (stripWakeWordPrefixes(trimmed, wakeWordInput)) return false;
  const lower = trimmed.toLowerCase();
  return /^(?:hello|halo|helo|hullo|हेलो|हैलो)[,\s:-]+/i.test(lower) || /^(?:hello|halo|helo|hullo|हेलो|हैलो)[,\s:-]+/i.test(trimmed);
}
