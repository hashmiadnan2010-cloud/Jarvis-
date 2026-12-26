import { Contact, ImportantNotificationItem, OwnerPhoto, OwnerProfile } from '../types/jarvis';

interface JarvisAndroidInterface {
  openApp: (packageName: string, fallbackUrl: string) => boolean;
  openAppByName?: (appQuery: string, packageHintsCsv: string, fallbackUrl: string) => boolean;
  searchInApp?: (appId: string, query: string, fallbackUrl: string) => boolean;
  searchInAppWithAutoPlay?: (appId: string, query: string, fallbackUrl: string, autoPlay: boolean) => boolean;
  getInstalledApps?: () => string;
  openExternalUrl: (url: string) => boolean;
  makePhoneCall: (phoneNumber: string) => boolean;
  makeDirectCall?: (phoneNumber: string, contactName: string) => string;
  sendWhatsApp: (phoneNumber: string, message: string) => boolean;
  sendWhatsAppDirect?: (phoneNumber: string, message: string, contactName: string) => string;
  sendInstagramDirect?: (recipientName: string, message: string) => string;
  playMusicOrMedia?: (action: string, songQuery: string) => string;
  askKnowledge?: (question: string, langCode: string) => string;
  getDeviceContacts: () => string;
  getDeviceTelemetry?: () => string;
  setRingerMode?: (mode: string) => string;
  controlDeviceSetting?: (settingType: string, action: string) => string;
  setPhoneVolume?: (percent: number) => boolean;
  setPhoneBrightness?: (percent: number) => string;
  setBackgroundMode: (enabled: boolean) => boolean;
  configureAssistant?: (wakeWord: string, langCode: string, backgroundEnabled: boolean, alwaysOnWakeWord: boolean) => boolean;
  getBackgroundStatus?: () => string;
  requestOverlayPermission?: () => boolean;
  requestBatteryOptimization?: () => boolean;
  openAppBatteryUnrestrictedSettings?: () => boolean;
  requestAccessibilityPermission?: () => boolean;
  requestDndPermission?: () => boolean;
  requestWriteSettingsPermission?: () => boolean;
  requestCorePermissions?: () => boolean;
  moveToBackgroundStandby?: () => boolean;
  saveDeviceLockPin?: (pin: string) => boolean;
  hasDeviceLockPin?: () => boolean;
  unlockPhoneScreen?: () => string;
  saveOwnerFacePhoto?: (dataUrl: string) => string;
  verifyOwnerFacePhoto?: (dataUrl: string) => string;
  clearOwnerFacePhoto?: () => boolean;
  setFaceWakeUnlockEnabled?: (enabled: boolean) => boolean;
  lockPhoneScreen?: () => string;
  enrollOwnerVoice?: () => boolean;
  enrollOwnerVoiceTone?: (toneLabel: string) => boolean;
  importOwnerVoiceFromMedia?: () => boolean;
  testOwnerVoiceMatch?: () => boolean;
  setOwnerVoiceLockEnabled?: (enabled: boolean) => boolean;
  setOwnerCommandShieldEnabled?: (enabled: boolean) => boolean;
  setPreferredMusicApp?: (appId: string) => boolean;
  getPreferredMusicApp?: () => string;
  openMusicAppToConnect?: (appId: string) => boolean;
  checkMusicAppReady?: (appId: string) => string;
  clearOwnerVoiceProfile?: () => boolean;
  answerIncomingCall?: (spokenReason: string) => string;
  endActivePhoneCall?: () => string;
  setBusyCallAutoMode?: (enabled: boolean, reason: string) => boolean;
  saveUserName?: (name: string) => boolean;
  getUserName?: () => string;
  saveOwnerProfileJson?: (json: string) => boolean;
  getOwnerProfileJson?: () => string;
  performUiControl?: (action: string, target: string, inputText: string) => string;
  openDownloadFlow?: (query: string, url: string, autoTapDownload: boolean) => string;
  setTimer?: (seconds: number, label: string) => string;
  setAlarm?: (hour: number, minute: number, label: string) => string;
  getScreenText?: () => string;
  takeCameraPhoto?: (useFrontCamera: boolean) => string;
  openDefaultAssistantSettings?: () => boolean;
  setTtsSpeakingState?: (speaking: boolean) => void;
  consumePendingWakeCommand?: () => string;
  startNativeListening: () => boolean;
  stopNativeListening: () => boolean;
  openNativeCommandWindow?: (durationMs: number) => boolean;
  closeNativeCommandWindow?: () => boolean;
  speakNativeText: (text: string, langCode: string, rate: number, pitch: number) => boolean;
  speakNativeTextWithOptions?: (text: string, langCode: string, rate: number, pitch: number, allowBargeIn: boolean) => boolean;
  speakNativeHindi: (text: string, rate: number, pitch: number) => boolean;
  stopNativeSpeaking: () => boolean;
  cancelAllTasks?: () => boolean;
  hasNotificationListenerPermission?: () => boolean;
  requestNotificationListenerPermission?: () => boolean;
  getRecentNotifications?: () => string;
  clearRecentNotifications?: () => void;
  setAutoReadNotifications?: (enabled: boolean) => boolean;
  setAutoHangupBusyCall?: (enabled: boolean) => boolean;
  setAutoWhatsAppAfterBusyCall?: (enabled: boolean) => boolean;
  setBusyCallWhatsAppMessage?: (message: string) => boolean;
  setProactiveCoachConfig?: (enabled: boolean, breakMinutes: number, message: string, suggestionsJson: string) => boolean;
  testProactiveCoachNow?: () => boolean;
  scheduleJarvisReminder?: (text: string, triggerAtMs: number, daily: boolean) => string;
  getScheduledRemindersJson?: () => string;
  deleteScheduledReminder?: (reminderId: string) => boolean;
  requestPinJarvisWidget?: () => string;
  consumeLaunchActionMode?: () => string;
  captureScreenSnapshot?: () => boolean;
  startLiveScreenShare?: (statusLabel: string) => boolean;
  stopLiveScreenShare?: () => boolean;
  setCustomServerUrl?: (url: string) => boolean;
  getCustomServerUrl?: () => string;
}

export interface InstalledPhoneApp {
  name: string;
  packageName: string;
}

interface PhoneAppDirectoryEntry {
  id: string;
  name: string;
  aliases: string[];
  packageNames: string[];
  fallbackUrl?: string;
}

