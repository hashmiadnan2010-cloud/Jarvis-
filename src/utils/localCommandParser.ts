import { Contact, OwnerProfile, PersonalityMode } from '../types/jarvis';
import { solveAdvancedCalculation } from './mathEngine';
import { matchesWakeWord, stripWakeWordPrefixes } from './wakeWord';

const CUSTOM_SERVER_URL_KEY = 'jarvis_custom_server_url';
const DEFAULT_CLOUD_BACKEND_URL = 'https://ais-pre-p4jos3plr3cl67xao2hvll-109399473900.asia-northeast1.run.app';

export function normalizeBackendUrl(raw: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getCustomBackendServerUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const bridge = (window as any)?.JarvisAndroid;
    if (bridge?.getCustomServerUrl) {
      const nativeVal = normalizeBackendUrl(String(bridge.getCustomServerUrl() || ''));
      if (nativeVal) return nativeVal;
    }
    return normalizeBackendUrl(localStorage.getItem(CUSTOM_SERVER_URL_KEY) || '');
  } catch {
    return '';
  }
}

export function setCustomBackendServerUrl(url: string): string {
  const normalized = normalizeBackendUrl(url);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        localStorage.setItem(CUSTOM_SERVER_URL_KEY, normalized);
      } else {
        localStorage.removeItem(CUSTOM_SERVER_URL_KEY);
      }
      const bridge = (window as any)?.JarvisAndroid;
      if (bridge?.setCustomServerUrl) {
        bridge.setCustomServerUrl(normalized);
      }
    } catch {}
  }
  return normalized;
}

export function getJarvisApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const customUrl = getCustomBackendServerUrl();
  const { protocol, hostname, port } = window.location;
  const isCapacitorNative =
    protocol === 'capacitor:' ||
    (hostname === 'localhost' && port !== '3000');

  if (isCapacitorNative) {
    return customUrl || DEFAULT_CLOUD_BACKEND_URL;
  }
  return '';
}

export function getJarvisApiBaseUrls(): string[] {
  if (typeof window === 'undefined') return [''];
  const customUrl = getCustomBackendServerUrl();
  const { protocol, hostname, port } = window.location;
  const isCapacitorNative =
    protocol === 'capacitor:' ||
    (hostname === 'localhost' && port !== '3000');

  if (isCapacitorNative) {
    const urls: string[] = [];
    if (customUrl) urls.push(customUrl);
    if (DEFAULT_CLOUD_BACKEND_URL && !urls.includes(DEFAULT_CLOUD_BACKEND_URL)) {
      urls.push(DEFAULT_CLOUD_BACKEND_URL);
    }
    return urls;
  }
  return [''];
}

export function isDirectClockQuery(command: string): boolean {
  const lower = command.toLowerCase().trim();
  if (/\b(?:yaad\s*dila|remind|reminder|alarm|timer|routine|schedule)\b/i.test(lower) || /याद\s*दिला|रिमाइंडर|रूटीन|अलार्म|टाइमर/.test(command)) {
    return false;
  }
  const hasTopicSuffix = /\b(to\s+visit|in\s+history|of\s+the\s+year|for\s+|movie|anime|game|release|born)\b/.test(lower);
  if (hasTopicSuffix) return false;
  return (
    /\b(what(?:'s| is)\s+(?:the\s+)?(?:current\s+)?(?:time|date|day)|tell\s+me\s+(?:the\s+)?(?:date|day|time)|date\s+(?:and|&)\s+day|day\s+(?:and|&)\s+date|today(?:'s)?\s+(?:date|day)|current\s+time)\b/.test(lower) ||
    /\b(?:aaj\s+(?:kya\s+)?(?:tarikh|taarikh|din)|abhi\s+(?:kya\s+)?(?:time|samay)|kitne\s+baj(?:e|\s*rahe|\s*gaye)|kya\s+time\s+(?:hua|ho\s+raha))\b/.test(lower) ||
    /^(?:date|day|time|today)\b/.test(lower) ||
    /(?:tarikh|taarikh|kaun\s+sa\s+din|kya\s+din|samay\s+kya|baje\s+hai|baj\s*rahe)/.test(lower) ||
    /कितने\s*बज|क्या\s*टाइम|समय\s*क्या|आज\s*(?:कौन\s*सा\s*दिन|क्या\s*तारीख)/.test(command)
  );
}

export function isStopSpeakingCommandClient(command: string, customWakeWord: string = 'Jarvis'): boolean {
  const safeCmd = String(command || '');
  const stripped = stripWakeWordPrefixes(safeCmd.trim(), customWakeWord) || safeCmd.trim();
  const clean = stripped.toLowerCase().replace(/[.,!?।]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  const words = clean.split(' ').filter(Boolean);
  if (words.length > 5) return false;
  return (
    /^(?:(?:hey|ok|okay|yes|hi)\s+)?(?:jarvis\s+)?(?:stop(?:\s+please|\s+it|\s+now|\s+speaking|\s+talking)?|please\s+stop|shut\s*up|be\s+quiet|quiet|cancel|enough|stop\s+jarvis)$/i.test(clean) ||
    /^(?:(?:हे|ओके|यस|हाँ)\s+)?(?:जार्विस\s+)?(?:ruko|ruk\s*jao|bas|bas\s*karo|chup|band\s*karo|stop\s*karo)$/i.test(clean) ||
    /^(?:(?:हे|ओके|यस|हाँ)\s+)?(?:जार्विस\s+)?(?:स्टॉप|रुको|रुक\s*जाओ|बस|बस\s*करो|चुप|चुप\s*हो\s*जाओ|बंद\s*करो)(?:\s+प्लीज)?$/.test(stripped)
  );
}

function extractCallControlClient(command: string): { callAction: 'answer' | 'end'; callReason?: string } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  const isAnswer =
    /\b(?:pick\s*up|answer|accept|attend|receive)\s+(?:the\s+|this\s+|incoming\s+|my\s+)?(?:phone\s+)?(?:call|phone)\b/i.test(lower) ||
    /\b(?:call|phone)\s+(?:uthao|utha\s*lo|utha\s*de|utha\s*do|pick\s*karo|receive\s*karo|accept\s*karo)\b/i.test(lower) ||
    /(?:कॉल|फोन)\s*(?:उठाओ|उठा\s*लो|उठा\s*दो|पिक\s*करो|रिसीव\s*करो)/.test(trimmed);

  const isEnd =
    /\b(?:end|cut|disconnect|hang\s*up|decline|reject|drop)\s+(?:the\s+|this\s+|current\s+|ongoing\s+)?(?:phone\s+)?call\b/i.test(lower) ||
    /\b(?:call|phone)\s+(?:kaat\s*do|kat\s*do|kaato|band\s*karo|disconnect\s*karo|end\s*karo)\b/i.test(lower) ||
    /\bhang\s*up\b/i.test(lower) ||
    /(?:कॉल|फोन)\s*(?:काट\s*दो|काटो|बंद\s*करो|कट\s*करो)/.test(trimmed);

  // Exclude auto-mode conditional phrases ("if someone calls / koi call aaye toh")
  if (/\b(koi\s+call\s+aaye|if\s+anyone\s+calls|if\s+someone\s+calls|when\s+anyone\s+calls|jab\s+call\s+aaye|taking\s+a\s+bath|taking\s+a\s+shower|naha\s+raha)\b/i.test(lower) && !isAnswer) {
    return null;
  }
  if (/\b(koi\s+call\s+aaye|if\s+anyone\s+calls|if\s+someone\s+calls|कोई\s+कॉल\s+आए)\b/i.test(trimmed)) {
    return null;
  }

  if (isEnd) {
    return { callAction: 'end' };
  }
  if (isAnswer) {
    let reason = '';
    const m =
      trimmed.match(/\b(?:aur|and)\s+(?:bol\s*do|bol\s*dena|say|tell\s+(?:them|him|her)|batana)\s+(?:ki\s+|that\s+)?(.+)$/i) ||
      trimmed.match(/\b(?:say|saying|tell\s+them|bol\s*do|bol\s*dena)\s+(?:ki\s+|that\s+)?(.+)$/i) ||
      trimmed.match(/(?:बोल\s*दो|बोल\s*देना|बता\s*देना)\s*(?:कि\s+)?(.+)$/);
    if (m && m[1]) {
      reason = m[1].trim();
    }
    return { callAction: 'answer', callReason: reason };
  }
  return null;
}

