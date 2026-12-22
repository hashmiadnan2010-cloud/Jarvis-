export type IntentType =
  | 'WHATSAPP_SEND'
  | 'INSTAGRAM_SEND'
  | 'CALL_CONTACT'
  | 'SET_LANGUAGE'
  | 'SET_USER_NAME'
  | 'OPEN_OVERLAY_PERMISSION'
  | 'OPEN_ACCESSIBILITY_PERMISSION'
  | 'DEVICE_SETTING'
  | 'SYSTEM_VOLUME'
  | 'SYSTEM_BRIGHTNESS'
  | 'LAUNCH_APP'
  | 'PLAY_MUSIC'
  | 'STANDBY_BACKGROUND'
  | 'UNLOCK_PHONE'
  | 'LOCK_PHONE'
  | 'SET_LOCK_PIN'
  | 'SYSTEM_TERMINAL'
  | 'MEDIA_CONTROL'
  | 'CREATE_NOTE'
  | 'CREATE_REMINDER'
  | 'SYSTEM_DIAGNOSTIC'
  | 'SEARCH_WEB'
  | 'STOP_SPEAKING'
  | 'CALL_CONTROL'
  | 'BUSY_CALL_MODE'
  | 'UI_CONTROL'
  | 'SAVE_PROFILE_DATA'
  | 'SHOW_OWNER_PHOTOS'
  | 'WEB_LINK_DOWNLOAD'
  | 'SET_ALARM_TIMER'
  | 'SCREEN_ASSIST'
  | 'CAMERA_CAPTURE'
  | 'READ_NOTIFICATIONS'
  | 'PROACTIVE_BRIEFING'
  | 'GENERAL_CONVERSATION';

export interface ImportantNotificationItem {
  app: string;
  packageName: string;
  sender: string;
  text: string;
  timeMs: number;
}

export interface OwnerPhoto {
  id: string;
  label: string;
  dataUrl: string;
  addedAt: string;
}

export interface OwnerProfile {
  fullName: string;
  familyName: string;
  familyMembers: string;
  preferences: string;
  notes: string;
  photos: OwnerPhoto[];
}

export interface Contact {
  id: string;
  name: string;
  relation: string; // e.g. "Mother", "Father", "Boss", "Friend"
  phone: string;
  avatar: string;
  lastMessage?: string;
  status: 'online' | 'away' | 'offline';
}

export interface PCApp {
  id: string;
  name: string;
  category: 'Communication' | 'Productivity' | 'Development' | 'Media' | 'System';
  icon: string;
  description: string;
  status: 'running' | 'idle' | 'background';
  url?: string;
  deepLink?: string;
  packageName?: string;
  defaultAction?: string;
}

export interface SystemState {
  volume: number; // 0 - 100
  isMuted: boolean;
  brightness: number; // 0 - 100
  cpuUsage: number; // percentage
  memoryUsage: number; // percentage
  networkPing: number; // ms
  batteryLevel: number; // percentage
  isCharging: boolean;
  isPowerSavingMode: boolean;
  activeAppId: string;
  theme: 'hologram-cyan' | 'stark-gold' | 'neon-red';
  isScreenLocked: boolean;
  ringerMode?: 'normal' | 'vibrate' | 'silent';
  wifiEnabled?: boolean;
  networkType?: string;
  batteryTempC?: number;
  batteryHealth?: string;
  freeStorageGb?: number;
  totalStorageGb?: number;
  availableMemoryGb?: number;
  totalMemoryGb?: number;
}

export type PersonalityMode = 'balanced' | 'friend' | 'formal';

export interface VoiceSettings {
  wakeWord: string;
  continuousListening: boolean;
  autoSpeakHindi: boolean;
  speechRate: number; // 0.8 - 1.2
  speechPitch: number; // 0.8 - 1.2
  soundEffects: boolean;
  preferredHindiVoiceName?: string;
  autoOpenWhatsApp: boolean;
  backgroundMode?: boolean;
  alwaysOnWakeWord?: boolean;
  personalityMode?: PersonalityMode;
  language?: string;
  languageCode?: string;
}

export interface CommandLog {
  id: string;
  timestamp: string;
  userQuery: string;
  intent: IntentType;
  englishActionSummary: string;
  hindiVoiceReply: string;
  wakeWordDetected: boolean;
  status: 'executing' | 'completed' | 'failed';
  actionPayload?: {
    target?: string;
    recipientPhone?: string;
    message?: string;
    appId?: string;
    volumeLevel?: number;
    brightnessLevel?: number;
    terminalCommand?: string;
    mediaAction?: string;
    searchQuery?: string;
    autoPlayVideo?: boolean;
    expectFollowUp?: boolean;
    noteContent?: string;
    targetLanguage?: string;
    targetLanguageCode?: string;
    settingType?: string;
    settingAction?: string;
    ringerMode?: 'normal' | 'vibrate' | 'silent';
    pinCode?: string;
    userName?: string;
    callAction?: 'answer' | 'end';
    callReason?: string;
    busyEnabled?: boolean;
    uiAction?: 'click' | 'toggle' | 'toggle_on' | 'toggle_off' | 'scroll_down' | 'scroll_up' | 'back' | 'home' | 'recents' | 'notifications' | 'screenshot' | 'type_text';
    uiTarget?: string;
    uiText?: string;
    profileField?: 'fullName' | 'familyName' | 'familyMembers' | 'preferences' | 'notes';
    profileValue?: string;
    downloadUrl?: string;
    autoTapDownload?: boolean;
    timerSeconds?: number;
    alarmHour?: number;
    alarmMinute?: number;
    alarmLabel?: string;
    screenAction?: 'translate' | 'price' | 'search' | 'read' | 'summarize';
    screenText?: string;
    useFrontCamera?: boolean;
    reminderText?: string;
    reminderTriggerAtMs?: number;
    reminderTimeLabel?: string;
    reminderDaily?: boolean;
  };
  quickFollowUps?: string[];
}

export interface TerminalEntry {
  id: string;
  timestamp: string;
  command: string;
  output: string;
  status: 'success' | 'warn' | 'error' | 'info';
}