export const PHONE_APP_DIRECTORY: PhoneAppDirectoryEntry[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    aliases: ['whatsapp', 'wa', 'whatsap'],
    packageNames: ['com.whatsapp', 'com.whatsapp.w4b'],
    fallbackUrl: 'https://web.whatsapp.com',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    aliases: ['youtube', 'yt'],
    packageNames: ['com.google.android.youtube'],
    fallbackUrl: 'https://www.youtube.com',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    aliases: ['spotify', 'spotifymusic'],
    packageNames: ['com.spotify.music'],
    fallbackUrl: 'https://open.spotify.com',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    aliases: ['instagram', 'insta', 'ig'],
    packageNames: ['com.instagram.android'],
    fallbackUrl: 'https://www.instagram.com',
  },
  {
    id: 'truecaller',
    name: 'Truecaller',
    aliases: ['truecaller', 'true caller'],
    packageNames: ['com.truecaller'],
    fallbackUrl: 'https://www.truecaller.com',
  },
  {
    id: 'calendar',
    name: 'Calendar',
    aliases: ['calendar', 'calender', 'googlecalendar'],
    packageNames: [
      'com.google.android.calendar',
      'com.android.calendar',
      'com.samsung.android.calendar',
    ],
    fallbackUrl: 'https://calendar.google.com',
  },
  {
    id: 'dialer',
    name: 'Phone Dialer',
    aliases: ['dialer', 'call', 'phone', 'phonedialer', 'phoneapp', 'contacts'],
    packageNames: [
      'com.google.android.dialer',
      'com.android.dialer',
      'com.samsung.android.dialer',
      'com.android.contacts',
    ],
    fallbackUrl: 'tel:',
  },
  {
    id: 'google',
    name: 'Google',
    aliases: ['google', 'googleapp', 'googlesearch'],
    packageNames: ['com.google.android.googlequicksearchbox', 'com.android.chrome'],
    fallbackUrl: 'https://www.google.com',
  },
  {
    id: 'freefire',
    name: 'Free Fire',
    aliases: ['freefire', 'free fire', 'freef ire', 'freefiremax', 'free fire max', 'ff'],
    packageNames: ['com.dts.freefireth', 'com.dts.freefiremax'],
    fallbackUrl: 'https://play.google.com/store/apps/details?id=com.dts.freefireth',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    aliases: ['telegram', 'tg'],
    packageNames: ['org.telegram.messenger', 'org.telegram.plus'],
    fallbackUrl: 'https://web.telegram.org',
  },
  {
    id: 'maps',
    name: 'Google Maps',
    aliases: ['maps', 'googlemaps', 'map'],
    packageNames: ['com.google.android.apps.maps'],
    fallbackUrl: 'https://maps.google.com',
  },
  {
    id: 'browser',
    name: 'Chrome',
    aliases: ['browser', 'chrome', 'googlechrome'],
    packageNames: ['com.android.chrome'],
    fallbackUrl: 'https://www.google.com',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    aliases: ['gmail', 'email', 'mail'],
    packageNames: ['com.google.android.gm'],
    fallbackUrl: 'https://mail.google.com',
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    aliases: ['snapchat', 'snap'],
    packageNames: ['com.snapchat.android'],
    fallbackUrl: 'https://www.snapchat.com',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    aliases: ['facebook', 'fb'],
    packageNames: ['com.facebook.katana', 'com.facebook.lite'],
    fallbackUrl: 'https://www.facebook.com',
  },
  {
    id: 'phonepe',
    name: 'PhonePe',
    aliases: ['phonepe', 'phone pe'],
    packageNames: ['com.phonepe.app'],
    fallbackUrl: 'https://www.phonepe.com',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    aliases: ['paytm'],
    packageNames: ['net.one97.paytm'],
    fallbackUrl: 'https://paytm.com',
  },
  {
    id: 'gpay',
    name: 'Google Pay',
    aliases: ['gpay', 'googlepay', 'google pay'],
    packageNames: ['com.google.android.apps.nbu.paisa.user'],
    fallbackUrl: 'https://pay.google.com',
  },
  {
    id: 'playstore',
    name: 'Play Store',
    aliases: ['playstore', 'play store'],
    packageNames: ['com.android.vending'],
    fallbackUrl: 'https://play.google.com/store',
  },
  {
    id: 'photos',
    name: 'Photos',
    aliases: ['photos', 'gallery', 'googlephotos'],
    packageNames: ['com.google.android.apps.photos', 'com.sec.android.gallery3d'],
    fallbackUrl: 'https://photos.google.com',
  },
  {
    id: 'bgmi',
    name: 'BGMI',
    aliases: ['bgmi', 'pubg', 'battlegroundsmobileindia'],
    packageNames: ['com.pubg.imobile', 'com.tencent.ig'],
  },
  {
    id: 'netflix',
    name: 'Netflix',
    aliases: ['netflix'],
    packageNames: ['com.netflix.mediaclient'],
    fallbackUrl: 'https://www.netflix.com',
  },
  {
    id: 'amazon',
    name: 'Amazon',
    aliases: ['amazon'],
    packageNames: ['in.amazon.mShop.android.shopping', 'com.amazon.mShop.android.shopping'],
    fallbackUrl: 'https://www.amazon.in',
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    aliases: ['flipkart'],
    packageNames: ['com.flipkart.android'],
    fallbackUrl: 'https://www.flipkart.com',
  },
  {
    id: 'settings',
    name: 'Settings',
    aliases: ['settings', 'setting', 'systemconfig'],
    packageNames: ['com.android.settings'],
  },
];

declare global {
  interface Window {
    JarvisAndroid?: JarvisAndroidInterface;
  }
}

export interface AndroidBackgroundStatus {
  isNativeAndroid: boolean;
  canDrawOverlays: boolean;
  ignoringBatteryOptimizations: boolean;
  isBackgroundRestricted?: boolean;
  batteryWhitelistGranted?: boolean;
  hasMicPermission: boolean;
  alwaysOnServiceRunning: boolean;
  accessibilityEnabled: boolean;
  hasCallPermission: boolean;
  hasAnswerCallsPermission: boolean;
  hasContactsPermission: boolean;
  hasDndAccess: boolean;
  canWriteSettings: boolean;
  hasDeviceLockPin: boolean;
  hasOwnerVoiceProfile: boolean;
  hasSleepyToneSample: boolean;
  ownerVoiceSampleCount: number;
  ownerVoiceLockEnabled: boolean;
  ownerCommandShieldEnabled: boolean;
  busyCallAutoEnabled: boolean;
  busyCallReason: string;
  hasNotificationListenerPermission: boolean;
  autoReadNotifications: boolean;
  autoHangupAfterBusyCall: boolean;
  hasCallLogPermission: boolean;
  autoWhatsAppAfterBusyCall: boolean;
  busyCallWhatsAppMessage: string;
  proactiveCoachEnabled: boolean;
  screenBreakMinutes: number;
  screenBreakMessage: string;
  customSuggestionsJson: string;
  hasOwnerFaceProfile?: boolean;
  faceWakeUnlockEnabled?: boolean;
  customServerUrl?: string;
}

export interface ScheduledReminderItem {
  id: string;
  text: string;
  triggerAtMs: number;
  daily: boolean;
  createdAtMs?: number;
}

const WEB_REMINDERS_KEY = 'jarvis_web_reminders';
const WEB_COACH_CONFIG_KEY = 'jarvis_proactive_coach_config';

let wakeLockSentinel: WakeLockSentinel | null = null;

export function isAndroidNativeApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.JarvisAndroid);
}

export function getAndroidBackgroundStatus(): AndroidBackgroundStatus {
  let webCoach = {
    enabled: true,
    breakMinutes: 25,
    message: 'Sir, aapka screen time badh gaya hai. Thoda aankhon ko aaram dein aur paani pi lijiye.',
    suggestionsJson: '["Padhai par dhyaan do, kal exam ki taiyari karni hai","Paani piyo aur 5 minute stretch karo"]',
  };
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(WEB_COACH_CONFIG_KEY);
      if (saved) {
        const parsedCoach = JSON.parse(saved);
        if (parsedCoach && typeof parsedCoach === 'object') {
          webCoach = {
            enabled: parsedCoach.enabled !== false,
            breakMinutes: Number(parsedCoach.breakMinutes || 25),
            message: String(parsedCoach.message || webCoach.message),
            suggestionsJson: String(parsedCoach.suggestionsJson || webCoach.suggestionsJson),
          };
        }
      }
    } catch {}
  }

  const fallback: AndroidBackgroundStatus = {
    isNativeAndroid: isAndroidNativeApp(),
    canDrawOverlays: false,
    ignoringBatteryOptimizations: false,
    hasMicPermission: false,
    alwaysOnServiceRunning: false,
    accessibilityEnabled: false,
    hasCallPermission: false,
    hasAnswerCallsPermission: false,
    hasContactsPermission: false,
    hasDndAccess: false,
    canWriteSettings: false,
    hasDeviceLockPin: false,
    hasOwnerVoiceProfile: false,
    hasSleepyToneSample: false,
    ownerVoiceSampleCount: 0,
    ownerVoiceLockEnabled: false,
    ownerCommandShieldEnabled: false,
    busyCallAutoEnabled: false,
    busyCallReason: 'Hello, boss is busy right now. Boss is outside the home.',
    hasNotificationListenerPermission: false,
    autoReadNotifications: true,
    autoHangupAfterBusyCall: true,
    hasCallLogPermission: false,
    autoWhatsAppAfterBusyCall: true,
    busyCallWhatsAppMessage: 'Boss abhi busy hain, 5 minute ke baad phone lagao.',
    proactiveCoachEnabled: webCoach.enabled,
    screenBreakMinutes: webCoach.breakMinutes,
    screenBreakMessage: webCoach.message,
    customSuggestionsJson: webCoach.suggestionsJson,
    hasOwnerFaceProfile: typeof window !== 'undefined' && Boolean(localStorage.getItem('jarvis_owner_face_vector_v1')),
    faceWakeUnlockEnabled: typeof window !== 'undefined' && localStorage.getItem('jarvis_face_wake_enabled_v1') === 'true',
  };
  if (typeof window === 'undefined' || !window.JarvisAndroid?.getBackgroundStatus) {
    return fallback;
  }
  try {
    const raw = window.JarvisAndroid.getBackgroundStatus();
    const parsed = JSON.parse(raw || '{}');
    return {
      isNativeAndroid: true,
      canDrawOverlays: Boolean(parsed.canDrawOverlays),
      ignoringBatteryOptimizations: Boolean(parsed.ignoringBatteryOptimizations),
      isBackgroundRestricted: Boolean(parsed.isBackgroundRestricted),
      batteryWhitelistGranted: parsed.batteryWhitelistGranted !== undefined ? Boolean(parsed.batteryWhitelistGranted) : Boolean(parsed.ignoringBatteryOptimizations),
      hasMicPermission: Boolean(parsed.hasMicPermission),
      alwaysOnServiceRunning: Boolean(parsed.alwaysOnServiceRunning),
      accessibilityEnabled: Boolean(parsed.accessibilityEnabled),
      hasCallPermission: Boolean(parsed.hasCallPermission),
      hasAnswerCallsPermission: Boolean(parsed.hasAnswerCallsPermission),
      hasContactsPermission: Boolean(parsed.hasContactsPermission),
      hasDndAccess: Boolean(parsed.hasDndAccess),
      canWriteSettings: Boolean(parsed.canWriteSettings),
      hasDeviceLockPin: Boolean(parsed.hasDeviceLockPin),
      hasOwnerVoiceProfile: Boolean(parsed.hasOwnerVoiceProfile),
      hasSleepyToneSample: Boolean(parsed.hasSleepyToneSample),
      ownerVoiceSampleCount: Number(parsed.ownerVoiceSampleCount || (parsed.hasOwnerVoiceProfile ? 1 : 0)),
      ownerVoiceLockEnabled: Boolean(parsed.ownerVoiceLockEnabled),
      ownerCommandShieldEnabled: Boolean(parsed.ownerCommandShieldEnabled),
      busyCallAutoEnabled: Boolean(parsed.busyCallAutoEnabled),
      busyCallReason: String(parsed.busyCallReason || 'Hello, boss is busy right now. Boss is outside the home.'),
      hasNotificationListenerPermission: Boolean(parsed.hasNotificationListenerPermission),
      autoReadNotifications: parsed.autoReadNotifications !== false,
      autoHangupAfterBusyCall: parsed.autoHangupAfterBusyCall !== false,
      hasCallLogPermission: Boolean(parsed.hasCallLogPermission),
      autoWhatsAppAfterBusyCall: parsed.autoWhatsAppAfterBusyCall !== false,
      busyCallWhatsAppMessage: String(parsed.busyCallWhatsAppMessage || 'Boss abhi busy hain, 5 minute ke baad phone lagao.'),
      proactiveCoachEnabled: parsed.proactiveCoachEnabled !== false,
      screenBreakMinutes: Math.max(1, Number(parsed.screenBreakMinutes || 25)),
      screenBreakMessage: String(parsed.screenBreakMessage || webCoach.message),
      customSuggestionsJson: String(parsed.customSuggestionsJson || webCoach.suggestionsJson),
      hasOwnerFaceProfile: Boolean(parsed.hasOwnerFaceProfile),
      faceWakeUnlockEnabled: Boolean(parsed.faceWakeUnlockEnabled),
      customServerUrl: String(parsed.customServerUrl || ''),
    };
  } catch {
    return fallback;
  }
}