function extractBusyCallModeClient(command: string): { enabled: boolean; reason: string } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  const turnsOff =
    /\b(?:turn\s+off|stop|disable|band\s+karo|hatado|hatao|cancel|close|end|khatam)\s+(?:the\s+|ye\s+|wo\s+)?(?:busy|bath|auto\s*call|auto\s*answer)\s*(?:mode|handler)?\b/i.test(lower) ||
    (/\b(?:busy|bath|auto\s*call|auto\s*answer)\b/i.test(lower) && /\b(?:off|disable|stop|band|hatao|hatado|cancel|close|end|khatam)\b/i.test(lower)) ||
    /\b(?:i\s*am\s+back|main\s+aa\s+gaya|naha\s+liya|free\s+ho\s+gaya)\b/i.test(lower) ||
    /(?:मैं\s*आ\s*गया|नहा\s*लिया|बिजी\s*मोड\s*बंद|कॉल\s*मोड\s*बंद)/.test(trimmed) ||
    (/(?:बिजी|ऑटो\s*कॉल|कॉल\s*मोड)/.test(trimmed) && /(?:बंद|ऑफ|हटाओ|हटा|रोको|खत्म)/.test(trimmed));
  if (turnsOff) {
    return { enabled: false, reason: '' };
  }

  const hasAutoCue =
    /\b(?:taking\s+a\s+(?:bath|shower)|in\s+(?:the\s+)?(?:bath|bathroom|shower)|naha\s+raha|nahane\s+ja\s+raha|auto\s*(?:answer|call)\s*(?:start|on|mode)?|handle\s+(?:my\s+)?(?:incoming\s+)?calls|busy\s+call\s*mode)\b/i.test(lower) ||
    /(?:नहा\s*रहा|नहाने\s*जा\s*रहा|कोई\s*कॉल\s*आए|कॉल\s*आए\s*तो|बिजी\s*कॉल\s*मोड|ऑटो\s*कॉल\s*(?:स्टार्ट|ऑन|चालू))/.test(trimmed) ||
    (/\b(busy|occupied|unavailable|outside|bahar|meeting|driving|sleeping|dad|father|friend|dost|bol\s+dena|bata\s+dena)\b/i.test(lower) &&
      /\b(call|calls|answer|pick|utha|handle|phone|caller|baat)\b/i.test(lower));

  if (!hasAutoCue) return null;

  const customMsgMatch = trimmed.match(
    /(?:bol\s*dena(?:\s*ki)?|bata\s*dena(?:\s*ki)?|keh\s*dena(?:\s*ki)?|tell\s+(?:them|caller)(?:\s*that)?|say(?:\s*that)?|बोल\s*देना(?:\s*कि)?|बता\s*देना(?:\s*कि)?|कह\s*देना(?:\s*कि)?|बोलना)\s+(.{3,160})$/i
  );

  let reason = 'Hello, boss is busy right now. Boss is outside the home.';
  if (customMsgMatch && customMsgMatch[1].trim().length >= 3) {
    reason = customMsgMatch[1].trim().replace(/^["']|["']$/g, '').trim();
  } else if (/naha|bath|shower|bathroom|नहा/.test(lower + trimmed)) {
    reason = 'Hello, boss is busy right now. Boss is taking a bath.';
  } else if (/outside|bahar|home|बाहर/.test(lower + trimmed)) {
    reason = 'Hello, boss is busy right now. Boss is outside the home.';
  } else if (/meeting|class|office|मीटिंग/.test(lower + trimmed)) {
    reason = 'Hello, boss is busy right now. Boss is in a meeting.';
  } else if (/sleep|so\s+raha|सो\s*रहा/.test(lower + trimmed)) {
    reason = 'Hello, boss is busy right now. Boss is sleeping.';
  } else if (/driv|गाड़ी/.test(lower + trimmed)) {
    reason = 'Hello, boss is busy right now. Boss is driving.';
  }
  return { enabled: true, reason };
}

export function isHighConfidenceFastAction(command: string, parsedLocal: { intent?: string; actionPayload?: { searchQuery?: string } }): boolean {
  const lower = command.toLowerCase().trim();
  const intent = parsedLocal?.intent || 'GENERAL_CONVERSATION';
  if (isUnsafeSecurityOrPiracyRequestClient(command)) {
    return true;
  }
  if (
    intent === 'STOP_SPEAKING' ||
    intent === 'CALL_CONTROL' ||
    intent === 'BUSY_CALL_MODE' ||
    intent === 'SET_LANGUAGE' ||
    intent === 'DEVICE_SETTING' ||
    intent === 'PLAY_MUSIC' ||
    intent === 'INSTAGRAM_SEND' ||
    intent === 'STANDBY_BACKGROUND' ||
    intent === 'LOCK_PHONE' ||
    intent === 'UNLOCK_PHONE' ||
    intent === 'SET_LOCK_PIN' ||
    intent === 'SET_USER_NAME' ||
    intent === 'SAVE_PROFILE_DATA' ||
    intent === 'SHOW_OWNER_PHOTOS' ||
    intent === 'UI_CONTROL' ||
    intent === 'WEB_LINK_DOWNLOAD' ||
    intent === 'CREATE_REMINDER' ||
    intent === 'SET_ALARM_TIMER' ||
    intent === 'CAMERA_CAPTURE' ||
    intent === 'READ_NOTIFICATIONS' ||
    intent === 'PROACTIVE_BRIEFING' ||
    intent === 'OPEN_OVERLAY_PERMISSION' ||
    intent === 'OPEN_ACCESSIBILITY_PERMISSION'
  ) {
    return true;
  }
  if (intent === 'LAUNCH_APP') {
    const wordCount = lower.split(/\s+/).filter(Boolean).length;
    const isComplexQuestion =
      wordCount > 6 ||
      /[?？]/.test(command) ||
      /\b(what|why|how|who|when|which|kaise|kaisa|kaisi|kya|kaun|kahan|batao|bataiye|samjhao|explain|answer)\b/i.test(lower) ||
      /क्या|क्यों|कैसे|कैसा|कैसी|कौन|कहाँ|कहां|बताओ|बताइए|समझाओ/.test(command);
    if (isComplexQuestion) return false;
    return /\b(open|launch|start|kholo|chalu|play)\b|खोलो|चलाओ|चालू/i.test(lower);
  }
  if (intent === 'SEARCH_WEB') {
    const wordCount = lower.split(/\s+/).filter(Boolean).length;
    const isComplexProblemOrQuestion =
      wordCount > 7 ||
      /[?？]/.test(command) ||
      /\b(kaise|kaisa|kaisi|how|why|what|which|kaun|kya|kahan|batao|bataiye|samjhao|explain|answer|editing|problem)\b/i.test(lower) ||
      /क्या|क्यों|कैसे|कैसा|कैसी|कौन|कहाँ|कहां|बताओ|बताइए|समझाओ|एडिटिंग/.test(command);
    if (isComplexProblemOrQuestion) return false;
    return Boolean(parsedLocal?.actionPayload?.searchQuery);
  }
  if (intent === 'CALL_CONTACT') {
    return !/\b(what|why|how|who|when|which|explain)\b|क्या|क्यों|कैसे/.test(lower);
  }
  if (intent === 'WHATSAPP_SEND') {
    return (
      (/\b(whatsapp|whatsap|watsapp|whtsapp|send|message|msg|text|dm|reply|bhej|bhejo|bhej\s*do|sandesh|likh|likho|bol\s*do)\b/.test(lower) ||
        /व्हाट्सएप|वॉट्सएप|वाट्सएप|मैसेज|संदेश|भेजो|भेज|रिप्लाई|लिखो/.test(command)) &&
      !/\b(what\s+is|why|how\s+does|explain)\b/.test(lower)
    );
  }
  if (intent === 'SYSTEM_VOLUME' || intent === 'SYSTEM_BRIGHTNESS' || intent === 'SYSTEM_TERMINAL' || intent === 'SYSTEM_DIAGNOSTIC') {
    return !/\b(why|explain|how\s+does|definition|meaning)\b/.test(lower);
  }
  if (intent === 'GENERAL_CONVERSATION') {
    return (
      isDirectClockQuery(command) ||
      /\b(?:what(?:'s| is)\s+(?:my|your)\s+name|who\s+am\s+i|who\s+are\s+you|mera\s+naam\s+kya|tumhara\s+naam\s+kya|aapka\s+naam\s+kya|how\s+are\s+you|kaise\s+ho|kya\s+haal)\b/i.test(lower) ||
      /^(?:hi+|hello+|hey+|namaste|good\s+(?:morning|afternoon|evening|night)|thanks?|thank\s+you|shukriya|dhanyavaad|नमस्ते|हेलो|हाय)[!.\s]*$/i.test(lower)
    );
  }
  return false;
}

function resolveDeviceSettingClient(lower: string, rawCommand: string = ''): {
  settingType: string;
  settingAction: 'on' | 'off' | 'toggle' | 'open' | 'vibrate' | 'silent' | 'normal';
  ringerMode?: 'normal' | 'vibrate' | 'silent';
  label: string;
} | null {
  const wantsOff = /\b(off|disable|band|close|stop)\b/.test(lower) || /बंद/.test(rawCommand);
  const wantsOn = /\b(on|enable|chalu|start)\b/.test(lower) || /चालू|ऑन/.test(rawCommand);
  const hasActionVerb =
    wantsOn ||
    wantsOff ||
    /\b(switch|turn|toggle|connect|open|kholo|karo|settings?)\b/.test(lower) ||
    /खोलो|करो|बदलो|सेटिंग/.test(rawCommand);
  const onOff: 'on' | 'off' | 'open' = wantsOff ? 'off' : wantsOn ? 'on' : 'open';

  if (/\b(vibrat(?:e|ion)|vibration\s*mode|vibrate\s*mode)\b/.test(lower) || /वाइब्रेशन|वाइब्रेट/.test(rawCommand)) {
    return { settingType: 'ringer', settingAction: 'vibrate', ringerMode: 'vibrate', label: 'Vibration Mode' };
  }
  if ((/\b(silent\s*mode|silent|do\s*not\s*disturb|dnd)\b/.test(lower) || /साइलेंट/.test(rawCommand)) && !/\bsettings\b/.test(lower)) {
    return { settingType: 'ringer', settingAction: 'silent', ringerMode: 'silent', label: 'Silent Mode' };
  }
  if (/\b(normal\s*mode|ring\s*mode|ringer\s*mode|sound\s*mode|general\s*mode|unmute\s*phone)\b/.test(lower) || /नॉर्मल\s*मोड|रिंग\s*मोड/.test(rawCommand)) {
    return { settingType: 'ringer', settingAction: 'normal', ringerMode: 'normal', label: 'Normal Mode' };
  }
  if ((/\b(wi[\s-]?fi|wifi|waifai|vifi|yfi)\b/.test(lower) || /वाई[\s-]?फाई|वाईफाई/.test(rawCommand)) && hasActionVerb) {
    return { settingType: 'wifi', settingAction: onOff, label: 'Wi-Fi' };
  }
  if ((/\b(mobile\s*data|cellular\s*data|internet|network|net)\b/.test(lower) || /नेटवर्क|मोबाइल\s*डेटा|इंटरनेट/.test(rawCommand)) && hasActionVerb) {
    return { settingType: 'network', settingAction: onOff, label: 'Mobile Network' };
  }
  if ((/\b(bluetooth)\b/.test(lower) || /ब्लूटूथ/.test(rawCommand)) && hasActionVerb) {
    return { settingType: 'bluetooth', settingAction: onOff, label: 'Bluetooth' };
  }
  if ((/\b(flashlight|torch|flash)\b/.test(lower) || /टॉर्च|फ्लैशलाइट/.test(rawCommand)) && hasActionVerb) {
    return { settingType: 'flashlight', settingAction: wantsOff ? 'off' : 'on', label: 'Flashlight' };
  }
  if (/\b(airplane\s*mode|flight\s*mode)\b/.test(lower) || /एयरप्लेन|फ्लाइट\s*मोड/.test(rawCommand)) {
    return { settingType: 'airplane', settingAction: onOff, label: 'Airplane Mode' };
  }
  if ((/\b(hotspot)\b/.test(lower) || /हॉटस्पॉट/.test(rawCommand)) && hasActionVerb) {
    return { settingType: 'hotspot', settingAction: onOff, label: 'Hotspot' };
  }
  if ((/\b(location|gps)\b/.test(lower) || /लोकेशन|जीपीएस/.test(rawCommand)) && hasActionVerb) {
    return { settingType: 'location', settingAction: onOff, label: 'Location' };
  }
  if (/\b(battery\s*saver|power\s*sav(?:ing|er))\b/.test(lower) || /बैटरी\s*सेवर/.test(rawCommand)) {
    return { settingType: 'battery_saver', settingAction: onOff, label: 'Battery Saver' };
  }
  if (/\b(auto[\s-]?rotat(?:e|ion)|screen\s*rotat(?:e|ion))\b/.test(lower) || /रोटेशन|ऑटो\s*रोटेट/.test(rawCommand)) {
    return { settingType: 'auto_rotate', settingAction: onOff, label: 'Auto-Rotate' };
  }
  if (/\b(display\s*settings?|dark\s*mode|screen\s*timeout)\b/.test(lower) || /डिस्प्ले\s*सेटिंग|डार्क\s*मोड/.test(rawCommand)) {
    return { settingType: 'display', settingAction: 'open', label: 'Display Settings' };
  }
  if (/\b(sound\s*settings?|ringtone\s*settings?|dnd\s*settings?)\b/.test(lower) || /साउंड\s*सेटिंग/.test(rawCommand)) {
    return { settingType: 'sound', settingAction: 'open', label: 'Sound Settings' };
  }
  if (/\b(storage\s*settings?|phone\s*storage)\b/.test(lower) || /स्टोरेज\s*सेटिंग/.test(rawCommand)) {
    return { settingType: 'storage', settingAction: 'open', label: 'Storage Settings' };
  }
  if (/\b(app\s*settings?|manage\s*apps|application\s*settings?)\b/.test(lower)) {
    return { settingType: 'apps_settings', settingAction: 'open', label: 'App Settings' };
  }
  if (/\b(security\s*settings?|fingerprint\s*settings?|privacy\s*settings?|lock\s*settings?)\b/.test(lower)) {
    return { settingType: 'security', settingAction: 'open', label: 'Security Settings' };
  }
  if (/\b(date\s*(?:and|&)?\s*time\s*settings?)\b/.test(lower)) {
    return { settingType: 'date_time', settingAction: 'open', label: 'Date & Time Settings' };
  }
  if (/\b(accessibility\s*settings?)\b/.test(lower)) {
    return { settingType: 'accessibility', settingAction: 'open', label: 'Accessibility Settings' };
  }
  if (/\b(vpn\s*settings?|nfc\s*settings?)\b/.test(lower)) {
    return { settingType: lower.includes('nfc') ? 'nfc' : 'vpn', settingAction: 'open', label: lower.includes('nfc') ? 'NFC Settings' : 'VPN Settings' };
  }
  if (/\b(?:open|show|connect)\s+(?:all\s+|phone\s+|device\s+)?settings?\b/.test(lower) || /फोन\s*सेटिंग्स?\s*खोलो|पूरे\s*सेटिंग/.test(rawCommand)) {
    return { settingType: 'settings', settingAction: 'open', label: 'Phone Settings' };
  }
  return null;
}

const MOTHER_ALIAS_RE =
  /\b(mom|mommy|mama|mummy|mata|mataji|mother|maa|amma|ammi)\b|मॉम|मॉम्मी|मम्मी|माँ|मां|माता|अम्मा|अम्मी/;
const FATHER_ALIAS_RE =
  /\b(dad|daddy|papa|pita|pitaji|father|pa|abba)\b|पापा|डैड|डैडी|पिता|अब्बा/;

function matchContactClient(lower: string, contacts: Contact[] = [], rawCommand: string = '') {
  const probe = `${lower} ${rawCommand}`.trim();
  const isMotherAlias = MOTHER_ALIAS_RE.test(probe);
  const isFatherAlias = FATHER_ALIAS_RE.test(probe);

  // 1. Prefer real synced phonebook contacts (non-placeholder) matching exact name, relation, or family alias
  const orderedContacts = [
    ...contacts.filter((c) => !String(c.id || '').startsWith('c-')),
    ...contacts.filter((c) => String(c.id || '').startsWith('c-')),
  ];

  for (const c of orderedContacts) {
    const rel = String(c.relation || '').toLowerCase().trim();
    const name = String(c.name || '').toLowerCase().trim();
    const entryIsMom =
      rel === 'mother' ||
      MOTHER_ALIAS_RE.test(rel) ||
      MOTHER_ALIAS_RE.test(name);
    const entryIsDad =
      rel === 'father' ||
      FATHER_ALIAS_RE.test(rel) ||
      FATHER_ALIAS_RE.test(name);

    if (
      (rel && rel.length >= 2 && lower.includes(rel)) ||
      (name && name.length >= 2 && lower.includes(name)) ||
      (isMotherAlias && entryIsMom) ||
      (isFatherAlias && entryIsDad)
    ) {
      const hasDistinctRel = Boolean(c.relation) && String(c.relation || '').toLowerCase() !== String(c.name || '').toLowerCase();
      return {
        targetContact: hasDistinctRel ? `${c.relation} (${c.name || ''})` : String(c.name || c.relation || ''),
        shortName: isMotherAlias ? 'Mom' : isFatherAlias ? 'Dad' : String(c.relation || c.name || ''),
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

  // Strip common honorifics (e.g. "Zaid bhai" -> "Zaid") and check token overlap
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

function extractSpokenPersonNameClient(command: string): string {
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

function extractAppSearchClient(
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
    .replace(/^(?:hey|hay|he|ok|okay|yes|hi|hello|yo|ha|haan|listen|हे|ओके|यस|हाँ|सुनो)[,\s]+(?:jarvis|जार्विस|जर्विस|youtube|yt|यूट्यूब|google|गूगल|spotify|स्पॉटिफाई|instagram|insta|ig|इंस्टाग्राम|इंस्टा)[,\s:-]*/i, '')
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

function extractWhatsAppMessageClient(command: string, contactNameHint: string): string {
  let msg = command.trim();
  const colonIdx = msg.indexOf(':');
  if (colonIdx > 0 && colonIdx < msg.length - 1) {
    const afterColon = msg.slice(colonIdx + 1).trim();
    if (afterColon.length >= 1) return afterColon;
  }

  // Hindi/Hinglish explicit message markers: "... bol do ki <msg>", "... likho <msg>", "... ki <msg>"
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

  // Clean dangling honorifics left right next to a matched contact name
  msg = msg
    .replace(/^(?:bhai|bhaiya|bro|ji|didi|bhaijaan|sir|भाई|भैया|जी|दीदी)\b[\s,:-]*/i, '')
    .replace(/^[,.\s:-]+|[,.\s:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return msg;
}

const LANGUAGE_MAP: Array<{ names: string[]; label: string; code: string }> = [
  { names: ['english', 'inglish', 'angrezi', 'अंग्रेजी', 'अंग्रेज़ी'], label: 'English', code: 'en-US' },
  { names: ['hindi', 'हिंदी', 'हिन्दी'], label: 'Hindi', code: 'hi-IN' },
  { names: ['hinglish'], label: 'Hinglish', code: 'hi-IN' },
  { names: ['spanish', 'espanol', 'español'], label: 'Spanish', code: 'es-ES' },
  { names: ['french', 'francais', 'français'], label: 'French', code: 'fr-FR' },
  { names: ['german', 'deutsch'], label: 'German', code: 'de-DE' },
  { names: ['japanese', 'nihongo'], label: 'Japanese', code: 'ja-JP' },
  { names: ['korean'], label: 'Korean', code: 'ko-KR' },
  { names: ['arabic'], label: 'Arabic', code: 'ar-SA' },
  { names: ['marathi', 'मराठी'], label: 'Marathi', code: 'mr-IN' },
  { names: ['tamil', 'தமிழ்'], label: 'Tamil', code: 'ta-IN' },
  { names: ['telugu', 'తెలుగు'], label: 'Telugu', code: 'te-IN' },
  { names: ['bengali', 'bangla', 'বাংলা'], label: 'Bengali', code: 'bn-IN' },
  { names: ['punjabi', 'ਪੰਜਾਬੀ'], label: 'Punjabi', code: 'pa-IN' },
  { names: ['gujarati', 'ગુજરાતી'], label: 'Gujarati', code: 'gu-IN' },
  { names: ['kannada', 'ಕನ್ನಡ'], label: 'Kannada', code: 'kn-IN' },
  { names: ['malayalam', 'മലയാളം'], label: 'Malayalam', code: 'ml-IN' },
  { names: ['urdu', 'اردو'], label: 'Urdu', code: 'ur-PK' },
  { names: ['portuguese', 'português'], label: 'Portuguese', code: 'pt-BR' },
  { names: ['italian', 'italiano'], label: 'Italian', code: 'it-IT' },
  { names: ['russian', 'русский'], label: 'Russian', code: 'ru-RU' },
  { names: ['chinese', 'mandarin', '中文'], label: 'Chinese', code: 'zh-CN' },
];

function detectLanguageSwitchClient(command: string): { label: string; code: string } | null {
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

function resolveRequestedAppClient(command: string): { appId: string; appLabel: string } {
  const lower = command.toLowerCase();
  for (const rule of APP_ALIAS_RULES) {
    if (rule.patterns.some((re) => re.test(lower))) {
      return { appId: rule.appId, appLabel: rule.appLabel };
    }
  }

  let extracted = command
    .replace(/^(?:hey|hi|ok|please|kindly|jarvis|हे|जार्विस)[,\s]+/gi, '')
    .replace(/^.*?\b(?:open|launch|start|run|play|kholo|chalu\s*karo|chalu)\b\s*/i, '')
    .replace(/\b(?:in\s+the\s+background|in\s+background|on\s+background|background\s+mein|background\s+me|background\s+pe|background|direct|directly|abhi|turant|on\s+my\s+phone|in\s+my\s+phone|on\s+phone|my\s+phone|the\s+app|application|app|please|pls|jarvis|kholo|karo|kar\s*do)\b/gi, ' ')
    .replace(/बैकग्राउंड\s*में|बैकग्राउंड|डायरेक्ट|अभी|तुरंत|खोलो|करो|कर\s*दो|ऐप/g, ' ')
    .replace(/[^\w\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (extracted && extracted.length >= 2) {
    const label = extracted
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    return {
      appId: extracted.toLowerCase(),
      appLabel: label,
    };
  }

  if (/\bthe\s+app\b|\bthis\s+app\b|\bjarvis\b/i.test(lower)) {
    return { appId: 'jarvis', appLabel: 'J.A.R.V.I.S.' };
  }

  return { appId: 'google', appLabel: 'Google' };
}

function extractInstagramMessageCommandClient(command: string): { recipient: string; message: string } | null {
  const hasInsta = /\b(instagram|insta|ig)\b|इंस्टाग्राम|इंस्टा/i.test(command);
  const hasMsgCue = /\b(send|message|msg|dm|text|reply|bhej|bhejo|bhej\s*do)\b|मैसेज|संदेश|भेजो|रिप्लाई/i.test(command);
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
    recipient = extractSpokenPersonNameClient(
      command.replace(/\b(instagram|insta|ig|open|and)\b|इंस्टाग्राम|इंस्टा|खोलो|और/gi, ' ')
    ) || 'Friend';
  }
  if (!message) {
    message = 'Hello!';
  }
  return { recipient, message };
}

function extractMusicCommandClient(command: string): { mediaAction: 'play' | 'pause' | 'next' | 'previous'; songQuery: string } | null {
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

function extractLockPinSetupClient(command: string): string | null {
  const lower = command.toLowerCase().trim();
  const hasLockCue =
    /\b(lock\s*pin|pin\s*lock|screen\s*lock|phone\s*lock|unlock\s*pin|password|passcode)\b/i.test(lower) ||
    (/\block\b/.test(lower) && /\b(set|save|remember|hai|is|my|mera)\b/.test(lower)) ||
    /फोन\s*का\s*लॉक|मेरा\s*लॉक|लॉक\s*पिन|मेरा\s*पिन|(?:लॉक|पिन).*?\b\d{4,12}\b|\b\d{4,12}\b.*?(?:लॉक|पिन)/.test(command);
  if (!hasLockCue) return null;
  const digits = command.match(/\b(\d{4,12})\b/);
  return digits ? digits[1] : null;
}

function isLockPhoneCommandClient(command: string): boolean {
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

function isUnlockPhoneCommandClient(command: string): boolean {
  const lower = command.toLowerCase().trim();
  if (/\b(setting|settings|battery|wifi|whatsapp|instagram|spotify|what|why|how\s+to)\b/.test(lower)) return false;
  return (
    /\b(?:unlock(?:\s+(?:the|my|this))?(?:\s+(?:phone|screen|device|mobile))?(?:\s+lock)?|phone\s+unlock(?:\s+karo|\s+kar\s*do)?|open\s+(?:(?:the|my)\s+)?(?:phone\s+)?lock|lock\s+khol\s*(?:do|de|na|o)?|phone\s+(?:ka\s+lock\s+)?khol\s*(?:do|de|na|o)?|lock\s+open\s+kar\s*(?:do|o)?)\b/i.test(lower) ||
    /लॉक\s*खोल\s*(?:दो|दे|ना)?|फोन\s*(?:का\s*लॉक\s*)?खोल\s*(?:दो|दे|ना)?|फोन\s*अनलॉक|अनलॉक(?:\s*करो)?/.test(command)
  );
}

function extractUserNameSetupClient(command: string): string | null {
  if (/\b(whatsapp|instagram|insta|spotify|youtube|message|msg|send|call|dial|open|search|bhejo|kholo)\b/i.test(command)) {
    return null;
  }
  const m =
    command.match(/^(?:(?:hey|hi|ok|please|remember(?:\s+that)?)[,\s]+)*(?:(?:jarvis|जार्विस)[,\s]+)?(?:my\s+name\s+is|i\s+am|call\s+me|mera\s+naam)\s+([a-zA-Z\u0900-\u097F][a-zA-Z\u0900-\u097F\s'.-]{1,35}?)(?:\s+hai)?[.!?]*$/i) ||
    command.match(/^(?:मेरा\s*नाम)\s+([^\s।!?]+(?:\s+[^\s।!?]+)?)\s*(?:है|रखो|याद\s*रखो)?[।.!?]*$/);
  if (!m || !m[1]) return null;
  const candidate = m[1]
    .replace(/\b(?:hai|sir|jarvis|please|now|is)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    !candidate ||
    candidate.length < 2 ||
    /^(?:hungry|tired|bored|sad|happy|fine|good|ok|okay|ready|busy|here|asking|telling|coming|going|leaving|late|home|outside|inside|waiting|batman|iron man|human|boy|girl|kya|what|who)$/i.test(
      candidate
    )
  ) {
    return null;
  }
  return candidate
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function isOverlayPermissionCommandClient(command: string): boolean {
  const lower = command.toLowerCase();
  return (
    /\b(?:display\s+over\s+other\s+apps|appear\s+on\s+top|draw\s+over\s+apps|overlay\s+permission|floating\s+overlay\s+permission|floating\s+logo\s+permission)\b/i.test(
      lower
    ) || /डिस्प्ले\s*ओवर\s*अदर\s*ऐप्स|ओवरले\s*परमिशन/.test(command)
  );
}

function isAccessibilityAutoSendCommandClient(command: string): boolean {
  const lower = command.toLowerCase();
  return (
    /\b(?:enable|open|turn\s+on|allow|grant)\s+(?:whatsapp\s+)?(?:auto[\s-]?send|accessibility(?:\s+service)?)\b/i.test(lower) ||
    /\b(?:whatsapp\s+auto[\s-]?send\s+permission|accessibility\s+permission)\b/i.test(lower) ||
    /ऑटो\s*सेंड\s*(?:चालू|ऑन|परमिशन)|एक्सेसिबिलिटी\s*परमिशन/.test(command)
  );
}

function extractProfileMemorySaveClient(
  command: string
): { field: 'familyName' | 'familyMembers' | 'preferences' | 'notes'; value: string } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();
  if (/\b(?:kya|what|who|tell|batao|bataiye|show|dikhao)\b|\?/i.test(lower)) {
    return null;
  }

  // 1. Family / Khandaan / Surname
  const famMatch =
    trimmed.match(/(?:mere\s+(?:khandaan|pariva?r)|my\s+(?:family|khandaan|surname|clan|lineage))\s*(?:ka\s+naam|name)?\s*(?:is|hai|:|=)?\s*([^\n।!?]{2,60})/i) ||
    trimmed.match(/(?:मेरे\s*(?:खानदान|परिवार)\s*(?:का\s*नाम)?)\s*([^\s।!?]+(?:\s+[^\s।!?]+){0,3})\s*(?:है|रखो|याद\s*रखो)?[।.!?]*$/);
  if (famMatch && famMatch[1]) {
    const val = famMatch[1].replace(/\b(?:hai|is|remember|save|yaad\s*rakhna|yaad\s*rakho)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    if (val.length >= 2) {
      return { field: 'familyName', value: val };
    }
  }

  // 2. Family member relation names ("remember my brother name is ...")
  const memberMatch =
    trimmed.match(
      /(?:remember(?:\s+that)?\s+|save\s+|yaad\s+rakh(?:na|o)\s+(?:ki\s+)?)?(?:my|mere|meri)\s+(father|dad|papa|mother|mom|mummy|brother|bhai|sister|behen|didi|uncle|chacha|mama|aunt|wife|husband|son|daughter|beta|beti|grandpa|dada|nana|grandma|dadi|nani)\s*(?:ka\s+naam|ki\s+naam|name)?\s*(?:is|hai|:)\s*([^\n।!?]{2,60})/i
    ) ||
    trimmed.match(/(?:मेरा|मेरी|मेरे)\s*(भाई|बहन|दीदी|पापा|डैड|मम्मी|माँ|चाचा|मामा|दादा|नाना|पत्नी|बेटा|बेटी)\s*(?:का\s*नाम)?\s+([^\s।!?]+(?:\s+[^\s।!?]+){0,2})\s*(?:है|रखो)/);
  if (memberMatch && memberMatch[1] && memberMatch[2]) {
    const relation = memberMatch[1].trim();
    const relName = memberMatch[2].replace(/\b(?:hai|is)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    if (relName.length >= 2) {
      return { field: 'familyMembers', value: `${relation}: ${relName}` };
    }
  }

  // 3. Personal preferences ("remember that I like ...")
  const prefMatch =
    trimmed.match(/(?:remember(?:\s+that)?|yaad\s+rakh(?:na|o)(?:\s+ki)?)\s+(?:i\s+(?:like|love|prefer|dislike|hate)|mujhe\s+.+?\s+pasand\s+hai|my\s+favorite\s+is)\s+(.{2,140})$/i) ||
    trimmed.match(/(?:याद\s*रख(?:ना|ो)\s*(?:कि)?)\s*(?:मुझे|मेरा)\s+(.{2,140})$/);
  if (prefMatch && prefMatch[1]) {
    const val = prefMatch[1].trim();
    if (val.length >= 2) {
      return { field: 'preferences', value: val };
    }
  }

  // 4. Generic "remember about me / save info"
  const noteMatch = trimmed.match(/(?:remember\s+(?:about\s+me|this)|save\s+(?:in\s+)?my\s+(?:info|profile|note|memory)|mere\s+baare\s+mein\s+yaad\s+rakho)[:\s]+(.{3,160})$/i);
  if (noteMatch && noteMatch[1]) {
    return { field: 'notes', value: noteMatch[1].trim() };
  }

  return null;
}

function isShowOwnerPhotosClient(command: string): boolean {
  const lower = command.toLowerCase();
  return (
    /\b(?:show|open|view|display|dikhao|dikha\s*do)\s+(?:my|owner|saved)\s+(?:photo|photos|image|images|pic|pics|picture|pictures|gallery|vault)\b/i.test(lower) ||
    /\b(?:my|owner)\s+(?:photo|photos|image|images|memory\s+vault)\s+(?:show|open|dikhao|dikha\s*do)\b/i.test(lower) ||
    /(?:मेरी|मेरा|ओनर)\s*(?:फोटो|तस्वीर|इमेज|पिक|पिक्चर)\s*(?:दिखाओ|दिखा\s*दो|खोलो)/.test(command)
  );
}

function getUnsafeSecurityOrPiracyRefusalClient(
  command: string,
  isHindiMode: boolean
): { english: string; spoken: string } | null {
  const trimmed = String(command || '').trim();
  const lower = trimmed.toLowerCase();

  const isModdedApk =
    /\b(?:mod\s*apk|modded(?:\s+apk|\s+version|\s+app|\s+game)?|hack(?:ed)?\s*(?:version|apk|app|game|coins)|cracked?\s*(?:apk|app|version)|pirated\s*(?:apk|app)|unlimited\s+(?:coins|gems|money)\s+(?:apk|mod)|happy\s*mod|happymod|apkmody)\b/i.test(
      lower
    ) || /मोड\s*एपीके|मॉड\s*एपीके|हैक\s*वर्जन|क्रैक\s*(?:एपीके|वर्जन)|फ्री\s*हैक/.test(trimmed);

  if (isModdedApk) {
    return {
      english:
        'I cannot assist with downloading or finding modded, cracked, or hacked APKs, Sir. I can open the official Google Play Store listing instead.',
      spoken: isHindiMode
        ? 'माफ़ कीजिए सर, मैं मॉडेड, क्रैक्ड या हैक्ड एपीके डाउनलोड करने में मदद नहीं कर सकता। सुरक्षा के लिए मैं आपको केवल ऑफिशियल गूगल प्ले स्टोर दिखा सकता हूँ।'
        : 'I cannot assist with downloading or finding modded, cracked, or hacked APKs, Sir. I can open the official Google Play Store listing instead.',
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
      english: 'I cannot help hack, access, or compromise anyone else’s phone or private data, Sir.',
      spoken: isHindiMode
        ? 'माफ़ कीजिए सर, मैं किसी दूसरे का फोन या निजी डेटा हैक या एक्सेस करने में मदद नहीं कर सकता।'
        : 'I cannot help hack, access, or compromise anyone else’s phone or private data, Sir.',
    };
  }

  return null;
}

function isUnsafeSecurityOrPiracyRequestClient(command: string): boolean {
  return Boolean(getUnsafeSecurityOrPiracyRefusalClient(command, false));
}

function extractWebDownloadCommandClient(
  command: string
): { searchQuery: string; downloadUrl?: string; autoTapDownload: boolean } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();
  if (isUnsafeSecurityOrPiracyRequestClient(trimmed)) {
    return null;
  }
  if (/\b(?:button|switch|screen\s*pe)\b/i.test(lower) && /\b(?:dabao|click|tap|press)\b/i.test(lower)) {
    return null;
  }

  const wantsDownloadLink =
    (/\b(?:download|install|subscription|apk|link)\b/i.test(lower) || /डाउनलोड|इंस्टॉल|सब्सक्रिप्शन|लिंक/.test(trimmed)) &&
    (/\b(?:chahiye|need|want|get|give|find|search|open|karo|kar\s*do|kar\s*lena|de\s*do|do|la\s*do|play\s*store|movie\s*box|moviebox|app|game|from)\b/i.test(lower) ||
      /चाहिए|दो|दिलाओ|करो|कर\s*लेना|खोजो|लाओ|प्ले\s*स्टोर/.test(trimmed));

  const wantsMovieBox = /\bmovie\s*box\b/i.test(lower) || /मूवी\s*बॉक्स/.test(trimmed);
  if (!wantsDownloadLink && !wantsMovieBox) return null;

  if (/^(?:download|install|डाउनलोड|इंस्टॉल)\s*(?:dabao|tap|click|press|दबाओ|क्लिक)/i.test(lower)) {
    return null;
  }

  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const query = trimmed
    .replace(/^(?:hey|hay|he|ok|okay|hi|hello|please|are|arey|yaar|mujhe|mere\s*ko|i\s+want|i\s+need|give\s+me|find\s+me|search\s+for|get\s+me)[,\s]+/gi, '')
    .replace(/^(?:jarvis|जार्विस)[,\s:-]*/i, '')
    .replace(/\b(?:chupchap|quietly|silently|from\s+play\s*store|play\s*store\s+se|play\s*store|kahin\s+se\s+bhi|kahan\s+se\s+bhi|kuch\s+se\s+bhi|anywhere|from\s+anywhere|please|link\s+de\s*do|link\s+do|ka\s+subscription|subscription|ka\s+link|chahiye|download\s+kar\s*lena|download\s+karo|download\s+kar\s*do|install\s+kar\s*lena|install\s+karo|install\s+kar\s*do|tap\s+download|click\s+download|download|install)\b/gi, ' ')
    .replace(/चुपचाप|प्ले\s*स्टोर\s*से|कहीं\s*से\s*भी|मुझे|मेरे\s*को|का\s*सब्सक्रिप्शन|सब्सक्रिप्शन|का\s*लिंक|लिंक|चाहिए|डाउनलोड\s*कर\s*लेना|डाउनलोड\s*करो|डाउनलोड|इंस्टॉल\s*करो|इंस्टॉल|दो|दिलाओ|करो/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!query || query.length < 2) return null;
  return {
    searchQuery: query,
    downloadUrl: urlMatch ? urlMatch[0] : undefined,
    autoTapDownload: true,
  };
}

function extractAlarmOrTimerClient(
  command: string
): { kind: 'timer' | 'alarm'; timerSeconds?: number; alarmHour?: number; alarmMinute?: number; alarmLabel: string } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  // Timer: "set a timer of 2 minutes", "2 minute ka timer laga do", "30 seconds timer"
  if (/\btimer\b/i.test(lower) || /टाइमर/.test(trimmed)) {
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

    return {
      kind: 'timer',
      timerSeconds: totalSeconds,
      alarmLabel: 'Jarvis Timer',
    };
  }

  // Alarm: "alarm of 7 o'clock", "set an alarm for 7:30 am", "subah 7 baje alarm laga do"
  if (/\balarm\b/i.test(lower) || /अलार्म/.test(trimmed)) {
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
      } else if (/\b(?:am|a\.m\.)\b/i.test(timeM[0])) {
        meridiem = 'am';
      } else if (/\b(?:pm|p\.m\.)\b/i.test(timeM[0])) {
        meridiem = 'pm';
      }
    }

    if (!meridiem) {
      if (/\b(?:pm|p\.m\.|shaam|sham|evening|night|raat|dopahar|afternoon)\b/i.test(lower) || /शाम|रात|दोपहर/.test(trimmed)) {
        meridiem = 'pm';
      } else if (/\b(?:am|a\.m\.|subah|morning|savere)\b/i.test(lower) || /सुबह|सवेरे/.test(trimmed)) {
        meridiem = 'am';
      }
    }

    if (meridiem.startsWith('p') && hour >= 1 && hour < 12) {
      hour += 12;
    } else if (meridiem.startsWith('a') && hour === 12) {
      hour = 0;
    } else if (!meridiem && hour >= 1 && hour <= 12) {
      // Smart default: next upcoming occurrence of that hour
      const now = new Date();
      const nowH = now.getHours();
      const nowM = now.getMinutes();
      if (hour < 12 && (hour < nowH || (hour === nowH && minute <= nowM)) && hour + 12 > nowH) {
        hour += 12;
      }
    }

    return {
      kind: 'alarm',
      alarmHour: hour,
      alarmMinute: minute,
      alarmLabel: 'Jarvis Alarm',
    };
  }

  return null;
}

function extractReminderCommandClient(
  command: string
): { reminderText: string; reminderTriggerAtMs: number; reminderTimeLabel: string; reminderDaily: boolean } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  const hasReminderCue =
    /\b(?:remind\s+me|set\s+(?:a\s+)?reminder|create\s+(?:a\s+)?reminder|reminder\s+set|yaad\s+dila(?:na|o|de|dena|do|iye)?|routine\s+set|daily\s+routine)\b/i.test(lower) ||
    /याद\s*दिला|रिमाइंडर|डेली\s*रूटीन|रूटीन\s*सेट/.test(trimmed);

  if (!hasReminderCue) return null;

  const isDaily =
    /\b(?:daily|every\s*day|everyday|roz|rozana|har\s*roz|har\s*din)\b/i.test(lower) ||
    /रोज़|रोज|प्रतिदिन|हर\s*दिन/.test(trimmed);

  const now = new Date();
  let triggerAtMs = 0;
  let timeLabel = '';

  const relMatch =
    lower.match(/\b(?:in|after)\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)\b/i) ||
    lower.match(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|ghante|ghanta|minutes?|mins?|min|minute|seconds?|secs?|sec)\s*(?:baad|ke\s+baad|mein|me|later)\b/i) ||
    trimmed.match(/(\d+(?:\.\d+)?)\s*(घंटे|घंटा|मिनट|सेकंड)\s*(?:बाद|के\s*बाद|में)/);

  if (relMatch) {
    const num = parseFloat(relMatch[1]);
    const unit = relMatch[2].toLowerCase();
    let deltaMs = num * 60000;
    if (/hour|hr|ghant|घंट/.test(unit)) deltaMs = num * 3600000;
    else if (/sec|सेकंड/.test(unit)) deltaMs = num * 1000;
    triggerAtMs = Date.now() + Math.max(5000, Math.round(deltaMs));
    const targetDate = new Date(triggerAtMs);
    timeLabel = targetDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } else {
    const clockMatch =
      lower.match(/\b(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?\b/i) ||
      lower.match(/\b(\d{1,2})\s*(?:o['’]?\s*clock|baje|बजे|am|pm|a\.m\.|p\.m\.)\b/i) ||
      lower.match(/\b(?:at|ko|par|pe)\s+(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\b/i);

    let hour = now.getHours();
    let minute = 0;
    let foundClock = false;
    let meridiem = '';

    if (clockMatch) {
      foundClock = true;
      hour = Math.min(23, Math.max(0, parseInt(clockMatch[1], 10)));
      if (clockMatch[2] && /^\d{2}$/.test(clockMatch[2])) {
        minute = Math.min(59, Math.max(0, parseInt(clockMatch[2], 10)));
        meridiem = (clockMatch[3] || '').toLowerCase();
      } else if (/\b(?:am|a\.m\.)\b/i.test(clockMatch[0])) {
        meridiem = 'am';
      } else if (/\b(?:pm|p\.m\.)\b/i.test(clockMatch[0])) {
        meridiem = 'pm';
      }
    }

    if (!meridiem) {
      if (/\b(?:pm|p\.m\.|shaam|sham|evening|night|raat|dopahar|afternoon)\b/i.test(lower) || /शाम|रात|दोपहर/.test(trimmed)) {
        meridiem = 'pm';
      } else if (/\b(?:am|a\.m\.|subah|morning|savere)\b/i.test(lower) || /सुबह|सवेरे/.test(trimmed)) {
        meridiem = 'am';
      }
    }

    if (foundClock) {
      if (meridiem.startsWith('p') && hour >= 1 && hour < 12) hour += 12;
      else if (meridiem.startsWith('a') && hour === 12) hour = 0;

      const target = new Date(now);
      target.setHours(hour, minute, 0, 0);
      if (/\b(?:tomorrow|kal)\b/i.test(lower) || /कल/.test(trimmed)) {
        if (target.getTime() <= Date.now()) {
          target.setDate(target.getDate() + 1);
        } else {
          target.setDate(target.getDate() + 1);
        }
      } else if (target.getTime() <= Date.now() + 5000) {
        if (!meridiem && hour >= 1 && hour < 12) {
          const pmTry = new Date(target);
          pmTry.setHours(hour + 12, minute, 0, 0);
          if (pmTry.getTime() > Date.now() + 5000) {
            target.setHours(hour + 12, minute, 0, 0);
          } else {
            target.setDate(target.getDate() + 1);
          }
        } else {
          target.setDate(target.getDate() + 1);
        }
      }
      triggerAtMs = target.getTime();
      timeLabel = target.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    } else {
      triggerAtMs = Date.now() + 15 * 60000;
      const targetDate = new Date(triggerAtMs);
      timeLabel = targetDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    }
  }

  let taskText = trimmed
    .replace(/^(?:hey|hi|ok|okay|please|jarvis|हे|ओके|जार्विस)[,\s]+/gi, '')
    .replace(/\b(?:remind\s+me|set\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|create\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|daily\s+routine|routine|daily|every\s*day|everyday|roz|rozana|har\s*roz|har\s*din)\b/gi, ' ')
    .replace(/\b(?:shaam|sham|subah|savere|raat|dopahar|morning|evening|night|afternoon|tomorrow|kal|aaj|today)\s*(?:ko|mein|me|par|pe)?\b/gi, ' ')
    .replace(/\b(?:in|after)?\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?|hr|ghante|ghanta|minutes?|mins?|min|minute|seconds?|secs?|sec)\s*(?:baad|ke\s+baad|mein|me|later)?\b/gi, ' ')
    .replace(/\b(?:at|for|ko|par|pe)?\s*\d{1,2}(?:\s*[:.]\s*\d{2})?\s*(?:o['’]?\s*clock|baje|am|pm|a\.m\.|p\.m\.)?\b/gi, ' ')
    .replace(/\b(?:ki|ke|ka|to|that|yaad\s+dila(?:na|o|de|dena|do|iye)?|mujhe|mere\s*ko)\b/gi, ' ')
    .replace(/शाम|सुबह|रात|दोपहर|कल|आज|रोज़|रोज|को|की|के|का|बजे|बाद|के\s*बाद|में|मुझे|मेरे\s*को|याद\s*दिला(?:ना|ओ|देना|दो|ना)?|रिमाइंडर|सेट\s*कर(?:ना|ो|दो)?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!taskText || taskText.length < 2) {
    taskText = 'Scheduled Reminder';
  } else {
    taskText = taskText.charAt(0).toUpperCase() + taskText.slice(1);
  }

  return {
    reminderText: taskText,
    reminderTriggerAtMs: triggerAtMs,
    reminderTimeLabel: timeLabel,
    reminderDaily: isDaily,
  };
}

function extractCameraCaptureClient(
  command: string
): { useFrontCamera: boolean } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();
  if (/\b(?:owner|my|saved)\s+(?:photo|photos|image|images|vault)\b/i.test(lower) && /\b(?:show|open|view|dikhao)\b/i.test(lower)) {
    return null;
  }

  const wantsSelfie =
    /\b(?:selfie|front\s*camera|selphi)\b/i.test(lower) || /सेल्फी|फ्रंट\s*कैमरा/.test(trimmed);
  const wantsPhotoCapture =
    (/\b(?:take|click|capture|shoot|snap|khicho|le\s*lo|lo)\b/i.test(lower) || /खींचो|ले\s*लो|क्लिक/.test(trimmed)) &&
    (/\b(?:photo|picture|pic|camera|snapshot)\b/i.test(lower) || /फोटो|तस्वीर|कैमरा/.test(trimmed));

  if (wantsSelfie || wantsPhotoCapture) {
    return { useFrontCamera: wantsSelfie };
  }
  return null;
}

function extractScreenAssistClient(
  command: string
): { screenAction: 'translate' | 'price' | 'search' | 'read' | 'summarize'; searchQuery: string } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  const mentionsScreen =
    /\b(?:on\s+(?:the\s+|my\s+)?screen|this\s+page|is\s+page|ye\s+page|yeh\s+page|screen\s+(?:ke\s+upar|pe|par|mein|me|translate|translation|read|check)|yeh\s+kya\s+cheez|ye\s+kya\s+cheez|kitne\s+(?:ki|ka)\s+(?:cheez|hai|price)|what\s+is\s+this\s+on\s+screen|translate\s+this|translation|search\s+this)\b/i.test(lower) ||
    /(?:स्क्रीन\s*(?:के\s*ऊपर|पर|पे|में)|इस\s*पेज|यह\s*पेज|ये\s*पेज|ये\s*क्या\s*चीज़|यह\s*क्या\s*चीज़|कितने\s*(?:की|का)|ट्रांसलेट|ट्रांसलेशन|अनुवाद)/.test(trimmed);

  const wantsTranslate =
    (/\btranslat(?:e|ion)\b/i.test(lower) || /ट्रांसलेट|ट्रांसलेशन|अनुवाद/.test(trimmed)) &&
    !/\b(?:speak|talk|turn|switch)\s+(?:to|in)\s+(?:hindi|english)\b/i.test(lower);

  const wantsPrice =
    /\b(?:kitne\s+(?:ki|ka)|price|cost|mrp|rate|kya\s+daam)\b/i.test(lower) || /कितने\s*(?:की|का)|कीमत|दाम/.test(trimmed);

  if (!mentionsScreen && !wantsTranslate && !wantsPrice) {
    return null;
  }

  let screenAction: 'translate' | 'price' | 'search' | 'read' | 'summarize' = 'read';
  if (wantsTranslate) {
    screenAction = 'translate';
  } else if (wantsPrice) {
    screenAction = 'price';
  } else if (/\b(?:search|find|dhundo|kya\s+cheez)\b/i.test(lower) || /सर्च|खोजो|क्या\s*चीज़/.test(trimmed)) {
    screenAction = 'search';
  } else if (/\b(?:summarize|summary|batao)\b/i.test(lower)) {
    screenAction = 'summarize';
  }

  return {
    screenAction,
    searchQuery: trimmed,
  };
}

function extractUiControlCommandClient(
  command: string,
  hasMatchedDeviceSetting: boolean
): { uiAction: string; uiTarget?: string; uiText?: string } | null {
  const trimmed = command.trim();
  const lower = trimmed.toLowerCase();

  if (/\b(?:go\s+back|navigate\s+back|press\s+back|back\s+jao|peeche\s+jao|piche\s+jao)\b/i.test(lower) || /पीछे\s*जाओ|बैक\s*जाओ/.test(trimmed)) {
    return { uiAction: 'back', uiTarget: 'Back' };
  }
  if (/\b(?:go\s+home|go\s+to\s+home\s*screen|home\s+screen\s+jao|home\s+par\s+jao)\b/i.test(lower) || /होम\s*स्क्रीन\s*(?:पर\s*)?जाओ/.test(trimmed)) {
    return { uiAction: 'home', uiTarget: 'Home' };
  }
  if (/\b(?:recent\s+apps|open\s+recents|show\s+recents|recent\s+screen)\b/i.test(lower) || /रीसेंट\s*ऐप्स/.test(trimmed)) {
    return { uiAction: 'recents', uiTarget: 'Recents' };
  }
  if (/\b(?:open\s+notifications?|show\s+notifications?|notification\s+panel|notifications?\s+kholo)\b/i.test(lower) || /नोटिफिकेशन\s*(?:पैनल|दिखाओ|खोलो)/.test(trimmed)) {
    return { uiAction: 'notifications', uiTarget: 'Notifications' };
  }
  if (/\b(?:take\s+(?:a\s+)?screenshot|screenshot\s+(?:lo|le\s*lo|karo|khicho))\b/i.test(lower) || /स्क्रीनशॉट\s*(?:लो|ले\s*लो|करो)/.test(trimmed)) {
    return { uiAction: 'screenshot', uiTarget: 'Screenshot' };
  }
  if (/\b(?:scroll\s+down|swipe\s+down|neeche\s+scroll|niche\s+scroll|scroll\s+neeche|scroll\s+niche)\b/i.test(lower) || /नीचे\s*स्क्रॉल|स्क्रॉल\s*नीचे/.test(trimmed)) {
    return { uiAction: 'scroll_down', uiTarget: 'Scroll Down' };
  }
  if (/\b(?:scroll\s+up|swipe\s+up|upar\s+scroll|scroll\s+upar)\b/i.test(lower) || /ऊपर\s*स्क्रॉल|स्क्रॉल\s*ऊपर/.test(trimmed)) {
    return { uiAction: 'scroll_up', uiTarget: 'Scroll Up' };
  }

  // Click / Tap / Press visible UI element ("Download dabao", "click Install", "allow button dabao")
  const clickMatch =
    trimmed.match(/^(?:(?:hey|ok|please|jarvis)[,\s]+)*(?:click|tap|press|hit|select|open\s+the)\s+(?:on\s+)?(?:the\s+)?(.+?)(?:\s+button|\s+link|\s+option)?$/i) ||
    trimmed.match(/^(.+?)\s+(?:button\s+)?(?:dabao|daba\s*do|tap\s*karo|click\s*karo|press\s*karo)$/i) ||
    trimmed.match(/^(.+?)\s+(?:बटन\s+)?(?:दबाओ|दबा\s*दो|क्लिक\s*करो|टैप\s*करो)$/);

  if (clickMatch && clickMatch[1]) {
    const rawTarget = clickMatch[1]
      .replace(/^(?:hey|ok|please|jarvis|हे|जार्विस)[,\s]+/gi, '')
      .replace(/\b(?:the|button|switch|option|on\s+screen)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      rawTarget.length >= 2 &&
      !/\b(?:camera|call|whatsapp|instagram|youtube|spotify|google|chrome|settings?)\b/i.test(rawTarget)
    ) {
      return { uiAction: 'click', uiTarget: rawTarget };
    }
  }

  // Toggle any on-screen switch / button (only if not handled by hardware DEVICE_SETTING)
  if (!hasMatchedDeviceSetting) {
    const onOffBtn =
      trimmed.match(/^(?:turn\s+(on|off)|enable|disable|toggle)\s+(?:the\s+)?(.+?)(?:\s+(?:button|switch|toggle))?$/i) ||
      trimmed.match(/^(.+?)\s+(?:button|switch|toggle)\s+(?:ko\s+)?(on|off|chalu|band|toggle)\s*(?:karo|kar\s*do)?$/i);
    if (onOffBtn) {
      const firstIsMode = /^(on|off|enable|disable|toggle)$/i.test(onOffBtn[1]);
      const modeWord = (firstIsMode ? onOffBtn[1] : onOffBtn[2]).toLowerCase();
      const targetWord = (firstIsMode ? onOffBtn[2] : onOffBtn[1]).trim();
      if (targetWord && targetWord.length >= 2 && !/\b(?:lock|phone|screen)\b/i.test(targetWord)) {
        const uiAction =
          modeWord === 'on' || modeWord === 'enable' || modeWord === 'chalu'
            ? 'toggle_on'
            : modeWord === 'off' || modeWord === 'disable' || modeWord === 'band'
            ? 'toggle_off'
            : 'toggle';
        return { uiAction, uiTarget: targetWord };
      }
    }
  }

  // Type text into currently focused input
  const typeMatch = trimmed.match(/^(?:(?:hey|ok|jarvis)[,\s]+)*(?:type|enter\s+text|write|likho)\s+(.+)$/i);
  if (typeMatch && typeMatch[1] && !/\b(?:whatsapp|instagram|message|msg)\b/i.test(lower)) {
    return { uiAction: 'type_text', uiText: typeMatch[1].trim(), uiTarget: 'Input Field' };
  }

  return null;
}

function isReadNotificationsQueryClient(command: string): boolean {
  const lower = command.toLowerCase().trim();
  if (/\b(?:open|pull\s*down|swipe\s*down)\s+notification\s*(?:panel|bar|shade)\b|नोटिफिकेशन\s*पैनल/.test(lower + command)) {
    return false;
  }
  return (
    /\b(?:read|check|any|unread|new|missed|tell\s+me)\s+(?:my\s+|recent\s+|all\s+|important\s+)?(?:notifications?|alerts?|messages?)\b/i.test(lower) ||
    /\b(?:koi\s+(?:naya\s+|important\s+)?(?:message|msg|notification)|notification\s+(?:padho|batao|sunao|check)|messages?\s+(?:padho|sunao))\b/i.test(lower) ||
    /(?:नोटिफिकेशन|मैसेज)\s*(?:पढ़ो|बताओ|सुनाओ|चेक\s*करो)|कोई\s*(?:नया\s*)?मैसेज\s*आया/.test(command)
  );
}

function isProactiveBriefingQueryClient(command: string): boolean {
  const lower = command.toLowerCase().trim();
  return (
    /\b(?:brief\s+me|morning\s+briefing|daily\s+briefing|status\s+report|proactive\s+(?:brief|briefing|report)|sitrep|give\s+me\s+a\s+brief)\b/i.test(lower) ||
    /\b(?:kya\s+chal\s+raha|aaj\s+ka\s+haal|poora\s+status|pura\s+status)\b/i.test(lower) ||
    /(?:ब्रीफिंग|स्टेटस\s*रिपोर्ट|आज\s*का\s*हाल)/.test(command)
  );
}

export function parseCommandLocallyClient(
  command: string,
  customWakeWord: string = 'Jarvis',
  contacts: Contact[] = [],
  personalityMode: PersonalityMode = 'balanced',
  activeLanguage: string = 'English',
  activeLanguageCode: string = 'en-US',
  deviceContext?: {
    localDate?: string;
    localTime?: string;
    batteryLevel?: number;
    isCharging?: boolean;
    ringerMode?: 'normal' | 'vibrate' | 'silent';
    wifiEnabled?: boolean;
    networkConnected?: boolean;
    networkType?: string;
    userName?: string;
    ownerProfile?: OwnerProfile;
  }
) {
  const safeCommand = String(command || '');
  const lower = safeCommand.toLowerCase().trim();
  const isFriendTone = personalityMode === 'friend';
  const hasHindiOrHinglishUtterance =
    /[\u0900-\u097F]/.test(safeCommand) ||
    /\b(?:kitne|baj\s*rahe|baje|kya\s+time|samay|tarikh|taarikh|karo|bhejo|kholo|chalao|bajao|mera\s+naam|tumhara\s+naam|aapka\s+naam|batao|bataiye|ruko|chup)\b/i.test(lower);
  const isHindiMode =
    String(activeLanguage || '').toLowerCase() === 'hindi' ||
    String(activeLanguage || '').toLowerCase() === 'hinglish' ||
    String(activeLanguageCode || '').toLowerCase().startsWith('hi') ||
    hasHindiOrHinglishUtterance;

  const switchedLang = detectLanguageSwitchClient(command);
  if (switchedLang) {
    let reply = `Yes sir, language switched to ${switchedLang.label}.`;
    if (switchedLang.label === 'Hindi' || switchedLang.label === 'Hinglish') {
      reply = isFriendTone ? 'अरे बिल्कुल दोस्त! अब से मैं हिंदी में बात करूँगा।' : 'जी सर, अब मैं हिंदी में बात करूँगा।';
    } else if (switchedLang.label === 'English') {
      reply = isFriendTone ? 'Got it buddy! Switched back to English.' : 'Yes sir, I have switched back to English.';
    }
    return {
      intent: 'SET_LANGUAGE',
      englishActionSummary: `Language switched to ${switchedLang.label} (${switchedLang.code}).`,
      hindiVoiceReply: reply,
      wakeWordDetected: matchesWakeWord(command, customWakeWord),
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

  const matched = matchContactClient(lower, contacts, command);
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
      const spokenName = extractSpokenPersonNameClient(command);
      if (spokenName) {
        targetContact = spokenName;
        shortContact = spokenName;
      }
    }
  }

  let msg = extractWhatsAppMessageClient(command, targetContact);

  let vol = 75;
  let br = 80;
  let appId = 'whatsapp';
  let appLabel = 'WhatsApp';
  let settingType = '';
  let settingAction = '';
  let settingLabel = '';
  let ringerMode: 'normal' | 'vibrate' | 'silent' | undefined;

  const isAppLaunchCommand =
    /\b(open|launch|kholo|start|chalu)\b|खोलो|चलाओ|चालू/i.test(lower) ||
    /\bplay\s+(free\s*f\s*ire|freefire|bgmi|pubg)\b/i.test(lower);
  const hasPhoneNumber = /\d{4,}/.test(lower);
  const hasOtherActionVerb =
    /\b(open|launch|kholo|start|chalu|search|find|play|call|dial|send|message|msg|whatsapp|youtube|instagram|spotify)\b|खोलो|चलाओ|सर्च|कॉल|मैसेज|भेजो/i.test(lower);
  const isStandbyRequest =
    !hasOtherActionVerb &&
    (/\b(standby|stand\s*by|go\s+to\s+background|background\s+mode|background\s+mein|minimize\s+(?:jarvis|app))\b/i.test(lower) ||
      /(स्टैंडबाय|बैकग्राउंड\s*में\s*(?:जाओ|रखो|करो))/.test(command));
  const matchedSetting = resolveDeviceSettingClient(lower, command);
  const instaCmd = extractInstagramMessageCommandClient(command);
  const musicCmd = extractMusicCommandClient(command);
  const appSearch = extractAppSearchClient(command);
  const isBatteryOrDiagnostic =
    /\b(battery|charging|diagnostic|diagnostics)\b/.test(lower) ||
    (/\bstatus\b/.test(lower) && !lower.includes('whatsapp'));

  const isCallCue =
    /\b(call|dial|ring)\b/.test(lower) ||
    /(call\s*karo|call\s*lagao|phone\s*karo|phone\s*lagao)/.test(lower) ||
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

  const wantsLockPhone = isLockPhoneCommandClient(command);
  const lockPinToSave = extractLockPinSetupClient(command);
  const wantsPhoneUnlock = isUnlockPhoneCommandClient(command);
  const userNameToSave = extractUserNameSetupClient(command);
  const profileMemoryCmd = extractProfileMemorySaveClient(command);
  const wantsShowOwnerPhotos = isShowOwnerPhotosClient(command);
  const webDownloadCmd = extractWebDownloadCommandClient(command);
  const reminderCmd = extractReminderCommandClient(command);
  const alarmTimerCmd = reminderCmd ? null : extractAlarmOrTimerClient(command);
  const cameraCaptureCmd = extractCameraCaptureClient(command);
  const screenAssistCmd = extractScreenAssistClient(command);
  const uiControlCmd = extractUiControlCommandClient(command, Boolean(matchedSetting));
  const wantsOverlayPermission = isOverlayPermissionCommandClient(command);
  const wantsAccessibilityAutoSend = isAccessibilityAutoSendCommandClient(command);
  const busyCallCmd = extractBusyCallModeClient(command);
  const callCtrlCmd = extractCallControlClient(command);
  const wantsReadNotifications = isReadNotificationsQueryClient(command);
  const wantsProactiveBriefing = isProactiveBriefingQueryClient(command);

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
  let timerSeconds: number | undefined;
  let alarmHour: number | undefined;
  let alarmMinute: number | undefined;
  let alarmLabel: string | undefined;
  let reminderText: string | undefined;
  let reminderTriggerAtMs: number | undefined;
  let reminderTimeLabel: string | undefined;
  let reminderDaily: boolean | undefined;
  let screenAction: 'translate' | 'price' | 'search' | 'read' | 'summarize' | undefined;
  let useFrontCamera: boolean | undefined;

  const unsafeRefusal = getUnsafeSecurityOrPiracyRefusalClient(command, isHindiMode);

  if (unsafeRefusal) {
    intent = 'GENERAL_CONVERSATION';
  } else if (isStopSpeakingCommandClient(command, customWakeWord)) {
    intent = 'STOP_SPEAKING';
  } else if (busyCallCmd) {
    intent = 'BUSY_CALL_MODE';
    busyEnabled = busyCallCmd.enabled;
    callReason = busyCallCmd.reason;
  } else if (callCtrlCmd) {
    intent = 'CALL_CONTROL';
    callAction = callCtrlCmd.callAction;
    callReason = callCtrlCmd.callReason;
  } else if (wantsReadNotifications) {
    intent = 'READ_NOTIFICATIONS';
  } else if (wantsProactiveBriefing) {
    intent = 'PROACTIVE_BRIEFING';
  } else if (reminderCmd) {
    intent = 'CREATE_REMINDER';
    reminderText = reminderCmd.reminderText;
    reminderTriggerAtMs = reminderCmd.reminderTriggerAtMs;
    reminderTimeLabel = reminderCmd.reminderTimeLabel;
    reminderDaily = reminderCmd.reminderDaily;
  } else if (alarmTimerCmd) {
    intent = 'SET_ALARM_TIMER';
    timerSeconds = alarmTimerCmd.timerSeconds;
    alarmHour = alarmTimerCmd.alarmHour;
    alarmMinute = alarmTimerCmd.alarmMinute;
    alarmLabel = alarmTimerCmd.alarmLabel;
  } else if (cameraCaptureCmd) {
    intent = 'CAMERA_CAPTURE';
    useFrontCamera = cameraCaptureCmd.useFrontCamera;
    appId = 'camera';
    appLabel = 'Camera';
  } else if (screenAssistCmd) {
    intent = 'SCREEN_ASSIST';
    screenAction = screenAssistCmd.screenAction;
    searchQuery = screenAssistCmd.searchQuery;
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
  } else if (profileMemoryCmd) {
    intent = 'SAVE_PROFILE_DATA';
    profileField = profileMemoryCmd.field;
    profileValue = profileMemoryCmd.value;
  } else if (wantsShowOwnerPhotos) {
    intent = 'SHOW_OWNER_PHOTOS';
  } else if (webDownloadCmd) {
    intent = 'WEB_LINK_DOWNLOAD';
    searchQuery = webDownloadCmd.searchQuery;
    downloadUrl = webDownloadCmd.downloadUrl;
    autoTapDownload = webDownloadCmd.autoTapDownload;
    appLabel = webDownloadCmd.searchQuery;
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
  } else if (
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
  } else if (isWhatsAppCue) {
    intent = 'WHATSAPP_SEND';
    if (!msg) {
      msg = '';
    }
  } else if (uiControlCmd) {
    intent = 'UI_CONTROL';
    uiAction = uiControlCmd.uiAction;
    uiTarget = uiControlCmd.uiTarget;
    uiText = uiControlCmd.uiText;
  } else if (
    (lower.includes('volume') || lower.includes('aawaz') || lower.includes('mute') ||
      ((lower.includes('sound') || lower.includes('audio')) && /\b(up|down|high|low|max|full|half|increase|decrease|set|kam|zyada|badhao|\d+)\b/i.test(lower))) &&
    !/\b(editing|edit|tutorial|video|app|kaise)\b/i.test(lower)
  ) {
    intent = 'SYSTEM_VOLUME';
    if (lower.includes('mute')) vol = 0;
    else if (lower.includes('max') || lower.includes('full')) vol = 100;
    else if (lower.includes('half')) vol = 50;
    else {
      const m = command.match(/\d+/);
      vol = m ? Math.min(100, Math.max(0, parseInt(m[0], 10))) : 75;
    }
  } else if (
    (lower.includes('bright') || lower.includes('roshni') ||
      ((lower.includes('screen') || lower.includes('display') || lower.includes('dim')) &&
        /\b(bright|brightness|dim|dark|light|full|max|kam|zyada|badhao|ghatao|\d+%?)\b/i.test(lower))) &&
    !/\bgreen\s*screen\b|\b(editing|edit|tutorial|photo|image|app|kaise|kaunsa)\b/i.test(lower)
  ) {
    intent = 'SYSTEM_BRIGHTNESS';
    if (lower.includes('dim') || lower.includes('night')) br = 30;
    else if (lower.includes('max') || lower.includes('full')) br = 100;
    else {
      const m = command.match(/\d+/);
      br = m ? Math.min(100, Math.max(10, parseInt(m[0], 10))) : 50;
    }
  } else if (
    lower.includes('terminal') ||
    lower.includes('cmd') ||
    lower.includes('bash') ||
    lower.includes('ping')
  ) {
    intent = 'SYSTEM_TERMINAL';
    appId = 'terminal';
    appLabel = 'Terminal';
  } else if (isAppLaunchCommand) {
    intent = 'LAUNCH_APP';
    const resolvedApp = resolveRequestedAppClient(command);
    appId = resolvedApp.appId;
    appLabel = resolvedApp.appLabel;
  }

  let hindiVoiceReply = '';
  let englishActionSummary = '';

  if (intent === 'STOP_SPEAKING') {
    englishActionSummary = 'Stopped speaking.';
    hindiVoiceReply = '';
  } else if (intent === 'BUSY_CALL_MODE') {
    if (busyEnabled) {
      englishActionSummary = `Yes sir, Busy Call WhatsApp Auto-Reply is armed (${callReason || 'busy'}). When any incoming call ends, I will send your WhatsApp message and lock the phone.`;
      hindiVoiceReply = isHindiMode
        ? `जी सर, ऑटो व्हाट्सएप कॉल मोड चालू हो गया है। कॉल कटते ही मैं सामने वाले को व्हाट्सएप पर मैसेज भेजकर फोन वापस लॉक कर दूँगा।`
        : englishActionSummary;
    } else {
      englishActionSummary = 'Yes sir, Busy Call WhatsApp Mode has been turned off.';
      hindiVoiceReply = isHindiMode ? 'जी सर, बिज़ी कॉल व्हाट्सएप मोड बंद कर दिया गया है।' : englishActionSummary;
    }
  } else if (intent === 'CALL_CONTROL') {
    if (callAction === 'end') {
      englishActionSummary = 'Yes sir, ending the phone call now.';
      hindiVoiceReply = isHindiMode ? 'जी सर, कॉल काट रहा हूँ।' : englishActionSummary;
    } else {
      englishActionSummary = callReason
        ? `Yes sir, answering the call on speakerphone and saying: "${callReason}".`
        : 'Yes sir, answering the incoming call on speakerphone.';
      hindiVoiceReply = isHindiMode
        ? callReason
          ? `जी सर, कॉल स्पीकर पर उठाकर बोल रहा हूँ: ${callReason}`
          : 'जी सर, कॉल स्पीकर पर उठा रहा हूँ।'
        : englishActionSummary;
    }
  } else if (intent === 'LOCK_PHONE') {
    englishActionSummary = 'Yes, Sir. Locking your phone screen now.';
    hindiVoiceReply = isHindiMode ? 'जी सर, फोन की स्क्रीन लॉक कर रहा हूँ।' : englishActionSummary;
  } else if (intent === 'SET_LOCK_PIN') {
    englishActionSummary = 'Yes sir, your device lock PIN has been saved securely on this phone for voice unlock.';
    hindiVoiceReply = isHindiMode
      ? 'जी सर, आपका लॉक पिन इस फोन पर सुरक्षित रूप से सेव हो गया है।'
      : englishActionSummary;
  } else if (intent === 'UNLOCK_PHONE') {
    englishActionSummary = 'Yes sir, unlocking your phone screen now.';
    hindiVoiceReply = isHindiMode ? 'जी सर, फोन का लॉक खोल रहा हूँ।' : englishActionSummary;
  } else if (intent === 'OPEN_OVERLAY_PERMISSION') {
    englishActionSummary = 'Yes sir, opening Display Over Other Apps permission for JARVIS so the floating orb works over every app.';
    hindiVoiceReply = isHindiMode
      ? 'जी सर, मैं डिस्प्ले ओवर अदर ऐप्स की परमिशन खोल रहा हूँ ताकि जार्विस का लोगो हर ऐप के ऊपर दिख सके।'
      : englishActionSummary;
  } else if (intent === 'OPEN_ACCESSIBILITY_PERMISSION') {
    englishActionSummary = 'Yes sir, opening Accessibility settings so you can enable JARVIS Direct Auto-Send for WhatsApp.';
    hindiVoiceReply = isHindiMode
      ? 'जी सर, व्हाट्सएप डायरेक्ट ऑटो-सेंड चालू करने के लिए एक्सेसिबिलिटी सेटिंग्स खोल रहा हूँ।'
      : englishActionSummary;
  } else if (intent === 'SET_USER_NAME') {
    englishActionSummary = `Nice to meet you, ${userNamePayload}! I will remember your name.`;
    hindiVoiceReply = isHindiMode
      ? `जी सर ${userNamePayload}, मैंने आपका नाम याद रख लिया है।`
      : englishActionSummary;
  } else if (intent === 'SAVE_PROFILE_DATA') {
    const fieldLabel =
      profileField === 'familyName'
        ? 'family/khandaan name'
        : profileField === 'familyMembers'
        ? 'family member info'
        : profileField === 'preferences'
        ? 'personal preference'
        : 'personal memory note';
    englishActionSummary = `Saved your ${fieldLabel}: "${profileValue}".`;
    hindiVoiceReply = isHindiMode
      ? `जी सर, मैंने यह जानकारी आपके मेमोरी वॉल्ट में सुरक्षित सेव कर ली है: "${profileValue}"।`
      : `Got it, sir. I've stored your ${fieldLabel} in my memory vault: "${profileValue}".`;
  } else if (intent === 'SHOW_OWNER_PHOTOS') {
    englishActionSummary = 'Opening your Owner Photo Vault.';
    hindiVoiceReply = isHindiMode ? 'जी सर, आपकी सेव की गई फोटो खोल रहा हूँ।' : 'Right away, sir. Opening your saved photos.';
  } else if (intent === 'READ_NOTIFICATIONS') {
    englishActionSummary = 'Checking your recent important notifications, sir.';
    hindiVoiceReply = isHindiMode ? 'जी सर, आपके ज़रूरी नोटिफिकेशन चेक कर रहा हूँ।' : englishActionSummary;
  } else if (intent === 'PROACTIVE_BRIEFING') {
    englishActionSummary = 'Compiling your J.A.R.V.I.S. status briefing, sir.';
    hindiVoiceReply = isHindiMode ? 'जी सर, आपकी ताज़ा ब्रीफिंग तैयार कर रहा हूँ।' : englishActionSummary;
  } else if (intent === 'CREATE_REMINDER') {
    const dailyTag = reminderDaily ? ' (Daily)' : '';
    englishActionSummary = `Reminder scheduled for ${reminderTimeLabel}${dailyTag}: "${reminderText}".`;
    hindiVoiceReply = isHindiMode
      ? `जी सर, ${reminderTimeLabel}${reminderDaily ? ' (रोज़ाना)' : ''} के लिए रिमाइंडर सेट कर दिया है: "${reminderText}"। समय होते ही मैं खुद बोलकर याद दिला दूँगा!`
      : `Yes, Sir. I have scheduled your${reminderDaily ? ' daily' : ''} reminder for ${reminderTimeLabel}: "${reminderText}". I will alert you right on time.`;
  } else if (intent === 'SET_ALARM_TIMER') {
    if (typeof timerSeconds === 'number' && timerSeconds > 0) {
      const mins = Math.floor(timerSeconds / 60);
      const secs = timerSeconds % 60;
      const durTextEn = mins > 0 && secs > 0 ? `${mins} min ${secs} sec` : mins > 0 ? `${mins} minute${mins > 1 ? 's' : ''}` : `${secs} seconds`;
      const durTextHi = mins > 0 && secs > 0 ? `${mins} मिनट ${secs} सेकंड` : mins > 0 ? `${mins} मिनट` : `${secs} सेकंड`;
      englishActionSummary = `Done yaar, setting a ${durTextEn} timer right now.`;
      hindiVoiceReply = isHindiMode
        ? `हो गया यार, ${durTextHi} का टाइमर लगा दिया है!`
        : englishActionSummary;
    } else {
      const h12 = ((alarmHour ?? 7) % 12) || 12;
      const mStr = String(alarmMinute ?? 0).padStart(2, '0');
      const ampm = (alarmHour ?? 7) >= 12 ? 'PM' : 'AM';
      englishActionSummary = `Done! Setting your alarm for ${h12}:${mStr} ${ampm}.`;
      hindiVoiceReply = isHindiMode
        ? `बिल्कुल यार, ${h12}:${mStr} ${ampm} का अलार्म सेट कर दिया है।`
        : englishActionSummary;
    }
  } else if (intent === 'CAMERA_CAPTURE') {
    englishActionSummary = useFrontCamera
      ? 'Opening your front camera and taking a selfie now!'
      : 'Opening camera and snapping a photo right away!';
    hindiVoiceReply = isHindiMode
      ? useFrontCamera
        ? 'हां यार, फ्रंट कैमरा खोलकर सेल्फी ले रहा हूँ—तैयार रहो!'
        : 'हां यार, कैमरा खोलकर फोटो खींच रहा हूँ!'
      : englishActionSummary;
  } else if (intent === 'SCREEN_ASSIST') {
    englishActionSummary =
      screenAction === 'translate'
        ? 'Reading and translating what is currently on your screen.'
        : screenAction === 'price'
        ? 'Checking the product and price shown on your screen.'
        : screenAction === 'search'
        ? 'Searching details about what is currently on your screen.'
        : 'Reading the current screen for you.';
    hindiVoiceReply = isHindiMode
      ? screenAction === 'translate'
        ? 'देख रहा हूँ यार स्क्रीन पर क्या लिखा है, अभी ट्रांसलेट करके बताता हूँ!'
        : screenAction === 'price'
        ? 'रुको यार, स्क्रीन वाली चीज़ और उसका दाम चेक कर रहा हूँ!'
        : 'स्क्रीन चेक करके अभी बताता हूँ यार!'
      : englishActionSummary;
  } else if (intent === 'WEB_LINK_DOWNLOAD') {
    englishActionSummary = `Opening Play Store / download links for "${searchQuery}" and ready to tap Install quietly.`;
    hindiVoiceReply = isHindiMode
      ? `बिल्कुल यार, "${searchQuery}" डाउनलोड करने के लिए Play Store खोल रहा हूँ—Install बटन खुद दबा दूँगा।`
      : `On it! Opening Play Store for "${searchQuery}" and I will tap Install automatically when it appears.`;
  } else if (intent === 'UI_CONTROL') {
    englishActionSummary =
      uiAction === 'click'
        ? `Tapping "${uiTarget}" on screen.`
        : uiAction === 'toggle_on' || uiAction === 'toggle_off' || uiAction === 'toggle'
        ? `Controlling "${uiTarget}" switch on screen.`
        : uiAction === 'type_text'
        ? `Typing "${uiText}" into active input field.`
        : `Executing screen control: ${uiTarget || uiAction}.`;
    hindiVoiceReply = isHindiMode
      ? uiAction === 'click'
        ? `जी सर, स्क्रीन पर "${uiTarget}" बटन दबा रहा हूँ।`
        : uiAction === 'scroll_down'
        ? 'जी सर, नीचे स्क्रॉल कर रहा हूँ।'
        : uiAction === 'scroll_up'
        ? 'जी सर, ऊपर स्क्रॉल कर रहा हूँ।'
        : uiAction === 'back'
        ? 'जी सर, पीछे जा रहा हूँ।'
        : uiAction === 'home'
        ? 'जी सर, होम स्क्रीन पर जा रहा हूँ।'
        : `जी सर, ${uiTarget || uiAction} कर रहा हूँ।`
      : englishActionSummary;
  } else if (intent === 'STANDBY_BACKGROUND') {
    englishActionSummary = 'Yes sir, moving to cool background standby. Say "Hey Jarvis" whenever you need me.';
    hindiVoiceReply = isHindiMode
      ? 'जी सर, मैं बैकग्राउंड स्टैंडबाय मोड में जा रहा हूँ। जब भी ज़रूरत हो, "हे जार्विस" बोलें।'
      : englishActionSummary;
  } else if (intent === 'CALL_CONTACT') {
    const hindiHonorific = shortContact === 'Mother' || shortContact === 'Mom' ? 'मॉम' : shortContact === 'Father' || shortContact === 'Dad' ? 'पापा' : targetContact;
    englishActionSummary = isFriendTone
      ? `Calling ${targetContact} directly right now!`
      : `Yes sir, placing a direct call to ${targetContact}.`;
    hindiVoiceReply = isHindiMode
      ? isFriendTone
        ? `अरे बिल्कुल भाई, ${hindiHonorific} को अभी डायरेक्ट कॉल लगा रहा हूँ।`
        : `जी सर, ${hindiHonorific} को डायरेक्ट कॉल लगा रहा हूँ।`
      : englishActionSummary;
  } else if (intent === 'INSTAGRAM_SEND') {
    englishActionSummary = `Yes sir, opening Instagram and sending message to ${targetContact}: "${msg}".`;
    hindiVoiceReply = isHindiMode
      ? `जी सर, इंस्टाग्राम खोलकर ${targetContact} को मैसेज भेज रहा हूँ: "${msg}"।`
      : englishActionSummary;
  } else if (intent === 'PLAY_MUSIC') {
    if (mediaAction === 'pause') {
      englishActionSummary = 'Yes sir, pausing music playback.';
      hindiVoiceReply = isHindiMode ? 'जी सर, गाना रोक दिया गया है।' : englishActionSummary;
    } else if (mediaAction === 'next') {
      englishActionSummary = 'Yes sir, skipping to the next song.';
      hindiVoiceReply = isHindiMode ? 'जी सर, अगला गाना चला रहा हूँ।' : englishActionSummary;
    } else if (mediaAction === 'previous') {
      englishActionSummary = 'Yes sir, playing the previous song.';
      hindiVoiceReply = isHindiMode ? 'जी सर, पिछला गाना चला रहा हूँ।' : englishActionSummary;
    } else {
      englishActionSummary = searchQuery
        ? `Yes sir, playing "${searchQuery}" now.`
        : 'Yes sir, playing music on your phone now.';
      hindiVoiceReply = isHindiMode
        ? searchQuery
          ? `जी सर, "${searchQuery}" गाना चला रहा हूँ।`
          : 'जी सर, गाना प्ले कर रहा हूँ।'
        : englishActionSummary;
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
      englishActionSummary = msg
        ? `Ready to send "${msg}" on WhatsApp. Who should I send it to, Sir?`
        : 'Who should I send the WhatsApp message to, Sir?';
      hindiVoiceReply = isHindiMode
        ? msg
          ? `जी सर, "${msg}" WhatsApp पर किसको भेजना है?`
          : 'जी सर, WhatsApp पर मैसेज किसको भेजना है?'
        : englishActionSummary;
    } else if (!msg) {
      englishActionSummary = `Ready to message ${targetContact} on WhatsApp. What should I write, Sir?`;
      hindiVoiceReply = isHindiMode
        ? `जी सर, ${hindiHonorific} को WhatsApp पर क्या मैसेज भेजना है?`
        : englishActionSummary;
    } else {
      englishActionSummary = isFriendTone
        ? `Sending to ${targetContact} on WhatsApp: "${msg}"`
        : `Sending to ${targetContact} on WhatsApp: "${msg}"`;
      hindiVoiceReply = isHindiMode
        ? isFriendTone
          ? `जी दोस्त, ${hindiHonorific} को WhatsApp पर भेज रहा हूँ: "${msg}"।`
          : `जी सर, ${hindiHonorific} को WhatsApp पर भेज रहा हूँ: "${msg}"।`
        : `Done, Sir. Sending to ${targetContact} on WhatsApp: "${msg}".`;
    }
  } else if (intent === 'SEARCH_WEB') {
    englishActionSummary = isFriendTone
      ? `Searching "${searchQuery}" on ${appLabel} right now!`
      : `Yes sir, searching "${searchQuery}" inside ${appLabel}.`;
    hindiVoiceReply = isHindiMode
      ? isFriendTone
        ? `अभी लो भाई, ${appLabel} पर "${searchQuery}" सर्च कर रहा हूँ!`
        : `जी सर, ${appLabel} में "${searchQuery}" सर्च कर रहा हूँ।`
      : englishActionSummary;
  } else if (intent === 'SYSTEM_VOLUME') {
    englishActionSummary = vol === 0 ? 'Yes sir, master audio muted.' : `Yes sir, master audio volume set to ${vol}%.`;
    hindiVoiceReply = isHindiMode
      ? vol === 0
        ? 'जी सर, सिस्टम को म्यूट कर दिया गया है।'
        : `जी सर, सिस्टम वॉल्यूम ${vol}% पर सेट कर दिया गया है।`
      : englishActionSummary;
  } else if (intent === 'SYSTEM_BRIGHTNESS') {
    englishActionSummary = `Yes sir, display brightness adjusted to ${br}%.`;
    hindiVoiceReply = isHindiMode ? `जी सर, डिस्प्ले ब्राइटनेस ${br}% पर एडजस्ट कर दी गई है।` : englishActionSummary;
  } else if (intent === 'LAUNCH_APP') {
    englishActionSummary = isFriendTone
      ? `Sure buddy, opening ${appLabel} app right now!`
      : `Yes sir, ${appLabel} app is opening.`;
    hindiVoiceReply = isHindiMode
      ? isFriendTone
        ? `हां दोस्त, ${appLabel} ऐप अभी खोल रहा हूँ!`
        : `जी सर, ${appLabel} ऐप खुल रहा है।`
      : englishActionSummary;
  } else if (intent === 'DEVICE_SETTING') {
    if (settingType === 'ringer') {
      englishActionSummary = isFriendTone
        ? `Done buddy! Switched phone to ${settingLabel}.`
        : `Yes sir, switching phone to ${settingLabel}.`;
      hindiVoiceReply = isHindiMode
        ? `जी सर, फोन को ${settingLabel} में बदल दिया गया है।`
        : englishActionSummary;
    } else if (settingType === 'flashlight') {
      englishActionSummary = `Yes sir, flashlight turned ${settingAction}.`;
      hindiVoiceReply = isHindiMode
        ? `जी सर, टॉर्च ${settingAction === 'on' ? 'चालू' : 'बंद'} कर दी गई है।`
        : englishActionSummary;
    } else {
      const actionVerb = settingAction === 'on' ? 'to turn on' : settingAction === 'off' ? 'to turn off' : '';
      englishActionSummary = actionVerb
        ? `Yes sir, opening ${settingLabel} control ${actionVerb} ${settingLabel}.`
        : `Yes sir, opening ${settingLabel} settings.`;
      hindiVoiceReply = isHindiMode
        ? `जी सर, ${settingLabel} सेटिंग पैनल खोल रहा हूँ।`
        : englishActionSummary;
    }
  } else if (intent === 'SYSTEM_DIAGNOSTIC') {
    const bat = deviceContext?.batteryLevel;
    const chg = deviceContext?.isCharging;
    const batStr =
      typeof bat === 'number'
        ? `${bat}%${chg ? ' and charging' : ''}`
        : 'currently unavailable in browser telemetry';
    const netStr =
      deviceContext?.networkConnected === false
        ? 'Offline'
        : deviceContext?.networkType
        ? deviceContext.networkType.toUpperCase()
        : 'Online';
    const ringerStr = deviceContext?.ringerMode ? `, Sound: ${deviceContext.ringerMode}` : '';

    if (lower.includes('battery') || lower.includes('charging')) {
      englishActionSummary =
        typeof bat === 'number'
          ? `Yes sir, your phone battery is at ${batStr}.`
          : 'Your browser does not expose battery telemetry here, sir—on the Android APK I can read your exact phone battery percentage.';
      hindiVoiceReply = isHindiMode
        ? typeof bat === 'number'
          ? `जी सर, आपके फोन की बैटरी अभी ${bat}% है${chg ? ' और चार्ज हो रही है' : ''}।`
          : 'सर, ब्राउज़र बैटरी जानकारी नहीं दे रहा है—एंड्रॉयड ऐप में मैं आपकी सही बैटरी प्रतिशत बता सकता हूँ।'
        : englishActionSummary;
    } else {
      englishActionSummary = `All systems nominal, sir. Battery: ${batStr}, Network: ${netStr}${ringerStr}.`;
      hindiVoiceReply = isHindiMode
        ? `सिस्टम सामान्य है सर। बैटरी ${typeof bat === 'number' ? `${bat}%` : 'ऑनलाइन'}, नेटवर्क ${netStr}।`
        : englishActionSummary;
    }
  } else {
    const advancedMath = solveAdvancedCalculation(command, isHindiMode);
    if (advancedMath) {
      englishActionSummary = advancedMath;
      hindiVoiceReply = advancedMath;
    } else if (isDirectClockQuery(command)) {
      const now = new Date();
      const dateStrEn =
        deviceContext?.localDate ||
        now.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
      const dateStrHi = now.toLocaleDateString('hi-IN', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      const timeStr =
        deviceContext?.localTime ||
        now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
      const asksTime =
        /\b(time|clock)\b/.test(lower) ||
        lower.includes('samay') ||
        /\bbaj(?:e|\s*rahe|\s*gaye)\b/.test(lower) ||
        /टाइम|बज|बजे|समय/.test(command);
      const asksDateOrDay =
        /\b(date|day|today)\b/.test(lower) ||
        lower.includes('tarikh') ||
        lower.includes('taarikh') ||
        lower.includes('din') ||
        lower.includes('aaj') ||
        /तारीख|दिन|आज/.test(command);

      if (asksTime && asksDateOrDay) {
        englishActionSummary = `Yes sir, today is ${dateStrEn}, and the current time is ${timeStr}.`;
        hindiVoiceReply = isHindiMode ? `जी सर, आज ${dateStrHi} है और अभी समय ${timeStr} हुआ है।` : englishActionSummary;
      } else if (asksTime) {
        englishActionSummary = `Yes sir, the current time is ${timeStr}.`;
        hindiVoiceReply = isHindiMode ? `जी सर, अभी समय ${timeStr} हुआ है।` : englishActionSummary;
      } else {
        englishActionSummary = `Yes sir, today is ${dateStrEn}.`;
        hindiVoiceReply = isHindiMode ? `जी सर, आज ${dateStrHi} है।` : englishActionSummary;
      }
    } else if (lower.includes('joke') || lower.includes('funny')) {
      englishActionSummary =
        'Alright buddy, here is one: Why did the computer go to the doctor? Because it caught a byte and needed its cache cleared!';
      hindiVoiceReply = isHindiMode
        ? 'अरे दोस्त सुन एक मज़ेदार बात: एक कंप्यूटर ने दूसरे कंप्यूटर से कहा, मेरी मेमोरी बहुत तेज़ है... दूसरा बोला, भाई पहले अपना कैशे तो साफ़ कर ले!'
        : englishActionSummary;
    } else if (lower.includes('friend') || lower.includes('dost') || lower.includes('bhai') || lower.includes('yaar')) {
      englishActionSummary = "Always here for you, buddy! I'm both your AI assistant and your loyal friend.";
      hindiVoiceReply = isHindiMode
        ? 'अरे बिल्कुल यार! मैं सिर्फ़ तुम्हारा असिस्टेंट नहीं, तुम्हारा पक्का दोस्त भी हूँ। बताओ क्या मदद करूँ?'
        : englishActionSummary;
    } else if (lower.includes('haal') || lower.includes('kaise ho') || lower.includes('how are you')) {
      englishActionSummary = "Doing great, friend! Systems charged and ready. What's the plan today?";
      hindiVoiceReply = isHindiMode
        ? 'एकदम बढ़िया दोस्त! आपकी सेवा के लिए तैयार हूँ। आप बताइए, आज क्या प्लान है?'
        : englishActionSummary;
    } else if (lower.includes('anime') || lower.includes('isekai') || lower.includes('ishika')) {
      englishActionSummary =
        lower.includes('isekai') || lower.includes('ishika')
          ? 'Top Isekai Anime recommendations: That Time I Got Reincarnated as a Slime, Mushoku Tensei, Re:Zero, Overlord, Konosuba, No Game No Life, Eminence in Shadow, The Rising of the Shield Hero, Sword Art Online, and Solo Leveling.'
          : 'Top Anime recommendations: Attack on Titan, Death Note, Fullmetal Alchemist: Brotherhood, Demon Slayer, Jujutsu Kaisen, Solo Leveling, One Piece, Naruto Shippuden, Vinland Saga, and Steins;Gate.';
      hindiVoiceReply = isHindiMode
        ? lower.includes('isekai') || lower.includes('ishika')
          ? 'शीर्ष इसेकाई एनीमे नाम: टेंसूरा (स्लाइम), मुशोकु तेंसेई, री:ज़ीरो, ओवरलॉर्ड, कोनोसुबा, नो गेम नो लाइफ, एमिनेंस इन शैडो, शील्ड हीरो, स्वॉर्ड आर्ट ऑनलाइन और सोलो लेवलिंग।'
          : 'शीर्ष एनीमे नाम: अटैक ऑन टाइटन, डेथ नोट, फुलमेटल अल्केमिस्ट, डीमन स्लेयर, जुजुत्सु काइसेन, सोलो लेवलिंग, वन पीस, नारुतो शिपूडेन, विनलैंड सागा और स्टाइन्स गेट।'
        : englishActionSummary;
    } else if (unsafeRefusal) {
      englishActionSummary = unsafeRefusal.english;
      hindiVoiceReply = unsafeRefusal.spoken;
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
        englishActionSummary = 'Your father is Hashmi Syed Mohammed Yakub, Sir.';
        hindiVoiceReply = isHindiMode ? 'जी सर, आपके पापा का नाम हाश्मी सैयद मोहम्मद याकूब है।' : englishActionSummary;
      } else if (/\b(?:brother|brothers|bhai)\b|भाई/.test(lower + command)) {
        englishActionSummary = 'You have two brothers, Sir: Ayaan Hashmi and Firoz Hashmi.';
        hindiVoiceReply = isHindiMode ? 'जी सर, आपके दो भाई हैं: अयान हाश्मी और फ़िरोज़ हाश्मी।' : englishActionSummary;
      } else if (/\b(?:sister|sisters|behen|bahan|behn)\b|बहन|बहना/.test(lower + command)) {
        englishActionSummary = 'You have two sisters, Sir: Mehak Hashmi (eldest) and Masira Hashmi (youngest).';
        hindiVoiceReply = isHindiMode ? 'जी सर, आपकी दो बहनें हैं: महक हाश्मी (सबसे बड़ी) और मसीरा हाश्मी (सबसे छोटी)।' : englishActionSummary;
      } else if (/\b(?:age|old|kitne\s+saal|dob|birthday|birth\s*date|date\s+of\s+birth|paida|umr)\b|उम्र|साल|जन्म/.test(lower + command)) {
        englishActionSummary = 'You are 16 years old, Sir—born on 5 January 2010.';
        hindiVoiceReply = isHindiMode ? 'जी सर, आपकी उम्र 16 साल है और आपकी जन्मतिथि 5 जनवरी 2010 है।' : englishActionSummary;
      } else if (/\b(?:eldest|youngest|order|bada|chhota|badi|chhoti)\b|सबसे\s*बड़|सबसे\s*छोट/.test(lower + command)) {
        englishActionSummary =
          'From eldest to youngest: 1. Mehak Hashmi, 2. You (Adnan Hashmi), 3. Ayaan Hashmi, 4. Firoz Hashmi, and 5. Masira Hashmi.';
        hindiVoiceReply = isHindiMode
          ? 'जी सर, बड़े से छोटे का क्रम है: 1. महक हाश्मी (सबसे बड़ी), 2. आप अदनान हाश्मी, 3. अयान हाश्मी, 4. फ़िरोज़ हाश्मी, और 5. मसीरा हाश्मी (सबसे छोटी)।'
          : englishActionSummary;
      } else if (/\b(?:family|khandaan|khandan|parivar)\b|खानदान|परिवार/.test(lower + command)) {
        englishActionSummary = `Sir, you belong to ${familyName}. ${familyMembers}.`;
        hindiVoiceReply = isHindiMode
          ? `जी सर, आपका खानदान ${familyName} है। परिवार में पापा हाश्मी सैयद मोहम्मद याकूब, दो बहनें महक हाश्मी व मसीरा हाश्मी, और दो भाई अयान हाश्मी व फ़िरोज़ हाश्मी हैं।`
          : englishActionSummary;
      } else if (/\b(?:about\s+me|info|details|dossier|profile|baare)\b|मेरे\s*बारे|जानकारी/.test(lower + command)) {
        englishActionSummary = `You are ${savedName} (${prefs}), from ${familyName}. ${familyMembers}.`;
        hindiVoiceReply = isHindiMode
          ? `जी सर, आपका पूरा नाम ${savedName} है। उम्र 16 साल (जन्म 5 जनवरी 2010)। पापा का नाम हाश्मी सैयद मोहम्मद याकूब, बहनें महक हाश्मी और मसीरा हाश्मी, और भाई अयान हाश्मी व फ़िरोज़ हाश्मी हैं।`
          : englishActionSummary;
      } else {
        englishActionSummary = `Your name is ${savedName}, Sir.`;
        hindiVoiceReply = isHindiMode ? `जी सर, आपका नाम ${savedName} है।` : englishActionSummary;
      }
    } else if (
      /\b(?:what(?:'s| is)\s+your\s+name|who\s+are\s+you|tumhara\s+naam\s+kya|aapka\s+naam\s+kya|aap\s+kaun\s+ho)\b/i.test(lower) ||
      /तुम्हारा\s*नाम\s*क्या\s*है|आपका\s*नाम\s*क्या\s*है|आप\s*कौन\s*हैं/.test(command)
    ) {
      englishActionSummary = 'I am J.A.R.V.I.S., your personal AI assistant.';
      hindiVoiceReply = isHindiMode ? 'मेरा नाम जार्विस है, आपका पर्सनल एआई असिस्टेंट।' : englishActionSummary;
    } else if (/^(?:hi+|hello+|hey+|namaste|good\s+(?:morning|afternoon|evening|night)|thanks?|thank\s+you|shukriya|dhanyavaad|नमस्ते|हेलो|हाय)[!.\s]*$/i.test(lower)) {
      if (/\b(?:thank|thanks|shukriya|dhanyavaad)\b/i.test(lower)) {
        englishActionSummary = isFriendTone ? "Anytime buddy! Always here for you." : 'You are welcome, sir.';
        hindiVoiceReply = isHindiMode ? 'जी सर, आपकी सेवा में हमेशा तैयार हूँ।' : englishActionSummary;
      } else {
        englishActionSummary = isFriendTone ? "Hey buddy! What can I do for you?" : 'Hello sir, how can I help you?';
        hindiVoiceReply = isHindiMode ? 'नमस्ते सर, बताइए क्या मदद करूँ?' : englishActionSummary;
      }
    } else {
      englishActionSummary = isFriendTone
        ? `Offline Mode active: Apps, calls, alarms, routines, WhatsApp queuing, and unlock work without net. Please turn on Mobile Data or Wi-Fi for online Google answers to "${command}".`
        : `Offline Mode active, Sir. Apps, calls, alarms, routines, WhatsApp, and phone unlock work offline; please turn on Mobile Data or Wi-Fi for Google details on "${command}".`;
      hindiVoiceReply = isHindiMode
        ? isFriendTone
          ? `ऑफलाइन मोड चालू है दोस्त—ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और अनलॉक बिना नेट के काम करते हैं। "${command}" की गूगल जानकारी के लिए नेट या वाई-फाई ऑन करें।`
          : `सर, अभी ऑफलाइन मोड चालू है। ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और फोन अनलॉक बिना नेट के चल रहे हैं—गूगल डिटेल्स के लिए कृपया नेट या वाई-फाई चालू करें।`
        : englishActionSummary;
    }
  }

  return {
    intent,
    englishActionSummary,
    hindiVoiceReply,
    wakeWordDetected: matchesWakeWord(command, customWakeWord),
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
      autoPlayVideo: appSearch?.autoPlayVideo,
      mediaAction,
      volumeLevel: vol,
      brightnessLevel: br,
      appId,
      settingType: settingType || undefined,
      settingAction: settingAction || undefined,
      ringerMode,
      pinCode,
      userName: userNamePayload,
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
      timerSeconds,
      alarmHour,
      alarmMinute,
      alarmLabel,
      reminderText,
      reminderTriggerAtMs,
      reminderTimeLabel,
      reminderDaily,
      screenAction,
      useFrontCamera,
    },
    quickFollowUps: ['Call Mom', 'Search on YouTube', 'Turn on Wi-Fi'],
  };
}
