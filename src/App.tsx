import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Settings,
  Terminal,
  Laptop,
  Shield,
  Zap,
  Power,
  RotateCcw,
  Sparkles,
  Search,
  ExternalLink,
  Camera as CameraIcon,
  Calculator as CalcIcon,
  X,
  Lock,
  Unlock,
  Radio,
  Battery,
  Download,
  Monitor,
  Scan,
  Menu,
  History,
  Keyboard,
  Home,
  Sliders,
  AppWindow,
  FolderLock,
  Puzzle,
  Square,
  ArrowLeft,
  ChevronRight,
  AudioLines,
  ArrowUp,
  MessageSquare,
} from 'lucide-react';
import { ArcReactorHUD, ProactiveHudTip } from './components/ArcReactorHUD';
import { BossControlPanel } from './components/BossControlPanel';
import { MemoryVaultPanel } from './components/MemoryVaultPanel';
import { WhatsAppAutomationModal } from './components/WhatsAppAutomationModal';
import { CameraLensModal } from './components/CameraLensModal';
import { LiveAssistInitialMode, LiveAssistModal } from './components/LiveAssistModal';
import { SearchModal } from './components/SearchModal';
import { PCControlsPanel } from './components/PCControlsPanel';
import { TerminalConsole } from './components/TerminalConsole';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import { CompanionBridgeModal } from './components/CompanionBridgeModal';
import { CommandFeed } from './components/CommandFeed';
import { LowBatteryWarningOverlay } from './components/LowBatteryWarningOverlay';
import { DownloadModal } from './components/DownloadModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Contact, ImportantNotificationItem, IntentType, OwnerProfile, PCApp, SystemState, VoiceSettings, CommandLog, TerminalEntry } from './types/jarvis';
import { jarvisSpeech } from './utils/speech';
import { jarvisAudio } from './utils/audioFx';
import {
  getJarvisApiBaseUrls,
  isHighConfidenceFastAction,
  isStopSpeakingCommandClient,
  parseCommandLocallyClient,
} from './utils/localCommandParser';
import { getPrimaryWakeDisplay, isHelloJarvisWake, stripWakeWordPrefixes } from './utils/wakeWord';
import {
  AndroidBackgroundStatus,
  answerIncomingPhoneCall,
  cancelAllNativeTasks,
  captureCameraPhotoNative,
  consumeNativeLaunchActionMode,
  consumeNativePendingWakeCommand,
  controlNativeMusicPlayback,
  controlPhoneSetting,
  deleteNativeReminder,
  dispatchNativeInstagram,
  dispatchNativeWhatsApp,
  endActivePhoneCall,
  executeNativeUiControl,
  getAndroidBackgroundStatus,
  getLiveDeviceContext,
  getNativeScheduledReminders,
  getRecentNotifications,
  getStoredOwnerProfile,
  isAndroidNativeApp,
  loadDevicePhoneContacts,
  loadInstalledPhoneApps,
  lockDeviceScreen,
  makeNativePhoneCall,
  moveToBackgroundStandby,
  openAnyPhoneApp,
  openExternalWebOrApp,
  openWebDownloadAutomation,
  readCurrentScreenText,
  refreshWebBatteryTelemetry,
  requestAccessibilityAutoSendPermission,
  requestNotificationListenerPermission,
  requestOverlayDisplayPermission,
  saveDeviceLockPin,
  saveStoredUserName,
  scheduleNativeReminder,
  searchInsidePhoneApp,
  setAutoWhatsAppBusyCall,
  setBusyCallAutoMode,
  setBusyCallWhatsAppMessage,
  setDeviceHardwareBrightness,
  setDeviceHardwareVolume,
  setNativeAlarm,
  setNativeTimer,
  setPhoneRingerMode,
  stopNativeLiveScreenShare,
  syncAssistantNativeConfig,
  syncOwnerProfileToNative,
  toggleBackgroundKeepAlive,
  unlockDeviceScreen,
  updateOwnerProfileField,
} from './utils/androidBridge';
import { resolveInstantKnowledgeAnswer, resolveLiveKnowledgeAnswer } from './utils/knowledgeEngine';
import {
  BehaviorCategory,
  formatBehaviorReport,
  getBehaviorInsights,
  recordBehaviorEvent,
} from './utils/behaviorEngine';