export function syncAssistantNativeConfig(
  wakeWord: string,
  langCode: string,
  backgroundEnabled: boolean,
  alwaysOnWakeWord: boolean
): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.configureAssistant) {
    return false;
  }
  try {
    return window.JarvisAndroid.configureAssistant(
      wakeWord || 'Jarvis',
      langCode || 'en-US',
      backgroundEnabled,
      alwaysOnWakeWord
    );
  } catch (e) {
    console.warn('configureAssistant failed:', e);
    return false;
  }
}

export function requestOverlayDisplayPermission(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestOverlayPermission) return false;
  try {
    return window.JarvisAndroid.requestOverlayPermission();
  } catch {
    return false;
  }
}

export function requestUnrestrictedBatteryPermission(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestBatteryOptimization) return false;
  try {
    return window.JarvisAndroid.requestBatteryOptimization();
  } catch {
    return false;
  }
}

export function openAppBatteryUnrestrictedSettings(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.JarvisAndroid?.openAppBatteryUnrestrictedSettings) {
      return window.JarvisAndroid.openAppBatteryUnrestrictedSettings();
    }
    return Boolean(window.JarvisAndroid?.requestBatteryOptimization?.());
  } catch {
    return false;
  }
}

export function requestAccessibilityAutoSendPermission(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestAccessibilityPermission) return false;
  try {
    return window.JarvisAndroid.requestAccessibilityPermission();
  } catch {
    return false;
  }
}

export function openAndroidDefaultAssistantSettings(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.openDefaultAssistantSettings) return false;
  try {
    return window.JarvisAndroid.openDefaultAssistantSettings();
  } catch {
    return false;
  }
}

export function requestDndAccessPermission(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestDndPermission) return false;
  try {
    return window.JarvisAndroid.requestDndPermission();
  } catch {
    return false;
  }
}

export function requestWriteSystemSettingsPermission(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestWriteSettingsPermission) return false;
  try {
    return window.JarvisAndroid.requestWriteSettingsPermission();
  } catch {
    return false;
  }
}

export function requestCoreRuntimePermissions(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestCorePermissions) return false;
  try {
    return window.JarvisAndroid.requestCorePermissions();
  } catch {
    return false;
  }
}

export function moveToBackgroundStandby(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.moveToBackgroundStandby) return false;
  try {
    return window.JarvisAndroid.moveToBackgroundStandby();
  } catch {
    return false;
  }
}

export function saveDeviceLockPin(pin: string): boolean {
  const cleanPin = String(pin || '').replace(/[^0-9]/g, '');
  if (typeof window === 'undefined' || !window.JarvisAndroid?.saveDeviceLockPin) return false;
  try {
    return window.JarvisAndroid.saveDeviceLockPin(cleanPin);
  } catch {
    return false;
  }
}

export function setAndroidCustomServerUrl(url: string): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setCustomServerUrl) return false;
  try {
    return Boolean(window.JarvisAndroid.setCustomServerUrl(String(url || '').trim()));
  } catch {
    return false;
  }
}

export function getAndroidCustomServerUrl(): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.getCustomServerUrl) return '';
  try {
    return String(window.JarvisAndroid.getCustomServerUrl() || '').trim();
  } catch {
    return '';
  }
}

export function unlockDeviceScreen(): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.unlockPhoneScreen) return 'web_simulated';
  try {
    return String(window.JarvisAndroid.unlockPhoneScreen() || 'error');
  } catch {
    return 'error';
  }
}

export function lockDeviceScreen(): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.lockPhoneScreen) return 'web_simulated';
  try {
    return String(window.JarvisAndroid.lockPhoneScreen() || 'error');
  } catch {
    return 'error';
  }
}

export function enrollOwnerVoiceProfile(
  toneLabel: 'step1' | 'step2' | 'step3' | 'normal' | 'sleepy' | 'clarity' | 'full_voice' = 'normal'
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.JarvisAndroid?.enrollOwnerVoiceTone) {
      return Boolean(window.JarvisAndroid.enrollOwnerVoiceTone(toneLabel));
    }
    if (window.JarvisAndroid?.enrollOwnerVoice) {
      return Boolean(window.JarvisAndroid.enrollOwnerVoice());
    }
    return false;
  } catch {
    return false;
  }
}

export function importOwnerVoiceFromMedia(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.importOwnerVoiceFromMedia) return false;
  try {
    return Boolean(window.JarvisAndroid.importOwnerVoiceFromMedia());
  } catch {
    return false;
  }
}

export type PreferredMusicAppId = 'spotify' | 'ytmusic' | 'youtube';

export function getPreferredMusicApp(): PreferredMusicAppId {
  if (typeof window !== 'undefined') {
    try {
      const nativeVal = window.JarvisAndroid?.getPreferredMusicApp?.();
      if (nativeVal === 'spotify' || nativeVal === 'ytmusic' || nativeVal === 'youtube') {
        return nativeVal;
      }
      const saved = localStorage.getItem('jarvis_preferred_music_app');
      if (saved === 'spotify' || saved === 'ytmusic' || saved === 'youtube') {
        return saved;
      }
    } catch {}
  }
  return 'spotify';
}

export function setPreferredMusicApp(appId: PreferredMusicAppId): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem('jarvis_preferred_music_app', appId);
    if (window.JarvisAndroid?.setPreferredMusicApp) {
      return Boolean(window.JarvisAndroid.setPreferredMusicApp(appId));
    }
    return true;
  } catch {
    return false;
  }
}

export type MusicAppReadyStatus =
  | 'headless_ready'
  | 'installed_headless'
  | 'installed_ui_mode'
  | 'installed_open_to_link'
  | 'not_installed'
  | 'web_preview';

export function checkMusicAppReady(appId: PreferredMusicAppId): MusicAppReadyStatus {
  if (typeof window === 'undefined') return 'web_preview';
  try {
    const res = String(window.JarvisAndroid?.checkMusicAppReady?.(appId) || '');
    if (
      res === 'headless_ready' ||
      res === 'installed_headless' ||
      res === 'installed_ui_mode' ||
      res === 'installed_open_to_link' ||
      res === 'not_installed'
    ) {
      return res;
    }
  } catch {}
  return 'web_preview';
}

export function openMusicAppToConnect(appId: PreferredMusicAppId): boolean {
  setPreferredMusicApp(appId);
  if (typeof window === 'undefined') return false;
  try {
    if (window.JarvisAndroid?.openMusicAppToConnect) {
      return Boolean(window.JarvisAndroid.openMusicAppToConnect(appId));
    }
    const url =
      appId === 'ytmusic'
        ? 'https://music.youtube.com'
        : appId === 'youtube'
        ? 'https://www.youtube.com'
        : 'https://open.spotify.com';
    openExternalWebOrApp(url);
    return true;
  } catch {
    return false;
  }
}

