export type BehaviorCategory =
  | 'music'
  | 'call'
  | 'whatsapp'
  | 'app'
  | 'diagnostics'
  | 'search'
  | 'question'
  | 'device'
  | 'reminder';

type TimeSlot = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

interface BehaviorStore {
  totalEvents: number;
  apps: Record<string, number>;
  contacts: Record<string, number>;
  categories: Record<string, number>;
  slots: Record<TimeSlot, number>;
  lastUpdatedAt: number;
}

export interface BehaviorRankItem {
  label: string;
  count: number;
}

export interface BehaviorInsights {
  totalEvents: number;
  peakSlot: TimeSlot | null;
  topApps: BehaviorRankItem[];
  topContacts: BehaviorRankItem[];
  topCategories: BehaviorRankItem[];
  lastUpdatedAt: number;
  summaryForAi: string;
}

const STORAGE_KEY = 'jarvis_behavior_profile_v1';
const MAX_KEYS_PER_MAP = 24;

function getCurrentTimeSlot(date = new Date()): TimeSlot {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 22) return 'Evening';
  return 'Night';
}

function emptyStore(): BehaviorStore {
  return {
    totalEvents: 0,
    apps: {},
    contacts: {},
    categories: {},
    slots: { Morning: 0, Afternoon: 0, Evening: 0, Night: 0 },
    lastUpdatedAt: 0,
  };
}

function loadStore(): BehaviorStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<BehaviorStore>;
    return {
      totalEvents: typeof parsed.totalEvents === 'number' ? parsed.totalEvents : 0,
      apps: parsed.apps && typeof parsed.apps === 'object' ? parsed.apps : {},
      contacts: parsed.contacts && typeof parsed.contacts === 'object' ? parsed.contacts : {},
      categories: parsed.categories && typeof parsed.categories === 'object' ? parsed.categories : {},
      slots: {
        Morning: parsed.slots?.Morning ?? 0,
        Afternoon: parsed.slots?.Afternoon ?? 0,
        Evening: parsed.slots?.Evening ?? 0,
        Night: parsed.slots?.Night ?? 0,
      },
      lastUpdatedAt: typeof parsed.lastUpdatedAt === 'number' ? parsed.lastUpdatedAt : 0,
    };
  } catch {
    return emptyStore();
  }
}

function trimMap(map: Record<string, number>): Record<string, number> {
  const entries = Object.entries(map);
  if (entries.length <= MAX_KEYS_PER_MAP) return map;
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, MAX_KEYS_PER_MAP));
}

function cleanLabel(val?: string): string {
  return (val || '').trim().replace(/\s+/g, ' ').slice(0, 42);
}

function rankTop(map: Record<string, number>, limit = 3): BehaviorRankItem[] {
  return Object.entries(map)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

export function recordBehaviorEvent(category: BehaviorCategory, target?: string): void {
  try {
    const store = loadStore();
    store.totalEvents += 1;
    store.categories[category] = (store.categories[category] || 0) + 1;

    const slot = getCurrentTimeSlot();
    store.slots[slot] = (store.slots[slot] || 0) + 1;

    const cleaned = cleanLabel(target);
    if (cleaned) {
      if (category === 'app') {
        store.apps[cleaned] = (store.apps[cleaned] || 0) + 1;
        store.apps = trimMap(store.apps);
      } else if (category === 'call' || category === 'whatsapp') {
        store.contacts[cleaned] = (store.contacts[cleaned] || 0) + 1;
        store.contacts = trimMap(store.contacts);
      }
    }

    store.categories = trimMap(store.categories);
    store.lastUpdatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent('jarvis-behavior-updated'));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function getBehaviorInsights(): BehaviorInsights {
  const store = loadStore();
  const slotEntries = Object.entries(store.slots) as Array<[TimeSlot, number]>;
  slotEntries.sort((a, b) => b[1] - a[1]);
  const peakSlot = slotEntries[0] && slotEntries[0][1] > 0 ? slotEntries[0][0] : null;
  const topApps = rankTop(store.apps, 3);
  const topContacts = rankTop(store.contacts, 3);
  const topCategories = rankTop(store.categories, 3);

  const summaryParts: string[] = [];
  if (store.totalEvents > 0) {
    summaryParts.push(`analyzedCommands=${store.totalEvents}`);
    if (peakSlot) summaryParts.push(`peakTime=${peakSlot}`);
    if (topCategories.length > 0) {
      summaryParts.push(`topTasks=${topCategories.map((c) => `${c.label}(${c.count})`).join(',')}`);
    }
    if (topApps.length > 0) {
      summaryParts.push(`topApps=${topApps.map((a) => `${a.label}(${a.count})`).join(',')}`);
    }
    if (topContacts.length > 0) {
      summaryParts.push(`topContacts=${topContacts.map((c) => `${c.label}(${c.count})`).join(',')}`);
    }
  }

  return {
    totalEvents: store.totalEvents,
    peakSlot,
    topApps,
    topContacts,
    topCategories,
    lastUpdatedAt: store.lastUpdatedAt,
    summaryForAi: summaryParts.join(' | '),
  };
}

export function formatBehaviorReport(isHindi: boolean): string {
  const info = getBehaviorInsights();
  if (info.totalEvents < 1) {
    return isHindi
      ? 'सर, अभी आपका पैटर्न डेटा इकट्ठा हो रहा है। कुछ कमांड इस्तेमाल करने के बाद मैं आपकी आदतों का सटीक विश्लेषण बता पाऊँगा।'
      : 'Sir, I am still collecting your real usage patterns. After a few commands, I can give you an accurate data-driven report.';
  }
  const slotHindi: Record<TimeSlot, string> = {
    Morning: 'सुबह',
    Afternoon: 'दोपहर',
    Evening: 'शाम',
    Night: 'रात',
  };
  const topTask = info.topCategories[0]?.label || '';
  const topApp = info.topApps[0]?.label || '';
  const topContact = info.topContacts[0]?.label || '';

  if (isHindi) {
    const parts = [`सर, आपके पिछले ${info.totalEvents} कमांड के डेटा के अनुसार`];
    if (info.peakSlot) parts.push(`आप सबसे ज़्यादा ${slotHindi[info.peakSlot]} के समय सक्रिय रहते हैं`);
    if (topTask) parts.push(`मुख्य उपयोग ${topTask} है`);
    if (topApp) parts.push(`सबसे अधिक खोला गया ऐप ${topApp} है`);
    if (topContact) parts.push(`सबसे अधिक संपर्क ${topContact} से हुआ है`);
    return `${parts.join(', ')}।`;
  }

  const parts = [`Based on ${info.totalEvents} analyzed commands, Sir`];
  if (info.peakSlot) parts.push(`your peak active window is ${info.peakSlot}`);
  if (topTask) parts.push(`top category is ${topTask}`);
  if (topApp) parts.push(`most opened app is ${topApp}`);
  if (topContact) parts.push(`most frequent contact is ${topContact}`);
  return `${parts.join(', ')}.`;
}

export function clearBehaviorData(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('jarvis-behavior-updated'));
  } catch {
    // Ignore storage errors safely
  }
}