function evaluateMathExpression(expr: string): number {
  const sanitized = expr.replace(/\s+/g, '');
  if (!sanitized || !/^[0-9+\-*/.%()]+$/.test(sanitized)) {
    throw new Error('Invalid expression');
  }
  let pos = 0;

  const parseExpression = (): number => {
    let left = parseTerm();
    while (pos < sanitized.length && (sanitized[pos] === '+' || sanitized[pos] === '-')) {
      const op = sanitized[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (
      pos < sanitized.length &&
      (sanitized[pos] === '*' || sanitized[pos] === '/' || sanitized[pos] === '%')
    ) {
      const op = sanitized[pos++];
      const right = parseFactor();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  };

  const parseFactor = (): number => {
    if (sanitized[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (sanitized[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (sanitized[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (sanitized[pos] !== ')') throw new Error('Mismatched parentheses');
      pos++;
      return val;
    }
    const start = pos;
    while (pos < sanitized.length && /[0-9.]/.test(sanitized[pos])) {
      pos++;
    }
    if (start === pos) throw new Error('Unexpected token');
    const num = Number(sanitized.slice(start, pos));
    if (Number.isNaN(num)) throw new Error('Invalid number');
    return num;
  };

  const result = parseExpression();
  if (pos !== sanitized.length || !Number.isFinite(result)) {
    throw new Error('Invalid expression');
  }
  return Number(result.toFixed(8));
}

function makeContactAvatar(initials: string, bgHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${bgHex}"/><text x="64" y="74" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="44" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Initial default contacts
const INITIAL_CONTACTS: Contact[] = [
  {
    id: 'c-mother',
    name: 'Martha Stark',
    relation: 'Mother',
    phone: '+91 98765 43210',
    avatar: makeContactAvatar('MS', '#1e293b'),
    status: 'online',
    lastMessage: 'Take care and eat dinner on time!',
  },
  {
    id: 'c-father',
    name: 'Howard Stark',
    relation: 'Father',
    phone: '+91 98111 22233',
    avatar: makeContactAvatar('HS', '#1e293b'),
    status: 'away',
    lastMessage: 'Check the workshop telemetry.',
  },
  {
    id: 'c-boss',
    name: 'Nick Fury',
    relation: 'Boss',
    phone: '+1 415 555 0199',
    avatar: makeContactAvatar('NF', '#0f172a'),
    status: 'online',
    lastMessage: 'Status report on the initiative.',
  },
  {
    id: 'c-priya',
    name: 'Priya Sharma',
    relation: 'Colleague',
    phone: '+91 98222 33445',
    avatar: makeContactAvatar('PS', '#1e293b'),
    status: 'online',
    lastMessage: 'Shared the UI mockups.',
  },
];

// Initial PC & Mobile Apps (opens real phone apps or external URLs)
const INITIAL_APPS: PCApp[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    category: 'Communication',
    icon: '💬',
    description: 'Open phone WhatsApp Messenger',
    status: 'running',
    url: 'https://web.whatsapp.com',
    packageName: 'com.whatsapp',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'Media',
    icon: '▶️',
    description: 'Open phone YouTube App',
    status: 'idle',
    url: 'https://www.youtube.com',
    packageName: 'com.google.android.youtube',
  },
  {
    id: 'spotify',
    name: 'Spotify Music',
    category: 'Media',
    icon: '🎵',
    description: 'Open phone Spotify App',
    status: 'idle',
    url: 'https://open.spotify.com',
    packageName: 'com.spotify.music',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'Communication',
    icon: '📸',
    description: 'Open phone Instagram App',
    status: 'idle',
    url: 'https://www.instagram.com',
    packageName: 'com.instagram.android',
  },
  {
    id: 'calendar',
    name: 'Calendar',
    category: 'Productivity',
    icon: '📅',
    description: 'Open phone Calendar App',
    status: 'idle',
    url: 'https://calendar.google.com',
    packageName: 'com.google.android.calendar,com.android.calendar,com.samsung.android.calendar',
  },
  {
    id: 'dialer',
    name: 'Phone Dialer',
    category: 'Communication',
    icon: '📞',
    description: 'Open phone Call & Dialer App',
    status: 'idle',
    url: 'tel:',
    packageName: 'com.google.android.dialer,com.android.dialer,com.samsung.android.dialer',
  },
  {
    id: 'truecaller',
    name: 'Truecaller',
    category: 'Communication',
    icon: '🛡️',
    description: 'Open phone Truecaller App',
    status: 'idle',
    url: 'https://www.truecaller.com',
    packageName: 'com.truecaller',
  },
  {
    id: 'google',
    name: 'Google',
    category: 'Productivity',
    icon: '🔎',
    description: 'Open phone Google App',
    status: 'idle',
    url: 'https://www.google.com',
    packageName: 'com.google.android.googlequicksearchbox,com.android.chrome',
  },
  {
    id: 'freefire',
    name: 'Free Fire',
    category: 'Media',
    icon: '🔥',
    description: 'Open phone Free Fire Game',
    status: 'idle',
    url: 'https://play.google.com/store/apps/details?id=com.dts.freefireth',
    packageName: 'com.dts.freefireth,com.dts.freefiremax',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    category: 'Communication',
    icon: '✈️',
    description: 'Open phone Telegram App',
    status: 'idle',
    url: 'https://web.telegram.org',
    packageName: 'org.telegram.messenger',
  },
  {
    id: 'maps',
    name: 'Google Maps',
    category: 'Productivity',
    icon: '🗺️',
    description: 'Navigation & Maps',
    status: 'idle',
    url: 'https://maps.google.com',
    packageName: 'com.google.android.apps.maps',
  },
  {
    id: 'browser',
    name: 'Chrome Browser',
    category: 'Productivity',
    icon: '🌐',
    description: 'Web navigation & search',
    status: 'running',
    url: 'https://www.google.com',
    packageName: 'com.android.chrome',
  },
  {
    id: 'terminal',
    name: 'Bash Terminal',
    category: 'System',
    icon: '⚡',
    description: 'System command console',
    status: 'running',
  },
  {
    id: 'vscode',
    name: 'VS Code',
    category: 'Development',
    icon: '💻',
    description: 'Code editor & AI workspace',
    status: 'idle',
    url: 'https://vscode.dev',
  },
  {
    id: 'camera',
    name: 'Arc Camera',
    category: 'System',
    icon: '📷',
    description: 'Visual HUD Feed & Face Recognition',
    status: 'idle',
  },
  {
    id: 'calculator',
    name: 'Sci-Calculator',
    category: 'Productivity',
    icon: '🧮',
    description: 'Quantum Math Engine',
    status: 'idle',
  },
  {
    id: 'settings',
    name: 'System Config',
    category: 'System',
    icon: '⚙️',
    description: 'Hardware preferences',
    status: 'idle',
  },
];

const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  wakeWord: 'Jarvis',
  continuousListening: true,
  autoSpeakHindi: true,
  speechRate: 1.08,
  speechPitch: 1.0,
  soundEffects: true,
  autoOpenWhatsApp: true,
  backgroundMode: true,
  alwaysOnWakeWord: true,
  personalityMode: 'balanced',
  language: 'English',
  languageCode: 'en-US',
};

export default function App() {
  // Voice Settings & State (persisted in localStorage, Home-Screen Always-On Standby enabled by default)
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => {
    try {
      const saved = localStorage.getItem('jarvis_voice_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        const migratedAlwaysOnV3 = localStorage.getItem('jarvis_standby_v3') === '1';
        let alwaysOnPref = typeof parsed.alwaysOnWakeWord === 'boolean' ? parsed.alwaysOnWakeWord : true;
        if (!migratedAlwaysOnV3) {
          alwaysOnPref = true;
          localStorage.setItem('jarvis_standby_v3', '1');
        }
        return {
          ...DEFAULT_VOICE_SETTINGS,
          ...parsed,
          continuousListening: true,
          alwaysOnWakeWord: alwaysOnPref,
          language: parsed.language || 'English',
          languageCode: parsed.languageCode || 'en-US',
        };
      }
      localStorage.setItem('jarvis_standby_v3', '1');
    } catch {}
    return DEFAULT_VOICE_SETTINGS;
  });

  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [wakeWordDetected, setWakeWordDetected] = useState<boolean>(false);
  const [hudStatus, setHudStatus] = useState<string>('Standby // Say "Hey Jarvis" to activate');
  const [latestUserQuery, setLatestUserQuery] = useState<string>('');
  const [latestHindiVoice, setLatestHindiVoice] = useState<string>(
    'Hello sir, I am Jarvis AI. Standing by and ready for your command.'
  );
  const [latestEnglishAction, setLatestEnglishAction] = useState<string>(
    'All systems online. Ready for your command.'
  );

  // System Hardware State
  const [systemState, setSystemState] = useState<SystemState>({
    volume: 75,
    isMuted: false,
    brightness: 85,
    cpuUsage: 24,
    memoryUsage: 38,
    networkPing: 18,
    batteryLevel: 94,
    isCharging: true,
    isPowerSavingMode: false,
    activeAppId: 'whatsapp',
    theme: 'hologram-cyan',
    isScreenLocked: false,
    ringerMode: 'normal',
    wifiEnabled: true,
    networkType: 'wifi',
  });

  // Low Battery Warning dismissal state
  const [isLowBatteryDismissed, setIsLowBatteryDismissed] = useState<boolean>(false);
  const prevBatteryRef = useRef<number>(94);
  const [bgStatus, setBgStatus] = useState<AndroidBackgroundStatus>(() => getAndroidBackgroundStatus());
  const [ownerProfile, setOwnerProfile] = useState<OwnerProfile>(() => getStoredOwnerProfile());
  const [recentNotifications, setRecentNotifications] = useState<ImportantNotificationItem[]>(() => getRecentNotifications());
  const [dismissedTipIds, setDismissedTipIds] = useState<string[]>([]);
  const [sessionMinutes, setSessionMinutes] = useState<number>(0);
  const sessionStartMsRef = useRef<number>(Date.now());

  // Data Collections (persisted + device contacts sync on Android)
  const [contacts, setContacts] = useState<Contact[]>(() => {
    try {
      const saved = localStorage.getItem('jarvis_contacts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
            .filter((c) => c && typeof c === 'object')
            .map((c, idx) => ({
              id: String(c.id || `c-saved-${idx}`),
              name: String(c.name || ''),
              relation: String(c.relation || 'Contact'),
              phone: String(c.phone || ''),
              avatar: String(c.avatar || ''),
              status: c.status === 'online' || c.status === 'away' || c.status === 'busy' ? c.status : 'online',
              lastMessage: typeof c.lastMessage === 'string' ? c.lastMessage : undefined,
            }));
        }
      }
    } catch {}
    return INITIAL_CONTACTS;
  });
  const [apps, setApps] = useState<PCApp[]>(INITIAL_APPS);
  const [commandLogs, setCommandLogs] = useState<CommandLog[]>([
    {
      id: 'cmd-init',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      userQuery: 'Jarvis system boot sequence',
      intent: 'SYSTEM_DIAGNOSTIC',
      englishActionSummary: 'All PC hardware subsystems nominal. WhatsApp automation channel active.',
      hindiVoiceReply: 'All systems online, sir. Standing by for your instructions.',
      wakeWordDetected: true,
      status: 'completed',
      quickFollowUps: ['Open Spotify', 'Open YouTube', 'Turn to Hindi'],
    },
  ]);

  const [terminalLogs, setTerminalLogs] = useState<TerminalEntry[]>([
    {
      id: 't-1',
      timestamp: new Date().toLocaleTimeString(),
      command: 'jarvis --init-core',
      output:
        '[CORE] Stark MK-85 Neural Engine Online.\n[VOICE] Wake-word detector armed ("Jarvis").\n[SPEECH] Active Language: English (Say "Turn to Hindi" anytime to switch).',
      status: 'success',
    },
    {
      id: 't-2',
      timestamp: new Date().toLocaleTimeString(),
      command: 'whatsapp-gateway --status',
      output: '[WHATSAPP] Gateway hook: READY. Primary contacts: Mother, Father, Boss, Priya.',
      status: 'info',
    },
  ]);

  // Active Modals & Tabs
  const [activeTab, setActiveTab] = useState<'hud' | 'boss' | 'vault' | 'pc' | 'apps' | 'whatsapp' | 'terminal' | 'history'>('hud');
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024
  );
  const [isKeyboardOpen, setIsKeyboardOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isBridgeOpen, setIsBridgeOpen] = useState<boolean>(false);
  const [isDownloadOpen, setIsDownloadOpen] = useState<boolean>(false);
  const [isCameraLensOpen, setIsCameraLensOpen] = useState<boolean>(false);
  const [isSearchPageOpen, setIsSearchPageOpen] = useState<boolean>(false);
  const [liveAssistMode, setLiveAssistMode] = useState<LiveAssistInitialMode | null>(null);

  // Mini App Modals (Camera, Calculator)
  const [activeOverlayApp, setActiveOverlayApp] = useState<'camera' | 'calculator' | null>(null);
  const [calcInput, setCalcInput] = useState<string>('0');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);

  // Typing prompt input
  const [typedCommand, setTypedCommand] = useState<string>('');

  // Audio effects enabled sync
  useEffect(() => {
    jarvisAudio.enabled = voiceSettings.soundEffects;
  }, [voiceSettings.soundEffects]);

  // Speak aloud in active language (English by default, or switched language)
  const lastWakeAckAtRef = useRef<number>(0);
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;

  const speakHindiVoice = useCallback(
    (
      spokenText: string,
      overrideLangCode?: string,
      overrideRate?: number,
      options?: { forceSpeak?: boolean; disableBargeIn?: boolean }
    ) => {
      if (!spokenText) return;
      if (!options?.forceSpeak && !voiceSettings.autoSpeakHindi) return;
      const effectiveLangCode =
        overrideLangCode ||
        (/[\u0900-\u097F]/.test(spokenText) ? 'hi-IN' : voiceSettings.languageCode || 'en-US');

      setIsSpeaking(true);
      jarvisSpeech.speakText(spokenText, {
        langCode: effectiveLangCode,
        rate: overrideRate ?? voiceSettings.speechRate,
        pitch: voiceSettings.speechPitch,
        preferredVoiceName: voiceSettings.preferredHindiVoiceName,
        disableBargeIn: Boolean(options?.disableBargeIn),
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    },
    [voiceSettings]
  );

  // Sync Android phonebook contacts & all installed launcher apps on startup and permission updates
  useEffect(() => {
    const syncNativeDirectory = () => {
      const deviceContacts = loadDevicePhoneContacts();
      if (deviceContacts.length > 0) {
        setContacts((prev) => {
          const customSaved = prev.filter(
            (c) => !String(c.id || '').startsWith('c-') && !String(c.id || '').startsWith('phone-')
          );
          const merged = [...customSaved];
          const seenPhones = new Set(
            merged.map((c) => String(c.phone || '').replace(/\D/g, '').slice(-10)).filter(Boolean)
          );
          for (const dc of deviceContacts) {
            const key = String(dc.phone || '').replace(/\D/g, '').slice(-10);
            if (!key || !seenPhones.has(key)) {
              if (key) seenPhones.add(key);
              merged.push(dc);
            }
          }
          return merged;
        });
      }

      const installedPhoneApps = loadInstalledPhoneApps();
      if (installedPhoneApps.length > 0) {
        setApps((prev) => {
          const existingPkgs = new Set(
            prev.flatMap((a) =>
              String(a.packageName || '')
                .split(',')
                .map((p) => p.trim().toLowerCase())
                .filter(Boolean)
            )
          );
          const existingNames = new Set(
            prev.map((a) => a.name.toLowerCase().replace(/[^a-z0-9]/g, ''))
          );

          const discovered: PCApp[] = [];
          for (const item of installedPhoneApps) {
            const pkgLower = item.packageName.toLowerCase();
            const normName = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (existingPkgs.has(pkgLower) || existingNames.has(normName)) continue;
            existingPkgs.add(pkgLower);
            existingNames.add(normName);
            discovered.push({
              id: `phone-${item.packageName}`,
              name: item.name,
              category: 'System',
              icon: '📱',
              description: `Installed Android app (${item.packageName})`,
              status: 'idle',
              packageName: item.packageName,
            });
          }
          return discovered.length > 0 ? [...prev, ...discovered] : prev;
        });
      }
      setBgStatus(getAndroidBackgroundStatus());
      setRecentNotifications(getRecentNotifications());
      const storedProfile = getStoredOwnerProfile();
      setOwnerProfile(storedProfile);
      syncOwnerProfileToNative(storedProfile);
    };

    syncNativeDirectory();

    const applyDeviceTelemetry = async () => {
      await refreshWebBatteryTelemetry();
      const telemetry = getLiveDeviceContext();
      setRecentNotifications(getRecentNotifications());
      setSessionMinutes(Math.floor((Date.now() - sessionStartMsRef.current) / 60000));
      setSystemState((s) => ({
        ...s,
        batteryLevel:
          typeof telemetry.batteryLevel === 'number' ? telemetry.batteryLevel : s.batteryLevel,
        isCharging:
          typeof telemetry.isCharging === 'boolean' ? telemetry.isCharging : s.isCharging,
        memoryUsage:
          typeof telemetry.memoryUsagePercent === 'number'
            ? telemetry.memoryUsagePercent
            : s.memoryUsage,
        ringerMode: telemetry.ringerMode || s.ringerMode,
        wifiEnabled:
          typeof telemetry.wifiEnabled === 'boolean' ? telemetry.wifiEnabled : s.wifiEnabled,
        networkType: telemetry.networkType || s.networkType,
        volume:
          typeof telemetry.volumePercent === 'number' ? telemetry.volumePercent : s.volume,
        batteryTempC:
          typeof telemetry.batteryTempC === 'number' ? telemetry.batteryTempC : s.batteryTempC,
        batteryHealth: telemetry.batteryHealth || s.batteryHealth,
        freeStorageGb:
          typeof telemetry.freeStorageGb === 'number' ? telemetry.freeStorageGb : s.freeStorageGb,
        totalStorageGb:
          typeof telemetry.totalStorageGb === 'number' ? telemetry.totalStorageGb : s.totalStorageGb,
        availableMemoryGb:
          typeof telemetry.availableMemoryGb === 'number'
            ? telemetry.availableMemoryGb
            : s.availableMemoryGb,
        totalMemoryGb:
          typeof telemetry.totalMemoryGb === 'number' ? telemetry.totalMemoryGb : s.totalMemoryGb,
      }));
    };

    applyDeviceTelemetry();

    const warmNeuralLink = () => {
      const urls = getJarvisApiBaseUrls();
      for (const base of urls) {
        fetch(`${base}/api/health`).catch(() => {});
      }
    };
    warmNeuralLink();
    const keepAliveTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        warmNeuralLink();
        applyDeviceTelemetry();
      }
    }, 30000);
    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible') {
        syncNativeDirectory();
        applyDeviceTelemetry();
      }
    };
    window.addEventListener('online', warmNeuralLink);
    window.addEventListener('focus', handleFocusRefresh);
    window.addEventListener('jarvis-permissions-updated', syncNativeDirectory);
    document.addEventListener('visibilitychange', handleFocusRefresh);

    return () => {
      window.clearInterval(keepAliveTimer);
      window.removeEventListener('online', warmNeuralLink);
      window.removeEventListener('focus', handleFocusRefresh);
      window.removeEventListener('jarvis-permissions-updated', syncNativeDirectory);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('jarvis_voice_settings', JSON.stringify(voiceSettings));
    } catch {}
  }, [voiceSettings]);

  useEffect(() => {
    const bgEnabled = Boolean(voiceSettings.backgroundMode ?? true);
    const alwaysOnEnabled = Boolean(voiceSettings.alwaysOnWakeWord ?? true);
    toggleBackgroundKeepAlive(bgEnabled);
    syncAssistantNativeConfig(
      voiceSettings.wakeWord,
      voiceSettings.languageCode || 'en-US',
      bgEnabled,
      alwaysOnEnabled
    );
    jarvisSpeech.setRecognitionLanguage(voiceSettings.languageCode || 'en-US');

    const handleNativeAlwaysOnToggle = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (typeof detail.enabled === 'boolean') {
        setVoiceSettings((prev) =>
          prev.alwaysOnWakeWord === detail.enabled
            ? prev
            : { ...prev, alwaysOnWakeWord: detail.enabled }
        );
      }
    };
    window.addEventListener('jarvis-always-on-changed', handleNativeAlwaysOnToggle);

    const stripIncomingWake = (raw: string): string => {
      return stripWakeWordPrefixes(raw, voiceSettings.wakeWord);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (bgEnabled) {
          toggleBackgroundKeepAlive(true);
        }
        const pendingCmd = consumeNativePendingWakeCommand();
        if (pendingCmd) {
          const cleanPending = stripIncomingWake(pendingCmd);
          if (cleanPending) {
            processJarvisCommandRef.current(cleanPending, true);
          } else {
            const now = Date.now();
            if (now - lastWakeAckAtRef.current < 1200) return;
            lastWakeAckAtRef.current = now;
            const isHindi = (voiceSettings.language || 'English') === 'Hindi';
            const ackSpeech = isHindi ? 'जी सर!' : 'Yes sir!';
            jarvisSpeech.openCommandWindow(15000);
            setWakeWordDetected(true);
            jarvisAudio.playWakeWordDetected();
            setHudStatus(`${ackSpeech} (Listening...)`);
            setLatestHindiVoice(ackSpeech);
            speakHindiVoiceRef.current(ackSpeech, undefined, Math.max(voiceSettings.speechRate || 1, 1.35));
          }
        }
      }
    };

    // Also check once on mount in case Android woke JARVIS from cold start
    const initialPending = consumeNativePendingWakeCommand();
    if (initialPending) {
      setTimeout(() => {
        const cleanInitial = stripIncomingWake(initialPending);
        if (cleanInitial) {
          processJarvisCommandRef.current(cleanInitial, true);
        }
      }, 450);
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('jarvis-always-on-changed', handleNativeAlwaysOnToggle);
    };
  }, [
    voiceSettings.backgroundMode,
    voiceSettings.alwaysOnWakeWord,
    voiceSettings.wakeWord,
    voiceSettings.languageCode,
    voiceSettings.language,
  ]);

  // Safe external link opener (Android Intent or Browser new tab)
  const openExternalLink = useCallback((url: string) => {
    openExternalWebOrApp(url);
  }, []);

  // Send WhatsApp message directly in phone WhatsApp / WhatsApp Web
  const handleDispatchWhatsApp = useCallback(
    (phone: string, text: string, contactName: string): string => {
      const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
      let dispatchResult = 'queued';

      if (voiceSettings.autoOpenWhatsApp) {
        dispatchResult = dispatchNativeWhatsApp(phone, text, contactName);
      }

      setTerminalLogs((prev) => [
        {
          id: `t-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          command: `whatsapp --send-direct "${contactName}" "${text}"`,
          output: `[WHATSAPP DISPATCH] Recipient: ${contactName} (${cleanPhone || 'lookup'})\nMessage: "${text}"\nStatus: ${
            dispatchResult === 'sent_auto'
              ? 'Auto-send armed and dispatched directly in WhatsApp.'
              : dispatchResult === 'opened_needs_accessibility'
              ? 'Opened WhatsApp chat. Enable JARVIS Direct Auto-Send in Accessibility Settings for zero-tap sending.'
              : `Launched in WhatsApp (${dispatchResult}).`
          }`,
          status: dispatchResult === 'sent_auto' ? 'success' : 'info',
        },
        ...prev,
      ]);
      return dispatchResult;
    },
    [voiceSettings.autoOpenWhatsApp]
  );

  // Place real direct phone call via Android ACTION_CALL Intent or tel: URI
  const handleMakePhoneCall = useCallback((phone: string, contactName: string): string => {
    jarvisAudio.playTaskSuccess();
    const callRes = makeNativePhoneCall(phone, contactName);

    setTerminalLogs((prev) => [
      {
        id: `t-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        command: `phone --call-direct "${contactName}" (${phone || 'contacts-lookup'})`,
        output: `[PHONE DIRECT CALL] Placing direct call to ${contactName} (${callRes})...`,
        status: callRes.startsWith('error') || callRes === 'no_number' ? 'warn' : 'success',
      },
      ...prev,
    ]);
    return callRes;
  }, []);

  // Camera preview handling
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsCameraActive(true);
      }
    } catch (err) {
      console.warn('Camera access denied or unavailable:', err);
    }
  }, []);

  // Launch ANY Phone or Desktop App (supports Insta, Calendar, Dialer, Truecaller, Google, Free Fire, and every installed Android app)
  const handleLaunchApp = useCallback(
    (appIdOrName: string, targetLabel?: string) => {
      jarvisAudio.playTerminalTick();
      const rawKey = String(appIdOrName || '').trim();
      const normKey = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
      const app = apps.find((a) => {
        const aId = String(a?.id || '').toLowerCase();
        const aName = String(a?.name || '').toLowerCase();
        const aNorm = aName.replace(/[^a-z0-9]/g, '');
        return (
          aId === rawKey.toLowerCase() ||
          aName === rawKey.toLowerCase() ||
          (normKey && aNorm === normKey) ||
          (normKey.length >= 3 && aNorm.includes(normKey))
        );
      });

      const resolvedId = app?.id || rawKey.toLowerCase();
      setSystemState((s) => ({ ...s, activeAppId: resolvedId }));

      if (resolvedId === 'terminal') {
        setActiveTab('terminal');
      } else if (resolvedId === 'camera') {
        if (isAndroidNativeApp()) {
          captureCameraPhotoNative(false);
        } else {
          setActiveOverlayApp('camera');
          startCamera();
        }
      } else if (resolvedId === 'calculator') {
        setActiveOverlayApp('calculator');
      } else if (resolvedId === 'settings') {
        openAnyPhoneApp(targetLabel || app?.name || 'Settings', app?.packageName);
      } else {
        openAnyPhoneApp(targetLabel || app?.name || rawKey, app?.packageName, app?.url);
      }

      const displayLabel = targetLabel || app?.name || rawKey.toUpperCase();
      setTerminalLogs((prev) => [
        {
          id: `t-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          command: `launch --app ${displayLabel}`,
          output: `[OS APP LAUNCHER] Launched "${displayLabel}" on device.`,
          status: 'info',
        },
        ...prev,
      ]);
    },
    [apps, startCamera]
  );

  const handleSetRingerMode = useCallback(
    (mode: 'normal' | 'vibrate' | 'silent', announce: boolean = true): string => {
      const res = setPhoneRingerMode(mode);
      if (res === 'needs_dnd_permission') {
        const isHindi = (voiceSettings.language || 'English') === 'Hindi';
        const promptText = isHindi
          ? 'सर, साइलेंट या वाइब्रेशन मोड बदलने के लिए कृपया खुलने वाली सेटिंग्स स्क्रीन पर JARVIS को Do Not Disturb अनुमति दें।'
          : 'Sir, please allow Do Not Disturb access for JARVIS on the screen that just opened so I can switch silent and vibration modes.';
        if (announce) {
          setHudStatus('Do Not Disturb Permission Required');
          setLatestEnglishAction('Opened Android Do Not Disturb access settings for JARVIS.');
          setLatestHindiVoice(promptText);
          speakHindiVoice(promptText);
        }
        setTerminalLogs((prev) => [
          {
            id: `t-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            command: `phone --ringer ${mode}`,
            output: `[RINGER CONTROL] Do Not Disturb policy permission required. Opened Android DND access settings.`,
            status: 'warn',
          },
          ...prev,
        ]);
        return res;
      }

      jarvisAudio.playHardwareTick();
      setSystemState((s) => ({ ...s, ringerMode: mode }));
      const label = mode === 'vibrate' ? 'Vibration Mode' : mode === 'silent' ? 'Silent Mode' : 'Normal Mode';
      if (announce) {
        const isHindi = (voiceSettings.language || 'English') === 'Hindi';
        const spoken = isHindi
          ? `जी सर, फोन को ${label} में बदल दिया गया है।`
          : `Yes sir, phone switched to ${label}.`;
        setHudStatus(`Sound Profile: ${label}`);
        setLatestEnglishAction(`Phone sound profile switched to ${label} (${res}).`);
        setLatestHindiVoice(spoken);
        speakHindiVoice(spoken);
      }
      setTerminalLogs((prev) => [
        {
          id: `t-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          command: `phone --ringer ${mode}`,
          output: `[RINGER CONTROL] Phone sound profile set to ${label} (status: ${res}).`,
          status: 'success',
        },
        ...prev,
      ]);
      return res;
    },
    [speakHindiVoice, voiceSettings.language]
  );

  const handleControlDeviceSetting = useCallback(
    (
      settingType: string,
      action: 'on' | 'off' | 'toggle' | 'open' = 'open',
      label?: string,
      announce: boolean = true
    ): string => {
      jarvisAudio.playHardwareTick();
      const res = controlPhoneSetting(settingType, action);
      const displayLabel = label || settingType.replace(/_/g, ' ').toUpperCase();

      if (announce) {
        const isHindi = (voiceSettings.language || 'English') === 'Hindi';
        const spoken = isHindi
          ? `जी सर, ${displayLabel} कंट्रोल खोल दिया गया है।`
          : `Yes sir, ${displayLabel} control opened.`;
        setHudStatus(`Setting: ${displayLabel}`);
        setLatestEnglishAction(`Executed ${displayLabel} (${action}) -> ${res}.`);
        setLatestHindiVoice(spoken);
        speakHindiVoice(spoken);
      }

      setTerminalLogs((prev) => [
        {
          id: `t-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          command: `settings --${settingType} ${action}`,
          output: `[DEVICE SETTINGS] ${displayLabel} (${action}) -> ${res}`,
          status: res.startsWith('error') ? 'warn' : 'info',
        },
        ...prev,
      ]);

      window.setTimeout(() => {
        const telemetry = getLiveDeviceContext();
        setSystemState((s) => ({
          ...s,
          batteryLevel:
            typeof telemetry.batteryLevel === 'number' ? telemetry.batteryLevel : s.batteryLevel,
          isCharging:
            typeof telemetry.isCharging === 'boolean' ? telemetry.isCharging : s.isCharging,
          ringerMode: telemetry.ringerMode || s.ringerMode,
          wifiEnabled:
            typeof telemetry.wifiEnabled === 'boolean' ? telemetry.wifiEnabled : s.wifiEnabled,
          networkType: telemetry.networkType || s.networkType,
        }));
      }, 800);

      return res;
    },
    [speakHindiVoice, voiceSettings.language]
  );

  const isProcessingRef = useRef<boolean>(false);
  const isCancellingRef = useRef<boolean>(false);
  const lastManualMicOpenAtRef = useRef<number>(0);
  const commandGenRef = useRef<number>(0);
  const activeFetchControllerRef = useRef<AbortController | null>(null);
  const standbyDelayTimerRef = useRef<number | null>(null);
  const lastDispatchedActionRef = useRef<{ sig: string; at: number }>({ sig: '', at: 0 });
  const lastSubmittedCmdRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const pendingWhatsAppDraftRef = useRef<{
    target: string;
    recipientPhone?: string;
    message?: string;
    expiresAt: number;
  } | null>(null);
  const commandLogsRef = useRef<CommandLog[]>(commandLogs);
  commandLogsRef.current = commandLogs;

  const cancelAllActiveExecution = useCallback((fromNative: boolean = false) => {
    if (fromNative && Date.now() - lastManualMicOpenAtRef.current < 1800) {
      jarvisSpeech.stopSpeaking(true);
      setIsSpeaking(false);
      return;
    }
    if (isCancellingRef.current) {
      if (!fromNative) {
        jarvisSpeech.stopSpeaking(false);
        cancelAllNativeTasks();
        setIsSpeaking(false);
        setIsProcessing(false);
      }
      return;
    }
    isCancellingRef.current = true;
    window.setTimeout(() => {
      isCancellingRef.current = false;
    }, 150);

    commandGenRef.current += 1;
    pendingWhatsAppDraftRef.current = null;
    try {
      activeFetchControllerRef.current?.abort();
    } catch {}
    activeFetchControllerRef.current = null;
    if (standbyDelayTimerRef.current !== null) {
      window.clearTimeout(standbyDelayTimerRef.current);
      standbyDelayTimerRef.current = null;
    }
    jarvisSpeech.stopSpeaking(fromNative);
    jarvisSpeech.closeCommandWindow();
    if (!fromNative) {
      cancelAllNativeTasks();
    }
    isProcessingRef.current = false;
    setIsSpeaking(false);
    setIsProcessing(false);
    setWakeWordDetected(false);
    setHudStatus('Stopped // Standby');
  }, []);

  // Process command through Gemini API endpoint (or offline fallback)
  const processJarvisCommand = useCallback(
    async (commandText: string, wakeTriggered: boolean = false) => {
      const clean = String(commandText || '').trim();
      if (!clean) return;
      if (isStopSpeakingCommandClient(clean, voiceSettings.wakeWord)) {
        cancelAllActiveExecution();
        setLatestEnglishAction('Stopped speaking and cancelled active tasks.');
        return;
      }
      if (
        /\b(?:share\s+(?:my\s+)?screen|screen\s+share|live\s+screen|circle\s+(?:to\s+search|and\s+ask|screen)|share\s+screen\s+with\s+live)\b/i.test(clean) ||
        /(?:स्क्रीन\s*शेयर|लाइव\s*स्क्रीन|सर्कल\s*(?:टू\s*सर्च|एंड\s*आस्क))/.test(clean)
      ) {
        const wantCircle = /\bcircle\b|सर्कल/i.test(clean);
        jarvisAudio.playTaskSuccess();
        setIsCameraLensOpen(false);
        setIsSearchPageOpen(false);
        setLiveAssistMode(wantCircle ? 'circle_screen' : 'live_screen');
        const ack =
          (voiceSettings.language || 'English') === 'Hindi'
            ? 'जी सर, लाइव स्क्रीन शेयर चालू कर दिया है।'
            : 'Yes sir, Live Screen Share is open.';
        setHudStatus('Live Screen Share Active');
        setLatestEnglishAction('Opened J.A.R.V.I.S. Live Screen Share & Circle-to-Search.');
        setLatestHindiVoice(ack);
        speakHindiVoice(ack);
        return;
      }

      const nowCmdMs = Date.now();
      const normClean = clean.toLowerCase().replace(/\s+/g, ' ');
      if (lastSubmittedCmdRef.current.text === normClean && nowCmdMs - lastSubmittedCmdRef.current.at < 550) {
        return;
      }
      lastSubmittedCmdRef.current = { text: normClean, at: nowCmdMs };

      // Preempt any stale in-flight network request instead of silently dropping the user's new command
      if (isProcessingRef.current) {
        try {
          activeFetchControllerRef.current?.abort();
        } catch {}
        activeFetchControllerRef.current = null;
      }

      const myGen = ++commandGenRef.current;
      isProcessingRef.current = true;
      setIsProcessing(true);
      setLatestUserQuery(clean);
      setHudStatus(`Executing: "${clean}"`);
      jarvisAudio.playTerminalTick();

      const failsafeUnlock = window.setTimeout(() => {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }, 9500);

      try {
        const recentHistory = commandLogsRef.current
          .slice(0, 5)
          .reverse()
          .map((l) => ({
            user: l.userQuery,
            assistantEnglish: l.englishActionSummary,
            assistantHindi: l.hindiVoiceReply,
          }));

        const activeLang = voiceSettings.language || 'English';
        const activeLangCode = voiceSettings.languageCode || 'en-US';
        const liveDeviceContext = getLiveDeviceContext();
        const latestOwnerProfile = getStoredOwnerProfile();
        const currentScreenText = isAndroidNativeApp() ? readCurrentScreenText() : '';

        const localCandidate = parseCommandLocallyClient(
          commandText,
          voiceSettings.wakeWord,
          contacts,
          voiceSettings.personalityMode || 'balanced',
          activeLang,
          activeLangCode,
          { ...liveDeviceContext, ownerProfile: latestOwnerProfile }
        );

        let data: any = null;
        const isOfflineNow =
          (typeof navigator !== 'undefined' && navigator.onLine === false) ||
          liveDeviceContext.networkConnected === false;
        const instantFact = resolveInstantKnowledgeAnswer(
          commandText,
          activeLangCode,
          liveDeviceContext.userName,
          latestOwnerProfile
        );
        const needsOnlineGoogleOrDownload =
          (localCandidate.intent === 'SEARCH_WEB' &&
            (localCandidate.actionPayload?.appId === 'google' ||
              localCandidate.actionPayload?.appId === 'playstore')) ||
          localCandidate.intent === 'WEB_LINK_DOWNLOAD';

        const isBehaviorReportAsk =
          /\b(?:analyze\s+(?:my\s+)?habits?|behaviou?r\s+report|my\s+patterns?|what\s+do\s+i\s+usually\s+do|meri\s+aadat|mujh?e\s+analyze\s+karo|pattern\s+batao|mera\s+data)\b/i.test(
            clean
          ) || /(?:मेरी आदतें|मुझे एनालाइज करो|पैटर्न बताओ|मेरा डेटा)/.test(clean);
        if (isBehaviorReportAsk) {
          const isHindiAsk = /[\u0900-\u097F]/.test(clean) || activeLang === 'Hindi' || activeLangCode.startsWith('hi');
          const report = formatBehaviorReport(isHindiAsk);
          data = {
            intent: 'GENERAL_CONVERSATION',
            englishActionSummary: formatBehaviorReport(false),
            hindiVoiceReply: report,
            wakeWordDetected: wakeTriggered,
            actionPayload: {},
            quickFollowUps: ['Phone scan', 'Start work briefing'],
          };
        }

        const activeDraft = pendingWhatsAppDraftRef.current;
        if (!data && activeDraft && Date.now() < activeDraft.expiresAt && !/^(?:cancel|nahi|mat|chhod|never\s*mind|stop)\b/i.test(clean)) {
          const isExplicitOtherAction =
            localCandidate.intent !== 'GENERAL_CONVERSATION' && localCandidate.intent !== 'WHATSAPP_SEND';
          if (!isExplicitOtherAction) {
            pendingWhatsAppDraftRef.current = null;
            const resolvedTarget = activeDraft.target || clean;
            const resolvedBody = activeDraft.target ? clean : activeDraft.message || '';
            if (resolvedTarget && resolvedBody) {
              const isHindiDraft = /[\u0900-\u097F]/.test(clean) || activeLang === 'Hindi' || activeLangCode.startsWith('hi');
              data = {
                intent: 'WHATSAPP_SEND',
                englishActionSummary: `Sending to ${resolvedTarget} on WhatsApp: "${resolvedBody}"`,
                hindiVoiceReply: isHindiDraft
                  ? `जी सर, ${resolvedTarget} को WhatsApp पर भेज रहा हूँ: "${resolvedBody}"।`
                  : `Done, Sir. Sending to ${resolvedTarget} on WhatsApp: "${resolvedBody}".`,
                wakeWordDetected: wakeTriggered,
                actionPayload: {
                  target: resolvedTarget,
                  recipientPhone: activeDraft.recipientPhone || '',
                  message: resolvedBody,
                },
                quickFollowUps: ['Open WhatsApp', 'Call ' + resolvedTarget],
              };
            }
          } else {
            pendingWhatsAppDraftRef.current = null;
          }
        } else if (activeDraft) {
          pendingWhatsAppDraftRef.current = null;
        }

        if (data) {
          // Resolved directly from pending WhatsApp follow-up draft
        } else if (isOfflineNow && needsOnlineGoogleOrDownload) {
          const offlineOnlineReply =
            activeLang === 'Hindi'
              ? 'सर, अभी नेट और वाई-फाई बंद है। गूगल सर्च या ऑनलाइन डाउनलोड के लिए कृपया मोबाइल डेटा या वाई-फाई चालू करें। बाकी ऑफलाइन फीचर्स (ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और अनलॉक) चालू हैं।'
              : 'Sir, Mobile Data and Wi-Fi are currently off. Please turn on internet for Google details or downloads; offline features (apps, calls, alarms, routines, WhatsApp queuing, and phone unlock) remain active.';
          data = {
            intent: 'GENERAL_CONVERSATION',
            englishActionSummary: offlineOnlineReply,
            hindiVoiceReply: offlineOnlineReply,
            wakeWordDetected: wakeTriggered,
            actionPayload: {},
            quickFollowUps: ['Unlock my phone', 'Set alarm 7 AM', 'Open WhatsApp'],
          };
        } else if (isHighConfidenceFastAction(commandText, localCandidate)) {
          // Execute clear phone/device/clock/language/timer/camera actions instantaneously (0ms network wait)
          data = localCandidate;
        } else if (instantFact?.answer && localCandidate.intent !== 'SCREEN_ASSIST') {
          data = {
            intent: 'GENERAL_CONVERSATION',
            englishActionSummary: instantFact.answer,
            hindiVoiceReply: instantFact.answer,
            wakeWordDetected: wakeTriggered,
            actionPayload: {},
            quickFollowUps: ['What time is it?', 'Play song', 'Call Mom'],
          };
        } else if (isOfflineNow) {
          // Pure offline fast path: 0ms network wait for commands/routines/WhatsApp/calls/unlock
          data = localCandidate;
        } else {
          // Fast response path with responsive Gemini intelligence & screen awareness
          const candidateBases = getJarvisApiBaseUrls();
          const fetchTimeoutMs = isAndroidNativeApp() ? 3500 : 3200;
          const isActionOrHowToProblem =
            /\b(youtube|video|videos|tutorial|play|lagao|laga\s*do|chalao|chala\s*do|dikhao|app|kaise|kaisa|kaisi|editing|edit|kahan|kaunsa|kaun\s*sa|movie|anime|haan|yes|open|install|download)\b/i.test(
              commandText
            ) ||
            /यूट्यूब|वीडियो|ट्यूटोरियल|प्ले|लगाओ|चलाओ|दिखाओ|ऐप|कैसे|कैसा|कैसी|एडिटिंग|कहाँ|कहां|कौन\s*सा|मूवी|एनिमे|हाँ|खोलो/.test(
              commandText
            ) ||
            commandText.trim().split(/\s+/).length > 7;
          const livePromise =
            localCandidate.intent === 'SCREEN_ASSIST' || isActionOrHowToProblem
              ? Promise.resolve(null)
              : resolveLiveKnowledgeAnswer(
                  commandText,
                  activeLangCode,
                  liveDeviceContext.userName,
                  latestOwnerProfile
                );
          const compactContactsForApi = contacts
            .slice(0, 35)
            .map(({ id, name, relation, phone }) => ({ id, name, relation, phone }));
          const apiPromise = (async () => {
            for (const apiBase of candidateBases) {
              const controller = new AbortController();
              activeFetchControllerRef.current = controller;
              const timeoutId = window.setTimeout(() => controller.abort(), fetchTimeoutMs);
              try {
                const res = await fetch(`${apiBase}/api/jarvis/process`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: controller.signal,
                  body: JSON.stringify({
                    command: commandText,
                    contacts: compactContactsForApi,
                    currentSystemState: {
                      ...systemState,
                      batteryLevel: liveDeviceContext.batteryLevel ?? systemState.batteryLevel,
                      isCharging: liveDeviceContext.isCharging ?? systemState.isCharging,
                      memoryUsage: liveDeviceContext.memoryUsagePercent ?? systemState.memoryUsage,
                    },
                    deviceContext: liveDeviceContext,
                    screenContextText: currentScreenText,
                    ownerProfile: {
                      ...latestOwnerProfile,
                      photos: latestOwnerProfile.photos.map((p) => ({ id: p.id, label: p.label, addedAt: p.addedAt })),
                    },
                    customWakeWord: voiceSettings.wakeWord,
                    personalityMode: voiceSettings.personalityMode || 'balanced',
                    activeLanguage: activeLang,
                    activeLanguageCode: activeLangCode,
                    conversationHistory: recentHistory,
                    behaviorSummary: getBehaviorInsights().summaryForAi,
                  }),
                });
                window.clearTimeout(timeoutId);
                const contentType = res.headers.get('content-type') || '';
                if (res.ok && contentType.includes('application/json')) {
                  const json = await res.json();
                  if (json && json.intent) {
                    return json;
                  }
                }
              } catch {
                window.clearTimeout(timeoutId);
              }
            }
            return null;
          })();

          type RaceOutcome = { kind: 'api'; res: any } | { kind: 'live'; live: { answer: string } };
          const firstResolved: RaceOutcome = await Promise.race<RaceOutcome>([
            apiPromise.then((res): RaceOutcome => ({ kind: 'api', res })),
            livePromise.then((live): Promise<RaceOutcome> | RaceOutcome =>
              live?.answer
                ? { kind: 'live', live }
                : apiPromise.then((res): RaceOutcome => ({ kind: 'api', res }))
            ),
          ]);

          if (firstResolved.kind === 'live' && firstResolved.live?.answer) {
            data = {
              intent: 'GENERAL_CONVERSATION',
              englishActionSummary: firstResolved.live.answer,
              hindiVoiceReply: firstResolved.live.answer,
              wakeWordDetected: wakeTriggered,
              actionPayload: {},
              quickFollowUps: ['What time is it?', 'Play song', 'Call Mom'],
            };
          } else {
            data = firstResolved.kind === 'api' ? firstResolved.res : await apiPromise;
            const isGenericOfflineReply =
              !data ||
              (data.intent === 'GENERAL_CONVERSATION' &&
                /local mode is active|quota limit|ऑफलाइन लोकल मोड|एआई कोटा/i.test(
                  `${data.englishActionSummary || ''} ${data.hindiVoiceReply || ''}`
                ));

            if (isGenericOfflineReply) {
              const liveAnswer = await livePromise;
              if (liveAnswer?.answer) {
                data = {
                  intent: 'GENERAL_CONVERSATION',
                  englishActionSummary: liveAnswer.answer,
                  hindiVoiceReply: liveAnswer.answer,
                  wakeWordDetected: wakeTriggered,
                  actionPayload: {},
                  quickFollowUps: ['What time is it?', 'Play song', 'Call Mom'],
                };
              }
            }
          }
        }

        if (!data) {
          data = localCandidate;
        }

        if (commandGenRef.current !== myGen) {
          return;
        }

        const intent: IntentType = (String(data?.intent || 'GENERAL_CONVERSATION') || 'GENERAL_CONVERSATION') as IntentType;
        const actionPayload =
          data?.actionPayload && typeof data.actionPayload === 'object' && !Array.isArray(data.actionPayload)
            ? data.actionPayload
            : {};
        const quickFollowUps = Array.isArray(data?.quickFollowUps) ? data.quickFollowUps : [];

        // Record real user behavior locally (zero fake data or emotions)
        const behaviorCategoryMap: Partial<Record<IntentType, BehaviorCategory>> = {
          PLAY_MUSIC: 'music',
          CALL_CONTACT: 'call',
          WHATSAPP_SEND: 'whatsapp',
          LAUNCH_APP: 'app',
          SYSTEM_DIAGNOSTIC: 'diagnostics',
          PROACTIVE_BRIEFING: 'diagnostics',
          SEARCH_WEB: 'search',
          DEVICE_SETTING: 'device',
          CREATE_REMINDER: 'reminder',
          SET_ALARM_TIMER: 'reminder',
          GENERAL_CONVERSATION: 'question',
        };
        const mappedCat = behaviorCategoryMap[intent];
        if (mappedCat) {
          const behaviorTarget =
            mappedCat === 'app'
              ? String(actionPayload.target || actionPayload.appId || '')
              : mappedCat === 'call' || mappedCat === 'whatsapp'
              ? String(actionPayload.target || actionPayload.recipient || '')
              : '';
          recordBehaviorEvent(mappedCat, behaviorTarget);
        }

        let finalEnglishSummary =
          String(data?.englishActionSummary || '') || `Processed command: "${clean}"`;
        let finalVoiceReply =
          String(data?.hindiVoiceReply || '') ||
          (activeLang === 'Hindi'
            ? 'जी सर, आपका आदेश पूरा किया गया है।'
            : 'Yes sir, your command has been processed.');

        let targetLangCodeForSpeech: string | undefined;
        if (intent === 'SET_LANGUAGE' && actionPayload?.targetLanguage) {
          const nextLang = String(actionPayload.targetLanguage);
          const nextCode = String(actionPayload.targetLanguageCode || 'en-US');
          targetLangCodeForSpeech = nextCode;
          setVoiceSettings((prev) => ({
            ...prev,
            language: nextLang,
            languageCode: nextCode,
          }));
        }

        // Execute DEVICE_SETTING synchronously before speaking so permission prompts replace normal reply cleanly
        if (intent === 'DEVICE_SETTING') {
          const sType = String(actionPayload.settingType || '').toLowerCase();
          let sActRaw = String(actionPayload.settingAction || 'open').toLowerCase();
          if (sActRaw === 'open' || !sActRaw) {
            const lowerCmd = commandText.toLowerCase();
            if (/\b(off|disable|band|close|stop)\b/.test(lowerCmd)) sActRaw = 'off';
            else if (/\b(on|enable|chalu|start)\b/.test(lowerCmd)) sActRaw = 'on';
          }
          if (sType === 'ringer' || actionPayload.ringerMode) {
            const targetHint = `${sActRaw} ${String(actionPayload.target || '').toLowerCase()}`;
            const targetMode: 'normal' | 'vibrate' | 'silent' =
              actionPayload.ringerMode ||
              (/vibrat/.test(targetHint)
                ? 'vibrate'
                : /silent|mute|dnd/.test(targetHint)
                ? 'silent'
                : 'normal');
            const ringerRes = handleSetRingerMode(targetMode, false);
            if (ringerRes === 'needs_dnd_permission') {
              finalEnglishSummary =
                'Do Not Disturb access is required on Android to switch Silent/Vibration modes. Opened permission screen.';
              finalVoiceReply =
                activeLang === 'Hindi'
                  ? 'सर, साइलेंट या वाइब्रेशन मोड बदलने के लिए कृपया खुलने वाली स्क्रीन पर JARVIS को Do Not Disturb अनुमति दें।'
                  : 'Sir, please grant Do Not Disturb access to JARVIS on the screen that just opened so I can change silent and vibration modes.';
            }
          } else if (sType) {
            const settingAction: 'on' | 'off' | 'toggle' | 'open' =
              sActRaw === 'on' || sActRaw === 'off' || sActRaw === 'toggle' || sActRaw === 'open'
                ? sActRaw
                : 'open';
            const settingRes = handleControlDeviceSetting(
              sType,
              settingAction,
              actionPayload.target,
              false
            );
            if (sType === 'wifi') {
              if (settingRes === 'ok:wifi_on' || settingRes === 'ok:wifi_off') {
                const stateWord = settingRes === 'ok:wifi_on' ? 'on' : 'off';
                finalEnglishSummary = `Yes sir, Wi-Fi has been turned ${stateWord}.`;
                finalVoiceReply =
                  activeLang === 'Hindi'
                    ? `जी सर, वाई-फाई ${stateWord === 'on' ? 'चालू' : 'बंद'} कर दिया गया है।`
                    : finalEnglishSummary;
              } else if (settingRes.startsWith('panel:')) {
                finalEnglishSummary =
                  'Opened Android Wi-Fi toggle panel. Tap the Wi-Fi switch to apply (Android 10+ blocks silent Wi-Fi toggling).';
                finalVoiceReply =
                  activeLang === 'Hindi'
                    ? 'सर, मैंने एंड्रॉयड का वाई-फाई पैनल खोल दिया है—कृपया स्विच पर टैप करें।'
                    : 'Sir, I opened the Android Wi-Fi quick panel for you—tap the switch to apply.';
              } else if (settingRes === 'web_simulated') {
                finalEnglishSummary =
                  'Wi-Fi toggle detected. Install/open the JARVIS Android APK on your phone to control device Wi-Fi.';
                finalVoiceReply =
                  activeLang === 'Hindi'
                    ? 'वाई-फाई बदलने के लिए कृपया अपने फोन में JARVIS एंड्रॉयड ऐप का उपयोग करें।'
                    : 'Please run JARVIS on the Android APK on your phone to control Wi-Fi settings.';
              }
            }
          }
        }

        if (intent === 'STOP_SPEAKING') {
          cancelAllActiveExecution();
          setLatestEnglishAction('Stopped speaking and cancelled active tasks.');
          return;
        }

        if (intent === 'READ_NOTIFICATIONS') {
          const items = getRecentNotifications();
          setRecentNotifications(items);
          const latestStatus = getAndroidBackgroundStatus();
          if (isAndroidNativeApp() && !latestStatus.hasNotificationListenerPermission) {
            finalEnglishSummary = 'Notification Listener permission is required so J.A.R.V.I.S. can read your important messages aloud.';
            finalVoiceReply =
              activeLang === 'Hindi'
                ? 'सर, महत्वपूर्ण नोटिफिकेशन पढ़ने के लिए कृपया Smart Notifications अनुमति चालू करें।'
                : 'Yes, Sir. Please enable Smart Notifications access in Voice Settings so I can read important alerts aloud.';
            requestNotificationListenerPermission();
          } else if (items.length === 0) {
            finalEnglishSummary = 'All clear, Sir. No unread important notifications at the moment.';
            finalVoiceReply =
              activeLang === 'Hindi'
                ? 'जी सर, अभी कोई नया महत्वपूर्ण नोटिफिकेशन नहीं है।'
                : finalEnglishSummary;
          } else {
            const topItems = items.slice(0, 3);
            const joined = topItems
              .map((n) => `${n.app} from ${n.sender}: ${n.text.slice(0, 90)}`)
              .join('. ');
            finalEnglishSummary = `Yes, Sir. You have ${items.length} important notification${items.length > 1 ? 's' : ''}. ${joined}.`;
            finalVoiceReply =
              activeLang === 'Hindi'
                ? `जी सर, आपके ${items.length} महत्वपूर्ण नोटिफिकेशन हैं। ${joined}`
                : finalEnglishSummary;
          }
        } else if (intent === 'PROACTIVE_BRIEFING') {
          const items = getRecentNotifications();
          setRecentNotifications(items);
          const latestStatus = getAndroidBackgroundStatus();
          const bat = liveDeviceContext.batteryLevel ?? systemState.batteryLevel;
          const timeStr = liveDeviceContext.localTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const hourNow = new Date().getHours();
          const greetEn = hourNow < 12 ? 'Good morning' : hourNow < 17 ? 'Good afternoon' : 'Good evening';
          const autoCallState = latestStatus.busyCallAutoEnabled ? 'armed' : 'standby';
          finalEnglishSummary = `${greetEn}, Sir. It is ${timeStr}, battery is at ${bat}%, Auto Call Handler is on ${autoCallState}, and you have ${items.length} unread important notification${items.length === 1 ? '' : 's'}.`;
          finalVoiceReply =
            activeLang === 'Hindi'
              ? `नमस्ते सर, अभी ${timeStr} बजे हैं। आपकी बैटरी ${bat}% है, ऑटो कॉल मोड ${latestStatus.busyCallAutoEnabled ? 'चालू' : 'स्टैंडबाय पर'} है, और ${items.length} महत्वपूर्ण नोटिफिकेशन हैं।`
              : finalEnglishSummary;
        }

        setLatestEnglishAction(finalEnglishSummary);
        setLatestHindiVoice(finalVoiceReply);
        setHudStatus('Task Executed Successfully');

        jarvisAudio.playTaskSuccess();
        speakHindiVoice(finalVoiceReply, targetLangCodeForSpeech);

        const hasQuestionFollowUp =
          Boolean(actionPayload?.expectFollowUp) ||
          ((intent === 'GENERAL_CONVERSATION' || !intent) &&
            (/[?？]/.test(finalVoiceReply) || /(?:कर\s*दूँ|चला\s*दूँ|खोल\s*दूँ|चाहते\s*हैं)/.test(finalVoiceReply)));
        if (hasQuestionFollowUp) {
          jarvisSpeech.openCommandWindow(14000);
        }

        const newLog: CommandLog = {
          id: `cmd-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          userQuery: commandText,
          intent: intent || 'GENERAL_CONVERSATION',
          englishActionSummary: finalEnglishSummary,
          hindiVoiceReply: finalVoiceReply,
          wakeWordDetected: wakeTriggered,
          actionPayload,
          quickFollowUps,
          status: 'completed',
        };
        setCommandLogs((prev) => [newLog, ...prev].slice(0, 40));

        // Resolve matching contact helper (prefers real device contacts, strips honorifics like bhai/ji/bro)
        const resolveContact = (targetStr: string) => {
          const t = String(targetStr || '').toLowerCase().trim();
          const strippedT = t
            .replace(/\b(?:bhai|bhaiya|bro|ji|sir|madam|didi|bhaijaan|yaar)\b/gi, ' ')
            .replace(/भाई|भैया|जी|सर|मैडम|दीदी/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          const isMom = /\b(mom|mommy|mummy|maa|mother|mata|mataji|amma)\b|मॉम|मम्मी|माँ|मां/.test(t);
          const isDad = /\b(dad|daddy|papa|father|pita|pitaji)\b|पापा|डैड|पिता/.test(t);
          const ordered = [
            ...contacts.filter((c) => !String(c.id || '').startsWith('c-')),
            ...contacts.filter((c) => String(c.id || '').startsWith('c-')),
          ];
          return (
            ordered.find((c) => {
              const rel = String(c?.relation || '').toLowerCase();
              const name = String(c?.name || '').toLowerCase();
              return (
                (rel && rel === t) ||
                (name && name === t) ||
                (t.length >= 2 && ((name && name.includes(t)) || (rel && rel.includes(t)))) ||
                (strippedT.length >= 2 &&
                  name &&
                  (name.includes(strippedT) ||
                    strippedT.split(' ').some((tok) => tok.length >= 3 && name.includes(tok)))) ||
                (isMom &&
                  (rel === 'mother' ||
                    /\b(mom|mommy|mummy|maa|mother)\b|मॉम|मम्मी|माँ/.test(name) ||
                    /\b(mom|mummy|maa|mother)\b/.test(rel))) ||
                (isDad &&
                  (rel === 'father' ||
                    /\b(dad|daddy|papa|father)\b|पापा|डैड/.test(name) ||
                    /\b(dad|papa|father)\b/.test(rel)))
              );
            }) || null
          );
        };

        if (intent === 'CALL_CONTACT') {
          const target = actionPayload.target || 'Mom';
          const matchedContact = resolveContact(target);
          const isPlaceholderContact = matchedContact && String(matchedContact.id || '').startsWith('c-');
          const phoneToCall =
            actionPayload.recipientPhone || (!isPlaceholderContact ? matchedContact?.phone : '') || '';
          const displayName = matchedContact?.name || matchedContact?.relation || target;
          const sig = `CALL:${displayName.toLowerCase()}:${phoneToCall}`;
          const nowMs = Date.now();
          if (lastDispatchedActionRef.current.sig === sig && nowMs - lastDispatchedActionRef.current.at < 6000) {
            return;
          }
          lastDispatchedActionRef.current = { sig, at: nowMs };
          jarvisSpeech.closeCommandWindow();
          const callRes = handleMakePhoneCall(phoneToCall, displayName);
          if (callRes === 'no_number') {
            const msgNoNum =
              activeLang === 'Hindi'
                ? `सर, ${displayName} का नंबर आपके फोन कॉन्टैक्ट्स में नहीं मिला—कृपया कॉन्टैक्ट्स अनुमति दें या नाम जांचें।`
                : `Sir, I could not find a phone number for ${displayName} in your contacts.`;
            setLatestEnglishAction(`No phone number found in contacts for ${displayName}.`);
            setLatestHindiVoice(msgNoNum);
            speakHindiVoice(msgNoNum);
          }
        } else if (intent === 'CALL_CONTROL') {
          jarvisSpeech.closeCommandWindow();
          const callAct = actionPayload.callAction === 'end' ? 'end' : 'answer';
          const callRes = callAct === 'end' ? endActivePhoneCall() : answerIncomingPhoneCall();
          setHudStatus(callAct === 'end' ? 'Call Ended' : 'Answering Call');
          if (callAct === 'answer' && actionPayload.callReason) {
            const spokenReason = String(actionPayload.callReason);
            window.setTimeout(() => {
              speakHindiVoice(spokenReason);
            }, 1350);
          } else if (callRes === 'needs_answer_permission') {
            setHudStatus('Grant Answer Phone Calls Permission');
          }
        } else if (intent === 'BUSY_CALL_MODE') {
          const enabled = Boolean(actionPayload.busyEnabled);
          const reason = String(actionPayload.callReason || '');
          setBusyCallAutoMode(enabled, reason);
          if (enabled) {
            setAutoWhatsAppBusyCall(true);
            if (reason.trim()) {
              setBusyCallWhatsAppMessage(reason.trim());
            }
          }
          setBgStatus(getAndroidBackgroundStatus());
          setHudStatus(enabled ? 'Busy Call WA Auto-Reply ARMED' : 'Busy Call WA Mode OFF');
        } else if (intent === 'WHATSAPP_SEND') {
          const target = String(actionPayload.target || '').trim();
          const matchedContact = target ? resolveContact(target) : null;
          const isPlaceholderContact = matchedContact && String(matchedContact.id || '').startsWith('c-');
          const phoneToMsg =
            actionPayload.recipientPhone || (!isPlaceholderContact ? matchedContact?.phone : '') || '';
          const displayName = matchedContact?.name || matchedContact?.relation || target;
          const messageBody = String(actionPayload.message || '').trim();

          if (!displayName || !messageBody) {
            pendingWhatsAppDraftRef.current = {
              target: displayName,
              recipientPhone: phoneToMsg,
              message: messageBody,
              expiresAt: Date.now() + 25000,
            };
            jarvisSpeech.openCommandWindow(14000);
            setHudStatus(!displayName ? 'WhatsApp: Waiting for recipient' : `WhatsApp (${displayName}): Waiting for message`);
          } else {
            pendingWhatsAppDraftRef.current = null;
            const sig = `WA:${displayName.toLowerCase()}:${phoneToMsg}:${messageBody.toLowerCase()}`;
            const nowMs = Date.now();
            if (lastDispatchedActionRef.current.sig === sig && nowMs - lastDispatchedActionRef.current.at < 6000) {
              return;
            }
            lastDispatchedActionRef.current = { sig, at: nowMs };
            jarvisSpeech.closeCommandWindow();

            const waRes = handleDispatchWhatsApp(phoneToMsg, messageBody, displayName);
            if (waRes === 'opened_needs_accessibility') {
              setHudStatus(`WhatsApp Ready: ${displayName} (Enable Auto-Send in Settings)`);
            } else if (waRes === 'sent_auto') {
              setHudStatus(`WhatsApp Sent to ${displayName}`);
            } else {
              setHudStatus(`WhatsApp Ready: ${displayName}`);
            }
          }
        } else if (intent === 'INSTAGRAM_SEND') {
          const igRecipient = String(actionPayload.target || '').trim();
          const igMessage = String(actionPayload.message || 'Hello!').trim();
          const sig = `IG:${igRecipient.toLowerCase()}:${igMessage.toLowerCase()}`;
          const nowMs = Date.now();
          if (lastDispatchedActionRef.current.sig === sig && nowMs - lastDispatchedActionRef.current.at < 6000) {
            return;
          }
          lastDispatchedActionRef.current = { sig, at: nowMs };
          jarvisSpeech.closeCommandWindow();
          const igRes = dispatchNativeInstagram(igRecipient, igMessage);
          setTerminalLogs((prev) => [
            {
              id: `t-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString(),
              command: `instagram --dm "${igRecipient}" "${igMessage}"`,
              output: `[INSTAGRAM DIRECT] Recipient: ${igRecipient} | Message: "${igMessage}" | Status: ${igRes}`,
              status: igRes === 'sent_auto' ? 'success' : 'info',
            },
            ...prev,
          ]);
        } else if (intent === 'PLAY_MUSIC') {
          const mediaAct = (actionPayload.mediaAction || 'play') as 'play' | 'pause' | 'next' | 'previous';
          const songQuery = String(actionPayload.searchQuery || '').trim();
          jarvisSpeech.closeCommandWindow();
          const musicRes = controlNativeMusicPlayback(mediaAct, songQuery);
          setTerminalLogs((prev) => [
            {
              id: `t-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString(),
              command: `music --${mediaAct} "${songQuery || 'active-player'}"`,
              output: `[MEDIA CONTROL] Action: ${mediaAct} ${songQuery ? `(${songQuery})` : ''} -> ${musicRes}`,
              status: 'success',
            },
            ...prev,
          ]);
        } else if (intent === 'SEARCH_WEB') {
          const searchAppId = String(actionPayload.appId || 'youtube').toLowerCase();
          const searchQuery = String(actionPayload.searchQuery || clean).trim();
          const shouldAutoPlay = Boolean(actionPayload.autoPlayVideo);
          jarvisSpeech.closeCommandWindow();
          searchInsidePhoneApp(searchAppId, searchQuery, shouldAutoPlay);
          setTerminalLogs((prev) => [
            {
              id: `t-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString(),
              command: `search --app ${searchAppId} "${searchQuery}"`,
              output: `[IN-APP SEARCH] Searching "${searchQuery}" inside ${actionPayload.target || searchAppId}.`,
              status: 'info',
            },
            ...prev,
          ]);
        } else if (intent === 'SYSTEM_VOLUME') {
          if (typeof actionPayload.volumeLevel === 'number') {
            const vol = Math.max(0, Math.min(100, actionPayload.volumeLevel));
            setDeviceHardwareVolume(vol);
            setSystemState((s) => ({ ...s, volume: vol, isMuted: vol === 0 }));
          } else if (commandText.toLowerCase().includes('mute')) {
            setDeviceHardwareVolume(0);
            setSystemState((s) => ({ ...s, isMuted: true }));
          } else if (commandText.toLowerCase().includes('unmute')) {
            setDeviceHardwareVolume(systemState.volume || 75);
            setSystemState((s) => ({ ...s, isMuted: false }));
          }
        } else if (intent === 'SYSTEM_BRIGHTNESS') {
          if (typeof actionPayload.brightnessLevel === 'number') {
            const br = Math.max(10, Math.min(100, actionPayload.brightnessLevel));
            setDeviceHardwareBrightness(br);
            setSystemState((s) => ({ ...s, brightness: br }));
          }
        } else if (intent === 'SET_LOCK_PIN') {
          const rawPin = String(actionPayload.pinCode || '').replace(/\D/g, '');
          if (rawPin.length >= 4) {
            saveDeviceLockPin(rawPin);
            setHudStatus('Device Lock PIN Saved On Phone');
          }
        } else if (intent === 'SET_USER_NAME') {
          const cleanName = String(actionPayload.userName || '').trim();
          if (cleanName) {
            saveStoredUserName(cleanName);
            setOwnerProfile(getStoredOwnerProfile());
            setHudStatus(`User Name Saved: ${cleanName}`);
          }
        } else if (intent === 'SAVE_PROFILE_DATA') {
          const field = actionPayload.profileField as
            | 'fullName'
            | 'familyName'
            | 'familyMembers'
            | 'preferences'
            | 'notes'
            | undefined;
          const val = String(actionPayload.profileValue || '').trim();
          if (field && val) {
            const updatedProfile = updateOwnerProfileField(field, val);
            setOwnerProfile(updatedProfile);
            setHudStatus(`Memory Vault Updated (${field})`);
          }
        } else if (intent === 'SHOW_OWNER_PHOTOS') {
          setOwnerProfile(getStoredOwnerProfile());
          setActiveTab('vault');
          setHudStatus('Memory Vault Opened');
        } else if (intent === 'CREATE_REMINDER') {
          jarvisSpeech.closeCommandWindow();
          const remText = String(actionPayload.reminderText || clean).trim();
          const remTriggerAtMs =
            typeof actionPayload.reminderTriggerAtMs === 'number' && actionPayload.reminderTriggerAtMs > Date.now()
              ? actionPayload.reminderTriggerAtMs
              : Date.now() + 15 * 60000;
          const remDaily = Boolean(actionPayload.reminderDaily);
          scheduleNativeReminder(remText, remTriggerAtMs, remDaily);
          const lbl =
            actionPayload.reminderTimeLabel ||
            new Date(remTriggerAtMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
          setHudStatus(`Reminder Scheduled: ${lbl}`);
        } else if (intent === 'SET_ALARM_TIMER') {
          jarvisSpeech.closeCommandWindow();
          if (typeof actionPayload.timerSeconds === 'number' && actionPayload.timerSeconds > 0) {
            setNativeTimer(actionPayload.timerSeconds, String(actionPayload.alarmLabel || 'Jarvis Timer'));
            setHudStatus(`Timer Set (${actionPayload.timerSeconds}s)`);
          } else {
            const hr = typeof actionPayload.alarmHour === 'number' ? actionPayload.alarmHour : 7;
            const min = typeof actionPayload.alarmMinute === 'number' ? actionPayload.alarmMinute : 0;
            setNativeAlarm(hr, min, String(actionPayload.alarmLabel || 'Jarvis Alarm'));
            setHudStatus(`Alarm Set (${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')})`);
          }
        } else if (intent === 'CAMERA_CAPTURE') {
          jarvisSpeech.closeCommandWindow();
          const wantFront = Boolean(actionPayload.useFrontCamera);
          if (isAndroidNativeApp()) {
            captureCameraPhotoNative(wantFront);
          } else {
            setActiveOverlayApp('camera');
            startCamera();
          }
          setHudStatus(wantFront ? 'Opening Front Camera (Selfie)' : 'Opening Camera');
        } else if (intent === 'SCREEN_ASSIST') {
          const sAct = actionPayload.screenAction || 'read';
          const q = String(actionPayload.searchQuery || '').trim();
          if (sAct === 'search' && q) {
            searchInsidePhoneApp('google', q);
            setHudStatus(`Searching Screen Context: ${q}`);
          } else {
            setHudStatus('Screen Analysis Complete');
          }
        } else if (intent === 'UI_CONTROL') {
          jarvisSpeech.closeCommandWindow();
          const uiRes = executeNativeUiControl(
            String(actionPayload.uiAction || 'click'),
            String(actionPayload.uiTarget || ''),
            String(actionPayload.uiText || '')
          );
          if (uiRes === 'needs_accessibility') {
            setHudStatus('Enable Accessibility Service for OS UI Control');
            requestAccessibilityAutoSendPermission();
          } else {
            setHudStatus(`UI Control: ${actionPayload.uiTarget || actionPayload.uiAction || 'Executed'}`);
          }
        } else if (intent === 'WEB_LINK_DOWNLOAD') {
          jarvisSpeech.closeCommandWindow();
          const dlQuery = String(actionPayload.searchQuery || actionPayload.target || clean).trim();
          openWebDownloadAutomation(
            dlQuery,
            actionPayload.downloadUrl,
            actionPayload.autoTapDownload !== false
          );
          setHudStatus(`Opening Download Link: ${dlQuery}`);
        } else if (intent === 'OPEN_OVERLAY_PERMISSION') {
          requestOverlayDisplayPermission();
          setHudStatus('Opening Display Over Other Apps Settings...');
        } else if (intent === 'OPEN_ACCESSIBILITY_PERMISSION') {
          requestAccessibilityAutoSendPermission();
          setHudStatus('Opening Accessibility Settings for Auto-Send...');
        } else if (intent === 'UNLOCK_PHONE') {
          jarvisSpeech.closeCommandWindow();
          const unlockRes = unlockDeviceScreen();
          if (unlockRes === 'no_pin_set') {
            const msgNoPin =
              activeLang === 'Hindi'
                ? 'सर, कृपया पहले Settings में जाकर अपना फोन लॉक पिन सेव करें।'
                : 'Sir, please save your phone lock PIN in Voice Settings first so I can unlock your screen.';
            setLatestEnglishAction('Lock PIN not set yet. Open Voice & Automation Settings to save PIN.');
            setLatestHindiVoice(msgNoPin);
            speakHindiVoice(msgNoPin);
          } else if (unlockRes === 'needs_owner_voice_auth') {
            setHudStatus('Verifying Owner Voice...');
            setLatestEnglishAction('Listening for enrolled Owner Voice to authorize phone unlock...');
          } else {
            setHudStatus('Phone Unlock Triggered');
          }
        } else if (intent === 'LOCK_PHONE') {
          jarvisSpeech.closeCommandWindow();
          const lockRes = lockDeviceScreen();
          if (lockRes === 'needs_accessibility') {
            const msgA11y =
              activeLang === 'Hindi'
                ? 'सर, आवाज से फोन लॉक करने के लिए कृपया JARVIS Accessibility चालू करें।'
                : 'Sir, please enable JARVIS Accessibility Service so I can lock your screen by voice.';
            setHudStatus('Enable Accessibility to Lock Screen');
            setLatestEnglishAction('Accessibility Service required for voice screen lock.');
            setLatestHindiVoice(msgA11y);
            speakHindiVoice(msgA11y);
            requestAccessibilityAutoSendPermission();
          } else if (lockRes === 'needs_owner_voice_auth') {
            setHudStatus('Verifying Owner Voice to Lock...');
            setLatestEnglishAction('Speak clearly to verify Owner Voice before locking screen...');
          } else if (lockRes === 'web_simulated') {
            handleLockScreen();
            setHudStatus('Screen Locked');
          } else {
            setHudStatus('Phone Screen Locked');
          }
        } else if (intent === 'STANDBY_BACKGROUND') {
          setHudStatus('Cool Standby Mode Active // Listening in Background');
          if (standbyDelayTimerRef.current !== null) {
            window.clearTimeout(standbyDelayTimerRef.current);
          }
          standbyDelayTimerRef.current = window.setTimeout(() => {
            standbyDelayTimerRef.current = null;
            if (commandGenRef.current === myGen) {
              moveToBackgroundStandby();
            }
          }, 1100);
        } else if (intent === 'LAUNCH_APP') {
          const appIdHint = String(actionPayload.appId || '').trim();
          const appTarget = String(actionPayload.target || '').trim();
          const query = appIdHint || appTarget;
          if (query.toLowerCase() === 'jarvis') {
            setActiveTab('hud');
          } else {
            jarvisSpeech.closeCommandWindow();
            const normHint = query.toLowerCase().replace(/[^a-z0-9]/g, '');
            const matchApp = apps.find((a) => {
              const aId = String(a?.id || '').toLowerCase();
              const aName = String(a?.name || '').toLowerCase();
              const aNorm = aName.replace(/[^a-z0-9]/g, '');
              return (
                aId === query.toLowerCase() ||
                aName === appTarget.toLowerCase() ||
                (normHint && aNorm === normHint) ||
                (normHint.length >= 3 && aNorm.includes(normHint))
              );
            });
            handleLaunchApp(matchApp ? matchApp.id : query, appTarget || matchApp?.name || query);
          }
        } else if (intent === 'SYSTEM_TERMINAL') {
          setActiveTab('terminal');
          setTerminalLogs((prev) => [
            {
              id: `t-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString(),
              command: actionPayload.terminalCommand || commandText,
              output: `[AUTOMATED BASH] Process PID #${Math.floor(Math.random() * 8000 + 1000)} executed.\nStatus: 0 (OK)\nTelemetry: ${finalEnglishSummary}`,
              status: 'success' as const,
            },
            ...prev,
          ].slice(0, 50));
        }
      } catch (err) {
        console.warn('Recovered command execution cleanly:', err);
        try {
          const fallback = parseCommandLocallyClient(
            clean,
            voiceSettings.wakeWord,
            contacts,
            voiceSettings.personalityMode || 'balanced',
            voiceSettings.language || 'English',
            voiceSettings.languageCode || 'en-US',
            getLiveDeviceContext()
          );
          const fallbackSummary =
            String(fallback?.englishActionSummary || '') || `Yes sir, processed "${clean}".`;
          const fallbackSpeech =
            String(fallback?.hindiVoiceReply || '') || fallbackSummary;
          setHudStatus('Standby // Ready');
          setLatestEnglishAction(fallbackSummary);
          setLatestHindiVoice(fallbackSpeech);
          speakHindiVoice(fallbackSpeech);
        } catch {
          const simpleReply = `Yes sir, I heard "${clean}".`;
          setHudStatus('Standby // Ready');
          setLatestEnglishAction(simpleReply);
          setLatestHindiVoice(simpleReply);
          speakHindiVoice(simpleReply);
        }
      } finally {
        window.clearTimeout(failsafeUnlock);
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [
      contacts,
      systemState,
      voiceSettings,
      apps,
      speakHindiVoice,
      cancelAllActiveExecution,
      handleDispatchWhatsApp,
      handleMakePhoneCall,
      handleLaunchApp,
      handleSetRingerMode,
      handleControlDeviceSetting,
    ]
  );

  // Stable references for continuous speech callbacks to prevent auto on/off toggling
  const processJarvisCommandRef = useRef(processJarvisCommand);
  processJarvisCommandRef.current = processJarvisCommand;

  const cancelAllRef = useRef(cancelAllActiveExecution);
  cancelAllRef.current = cancelAllActiveExecution;

  const speakHindiVoiceRef = useRef(speakHindiVoice);
  speakHindiVoiceRef.current = speakHindiVoice;

  const handleManualSpeak = useCallback((reply: string, overrideLangCode?: string) => {
    speakHindiVoiceRef.current(reply, overrideLangCode, undefined, {
      forceSpeak: true,
      disableBargeIn: true,
    });
  }, []);

  const handleManualStopSpeaking = useCallback(() => {
    cancelAllRef.current(false);
  }, []);

  // Sync wake word updates without restarting active speech recognition
  useEffect(() => {
    jarvisSpeech.setWakeWord(voiceSettings.wakeWord);
    const primaryWakeDisplay = getPrimaryWakeDisplay(voiceSettings.wakeWord);
    setHudStatus((prev) =>
      prev.startsWith('Always-On Standby')
        ? `Always-On Standby // Say "${primaryWakeDisplay}"`
        : prev
    );
  }, [voiceSettings.wakeWord]);

  // Setup Always-On Mic Standby + Fast Wake-Word Reaction (mount once so mic never toggles on language/wake updates)
  useEffect(() => {
    const initialWake = voiceSettingsRef.current.wakeWord;
    jarvisSpeech.setWakeWord(initialWake);
    const initialWakeDisplay = getPrimaryWakeDisplay(initialWake);

    jarvisSpeech.setCallbacks({
      onWakeWordTriggered: () => {
        setWakeWordDetected(true);
        jarvisAudio.playWakeWordDetected();
        setHudStatus('Active // Listening now...');
      },
      onCommandHeard: (command: string, wakeMatched: boolean) => {
        const currentSettings = voiceSettingsRef.current;
        const cleanCommand = stripWakeWordPrefixes(command, currentSettings.wakeWord);

        // If the user ONLY said "Hey Jarvis" / "Hello Jarvis" without a task: crisp "Yes, sir!" / "जी सर!" + fast-command window
        if (!cleanCommand) {
          const now = Date.now();
          if (now - lastWakeAckAtRef.current < 1000) return;
          lastWakeAckAtRef.current = now;
          const isHindi = (currentSettings.language || 'English') === 'Hindi' || /हे|हेलो|नमस्ते|जार्विस/.test(command);
          const helloWake = isHelloJarvisWake(command, currentSettings.wakeWord);
          const ackSpeech = isHindi ? 'जी सर!' : 'Yes, sir!';
          setWakeWordDetected(true);
          jarvisAudio.playWakeWordDetected();
          setLatestUserQuery(command.trim());
          setHudStatus(`${ackSpeech} (Listening...)`);
          setLatestHindiVoice(ackSpeech);
          setLatestEnglishAction(`Jarvis active: "${ackSpeech}"`);

          speakHindiVoiceRef.current(
            ackSpeech,
            isHindi ? 'hi-IN' : 'en-US',
            helloWake ? Math.max(currentSettings.speechRate || 1, 1.05) : Math.max(currentSettings.speechRate || 1, 1.2)
          );
          return;
        }

        // Immediate stop-speaking & task interrupt
        if (isStopSpeakingCommandClient(cleanCommand, currentSettings.wakeWord)) {
          cancelAllRef.current();
          return;
        }

        // User spoke their question or command!
        processJarvisCommandRef.current(cleanCommand, wakeMatched);
      },
      onCommandWindowClosed: () => {
        setWakeWordDetected(false);
        const wakeDisplay = getPrimaryWakeDisplay(voiceSettingsRef.current.wakeWord);
        // Never turn off standby mic — stay permanently ready for custom wake name
        setHudStatus(`Always-On Standby // Say "${wakeDisplay}"`);
        jarvisSpeech.ensureStandbyActive();
      },
      onListeningStateChanged: (listening: boolean) => {
        setIsListening(listening);
      },
      onBargeStop: () => {
        cancelAllRef.current(true);
      },
    });

    jarvisSpeech.startListening(true);
    setHudStatus(`Always-On Standby // Say "${initialWakeDisplay}"`);

    const kickMicOnGesture = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-no-mic-kick="true"]')) {
        return;
      }
      window.setTimeout(() => {
        if (!jarvisSpeech.isCurrentlySpeaking()) {
          jarvisSpeech.ensureStandbyActive();
        }
      }, 140);
    };
    const onVoiceLockResult = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;
      const action = String(detail.action || '');
      const status = String(detail.status || '');
      if (detail.ok) {
        jarvisAudio.playTaskSuccess();
        setHudStatus(action === 'lock' ? 'Owner Verified // Phone Locked' : 'Owner Verified // Phone Unlocked');
        setLatestEnglishAction(
          action === 'lock'
            ? 'Owner voice verified. Device screen locked.'
            : 'Owner voice verified. Device screen unlocked.'
        );
      } else if (status.startsWith('owner_mismatch')) {
        jarvisAudio.playEmergencyWarning();
        setHudStatus('Owner Voice Did Not Match');
        setLatestEnglishAction('Owner voice did not match. Lock/unlock rejected.');
        setLatestHindiVoice('Owner voice did not match.');
      }
    };
    const handleWidgetLaunchMode = (modeRaw: string) => {
      const m = String(modeRaw || '').trim().toLowerCase();
      if (!m) return;
      if (m === 'search') {
        jarvisAudio.playTerminalTick();
        setIsCameraLensOpen(false);
        setLiveAssistMode(null);
        setIsSearchPageOpen(true);
      } else if (m === 'lens' || m === 'camera') {
        jarvisAudio.playTerminalTick();
        setIsSearchPageOpen(false);
        setLiveAssistMode(null);
        setIsCameraLensOpen(true);
      } else if (m === 'assist') {
        jarvisAudio.playTerminalTick();
        setIsSearchPageOpen(false);
        setIsCameraLensOpen(false);
        setLiveAssistMode('assist');
      } else if (m === 'live_screen_ask') {
        jarvisAudio.playTerminalTick();
        setIsSearchPageOpen(false);
        setIsCameraLensOpen(false);
        setLiveAssistMode('live_screen');
      } else if (m === 'circle_screen') {
        jarvisAudio.playTerminalTick();
        setIsSearchPageOpen(false);
        setIsCameraLensOpen(false);
        setLiveAssistMode('circle_screen');
      } else if (m === 'stop_live_screen') {
        stopNativeLiveScreenShare();
        setLiveAssistMode(null);
        cancelAllActiveExecution(false);
      } else if (m === 'voice') {
        setIsSearchPageOpen(false);
        setLiveAssistMode(null);
        lastManualMicOpenAtRef.current = Date.now();
        jarvisSpeech.startListening(true);
        jarvisSpeech.openCommandWindow(15000, true);
        setWakeWordDetected(true);
        setHudStatus('Widget Voice Active // Listening...');
      }
    };
    const initialLaunchMode = consumeNativeLaunchActionMode();
    if (initialLaunchMode) {
      handleWidgetLaunchMode(initialLaunchMode);
    }
    const onNativeLaunchAction = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.mode) {
        handleWidgetLaunchMode(String(detail.mode));
      }
    };

    window.addEventListener('pointerdown', kickMicOnGesture, { passive: true });
    window.addEventListener('keydown', kickMicOnGesture, { passive: true });
    window.addEventListener('jarvis-voice-lock-result', onVoiceLockResult);
    window.addEventListener('jarvis-launch-action', onNativeLaunchAction);

    return () => {
      window.removeEventListener('pointerdown', kickMicOnGesture);
      window.removeEventListener('keydown', kickMicOnGesture);
      window.removeEventListener('jarvis-voice-lock-result', onVoiceLockResult);
      window.removeEventListener('jarvis-launch-action', onNativeLaunchAction);
      if (!isAndroidNativeApp()) {
        jarvisSpeech.stopListening();
      }
    };
  }, []);

  // Web/non-native proactive screen-time coach & scheduled reminders ticker
  useEffect(() => {
    const speakCoachPrompt = () => {
      const latestBg = getAndroidBackgroundStatus();
      let customList: string[] = [];
      try {
        const parsed = JSON.parse(latestBg.customSuggestionsJson || '[]');
        if (Array.isArray(parsed)) customList = parsed.map(String).filter(Boolean);
      } catch {}
      const pool = [latestBg.screenBreakMessage, ...customList].filter(Boolean);
      const chosen = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : 'Sir, please take a short break and drink some water.';
      jarvisAudio.playWakeWordDetected();
      setHudStatus('Proactive Coach Alert');
      setLatestEnglishAction(chosen);
      setLatestHindiVoice(chosen);
      speakHindiVoiceRef.current(chosen);
    };

    const handleCoachConfigRefresh = () => {
      setBgStatus(getAndroidBackgroundStatus());
    };
    const handleWebCoachTest = () => {
      speakCoachPrompt();
    };
    window.addEventListener('jarvis-coach-config-updated', handleCoachConfigRefresh);
    window.addEventListener('jarvis-proactive-coach-test', handleWebCoachTest);

    let lastWebCoachFiredMs = 0;
    const intervalId = window.setInterval(() => {
      if (isAndroidNativeApp()) return;
      const now = Date.now();
      const reminders = getNativeScheduledReminders();
      for (const rem of reminders) {
        if (rem.triggerAtMs <= now) {
          const line = `Sir, yaad dila raha hoon: ${rem.text}`;
          jarvisAudio.playTaskSuccess();
          setHudStatus(`Reminder: ${rem.text}`);
          setLatestEnglishAction(`Reminder triggered: ${rem.text}`);
          setLatestHindiVoice(line);
          speakHindiVoiceRef.current(line);
          deleteNativeReminder(rem.id);
          if (rem.daily) {
            scheduleNativeReminder(rem.text, rem.triggerAtMs + 24 * 60 * 60 * 1000, true);
          }
          break;
        }
      }

      const latestBg = getAndroidBackgroundStatus();
      if (latestBg.proactiveCoachEnabled) {
        const elapsedMin = Math.floor((now - sessionStartMsRef.current) / 60000);
        const intervalMin = Math.max(1, latestBg.screenBreakMinutes || 25);
        if (elapsedMin >= intervalMin && now - lastWebCoachFiredMs >= intervalMin * 60000) {
          lastWebCoachFiredMs = now;
          speakCoachPrompt();
        }
      }
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('jarvis-coach-config-updated', handleCoachConfigRefresh);
      window.removeEventListener('jarvis-proactive-coach-test', handleWebCoachTest);
    };
  }, []);

  // Keep Active Listening / Standby ON when tapped (never self-pause on tap; use STOP to stop)
  const toggleListening = () => {
    const now = Date.now();
    lastManualMicOpenAtRef.current = now;

    if (!isListening) {
      const ok = jarvisSpeech.startListening(true);
      if (ok) {
        setIsListening(true);
        jarvisSpeech.openCommandWindow(20000, true);
        setWakeWordDetected(true);
        setHudStatus('Active // Listening now...');
      } else {
        setHudStatus('Standby // Grant microphone permission to start');
      }
      return;
    }

    jarvisSpeech.ensureStandbyActive();
    jarvisSpeech.openCommandWindow(20000, true);
    setWakeWordDetected(true);
    setHudStatus('Active // Listening now...');
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setActiveOverlayApp(null);
  };

  // Lock Screen Handling
  const handleLockScreen = () => {
    setSystemState((s) => ({ ...s, isScreenLocked: true }));
    jarvisAudio.playHardwareTick();
  };

  const handleUnlockScreen = () => {
    const isHindi = (voiceSettings.language || 'English') === 'Hindi';
    setSystemState((s) => ({ ...s, isScreenLocked: false }));
    jarvisAudio.playTaskSuccess();
    speakHindiVoice(isHindi ? 'सिस्टम अनलॉक कर दिया गया है सर। आपका स्वागत है।' : 'System unlocked, sir. Welcome back.');
  };

  // Memory Boost
  const handleBoostMemory = () => {
    const isHindi = (voiceSettings.language || 'English') === 'Hindi';
    setSystemState((s) => ({
      ...s,
      memoryUsage: 22,
      cpuUsage: 16,
    }));
    jarvisAudio.playTaskSuccess();
    setTerminalLogs((prev) => [
      {
        id: `t-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        command: 'systemctl purge-ram-cache',
        output: '[PURGE] 2.4 GB unreferenced buffers flushed.\nCPU cycle utilization normalized to 16%.',
        status: 'success',
      },
      ...prev,
    ]);
    speakHindiVoice(
      isHindi
        ? 'रैम कैशे साफ़ कर दिया गया है सर। सिस्टम परफॉर्मेंस ऑप्टिमाइज़ हो चुकी है।'
        : 'RAM cache cleared, sir. System performance is now optimized.'
    );
  };

  // Power-Saving Mode Activation
  const handleActivatePowerSaving = useCallback(() => {
    const isHindi = (voiceSettings.language || 'English') === 'Hindi';
    const voiceLine = isHindi
      ? 'जी सर, पावर-सेविंग मोड सक्रिय कर दिया गया है। ऊर्जा खपत अब न्यूनतम स्तर पर है।'
      : 'Yes sir, power-saving mode is now active. Energy usage is minimized.';
    setSystemState((s) => ({
      ...s,
      isPowerSavingMode: true,
      brightness: 20,
      cpuUsage: 12,
    }));
    setIsLowBatteryDismissed(true);
    jarvisAudio.playTaskSuccess();
    setHudStatus('Power-Saving Mode Engaged');
    setLatestEnglishAction('Power-saving mode active: Luminance throttled to 20%, background CPU load capped.');
    setLatestHindiVoice(voiceLine);
    speakHindiVoice(voiceLine);
    setTerminalLogs((prev) => [
      {
        id: `t-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        command: 'powercfg /set-eco-mode',
        output: '[POWER SAVE] Stark Eco-Power Protocol engaged.\nDisplay luminance throttled to 20%.\nBackground telemetry cycles restricted to save energy.',
        status: 'warn',
      },
      ...prev,
    ]);
  }, [speakHindiVoice, voiceSettings.language]);

  // Toggle Power-Saving Mode
  const handleTogglePowerSaving = useCallback(() => {
    const isHindi = (voiceSettings.language || 'English') === 'Hindi';
    if (systemState.isPowerSavingMode) {
      const voiceLine = isHindi
        ? 'पावर-सेविंग मोड बंद कर दिया गया है सर, सामान्य ऊर्जा स्तर बहाल है।'
        : 'Power-saving mode disabled, sir. Normal power profile restored.';
      setSystemState((s) => ({
        ...s,
        isPowerSavingMode: false,
        brightness: 85,
        cpuUsage: 24,
      }));
      jarvisAudio.playHardwareTick();
      setHudStatus('Standard Power Profile Restored');
      setLatestEnglishAction('Standard power profile restored. Luminance set to 85%.');
      setLatestHindiVoice(voiceLine);
      speakHindiVoice(voiceLine);
    } else {
      handleActivatePowerSaving();
    }
  }, [systemState.isPowerSavingMode, handleActivatePowerSaving, speakHindiVoice, voiceSettings.language]);

  // Simulate Battery Recharge
  const handleSimulateRecharge = useCallback(() => {
    const isHindi = (voiceSettings.language || 'English') === 'Hindi';
    const voiceLine = isHindi
      ? 'आर्क रिएक्टर पुनः चार्ज हो चुका है सर, बैटरी स्तर 95% है।'
      : 'Arc reactor recharged, sir. Battery level is at 95%.';
    setSystemState((s) => ({
      ...s,
      batteryLevel: 95,
      isCharging: true,
      isPowerSavingMode: false,
      brightness: 85,
    }));
    setIsLowBatteryDismissed(false);
    jarvisAudio.playTaskSuccess();
    setHudStatus('Arc Reactor Recharged');
    setLatestEnglishAction('Power core recharged to 95%. Normal operations resumed.');
    setLatestHindiVoice(voiceLine);
    speakHindiVoice(voiceLine);
    setTerminalLogs((prev) => [
      {
        id: `t-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        command: 'powercfg /connect-ac-charger',
        output: '[ARC RECHARGE] Voltage normalized. Core capacitor restored to 95%.',
        status: 'success',
      },
      ...prev,
    ]);
  }, [speakHindiVoice, voiceSettings.language]);

  // Battery Level Setter (e.g. for testing low battery)
  const handleSetBatteryLevel = useCallback(
    (lvl: number) => {
      const isHindi = (voiceSettings.language || 'English') === 'Hindi';
      setSystemState((s) => ({ ...s, batteryLevel: lvl }));
      if (lvl < 15) {
        setIsLowBatteryDismissed(false);
        jarvisAudio.playEmergencyWarning();
        speakHindiVoice(
          isHindi
            ? 'चेतावनी सर: सिस्टम बैटरी 15% से कम हो चुकी है। क्या मैं पावर-सेविंग मोड सक्रिय कर दूँ?'
            : 'Warning sir: system battery is below 15%. Shall I activate power-saving mode?'
        );
        setHudStatus(`CRITICAL POWER WARNING: ${lvl}%`);
      }
    },
    [speakHindiVoice, voiceSettings.language]
  );

  // Monitor battery drops below 15% to trigger alert overlay
  useEffect(() => {
    const isHindi = (voiceSettings.language || 'English') === 'Hindi';
    if (systemState.batteryLevel < 15) {
      if (prevBatteryRef.current >= 15) {
        setIsLowBatteryDismissed(false);
        jarvisAudio.playEmergencyWarning();
        speakHindiVoice(
          isHindi
            ? 'चेतावनी सर: सिस्टम बैटरी 15% से कम हो चुकी है। क्या मैं पावर-सेविंग मोड सक्रिय कर दूँ?'
            : 'Warning sir: system battery is below 15%. Shall I activate power-saving mode?'
        );
        setHudStatus(`CRITICAL POWER WARNING: ${systemState.batteryLevel}%`);
      }
    } else {
      setIsLowBatteryDismissed(false);
    }
    prevBatteryRef.current = systemState.batteryLevel;
  }, [systemState.batteryLevel, speakHindiVoice, voiceSettings.language]);

  return (
    <div className="h-[100dvh] w-full max-w-full overflow-hidden bg-[#05070B] text-slate-100 bg-hud-obsidian relative flex select-none sm:select-auto">
      {/* Main Interactive Column */}
      <div className="flex-1 min-w-0 h-full flex flex-col relative">
        {/* Clean Minimal Top Bar (Matches Reference Design) */}
        <header className="shrink-0 w-full z-30 px-4 sm:px-6 pt-3 pb-2 flex items-center justify-between gap-3">
          {/* Left Circular History Button */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setActiveTab((prev) => (prev === 'history' ? 'hud' : 'history'));
            }}
            className={`w-11 h-11 rounded-full glass-silver-circle flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              activeTab === 'history'
                ? 'border-white/70 text-white shadow-[0_0_20px_rgba(255,255,255,0.28)]'
                : 'text-slate-200 hover:text-white'
            }`}
            title="Command History"
            aria-label="Command History"
          >
            {activeTab !== 'hud' ? <ArrowLeft className="w-5 h-5" /> : <History className="w-5 h-5" />}
          </button>

          {/* Center Branding: Waveform + Jarvis AI */}
          <button
            type="button"
            onClick={() => setActiveTab('hud')}
            className="flex flex-col items-center text-center min-w-0 cursor-pointer focus:outline-none"
          >
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-[2.5px] h-5" aria-hidden="true">
                {[0.45, 0.8, 1, 0.65, 0.4].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${Math.round(h * 18)}px`, animationDelay: `${i * 0.14}s` }}
                    className={`w-[2.5px] rounded-full bg-slate-100 ${
                      isListening || isSpeaking ? 'animate-eq-bar' : 'opacity-80'
                    }`}
                  />
                ))}
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white leading-none">
                Jarvis AI
              </h1>
            </div>
            <span className="mt-1 text-[9px] sm:text-[10px] font-medium tracking-[0.26em] text-slate-400 uppercase">
              PERSONAL AI ASSISTANT
            </span>
          </button>

          {/* Right Circular Hamburger Menu Button */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsDrawerOpen((o) => !o);
            }}
            className={`w-11 h-11 rounded-full glass-silver-circle flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              isDrawerOpen
                ? 'border-white/70 text-white shadow-[0_0_20px_rgba(255,255,255,0.28)]'
                : 'text-slate-200 hover:text-white'
            }`}
            title="Open Features Menu"
            aria-label="Open Features Menu"
          >
            {isDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {/* Main Viewport Area */}
        <main className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-y-contain px-4 sm:px-6 pb-3 flex flex-col">
          {activeTab === 'hud' && (() => {
            const hourNow = new Date().getHours();
            const batNow = systemState.batteryLevel;
            let activeTip: ProactiveHudTip | null = null;
            if (batNow <= 20 && !systemState.isCharging && !dismissedTipIds.includes('low-bat')) {
              activeTip = {
                id: 'low-bat',
                title: 'LOW POWER',
                detail: `Battery at ${batNow}%. Enable Eco Power Mode?`,
                actionLabel: 'ECO MODE',
                onAction: handleActivatePowerSaving,
              };
            } else if (recentNotifications.length > 0 && !dismissedTipIds.includes('unread-notifs')) {
              const first = recentNotifications[0];
              activeTip = {
                id: 'unread-notifs',
                title: `ALERTS (${recentNotifications.length})`,
                detail: `${first.app} — ${first.sender}`,
                actionLabel: 'READ',
                onAction: () => processJarvisCommand('Read my notifications', false),
              };
            } else if (hourNow >= 6 && hourNow < 11 && !dismissedTipIds.includes('morning-brief')) {
              activeTip = {
                id: 'morning-brief',
                title: 'MORNING BRIEF',
                detail: 'Systems nominal. Ready for briefing.',
                actionLabel: 'BRIEF',
                onAction: () => processJarvisCommand('Brief me', false),
              };
            } else if (sessionMinutes >= 60 && !dismissedTipIds.includes('screen-break')) {
              activeTip = {
                id: 'screen-break',
                title: 'WELLNESS',
                detail: `Active ${sessionMinutes}m — take a quick break.`,
                actionLabel: 'OK',
                onAction: () => setDismissedTipIds((prev) => [...prev, 'screen-break']),
              };
            }

            return (
              <div className="flex-1 flex flex-col justify-center py-1">
                <ArcReactorHUD
                  isListening={isListening}
                  isSpeaking={isSpeaking}
                  isProcessing={isProcessing}
                  wakeWord={voiceSettings.wakeWord}
                  wakeWordDetected={wakeWordDetected}
                  onToggleMic={toggleListening}
                  statusText={hudStatus}
                  hindiSpeechText={latestHindiVoice}
                  englishActionText={latestEnglishAction}
                  latestUserQuery={latestUserQuery}
                  latestLog={commandLogs[0] || null}
                  activeLanguage={voiceSettings.language || 'English'}
                  onStopSpeaking={handleManualStopSpeaking}
                  onReplaySpeech={handleManualSpeak}
                  onRunQuickCommand={(cmd) => {
                    if (/open camera lens/i.test(cmd)) {
                      setIsCameraLensOpen(true);
                    } else {
                      processJarvisCommand(cmd, false);
                    }
                  }}
                  onSearchInApp={(appId, q, autoPlay) => {
                    jarvisSpeech.closeCommandWindow();
                    searchInsidePhoneApp(appId, q, Boolean(autoPlay));
                  }}
                  onOpenExternalUrl={(url) => openExternalLink(url)}
                  proactiveTip={activeTip}
                  onDismissProactiveTip={() => {
                    if (activeTip) {
                      setDismissedTipIds((prev) => [...prev, activeTip!.id]);
                    }
                  }}
                />
              </div>
            );
          })()}

          {activeTab !== 'hud' && (
            <div className="max-w-5xl w-full mx-auto py-3 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveTab('hud')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl glass-silver-card text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Jarvis AI HUD</span>
                </button>
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  {activeTab === 'boss'
                    ? 'Boss Vault & Security'
                    : activeTab === 'vault'
                    ? 'Memory Vault'
                    : activeTab === 'pc'
                    ? 'Device Control Centre'
                    : activeTab === 'apps'
                    ? 'Application Launcher'
                    : activeTab === 'whatsapp'
                    ? 'WhatsApp Automation'
                    : activeTab === 'terminal'
                    ? 'Automation & Terminal'
                    : 'Command History'}
                </span>
              </div>

              {activeTab === 'boss' && (
                <BossControlPanel
                  bgStatus={bgStatus}
                  onRefreshBgStatus={() => setBgStatus(getAndroidBackgroundStatus())}
                  onLockScreenUi={handleLockScreen}
                />
              )}

              {activeTab === 'vault' && (
                <MemoryVaultPanel
                  ownerProfile={ownerProfile}
                  onUpdateOwnerProfile={(updated) => setOwnerProfile(updated)}
                />
              )}

              {(activeTab === 'pc' || activeTab === 'apps') && (
                <PCControlsPanel
                  section={activeTab === 'apps' ? 'apps' : 'device'}
                  systemState={systemState}
                  apps={apps}
                  onUpdateVolume={(vol, isMuted) => {
                    setDeviceHardwareVolume(isMuted ? 0 : vol);
                    setSystemState((s) => ({ ...s, volume: vol, isMuted: Boolean(isMuted) }));
                  }}
                  onUpdateBrightness={(br) => {
                    setDeviceHardwareBrightness(br);
                    setSystemState((s) => ({ ...s, brightness: br }));
                  }}
                  onLaunchApp={handleLaunchApp}
                  onLockScreen={handleLockScreen}
                  onBoostMemory={handleBoostMemory}
                  onSetBatteryLevel={handleSetBatteryLevel}
                  onTogglePowerSaving={handleTogglePowerSaving}
                  onSetRingerMode={(mode) => handleSetRingerMode(mode, true)}
                  onControlDeviceSetting={(settingType, action, label) =>
                    handleControlDeviceSetting(settingType, action, label, true)
                  }
                  onRunQuickProtocol={(kind) => {
                    if (kind === 'briefing') {
                      setActiveTab('hud');
                      processJarvisCommand('Chalo Jarvis kaam shuru karte hain, full status briefing do', false);
                    } else if (kind === 'scan') {
                      setActiveTab('hud');
                      processJarvisCommand('Phone scan aur health check report do', false);
                    } else if (kind === 'stealth') {
                      handleManualStopSpeaking();
                      handleSetRingerMode('silent', true);
                    }
                  }}
                />
              )}

              {activeTab === 'whatsapp' && (
                <WhatsAppAutomationModal
                  contacts={contacts}
                  onAddContact={(c) =>
                    setContacts((prev) => {
                      const next = [c, ...prev];
                      try {
                        localStorage.setItem('jarvis_contacts', JSON.stringify(next));
                      } catch {}
                      return next;
                    })
                  }
                  onDispatchMessage={handleDispatchWhatsApp}
                  onCallContact={handleMakePhoneCall}
                />
              )}

              {activeTab === 'terminal' && (
                <TerminalConsole
                  logs={terminalLogs}
                  onExecuteCommand={(cmd) => {
                    const lower = cmd.toLowerCase();
                    let output = '';
                    let status: 'success' | 'warn' | 'error' | 'info' = 'info';

                    if (lower === 'help') {
                      output =
                        'Available Commands:\n- status : Hardware and subsystem diagnostics\n- ping : Check network latency\n- volume <0-100> : Adjust master volume\n- mute / unmute : Toggle master sound\n- bright <10-100> : Adjust screen luminance\n- whatsapp <name> <msg> : Direct message dispatch\n- clear : Clear terminal logs';
                    } else if (lower.startsWith('volume')) {
                      const num = parseInt(lower.replace('volume', '').trim(), 10) || 50;
                      setSystemState((s) => ({ ...s, volume: num, isMuted: false }));
                      output = `Master audio set to ${num}%.`;
                      status = 'success';
                    } else if (lower === 'mute') {
                      setSystemState((s) => ({ ...s, isMuted: true }));
                      output = 'Master audio muted.';
                      status = 'warn';
                    } else if (lower === 'unmute') {
                      setSystemState((s) => ({ ...s, isMuted: false }));
                      output = 'Master audio unmuted.';
                      status = 'success';
                    } else if (lower === 'status' || lower === 'diagnostics') {
                      output = `SYSTEM DIAGNOSTICS:\n- CPU: ${systemState.cpuUsage}% across 8 logical cores\n- RAM: ${systemState.memoryUsage}% (11.4 GB alloc)\n- Latency: ${systemState.networkPing} ms\n- Battery: ${systemState.batteryLevel}%\n- Active Wake Word: "${voiceSettings.wakeWord}"`;
                      status = 'success';
                    } else if (lower === 'ping') {
                      output = 'PONG: Jarvis Cloud Relay - 18ms latency.';
                      status = 'success';
                    } else if (lower === 'clear') {
                      setTerminalLogs([]);
                      return;
                    } else {
                      processJarvisCommand(cmd, false);
                      output = `Dispatched to Jarvis Neural Engine: "${cmd}"`;
                    }

                    setTerminalLogs((prev) => [
                      {
                        id: `t-${Date.now()}`,
                        timestamp: new Date().toLocaleTimeString(),
                        command: cmd,
                        output,
                        status,
                      },
                      ...prev,
                    ]);
                  }}
                  onClearLogs={() => setTerminalLogs([])}
                />
              )}

              {activeTab === 'history' && (
                <CommandFeed
                  logs={commandLogs}
                  onPlayHindiSpeech={handleManualSpeak}
                  onSelectQuickAction={(cmd) => {
                    setActiveTab('hud');
                    processJarvisCommand(cmd, false);
                  }}
                  onClearLogs={() => setCommandLogs([])}
                  activeLanguage={voiceSettings.language || 'English'}
                />
              )}
            </div>
          )}
        </main>

        {/* Bottom Thumb Dock (Matches Reference 3-Circle Control Row + Toggleable Input) */}
        <footer className="shrink-0 z-20 px-4 sm:px-6 pb-4 pt-1 flex flex-col items-center gap-3">
          {isKeyboardOpen && (
            <div className="w-full max-w-md glass-silver-card rounded-2xl p-2.5 space-y-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!typedCommand.trim()) return;
                  processJarvisCommand(typedCommand.trim(), false);
                  setTypedCommand('');
                  setIsKeyboardOpen(false);
                  setActiveTab('hud');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={typedCommand}
                  onChange={(e) => setTypedCommand(e.target.value)}
                  placeholder="Type a command for Jarvis AI..."
                  className="flex-1 min-w-0 bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
                />
                <button
                  type="submit"
                  disabled={!typedCommand.trim()}
                  className="w-10 h-10 rounded-xl bg-white hover:bg-slate-200 disabled:opacity-35 text-black flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Send Command"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </form>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <button
                  type="button"
                  onClick={() => {
                    setIsKeyboardOpen(false);
                    setIsCameraLensOpen(true);
                  }}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Lens</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsKeyboardOpen(false);
                    setLiveAssistMode('assist');
                  }}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Live Screen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsKeyboardOpen(false);
                    setIsSearchPageOpen(true);
                  }}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search</span>
                </button>
              </div>
            </div>
          )}

          {/* 3-Button Circular Dock: Keyboard | Mic Orb | Stop */}
          <div className="w-full max-w-xs flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                setIsKeyboardOpen((prev) => !prev);
              }}
              className={`w-12 h-12 rounded-full glass-silver-circle flex items-center justify-center transition-all cursor-pointer ${
                isKeyboardOpen ? 'border-white/75 text-white scale-105' : 'text-slate-200 hover:text-white'
              }`}
              title="Type Command"
              aria-label="Toggle Keyboard Input"
            >
              <Keyboard className="w-5 h-5" />
            </button>

            <button
              type="button"
              data-no-mic-kick="true"
              onClick={toggleListening}
              className={`relative w-[68px] h-[68px] rounded-full glass-silver-circle flex items-center justify-center transition-all cursor-pointer ${
                wakeWordDetected || isListening
                  ? 'border-white/75 shadow-[0_0_28px_rgba(241,245,249,0.28)]'
                  : 'border-white/30 opacity-85'
              }`}
              title={
                wakeWordDetected
                  ? 'Listening actively'
                  : isListening
                  ? 'Always-On Standby active (tap to ask directly)'
                  : 'Tap to start Jarvis Mic'
              }
              aria-label="Activate Voice Microphone"
            >
              <span
                className={`absolute inset-1.5 rounded-full border ${
                  wakeWordDetected
                    ? 'border-white/60 animate-pulse'
                    : 'border-white/25'
                }`}
              />
              {isListening ? (
                <Mic className={`w-7 h-7 ${wakeWordDetected ? 'text-white' : 'text-slate-100'}`} />
              ) : (
                <MicOff className="w-6 h-6 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              data-no-mic-kick="true"
              onClick={handleManualStopSpeaking}
              className={`w-12 h-12 rounded-full glass-silver-circle flex items-center justify-center transition-all cursor-pointer ${
                isSpeaking || isProcessing || wakeWordDetected
                  ? 'border-white/75 text-white shadow-[0_0_18px_rgba(255,255,255,0.25)]'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="Stop Speaking / Cancel"
              aria-label="Stop"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          </div>
        </footer>
      </div>

      {/* Mobile Drawer Backdrop */}
      {isDrawerOpen && (
        <div
          onClick={() => setIsDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Separated Right-Side Features Drawer (Matches Reference Screenshot Sidebar) */}
      <aside
        className={`fixed lg:static inset-y-0 right-0 z-50 w-72 max-w-[82vw] bg-[#080B11]/[0.98] border-l border-white/12 flex flex-col transition-all duration-300 ${
          isDrawerOpen
            ? 'translate-x-0'
            : 'translate-x-full lg:hidden'
        }`}
      >
        <div className="px-4 pt-4 pb-2 flex items-center justify-between border-b border-white/10 lg:hidden">
          <span className="text-xs font-semibold tracking-widest uppercase text-slate-300">
            Jarvis AI Menu
          </span>
          <button
            type="button"
            onClick={() => setIsDrawerOpen(false)}
            className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
          {[
            {
              id: 'home',
              title: 'Home',
              subtitle: 'AI HUD',
              icon: Home,
              active: activeTab === 'hud',
              onClick: () => {
                setActiveTab('hud');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'voice',
              title: 'Voice & AI Settings',
              icon: AudioLines,
              active: isSettingsOpen,
              onClick: () => {
                setIsSettingsOpen(true);
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'boss',
              title: 'Boss Vault & Security',
              icon: Shield,
              active: activeTab === 'boss',
              onClick: () => {
                setActiveTab('boss');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'vault',
              title: 'Memory Vault',
              icon: FolderLock,
              active: activeTab === 'vault',
              onClick: () => {
                setOwnerProfile(getStoredOwnerProfile());
                setActiveTab('vault');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'lens',
              title: 'AI Camera & Vision',
              icon: CameraIcon,
              active: isCameraLensOpen,
              onClick: () => {
                setIsCameraLensOpen(true);
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'live',
              title: 'Live Screen Assistance',
              icon: Scan,
              active: liveAssistMode !== null,
              onClick: () => {
                setLiveAssistMode('assist');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'device',
              title: 'Device Control Centre',
              icon: Sliders,
              active: activeTab === 'pc',
              onClick: () => {
                setActiveTab('pc');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'apps',
              title: 'Application Launcher',
              icon: AppWindow,
              active: activeTab === 'apps',
              onClick: () => {
                setActiveTab('apps');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'whatsapp',
              title: 'WhatsApp Automation',
              icon: MessageSquare,
              active: activeTab === 'whatsapp',
              onClick: () => {
                setActiveTab('whatsapp');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'terminal',
              title: 'Automation & Terminal',
              icon: Terminal,
              active: activeTab === 'terminal',
              onClick: () => {
                setActiveTab('terminal');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'history',
              title: 'History',
              icon: History,
              active: activeTab === 'history',
              onClick: () => {
                setActiveTab('history');
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'extensions',
              title: 'Custom Features & APK',
              icon: Puzzle,
              active: isDownloadOpen || isBridgeOpen,
              onClick: () => {
                setIsDownloadOpen(true);
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
            {
              id: 'settings',
              title: 'Settings',
              icon: Settings,
              active: false,
              onClick: () => {
                setIsSettingsOpen(true);
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              },
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  item.onClick();
                }}
                className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                  item.active
                    ? 'glass-silver-card border-white/35 text-white'
                    : 'hover:bg-white/5 text-slate-300 hover:text-white border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white/8 border border-white/12 flex items-center justify-center text-slate-100 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium leading-tight truncate">
                      {item.title}
                    </div>
                    {item.subtitle && (
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>
            );
          })}

          <div className="pt-2 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                setIsBridgeOpen(true);
                if (window.innerWidth < 1024) setIsDrawerOpen(false);
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer"
            >
              <Laptop className="w-4 h-4 text-slate-300" />
              <span>PC Companion Bridge</span>
            </button>
            <div className="px-1">
              <PWAInstallButton />
            </div>
          </div>
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              moveToBackgroundStandby();
              if (window.innerWidth < 1024) setIsDrawerOpen(false);
            }}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl hover:bg-white/5 text-slate-300 hover:text-white flex items-center gap-3 text-xs font-medium transition-colors cursor-pointer"
          >
            <Power className="w-4 h-4 text-slate-400" />
            <span>Standby Mode</span>
          </button>
        </div>
      </aside>

      {/* Dedicated Google-Style Multilingual Search Page */}
      <SearchModal
        isOpen={isSearchPageOpen}
        onClose={() => setIsSearchPageOpen(false)}
        onOpenLens={() => {
          setIsSearchPageOpen(false);
          setIsCameraLensOpen(true);
        }}
        onSpeakReply={handleManualSpeak}
        isSpeaking={isSpeaking}
        onStopSpeaking={handleManualStopSpeaking}
        activeLanguage={voiceSettings.language || 'English'}
        activeLanguageCode={voiceSettings.languageCode || 'en-US'}
      />

      {/* J.A.R.V.I.S. Optical Camera Lens Modal */}
      <CameraLensModal
        isOpen={isCameraLensOpen}
        onClose={() => setIsCameraLensOpen(false)}
        activeLanguage={voiceSettings.language || 'English'}
        activeLanguageCode={voiceSettings.languageCode || 'en-US'}
        onSpeakReply={handleManualSpeak}
        isSpeaking={isSpeaking}
        onStopSpeaking={handleManualStopSpeaking}
        onOpenSettings={() => {
          setIsCameraLensOpen(false);
          setIsSettingsOpen(true);
        }}
      />

      {/* Gemini-Style Power Assist Sheet + Live Screen Share + Circle-to-Search */}
      <LiveAssistModal
        isOpen={liveAssistMode !== null}
        initialMode={liveAssistMode || 'assist'}
        onClose={() => setLiveAssistMode(null)}
        onOpenLens={() => setIsCameraLensOpen(true)}
        onOpenSearch={() => setIsSearchPageOpen(true)}
        onActivateVoice={() => {
          jarvisSpeech.startListening(true);
          jarvisSpeech.openCommandWindow(12000);
          setWakeWordDetected(true);
          jarvisAudio.playWakeWordDetected();
          setHudStatus('Live Voice Active // Listening...');
        }}
        onRunCommand={(cmd) => processJarvisCommand(cmd, true)}
        onSpeakReply={handleManualSpeak}
        isSpeaking={isSpeaking}
        onStopSpeaking={handleManualStopSpeaking}
        activeLanguage={voiceSettings.language || 'English'}
        activeLanguageCode={voiceSettings.languageCode || 'en-US'}
      />

      {/* Camera Live HUD Overlay Modal */}
      {activeOverlayApp === 'camera' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-2xl rounded-2xl border border-cyan-500/40 bg-slate-950 p-6 shadow-[0_0_50px_rgba(0,240,255,0.2)]">
            <div className="flex items-center justify-between border-b border-cyan-900/60 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <CameraIcon className="w-5 h-5 text-cyan-400" />
                <span className="font-orbitron font-bold text-sm text-white">ARC HUD OPTICAL SENSOR</span>
              </div>
              <button onClick={stopCamera} className="p-1 rounded text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative rounded-xl overflow-hidden border border-cyan-900 bg-black aspect-video flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              {!isCameraActive && (
                <div className="text-xs font-mono text-slate-500 text-center p-4">
                  Camera initializing or permission requested in browser...
                </div>
              )}
              {/* HUD Reticle Overlay */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-32 h-32 border-2 border-dashed border-cyan-400/40 rounded-full animate-spin-slow" />
                <div className="w-4 h-4 border border-cyan-400 rounded-full absolute" />
                <div className="absolute bottom-4 left-4 text-[10px] font-mono text-cyan-400 bg-black/70 px-2 py-1 rounded border border-cyan-500/30">
                  OPTICAL RECOGNITION // PILOT IDENTIFIED
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sci-Calculator Overlay Modal */}
      {activeOverlayApp === 'calculator' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-sm rounded-2xl border border-cyan-500/40 bg-slate-950 p-6 shadow-[0_0_50px_rgba(0,240,255,0.2)] space-y-4">
            <div className="flex items-center justify-between border-b border-cyan-900/60 pb-3">
              <div className="flex items-center gap-2">
                <CalcIcon className="w-4 h-4 text-cyan-400" />
                <span className="font-orbitron font-bold text-xs text-white">QUANTUM MATH ENGINE</span>
              </div>
              <button
                onClick={() => setActiveOverlayApp(null)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-black/80 border border-cyan-900 font-mono text-right text-xl text-cyan-300 overflow-x-auto">
              {calcInput}
            </div>
            <div className="grid grid-cols-4 gap-2 font-mono text-sm">
              {['C', '(', ')', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '%', '='].map((btn) => (
                <button
                  key={btn}
                  onClick={() => {
                    jarvisAudio.playTerminalTick();
                    if (btn === 'C') {
                      setCalcInput('0');
                    } else if (btn === '=') {
                      try {
                        const res = evaluateMathExpression(calcInput);
                        setCalcInput(String(res));
                      } catch {
                        setCalcInput('Error');
                      }
                    } else {
                      setCalcInput((prev) => (prev === '0' || prev === 'Error' ? btn : prev + btn));
                    }
                  }}
                  className={`p-2.5 rounded-lg border text-center transition-colors ${
                    btn === '='
                      ? 'col-span-1 bg-cyan-500 text-black font-bold border-cyan-400'
                      : btn === 'C'
                      ? 'bg-red-950/60 border-red-500/40 text-red-400'
                      : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-cyan-500'
                  }`}
                >
                  {btn}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Screen Lock Security Simulation */}
      {systemState.isScreenLocked && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-black/95 backdrop-blur-xl">
          <div className="max-w-md w-full p-8 rounded-2xl border border-cyan-500/40 bg-slate-950/90 text-center space-y-6 shadow-[0_0_80px_rgba(0,240,255,0.3)]">
            <div className="w-16 h-16 mx-auto rounded-full bg-cyan-950 border border-cyan-400 flex items-center justify-center animate-pulse">
              <Lock className="w-8 h-8 text-cyan-400" />
            </div>

            <div>
              <h2 className="font-orbitron font-extrabold text-xl text-white">JARVIS SYSTEM LOCKED</h2>
              <p className="text-xs text-slate-400 font-mono mt-1">
                Security protocol active. Speak or click to authorize unlock.
              </p>
            </div>

            <button
              onClick={handleUnlockScreen}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 font-orbitron font-bold text-sm text-black transition-all shadow-[0_0_20px_rgba(0,240,255,0.4)]"
            >
              <Unlock className="w-4 h-4" />
              <span>AUTHORIZE & UNLOCK</span>
            </button>
          </div>
        </div>
      )}

      {/* Voice & Wake Word Settings Modal */}
      <VoiceSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
          setOwnerProfile(getStoredOwnerProfile());
        }}
        settings={voiceSettings}
        onSaveSettings={(newS) => {
          setVoiceSettings(newS);
          setOwnerProfile(getStoredOwnerProfile());
          jarvisSpeech.setWakeWord(newS.wakeWord);
        }}
        onTestVoice={(sample) => handleManualSpeak(sample)}
      />

      {/* Native PC Automation Companion Bridge Modal */}
      <CompanionBridgeModal isOpen={isBridgeOpen} onClose={() => setIsBridgeOpen(false)} />

      {/* Download & Access Links Modal */}
      <DownloadModal
        isOpen={isDownloadOpen}
        onClose={() => setIsDownloadOpen(false)}
        sharedUrl={
          typeof window !== 'undefined' && window.location.origin.includes('run.app')
            ? window.location.origin
            : 'https://ais-pre-p4jos3plr3cl67xao2hvll-109399473900.asia-northeast1.run.app'
        }
      />

      {/* Visual Low-Battery Warning Overlay (triggers when batteryLevel < 15%) */}
      {systemState.batteryLevel < 15 && !isLowBatteryDismissed && (
        <LowBatteryWarningOverlay
          batteryLevel={systemState.batteryLevel}
          isCharging={systemState.isCharging}
          isPowerSavingMode={systemState.isPowerSavingMode}
          onActivatePowerSaving={handleActivatePowerSaving}
          onSimulateRecharge={handleSimulateRecharge}
          onDismiss={() => {
            setIsLowBatteryDismissed(true);
            jarvisAudio.playTerminalTick();
          }}
        />
      )}
      {/* Offline Indicator Banner */}
      <OfflineIndicator />
    </div>
  );
}