export function testOwnerVoiceMatch(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.testOwnerVoiceMatch) return false;
  try {
    return Boolean(window.JarvisAndroid.testOwnerVoiceMatch());
  } catch {
    return false;
  }
}

export function setOwnerVoiceLockEnabled(enabled: boolean): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setOwnerVoiceLockEnabled) return false;
  try {
    return Boolean(window.JarvisAndroid.setOwnerVoiceLockEnabled(Boolean(enabled)));
  } catch {
    return false;
  }
}

export function setOwnerCommandShieldEnabled(enabled: boolean): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setOwnerCommandShieldEnabled) return false;
  try {
    return Boolean(window.JarvisAndroid.setOwnerCommandShieldEnabled(Boolean(enabled)));
  } catch {
    return false;
  }
}

export function clearOwnerVoiceProfile(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.clearOwnerVoiceProfile) return false;
  try {
    return Boolean(window.JarvisAndroid.clearOwnerVoiceProfile());
  } catch {
    return false;
  }
}

export function answerIncomingPhoneCall(spokenReason: string = ''): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.answerIncomingCall) return 'web_simulated';
  try {
    return String(window.JarvisAndroid.answerIncomingCall(spokenReason || '') || 'ok');
  } catch {
    return 'error';
  }
}

export function endActivePhoneCall(): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.endActivePhoneCall) return 'web_simulated';
  try {
    return String(window.JarvisAndroid.endActivePhoneCall() || 'ok');
  } catch {
    return 'error';
  }
}

export function setBusyCallAutoMode(enabled: boolean, reason: string = 'Hello, boss is busy right now. Boss is outside the home.'): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setBusyCallAutoMode) return false;
  try {
    return Boolean(window.JarvisAndroid.setBusyCallAutoMode(Boolean(enabled), reason || 'Hello, boss is busy right now. Boss is outside the home.'));
  } catch {
    return false;
  }
}

export function requestNotificationListenerPermission(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestNotificationListenerPermission) return false;
  try {
    return Boolean(window.JarvisAndroid.requestNotificationListenerPermission());
  } catch {
    return false;
  }
}

export function getRecentNotifications(): ImportantNotificationItem[] {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.getRecentNotifications) return [];
  try {
    const raw = window.JarvisAndroid.getRecentNotifications();
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && (item.sender || item.text))
      .map((item) => ({
        app: String(item.app || 'App'),
        packageName: String(item.packageName || ''),
        sender: String(item.sender || item.app || 'Notification'),
        text: String(item.text || ''),
        timeMs: Number(item.timeMs || Date.now()),
      }));
  } catch {
    return [];
  }
}

export function clearRecentNotifications(): void {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.clearRecentNotifications) return;
  try {
    window.JarvisAndroid.clearRecentNotifications();
  } catch {}
}

export function setAutoReadNotifications(enabled: boolean): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setAutoReadNotifications) return false;
  try {
    return Boolean(window.JarvisAndroid.setAutoReadNotifications(Boolean(enabled)));
  } catch {
    return false;
  }
}

export function setAutoHangupBusyCall(enabled: boolean): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setAutoHangupBusyCall) return false;
  try {
    return Boolean(window.JarvisAndroid.setAutoHangupBusyCall(Boolean(enabled)));
  } catch {
    return false;
  }
}

export function setAutoWhatsAppBusyCall(enabled: boolean): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setAutoWhatsAppAfterBusyCall) return false;
  try {
    return Boolean(window.JarvisAndroid.setAutoWhatsAppAfterBusyCall(Boolean(enabled)));
  } catch {
    return false;
  }
}

export function setBusyCallWhatsAppMessage(message: string): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setBusyCallWhatsAppMessage) return false;
  try {
    return Boolean(window.JarvisAndroid.setBusyCallWhatsAppMessage(String(message || '').trim()));
  } catch {
    return false;
  }
}

export function setProactiveCoachConfig(
  enabled: boolean,
  breakMinutes: number,
  message: string,
  customSuggestions: string[]
): boolean {
  const safeMins = Math.max(1, Math.min(240, Math.round(breakMinutes || 25)));
  const safeMsg = String(message || '').trim() || 'Sir, thoda break le lijiye aur paani pi lijiye.';
  const suggestionsJson = JSON.stringify(
    (customSuggestions || []).map((s) => String(s || '').trim()).filter(Boolean).slice(0, 15)
  );
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        WEB_COACH_CONFIG_KEY,
        JSON.stringify({ enabled: Boolean(enabled), breakMinutes: safeMins, message: safeMsg, suggestionsJson })
      );
      window.dispatchEvent(new CustomEvent('jarvis-coach-config-updated'));
    } catch {}
  }
  if (typeof window === 'undefined' || !window.JarvisAndroid?.setProactiveCoachConfig) return true;
  try {
    return Boolean(window.JarvisAndroid.setProactiveCoachConfig(Boolean(enabled), safeMins, safeMsg, suggestionsJson));
  } catch {
    return false;
  }
}

export function testProactiveCoachNow(): boolean {
  if (typeof window !== 'undefined' && window.JarvisAndroid?.testProactiveCoachNow) {
    try {
      return Boolean(window.JarvisAndroid.testProactiveCoachNow());
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jarvis-proactive-coach-test'));
    return true;
  }
  return false;
}

export function getNativeScheduledReminders(): ScheduledReminderItem[] {
  if (typeof window === 'undefined') return [];
  if (window.JarvisAndroid?.getScheduledRemindersJson) {
    try {
      const raw = window.JarvisAndroid.getScheduledRemindersJson();
      const parsed = JSON.parse(raw || '[]');
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && item.text)
          .map((item) => ({
            id: String(item.id || `rem-${item.triggerAtMs || Date.now()}`),
            text: String(item.text || ''),
            triggerAtMs: Number(item.triggerAtMs || Date.now()),
            daily: Boolean(item.daily),
            createdAtMs: Number(item.createdAtMs || Date.now()),
          }));
      }
    } catch {}
  }
  try {
    const raw = localStorage.getItem(WEB_REMINDERS_KEY);
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) {
      return parsed.filter((item) => item && item.text);
    }
  } catch {}
  return [];
}

export function scheduleNativeReminder(
  text: string,
  triggerAtMs: number,
  daily: boolean = false
): { id: string; ok: boolean; mode: 'native' | 'web' } {
  const cleanText = String(text || '').trim() || 'Reminder';
  const targetMs = Math.max(Date.now() + 5000, Number(triggerAtMs || Date.now() + 60000));
  if (typeof window !== 'undefined' && window.JarvisAndroid?.scheduleJarvisReminder) {
    try {
      const id = String(window.JarvisAndroid.scheduleJarvisReminder(cleanText, targetMs, Boolean(daily)) || '');
      if (id) {
        window.dispatchEvent(new CustomEvent('jarvis-reminders-updated'));
        return { id, ok: true, mode: 'native' };
      }
    } catch {}
  }
  const webId = `rem-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  if (typeof window !== 'undefined') {
    try {
      const current = getNativeScheduledReminders().filter((r) => r.id !== webId);
      current.push({ id: webId, text: cleanText, triggerAtMs: targetMs, daily: Boolean(daily), createdAtMs: Date.now() });
      current.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
      localStorage.setItem(WEB_REMINDERS_KEY, JSON.stringify(current.slice(0, 40)));
      window.dispatchEvent(new CustomEvent('jarvis-reminders-updated'));
    } catch {}
  }
  return { id: webId, ok: true, mode: 'web' };
}

export function deleteNativeReminder(reminderId: string): boolean {
  const cleanId = String(reminderId || '').trim();
  if (!cleanId || typeof window === 'undefined') return false;
  if (window.JarvisAndroid?.deleteScheduledReminder) {
    try {
      const ok = Boolean(window.JarvisAndroid.deleteScheduledReminder(cleanId));
      window.dispatchEvent(new CustomEvent('jarvis-reminders-updated'));
      return ok;
    } catch {
      return false;
    }
  }
  try {
    const current = getNativeScheduledReminders().filter((r) => r.id !== cleanId);
    localStorage.setItem(WEB_REMINDERS_KEY, JSON.stringify(current));
    window.dispatchEvent(new CustomEvent('jarvis-reminders-updated'));
    return true;
  } catch {
    return false;
  }
}

export function saveStoredUserName(name: string): string {
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 50);
  if (!clean || typeof window === 'undefined') return '';
  try {
    localStorage.setItem('jarvis_user_name', clean);
    const prof = getStoredOwnerProfile();
    if (prof.fullName !== clean) {
      saveStoredOwnerProfile({ ...prof, fullName: clean });
    }
  } catch {}
  try {
    window.JarvisAndroid?.saveUserName?.(clean);
  } catch {}
  return clean;
}

export function getStoredUserName(): string {
  if (typeof window === 'undefined') return '';
  try {
    const nativeName = String(window.JarvisAndroid?.getUserName?.() || '').trim();
    if (nativeName) {
      localStorage.setItem('jarvis_user_name', nativeName);
      return nativeName;
    }
  } catch {}
  try {
    return String(localStorage.getItem('jarvis_user_name') || '').trim();
  } catch {
    return '';
  }
}

const OWNER_PROFILE_STORAGE_KEY = 'jarvis_owner_profile';

export function getDefaultOwnerProfile(): OwnerProfile {
  return {
    fullName: 'Hashmi Syed Adnan Mohammed',
    familyName: 'Hashmi Family (हाश्मी खानदान)',
    familyMembers:
      'Father: Hashmi Syed Mohammed Yakub | Sisters: Mehak Hashmi (Eldest), Masira Hashmi (Youngest) | Brothers: Ayaan Hashmi, Firoz Hashmi | Order (Eldest to Youngest): 1. Mehak Hashmi, 2. Adnan Hashmi (Me), 3. Ayaan Hashmi, 4. Firoz Hashmi, 5. Masira Hashmi',
    preferences: 'Iron Man J.A.R.V.I.S. hands-free control, Siri-style owner voice recognition, Hindi/Hinglish/English',
    notes: 'Age: 16 years (16 साल) | Date of Birth: 5 January 2010 (5 जनवरी 2010) | Full Name: हाश्मी सैयद अदनान मोहम्मद',
    photos: [],
  };
}

export function syncOwnerProfileToNative(profile: OwnerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    if (profile.fullName) {
      localStorage.setItem('jarvis_user_name', profile.fullName);
      window.JarvisAndroid?.saveUserName?.(profile.fullName);
    }
    const lightweight = JSON.stringify({
      fullName: profile.fullName || '',
      familyName: profile.familyName || '',
      familyMembers: profile.familyMembers || '',
      preferences: profile.preferences || '',
      notes: profile.notes || '',
      photoCount: Array.isArray(profile.photos) ? profile.photos.length : 0,
      photoLabels: Array.isArray(profile.photos) ? profile.photos.map((p) => p.label).filter(Boolean) : [],
    });
    window.JarvisAndroid?.saveOwnerProfileJson?.(lightweight);
  } catch {}
}

export function getStoredOwnerProfile(): OwnerProfile {
  const defaults = getDefaultOwnerProfile();
  const base: OwnerProfile = { ...defaults, photos: [] };
  if (typeof window === 'undefined') return base;
  let storedFullName = '';
  let storedFamilyName = '';
  let storedFamilyMembers = '';
  let storedPreferences = '';
  let storedNotes = '';
  try {
    const raw = localStorage.getItem(OWNER_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        storedFullName = String(parsed.fullName || '').trim();
        storedFamilyName = String(parsed.familyName || '').trim();
        storedFamilyMembers = String(parsed.familyMembers || '').trim();
        storedPreferences = String(parsed.preferences || '').trim();
        storedNotes = String(parsed.notes || '').trim();
        base.photos = Array.isArray(parsed.photos)
          ? parsed.photos.filter((p: any) => p && typeof p.dataUrl === 'string').slice(0, 8)
          : [];
      }
    }
  } catch {}

  try {
    const nativeRaw = String(window.JarvisAndroid?.getOwnerProfileJson?.() || '').trim();
    if (nativeRaw) {
      const nativeParsed = JSON.parse(nativeRaw);
      if (nativeParsed && typeof nativeParsed === 'object') {
        if (!storedFullName && nativeParsed.fullName) storedFullName = String(nativeParsed.fullName).trim();
        if (!storedFamilyName && nativeParsed.familyName) storedFamilyName = String(nativeParsed.familyName).trim();
        if (!storedFamilyMembers && nativeParsed.familyMembers) storedFamilyMembers = String(nativeParsed.familyMembers).trim();
        if (!storedPreferences && nativeParsed.preferences) storedPreferences = String(nativeParsed.preferences).trim();
        if (!storedNotes && nativeParsed.notes) storedNotes = String(nativeParsed.notes).trim();
      }
    }
  } catch {}

  if (!storedFullName) {
    try {
      const legacyName = String(localStorage.getItem('jarvis_user_name') || window.JarvisAndroid?.getUserName?.() || '').trim();
      if (legacyName) storedFullName = legacyName;
    } catch {}
  }

  base.fullName = storedFullName || defaults.fullName;
  base.familyName = storedFamilyName || defaults.familyName;
  base.familyMembers = storedFamilyMembers || defaults.familyMembers;
  base.preferences = storedPreferences || defaults.preferences;
  base.notes = storedNotes || defaults.notes;
  return base;
}

export function saveStoredOwnerProfile(profile: OwnerProfile): OwnerProfile {
  const sanitized: OwnerProfile = {
    fullName: String(profile.fullName || '').trim().slice(0, 80),
    familyName: String(profile.familyName || '').trim().slice(0, 80),
    familyMembers: String(profile.familyMembers || '').trim().slice(0, 400),
    preferences: String(profile.preferences || '').trim().slice(0, 400),
    notes: String(profile.notes || '').trim().slice(0, 500),
    photos: Array.isArray(profile.photos) ? profile.photos.slice(0, 8) : [],
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(OWNER_PROFILE_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {}
    syncOwnerProfileToNative(sanitized);
  }
  return sanitized;
}

export function updateOwnerProfileField(
  field: 'fullName' | 'familyName' | 'familyMembers' | 'preferences' | 'notes',
  value: string
): OwnerProfile {
  const current = getStoredOwnerProfile();
  const cleanVal = String(value || '').trim();
  if (!cleanVal) return current;
  const next: OwnerProfile = { ...current };
  if (field === 'familyMembers' || field === 'preferences' || field === 'notes') {
    const existing = next[field];
    if (!existing) {
      next[field] = cleanVal;
    } else if (!existing.toLowerCase().includes(cleanVal.toLowerCase())) {
      next[field] = `${existing}; ${cleanVal}`;
    }
  } else {
    next[field] = cleanVal;
  }
  return saveStoredOwnerProfile(next);
}

export function addOwnerPhotoToVault(photo: OwnerPhoto): OwnerProfile {
  const current = getStoredOwnerProfile();
  const nextPhotos = [photo, ...(current.photos || [])].slice(0, 8);
  return saveStoredOwnerProfile({ ...current, photos: nextPhotos });
}

export function removeOwnerPhotoFromVault(photoId: string): OwnerProfile {
  const current = getStoredOwnerProfile();
  const nextPhotos = (current.photos || []).filter((p) => p.id !== photoId);
  return saveStoredOwnerProfile({ ...current, photos: nextPhotos });
}

export function executeNativeUiControl(action: string, target: string = '', inputText: string = ''): string {
  if (typeof window === 'undefined') return 'web_simulated';
  if (window.JarvisAndroid?.performUiControl) {
    try {
      return String(window.JarvisAndroid.performUiControl(action || 'click', target || '', inputText || '') || 'ok');
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function openWebDownloadAutomation(query: string, explicitUrl: string = '', autoTapDownload: boolean = true): string {
  if (typeof window === 'undefined') return 'web_simulated';
  const cleanQ = String(query || '').trim();
  const isPlayStoreRequest = /\bplay\s*store\b/i.test(cleanQ) || /\b(?:app|apk|download|install)\b/i.test(cleanQ) && !/\bmovie\s*box\b/i.test(cleanQ);
  const appSearchTerm = cleanQ.replace(/\b(?:play\s*store|se|from|download|install|karo|kar\s*do|app|chupchap|silently)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const resolvedUrl =
    explicitUrl ||
    (isPlayStoreRequest && appSearchTerm
      ? `https://play.google.com/store/search?q=${encodeURIComponent(appSearchTerm)}&c=apps`
      : cleanQ
      ? `https://www.google.com/search?q=${encodeURIComponent(`${cleanQ} official download`)}`
      : 'https://www.google.com');
  if (window.JarvisAndroid?.openDownloadFlow) {
    try {
      return String(window.JarvisAndroid.openDownloadFlow(cleanQ, resolvedUrl, Boolean(autoTapDownload)) || 'ok');
    } catch {
      return 'error';
    }
  }
  openExternalWebOrApp(resolvedUrl);
  return 'web_opened';
}

export function setNativeTimer(seconds: number, label: string = 'JARVIS Timer'): string {
  if (typeof window === 'undefined') return 'web_simulated';
  const sec = Math.max(1, Math.round(seconds || 60));
  if (window.JarvisAndroid?.setTimer) {
    try {
      return String(window.JarvisAndroid.setTimer(sec, label || 'JARVIS Timer') || 'ok');
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function setNativeAlarm(hour: number, minute: number, label: string = 'JARVIS Alarm'): string {
  if (typeof window === 'undefined') return 'web_simulated';
  const h = Math.max(0, Math.min(23, Math.round(hour)));
  const m = Math.max(0, Math.min(59, Math.round(minute)));
  if (window.JarvisAndroid?.setAlarm) {
    try {
      return String(window.JarvisAndroid.setAlarm(h, m, label || 'JARVIS Alarm') || 'ok');
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function readCurrentScreenText(): string {
  if (typeof window === 'undefined') return '';
  if (window.JarvisAndroid?.getScreenText) {
    try {
      return String(window.JarvisAndroid.getScreenText() || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

export function captureCameraPhotoNative(useFrontCamera: boolean = true): string {
  if (typeof window === 'undefined') return 'web_simulated';
  if (window.JarvisAndroid?.takeCameraPhoto) {
    try {
      return String(window.JarvisAndroid.takeCameraPhoto(Boolean(useFrontCamera)) || 'ok');
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function consumeNativePendingWakeCommand(): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.consumePendingWakeCommand) return '';
  try {
    return String(window.JarvisAndroid.consumePendingWakeCommand() || '').trim();
  } catch {
    return '';
  }
}

export function openNativeCommandWindow(durationMs: number = 10000): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.openNativeCommandWindow) return false;
  try {
    return Boolean(window.JarvisAndroid.openNativeCommandWindow(Math.max(1000, Math.round(durationMs))));
  } catch {
    return false;
  }
}

export function closeNativeCommandWindow(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.closeNativeCommandWindow) return false;
  try {
    return Boolean(window.JarvisAndroid.closeNativeCommandWindow());
  } catch {
    return false;
  }
}

export function cancelAllNativeTasks(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.JarvisAndroid?.cancelAllTasks) {
      return Boolean(window.JarvisAndroid.cancelAllTasks());
    }
    if (window.JarvisAndroid?.stopNativeSpeaking) {
      return Boolean(window.JarvisAndroid.stopNativeSpeaking());
    }
  } catch {}
  return false;
}

export function openExternalWebOrApp(url: string): void {
  if (typeof window === 'undefined') return;
  if (window.JarvisAndroid?.openExternalUrl) {
    try {
      const ok = window.JarvisAndroid.openExternalUrl(url);
      if (ok) return;
    } catch (e) {
      console.warn('Native openExternalUrl failed, falling back to anchor click:', e);
    }
  }
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function openPhoneApp(packageName: string | undefined, fallbackUrl?: string): boolean {
  if (typeof window === 'undefined') return false;
  if (window.JarvisAndroid?.openApp && packageName) {
    try {
      return window.JarvisAndroid.openApp(packageName, fallbackUrl || '');
    } catch (e) {
      console.warn('Native openApp failed:', e);
    }
  }
  if (fallbackUrl) {
    openExternalWebOrApp(fallbackUrl);
    return true;
  }
  return false;
}

export function loadInstalledPhoneApps(): InstalledPhoneApp[] {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.getInstalledApps) {
    return [];
  }
  try {
    const raw = window.JarvisAndroid.getInstalledApps();
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && item.packageName && item.name)
      .map((item) => ({
        name: String(item.name).trim(),
        packageName: String(item.packageName).trim(),
      }));
  } catch (e) {
    console.warn('Could not load installed phone apps:', e);
    return [];
  }
}

export function openAnyPhoneApp(appQuery: string, packageHint?: string, fallbackUrl?: string): boolean {
  if (typeof window === 'undefined') return false;
  const cleanQuery = String(appQuery || '').trim();
  const normQuery = cleanQuery.toLowerCase().replace(/[^a-z0-9]/g, '');

  const directoryHit = PHONE_APP_DIRECTORY.find(
    (entry) =>
      entry.id === normQuery ||
      entry.aliases.some((alias) => alias.replace(/[^a-z0-9]/g, '') === normQuery) ||
      entry.name.toLowerCase().replace(/[^a-z0-9]/g, '') === normQuery
  );

  const candidatePackages = Array.from(
    new Set([
      ...(packageHint ? packageHint.split(',').map((p) => p.trim()).filter(Boolean) : []),
      ...(directoryHit ? directoryHit.packageNames : []),
    ])
  );
  const resolvedFallbackUrl =
    fallbackUrl ||
    directoryHit?.fallbackUrl ||
    (cleanQuery ? `https://www.google.com/search?q=${encodeURIComponent(cleanQuery)}` : '');

  if (window.JarvisAndroid?.openAppByName) {
    try {
      return window.JarvisAndroid.openAppByName(
        cleanQuery || directoryHit?.name || '',
        candidatePackages.join(','),
        resolvedFallbackUrl
      );
    } catch (e) {
      console.warn('Native openAppByName failed:', e);
    }
  }

  if (window.JarvisAndroid?.openApp && candidatePackages.length > 0) {
    for (const pkg of candidatePackages) {
      try {
        if (window.JarvisAndroid.openApp(pkg, '')) return true;
      } catch {}
    }
  }

  if (resolvedFallbackUrl) {
    openExternalWebOrApp(resolvedFallbackUrl);
    return true;
  }
  return false;
}

export function searchInsidePhoneApp(appId: string, query: string, autoPlay: boolean = false): boolean {
  if (typeof window === 'undefined') return false;
  const cleanApp = String(appId || 'youtube').trim().toLowerCase();
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return false;

  const encoded = encodeURIComponent(cleanQuery);
  let fallbackUrl = `https://www.google.com/search?q=${encoded}`;
  if (cleanApp === 'youtube' || cleanApp === 'yt') {
    fallbackUrl = `https://www.youtube.com/results?search_query=${encoded}`;
  } else if (cleanApp === 'spotify') {
    fallbackUrl = `https://open.spotify.com/search/${encoded}`;
  } else if (cleanApp === 'instagram' || cleanApp === 'insta' || cleanApp === 'ig') {
    fallbackUrl = `https://www.instagram.com/explore/search/keyword/?q=${encoded}`;
  } else if (cleanApp === 'maps' || cleanApp === 'googlemaps') {
    fallbackUrl = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  } else if (cleanApp === 'playstore') {
    fallbackUrl = `https://play.google.com/store/search?q=${encoded}&c=apps`;
  }

  if (autoPlay && window.JarvisAndroid?.searchInAppWithAutoPlay) {
    try {
      const ok = window.JarvisAndroid.searchInAppWithAutoPlay(cleanApp, cleanQuery, fallbackUrl, true);
      if (ok) return true;
    } catch (e) {
      console.warn('Native searchInAppWithAutoPlay failed, using fallback:', e);
    }
  }

  if (window.JarvisAndroid?.searchInApp) {
    try {
      const ok = window.JarvisAndroid.searchInApp(cleanApp, cleanQuery, fallbackUrl);
      if (ok) return true;
    } catch (e) {
      console.warn('Native searchInApp failed, using URL fallback:', e);
    }
  }

  openExternalWebOrApp(fallbackUrl);
  return true;
}

export function makeNativePhoneCall(phoneNumber: string, contactName: string = ''): string {
  if (typeof window === 'undefined') return 'error';
  const cleanPhone = String(phoneNumber || '').replace(/[^\d+]/g, '');
  const cleanContact = String(contactName || '').trim();

  if (window.JarvisAndroid?.makeDirectCall) {
    try {
      return String(window.JarvisAndroid.makeDirectCall(cleanPhone, cleanContact) || 'ok');
    } catch (e) {
      console.warn('Native makeDirectCall failed:', e);
    }
  }

  if (!cleanPhone) return 'no_number';

  if (window.JarvisAndroid?.makePhoneCall) {
    try {
      const ok = window.JarvisAndroid.makePhoneCall(cleanPhone);
      return ok ? 'ok' : 'error';
    } catch (e) {
      console.warn('Native makePhoneCall failed:', e);
    }
  }

  const a = document.createElement('a');
  a.href = `tel:${cleanPhone}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return 'web_tel';
}

export function dispatchNativeWhatsApp(
  phoneNumber: string,
  message: string,
  contactName: string = ''
): string {
  const cleanPhone = String(phoneNumber || '').replace(/[^0-9]/g, '');
  const cleanContact = String(contactName || '').trim();
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

  if (typeof window !== 'undefined' && window.JarvisAndroid?.sendWhatsAppDirect) {
    try {
      const status = String(window.JarvisAndroid.sendWhatsAppDirect(cleanPhone, message, cleanContact) || '');
      if (status && !status.startsWith('error')) return status;
    } catch (e) {
      console.warn('Native sendWhatsAppDirect failed, falling back:', e);
    }
  }

  if (typeof window !== 'undefined' && window.JarvisAndroid?.sendWhatsApp) {
    try {
      const ok = window.JarvisAndroid.sendWhatsApp(cleanPhone, message);
      if (ok) return 'opened';
    } catch (e) {
      console.warn('Native sendWhatsApp failed, using URL fallback:', e);
    }
  }

  openExternalWebOrApp(url);
  return 'web_fallback';
}

export function dispatchNativeInstagram(recipientName: string, message: string): string {
  const cleanRecipient = String(recipientName || '').trim();
  const cleanMessage = String(message || '').trim();
  if (typeof window !== 'undefined' && window.JarvisAndroid?.sendInstagramDirect) {
    try {
      const status = String(window.JarvisAndroid.sendInstagramDirect(cleanRecipient, cleanMessage) || '');
      if (status && !status.startsWith('error')) return status;
    } catch (e) {
      console.warn('Native sendInstagramDirect failed:', e);
    }
  }
  openAnyPhoneApp('instagram', 'com.instagram.android', 'https://www.instagram.com/direct/inbox/');
  return 'web_fallback';
}

export function controlNativeMusicPlayback(
  action: 'play' | 'pause' | 'next' | 'previous',
  songQuery: string = ''
): string {
  if (typeof window !== 'undefined' && window.JarvisAndroid?.playMusicOrMedia) {
    try {
      const status = String(window.JarvisAndroid.playMusicOrMedia(action, songQuery) || '');
      if (status && !status.startsWith('error')) return status;
    } catch (e) {
      console.warn('Native playMusicOrMedia failed:', e);
    }
  }
  const pref = getPreferredMusicApp();
  if (songQuery) {
    searchInsidePhoneApp(pref, songQuery);
  } else {
    const pkg =
      pref === 'ytmusic'
        ? 'com.google.android.apps.youtube.music'
        : pref === 'youtube'
        ? 'com.google.android.youtube'
        : 'com.spotify.music';
    const url =
      pref === 'ytmusic'
        ? 'https://music.youtube.com'
        : pref === 'youtube'
        ? 'https://www.youtube.com'
        : 'https://open.spotify.com';
    openAnyPhoneApp(pref, pkg, url);
  }
  return 'web_fallback';
}

export function loadDevicePhoneContacts(): Contact[] {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.getDeviceContacts) {
    return [];
  }
  try {
    const raw = window.JarvisAndroid.getDeviceContacts();
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && item.name && item.phone)
      .map((item, idx) => ({
        id: `phone-${idx}-${String(item.phone).replace(/\D/g, '').slice(-6)}`,
        name: String(item.name).trim(),
        relation: String(item.name).trim(),
        phone: String(item.phone).trim(),
        avatar: '',
        status: 'online' as const,
      }));
  } catch (e) {
    console.warn('Could not load device contacts:', e);
    return [];
  }
}

export async function toggleBackgroundKeepAlive(enabled: boolean): Promise<boolean> {
  let active = false;
  if (typeof window !== 'undefined' && window.JarvisAndroid?.setBackgroundMode) {
    try {
      active = window.JarvisAndroid.setBackgroundMode(enabled);
    } catch (e) {
      console.warn('Native setBackgroundMode failed:', e);
    }
    return active || enabled;
  }

  if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    try {
      if (enabled && !wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        active = true;
      } else if (!enabled && wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
    } catch {
      // Browser wake lock may require user interaction or visibility
    }
  }
  return active || enabled;
}

export interface LiveDeviceContext {
  localDate: string;
  localDay: string;
  localTime: string;
  timezone: string;
  isoTimestamp: string;
  batteryLevel?: number;
  isCharging?: boolean;
  deviceModel?: string;
  androidVersion?: string;
  memoryUsagePercent?: number;
  ringerMode?: 'normal' | 'vibrate' | 'silent';
  wifiEnabled?: boolean;
  networkConnected?: boolean;
  networkType?: string;
  volumePercent?: number;
  hasDndAccess?: boolean;
  canWriteSettings?: boolean;
  userName?: string;
  batteryTempC?: number;
  batteryHealth?: string;
  freeStorageGb?: number;
  totalStorageGb?: number;
  availableMemoryGb?: number;
  totalMemoryGb?: number;
}

let cachedWebBattery: { level: number; charging: boolean } | null = null;

export async function refreshWebBatteryTelemetry(): Promise<{ level: number; charging: boolean } | null> {
  if (typeof navigator === 'undefined' || !('getBattery' in navigator)) return null;
  try {
    const bat = await (navigator as any).getBattery();
    if (bat && typeof bat.level === 'number') {
      cachedWebBattery = {
        level: Math.round(bat.level * 100),
        charging: Boolean(bat.charging),
      };
      return cachedWebBattery;
    }
  } catch {}
  return null;
}

export function setPhoneRingerMode(mode: 'normal' | 'vibrate' | 'silent'): string {
  if (typeof window === 'undefined') return 'web_simulated';
  if (window.JarvisAndroid?.setRingerMode) {
    try {
      return String(window.JarvisAndroid.setRingerMode(mode) || 'ok');
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function controlPhoneSetting(
  settingType: string,
  action: 'on' | 'off' | 'toggle' | 'open' = 'open'
): string {
  if (typeof window === 'undefined') return 'web_simulated';
  if (window.JarvisAndroid?.controlDeviceSetting) {
    try {
      return String(window.JarvisAndroid.controlDeviceSetting(settingType, action) || 'ok');
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function setDeviceHardwareVolume(percent: number): boolean {
  if (typeof window === 'undefined') return false;
  if (window.JarvisAndroid?.setPhoneVolume) {
    try {
      return Boolean(window.JarvisAndroid.setPhoneVolume(Math.max(0, Math.min(100, Math.round(percent)))));
    } catch {
      return false;
    }
  }
  return false;
}

export function setDeviceHardwareBrightness(percent: number): string {
  if (typeof window === 'undefined') return 'web_simulated';
  if (window.JarvisAndroid?.setPhoneBrightness) {
    try {
      return String(window.JarvisAndroid.setPhoneBrightness(Math.max(5, Math.min(100, Math.round(percent)))));
    } catch {
      return 'error';
    }
  }
  return 'web_simulated';
}

export function getLiveDeviceContext(): LiveDeviceContext {
  const now = new Date();
  let tz = 'Local';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  } catch {}

  const ctx: LiveDeviceContext = {
    localDate: now.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    localDay: now.toLocaleDateString('en-US', { weekday: 'long' }),
    localTime: now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }),
    timezone: tz,
    isoTimestamp: now.toISOString(),
  };

  if (cachedWebBattery) {
    ctx.batteryLevel = cachedWebBattery.level;
    ctx.isCharging = cachedWebBattery.charging;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    ctx.networkConnected = navigator.onLine;
  }

  if (typeof window !== 'undefined' && window.JarvisAndroid?.getDeviceTelemetry) {
    try {
      const raw = window.JarvisAndroid.getDeviceTelemetry();
      const parsed = JSON.parse(raw || '{}');
      if (parsed.localDate) ctx.localDate = String(parsed.localDate);
      if (parsed.localDay) ctx.localDay = String(parsed.localDay);
      if (parsed.localTime) ctx.localTime = String(parsed.localTime);
      if (parsed.timezone) ctx.timezone = String(parsed.timezone);
      if (typeof parsed.batteryLevel === 'number') ctx.batteryLevel = parsed.batteryLevel;
      if (typeof parsed.isCharging === 'boolean') ctx.isCharging = parsed.isCharging;
      if (parsed.deviceModel) ctx.deviceModel = String(parsed.deviceModel);
      if (parsed.androidVersion) ctx.androidVersion = String(parsed.androidVersion);
      if (typeof parsed.memoryUsagePercent === 'number') {
        ctx.memoryUsagePercent = parsed.memoryUsagePercent;
      }
      if (parsed.ringerMode === 'normal' || parsed.ringerMode === 'vibrate' || parsed.ringerMode === 'silent') {
        ctx.ringerMode = parsed.ringerMode;
      }
      if (typeof parsed.wifiEnabled === 'boolean') ctx.wifiEnabled = parsed.wifiEnabled;
      if (typeof parsed.networkConnected === 'boolean') ctx.networkConnected = parsed.networkConnected;
      if (parsed.networkType) ctx.networkType = String(parsed.networkType);
      if (typeof parsed.volumePercent === 'number') ctx.volumePercent = parsed.volumePercent;
      if (typeof parsed.hasDndAccess === 'boolean') ctx.hasDndAccess = parsed.hasDndAccess;
      if (typeof parsed.canWriteSettings === 'boolean') ctx.canWriteSettings = parsed.canWriteSettings;
      if (typeof parsed.batteryTempC === 'number') ctx.batteryTempC = parsed.batteryTempC;
      if (parsed.batteryHealth) ctx.batteryHealth = String(parsed.batteryHealth);
      if (typeof parsed.freeStorageGb === 'number') ctx.freeStorageGb = parsed.freeStorageGb;
      if (typeof parsed.totalStorageGb === 'number') ctx.totalStorageGb = parsed.totalStorageGb;
      if (typeof parsed.availableMemoryGb === 'number') ctx.availableMemoryGb = parsed.availableMemoryGb;
      if (typeof parsed.totalMemoryGb === 'number') ctx.totalMemoryGb = parsed.totalMemoryGb;
    } catch {}
  }

  const storedName = getStoredUserName();
  if (storedName) {
    ctx.userName = storedName;
  }

  return ctx;
}

export function consumeNativeLaunchActionMode(): string {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.consumeLaunchActionMode) return '';
  try {
    return String(window.JarvisAndroid.consumeLaunchActionMode() || '').trim();
  } catch {
    return '';
  }
}

export function pinJarvisHomeWidget(): { supported: boolean; ok: boolean; status: string } {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.requestPinJarvisWidget) {
    return { supported: false, ok: false, status: 'web_only' };
  }
  try {
    const status = String(window.JarvisAndroid.requestPinJarvisWidget() || 'error').trim();
    return {
      supported: status !== 'unsupported',
      ok: status === 'requested' || status === 'pinned',
      status,
    };
  } catch {
    return { supported: false, ok: false, status: 'error' };
  }
}

export interface NativeScreenSnapshotResult {
  ok: boolean;
  dataUrl?: string;
  screenText?: string;
  foregroundPackage?: string;
  error?: string;
}

export function captureNativeScreenSnapshot(timeoutMs: number = 7000): Promise<NativeScreenSnapshotResult> {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.captureScreenSnapshot) {
    return Promise.resolve({
      ok: false,
      screenText: readCurrentScreenText(),
      error: 'native_bridge_unavailable',
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const screenTextFallback = readCurrentScreenText();

    const finish = (res: NativeScreenSnapshotResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      window.removeEventListener('jarvis-screen-snapshot', onSnapshotEvent);
      resolve(res);
    };

    const onSnapshotEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      const dataUrl = typeof detail.dataUrl === 'string' ? detail.dataUrl : '';
      const ok = Boolean(detail.ok && dataUrl);
      finish({
        ok,
        dataUrl: ok ? dataUrl : undefined,
        screenText: typeof detail.screenText === 'string' ? detail.screenText : screenTextFallback,
        foregroundPackage: typeof detail.foregroundPackage === 'string' ? detail.foregroundPackage : undefined,
        error: ok ? undefined : String(detail.error || 'capture_failed'),
      });
    };

    const timerId = window.setTimeout(() => {
      finish({
        ok: false,
        screenText: screenTextFallback,
        error: 'capture_timeout',
      });
    }, Math.max(1500, timeoutMs));

    window.addEventListener('jarvis-screen-snapshot', onSnapshotEvent);

    try {
      const invoked = window.JarvisAndroid!.captureScreenSnapshot!();
      if (!invoked) {
        finish({
          ok: false,
          screenText: screenTextFallback,
          error: 'capture_not_started',
        });
      }
    } catch {
      finish({
        ok: false,
        screenText: screenTextFallback,
        error: 'capture_exception',
      });
    }
  });
}

export function startNativeLiveScreenShare(statusLabel: string = 'Live'): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.startLiveScreenShare) return false;
  try {
    return Boolean(window.JarvisAndroid.startLiveScreenShare(statusLabel));
  } catch {
    return false;
  }
}

export function stopNativeLiveScreenShare(): boolean {
  if (typeof window === 'undefined' || !window.JarvisAndroid?.stopLiveScreenShare) return false;
  try {
    return Boolean(window.JarvisAndroid.stopLiveScreenShare());
  } catch {
    return false;
  }
}

// --- On-Device Owner Face Scan Helpers (Android JarvisFaceAuth + Web Canvas Descriptor Fallback) ---
const WEB_FACE_VEC_KEY = 'jarvis_owner_face_vector_v1';
const WEB_FACE_THUMB_KEY = 'jarvis_owner_face_thumb_v1';
const WEB_FACE_ENABLED_KEY = 'jarvis_face_wake_enabled_v1';

async function extractWebFaceVector(dataUrl: string): Promise<number[] | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        const size = 8;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = Math.max(0, (img.height - minSide) / 3);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const px = ctx.getImageData(0, 0, size, size).data;
        const dim = size * size;
        const lum = new Array<number>(dim);
        const vec = new Array<number>(dim * 4).fill(0);
        let lumSum = 0;
        for (let i = 0; i < dim; i++) {
          const r = px[i * 4] / 255;
          const g = px[i * 4 + 1] / 255;
          const b = px[i * 4 + 2] / 255;
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          lum[i] = l;
          lumSum += l;
          vec[dim + i] = r - g;
          vec[dim * 2 + i] = 0.5 * (r + g) - b;
        }
        const mean = lumSum / dim;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = y * size + x;
            vec[idx] = lum[idx] - mean;
            const right = x + 1 < size ? lum[idx + 1] : lum[idx];
            const down = y + 1 < size ? lum[idx + size] : lum[idx];
            vec[dim * 3 + idx] = Math.abs(right - lum[idx]) + Math.abs(down - lum[idx]);
          }
        }
        const norm = Math.sqrt(Math.max(1e-8, vec.reduce((s, v) => s + v * v, 0)));
        resolve(vec.map((v) => v / norm));
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    } catch {
      resolve(null);
    }
  });
}

export function getSavedOwnerFaceThumb(): string {
  try {
    return localStorage.getItem(WEB_FACE_THUMB_KEY) || '';
  } catch {
    return '';
  }
}

export async function saveOwnerFaceProfile(
  dataUrl: string
): Promise<{ ok: boolean; faceDetected?: boolean; poseCount?: number; reason?: string }> {
  try {
    localStorage.setItem(WEB_FACE_THUMB_KEY, dataUrl.slice(0, 120000));
  } catch {}
  if (typeof window !== 'undefined' && window.JarvisAndroid?.saveOwnerFacePhoto) {
    try {
      const parsed = JSON.parse(window.JarvisAndroid.saveOwnerFacePhoto(dataUrl) || '{}');
      if (parsed.ok) {
        try { localStorage.setItem(WEB_FACE_VEC_KEY, 'native'); } catch {}
      }
      return {
        ok: Boolean(parsed.ok),
        faceDetected: Boolean(parsed.faceDetected),
        poseCount: typeof parsed.poseCount === 'number' ? parsed.poseCount : undefined,
        reason: parsed.reason,
      };
    } catch {
      return { ok: false, reason: 'native_error' };
    }
  }
  const vec = await extractWebFaceVector(dataUrl);
  if (!vec) return { ok: false, reason: 'extract_failed' };
  try {
    localStorage.setItem(WEB_FACE_VEC_KEY, JSON.stringify(vec));
  } catch {}
  return { ok: true, faceDetected: true };
}

export async function verifyOwnerFaceLive(
  dataUrl: string
): Promise<{ matched: boolean; score: number; reason?: string }> {
  if (typeof window !== 'undefined' && window.JarvisAndroid?.verifyOwnerFacePhoto) {
    try {
      const parsed = JSON.parse(window.JarvisAndroid.verifyOwnerFacePhoto(dataUrl) || '{}');
      return {
        matched: Boolean(parsed.matched),
        score: Number(parsed.score || 0),
        reason: String(parsed.reason || ''),
      };
    } catch {
      return { matched: false, score: 0, reason: 'native_error' };
    }
  }
  const raw = localStorage.getItem(WEB_FACE_VEC_KEY);
  if (!raw || raw === 'native') return { matched: false, score: 0, reason: 'not_enrolled' };
  const stored = JSON.parse(raw) as number[];
  const live = await extractWebFaceVector(dataUrl);
  if (!live || stored.length !== live.length) return { matched: false, score: 0, reason: 'extract_failed' };
  let dot = 0;
  for (let i = 0; i < live.length; i++) dot += live[i] * stored[i];
  const score = Math.max(0, Math.min(100, Math.round(dot * 100)));
  return { matched: dot >= 0.68, score, reason: dot >= 0.68 ? 'owner_face_verified' : 'face_mismatch' };
}

export function clearOwnerFaceProfile(): boolean {
  try {
    localStorage.removeItem(WEB_FACE_VEC_KEY);
    localStorage.removeItem(WEB_FACE_THUMB_KEY);
    localStorage.setItem(WEB_FACE_ENABLED_KEY, 'false');
  } catch {}
  try {
    window.JarvisAndroid?.clearOwnerFacePhoto?.();
  } catch {}
  return true;
}

export function setOwnerFaceWakeUnlockEnabled(enabled: boolean): boolean {
  try {
    localStorage.setItem(WEB_FACE_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {}
  try {
    if (window.JarvisAndroid?.setFaceWakeUnlockEnabled) {
      return Boolean(window.JarvisAndroid.setFaceWakeUnlockEnabled(enabled));
    }
  } catch {}
  return true;
}
