import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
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
  BatteryWarning,
  Download,
  Monitor,
  Scan,
} from 'lucide-react';
import { ArcReactorHUD, ProactiveHudTip } from './components/ArcReactorHUD';
import { BossControlPanel } from './components/BossControlPanel';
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
  setBusyCallAutoMode,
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

// Initial default contacts
const INITIAL_CONTACTS: Contact[] = [
  {
    id: 'c-mother',
    name: 'Martha Stark',
    relation: 'Mother',
    phone: '+91 98765 43210',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
    status: 'online',
    lastMessage: 'Take care and eat dinner on time!',
  },
  {
    id: 'c-father',
    name: 'Howard Stark',
    relation: 'Father',
    phone: '+91 98111 22233',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    status: 'away',
    lastMessage: 'Check the workshop telemetry.',
  },
  {
    id: 'c-boss',
    name: 'Nick Fury',
    relation: 'Boss',
    phone: '+1 415 555 0199',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
    status: 'online',
    lastMessage: 'Status report on the initiative.',
  },
  {
    id: 'c-priya',
    name: 'Priya Sharma',
    relation: 'Colleague',
    phone: '+91 98222 33445',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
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
  speechRate: 1.02,
  speechPitch: 1.02,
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
  const [latestHindiVoice, setLatestHindiVoice] = useState<string>(
    'Hello sir, I am JARVIS. All systems are online and ready for your commands.'
  );
  const [latestEnglishAction, setLatestEnglishAction] = useState<string>(
    'Jarvis Core 4.3.0 initialized. Default language: English.'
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
  const [isPhotoVaultOpen, setIsPhotoVaultOpen] = useState<boolean>(false);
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
  const [activeTab, setActiveTab] = useState<'hud' | 'boss' | 'pc' | 'terminal'>('hud');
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
      if (isProcessingRef.current) return;

      const myGen = ++commandGenRef.current;
      isProcessingRef.current = true;
      setIsProcessing(true);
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

        if (isOfflineNow && needsOnlineGoogleOrDownload) {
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
          // Give Gemini full room to respond with human-like Hinglish/English intelligence & screen reading
          const candidateBases = getJarvisApiBaseUrls();
          const fetchTimeoutMs = isAndroidNativeApp() ? 6500 : 6200;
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
                    contacts,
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
          setBgStatus(getAndroidBackgroundStatus());
          setHudStatus(enabled ? 'Auto Call Handler ARMED' : 'Auto Call Handler OFF');
        } else if (intent === 'WHATSAPP_SEND') {
          const target = actionPayload.target || 'Mom';
          const matchedContact = resolveContact(target);
          const isPlaceholderContact = matchedContact && String(matchedContact.id || '').startsWith('c-');
          const phoneToMsg =
            actionPayload.recipientPhone || (!isPlaceholderContact ? matchedContact?.phone : '') || '';
          const displayName = matchedContact?.name || matchedContact?.relation || target;
          const messageBody = actionPayload.message || 'Hello!';
          const sig = `WA:${displayName.toLowerCase()}:${phoneToMsg}:${messageBody.toLowerCase()}`;
          const nowMs = Date.now();
          if (lastDispatchedActionRef.current.sig === sig && nowMs - lastDispatchedActionRef.current.at < 6000) {
            return;
          }
          lastDispatchedActionRef.current = { sig, at: nowMs };
          jarvisSpeech.closeCommandWindow();

          const waRes = handleDispatchWhatsApp(phoneToMsg, messageBody, displayName);
          if (waRes === 'opened_needs_accessibility') {
            setHudStatus('WhatsApp Opened // Enable Auto-Send in Settings');
          } else if (waRes === 'sent_auto') {
            setHudStatus(`WhatsApp Auto-Sent to ${displayName}`);
          } else {
            setHudStatus(`WhatsApp Ready: ${displayName}`);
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
          setIsPhotoVaultOpen(true);
          setHudStatus('Owner Photo Vault Opened');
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
          setHudStatus(`${ackSpeech} (Listening...)`);
          setLatestHindiVoice(ackSpeech);
          setLatestEnglishAction(`Jarvis active: "${ackSpeech}"`);

          speakHindiVoiceRef.current(
            ackSpeech,
            isHindi ? 'hi-IN' : 'en-US',
            helloWake ? Math.max(currentSettings.speechRate || 1, 1.05) : Math.max(currentSettings.speechRate || 1, 1.25)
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
      jarvisSpeech.stopListening();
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
    }, 15000);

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
    <div className="h-[100dvh] w-full max-w-full overflow-hidden bg-[#030712] text-slate-100 bg-hud-grid relative flex flex-col select-none sm:select-auto">
      {/* Sci-Fi Top Navigation Bar */}
      <header className="shrink-0 w-full max-w-full border-b border-cyan-900/60 bg-black/95 z-40 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Left: Branding & Core status */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-cyan-500 via-cyan-800 to-black p-0.5 shadow-[0_0_20px_rgba(0,240,255,0.4)]">
              <div className="w-full h-full bg-[#030712] rounded-[10px] flex items-center justify-center">
                <span className="font-orbitron font-extrabold text-cyan-400 text-sm tracking-tighter">
                  J
                </span>
              </div>
            </div>
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              {(wakeWordDetected || isSpeaking || isProcessing) && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
              )}
              <span className={`relative inline-flex rounded-full h-3 w-3 ${wakeWordDetected ? 'bg-amber-400' : 'bg-cyan-500'}`} />
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="font-orbitron font-extrabold text-sm sm:text-base tracking-wider text-white truncate">
                J.A.R.V.I.S.
              </h1>
              <span className="hidden xs:inline-flex text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-bold shrink-0">
                OS 4.2
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] font-mono text-slate-400 flex items-center gap-1 truncate">
              <span>WAKE:</span>
              <strong className="text-cyan-400 font-bold uppercase truncate max-w-[70px] sm:max-w-none">"{voiceSettings.wakeWord}"</strong>
              <span className="hidden sm:inline">|</span>
              <span className="hidden sm:inline text-emerald-400">VOICE: {(voiceSettings.language || 'English').toUpperCase()}</span>
            </p>
          </div>
        </div>

        {/* Center: Interactive Tabs */}
        <div className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-cyan-900/60 text-xs font-mono">
          {[
            { id: 'hud', label: 'ARC REACTOR HUD', icon: Zap },
            { id: 'boss', label: 'BOSS CONTROL', icon: Shield },
            { id: 'pc', label: 'PC CONTROLS', icon: Laptop },
            { id: 'terminal', label: 'TERMINAL BASH', icon: Terminal },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSel = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg transition-all ${
                  isSel
                    ? 'bg-cyan-500 text-black font-bold shadow-[0_0_15px_rgba(0,240,255,0.4)]'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Actions, Native Bridge & Settings */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 min-w-0">
          {/* Low Battery Status Badge & Re-trigger */}
          {systemState.batteryLevel < 15 && (
            <button
              onClick={() => {
                jarvisAudio.playEmergencyWarning();
                setIsLowBatteryDismissed(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-500 bg-red-950/80 text-red-300 text-xs font-mono font-bold animate-pulse hover:bg-red-900 transition-colors cursor-pointer"
              title="Critical Battery Depletion (< 15%) - Click to review Power-Saving suggestions"
            >
              <Battery className="w-3.5 h-3.5 text-red-400" />
              <span>{systemState.batteryLevel}% LOW</span>
            </button>
          )}

          {/* Power Saving Active Badge */}
          {systemState.isPowerSavingMode && (
            <button
              onClick={handleTogglePowerSaving}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-950/80 border border-amber-500/50 text-amber-300 text-[11px] font-mono font-bold hover:bg-amber-900/60 transition-colors"
              title="Power-Saving Mode is active (Luminance 20%, CPU throttled). Click to disable."
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>ECO POWER (20%)</span>
            </button>
          )}

          {/* Always-On Background Assistant Setup / Quick Status */}
          <button
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsSettingsOpen(true);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-bold transition-all cursor-pointer ${
              voiceSettings.backgroundMode
                ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/50'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
            title="Configure Standby & Background Wake-Up permissions"
          >
            <Radio className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">
              {voiceSettings.backgroundMode && voiceSettings.alwaysOnWakeWord
                ? 'ALWAYS-ON MIC'
                : voiceSettings.backgroundMode
                ? 'COOL STANDBY'
                : 'BG OFF'}
            </span>
          </button>

          {/* Instant Stop Speaking / Cancel Task Button (visible when speaking, listening active, or running) */}
          {(isSpeaking || isProcessing || wakeWordDetected) && (
            <button
              data-no-mic-kick="true"
              onClick={handleManualStopSpeaking}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-400 bg-red-600/85 hover:bg-red-500 text-white text-xs font-mono font-bold transition-all cursor-pointer shadow-[0_0_15px_rgba(239,68,68,0.45)]"
              title="Stop speaking & cancel active task"
            >
              <X className="w-3.5 h-3.5 text-white" />
              <span>STOP</span>
            </button>
          )}

          {/* Hands-Free Mic Quick Toggle */}
          <button
            type="button"
            data-no-mic-kick="true"
            onClick={toggleListening}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold transition-all ${
              isListening
                ? 'border-cyan-400 bg-cyan-950/80 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.3)]'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
            title="Toggle Hands-Free Speech Recognition"
          >
            {isListening ? <Mic className="w-4 h-4 text-cyan-400" /> : <MicOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{isListening ? 'LISTENING' : 'MIC MUTED'}</span>
          </button>

          {/* Dedicated Google-style Multilingual Search Page Launcher (>=44px touch target) */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsSearchPageOpen(true);
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-700 bg-slate-900/90 hover:border-cyan-400 text-slate-200 hover:text-cyan-200 text-xs font-mono font-bold transition-all cursor-pointer"
            title="Search in Any Language"
          >
            <Search className="w-4 h-4 text-cyan-300" />
            <span className="hidden lg:inline">SEARCH</span>
          </button>

          {/* Camera Lens Corner / Header Quick Launcher (>=44px touch target) */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsCameraLensOpen(true);
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-cyan-500/50 bg-cyan-950/60 hover:bg-cyan-900/60 text-cyan-200 text-xs font-mono font-bold transition-all cursor-pointer"
            title="J.A.R.V.I.S. Camera Lens (Ask, Math, Translate, QR)"
          >
            <Scan className="w-4 h-4 text-cyan-300" />
            <span className="hidden lg:inline">LENS</span>
          </button>

          {/* Live Screen Share & Power Assist Launcher (>=44px touch target) */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setLiveAssistMode('assist');
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-blue-400/50 bg-blue-950/60 hover:bg-blue-900/60 text-blue-200 text-xs font-mono font-bold transition-all cursor-pointer"
            title="Share Screen with Live & Circle-to-Search"
          >
            <Monitor className="w-4 h-4 text-blue-300" />
            <span className="hidden lg:inline">LIVE</span>
          </button>

          {/* PC Companion Bridge Launcher */}
          <button
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsBridgeOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 text-xs font-mono hover:bg-emerald-900/60 transition-colors"
            title="Native PC Desktop Automation Bridge (Python & PowerShell)"
          >
            <Laptop className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">PC BRIDGE</span>
          </button>

          {/* In-App PWA Installer (Android WebAPK / Desktop / iOS) */}
          <PWAInstallButton />

          {/* Download App / Access Links Button */}
          <button
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsDownloadOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400 bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-orbitron font-bold transition-all shadow-[0_0_15px_rgba(0,240,255,0.4)] cursor-pointer"
            title="Download Jarvis Files & Access Links"
          >
            <Download className="w-3.5 h-3.5 text-black" />
            <span className="hidden sm:inline">DOWNLOAD</span>
          </button>

          {/* Settings Modal Button */}
          <button
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsSettingsOpen(true);
            }}
            className="p-2 rounded-lg border border-slate-800 bg-slate-900 hover:border-cyan-500 text-slate-300 hover:text-cyan-300 transition-colors"
            title="Voice & Wake-Word Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Tab Navigation */}
      <div className="md:hidden shrink-0 flex items-center justify-around border-b border-cyan-950 bg-slate-950 p-2 text-xs font-mono">
        <button
          onClick={() => setActiveTab('hud')}
          className={`px-2.5 py-1 rounded ${activeTab === 'hud' ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400'}`}
        >
          HUD
        </button>
        <button
          onClick={() => setActiveTab('boss')}
          className={`px-2.5 py-1 rounded ${activeTab === 'boss' ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400'}`}
        >
          Boss Control
        </button>
        <button
          onClick={() => setActiveTab('pc')}
          className={`px-2.5 py-1 rounded ${activeTab === 'pc' ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400'}`}
        >
          PC Controls
        </button>
        <button
          onClick={() => setActiveTab('terminal')}
          className={`px-2.5 py-1 rounded ${activeTab === 'terminal' ? 'bg-cyan-500 text-black font-bold' : 'text-slate-400'}`}
        >
          Terminal
        </button>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 max-w-7xl w-full min-w-0 mx-auto p-3 sm:p-6 space-y-5 overflow-y-auto overflow-x-hidden overscroll-y-contain">
        {/* Quick Voice Command Chips Bar */}
        <div className="w-full max-w-full flex items-center gap-2 overflow-x-auto pb-1 text-xs font-mono scrollbar-thin">
          <span className="text-cyan-400 font-bold shrink-0 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            TRY SAYING:
          </span>
          {[
            'Hey Jarvis call Mom',
            'Hey YouTube search Hyderabad Diaries on YouTube',
            'Hey Jarvis WhatsApp Mom: Coming home soon',
            'Hey Jarvis turn on wifi',
            'Hey Jarvis turn in vibration mode',
            'Hey Jarvis switch in silent mode',
            'Hey Jarvis open Instagram',
            'Hey Jarvis turn to Hindi',
          ].map((promptText, i) => (
            <button
              key={i}
              onClick={() => processJarvisCommand(promptText, true)}
              className="px-3 py-1 rounded-full bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 hover:bg-cyan-900/60 hover:border-cyan-400 whitespace-nowrap shrink-0 transition-all cursor-pointer"
            >
              "{promptText}"
            </button>
          ))}
        </div>

        {/* Tab 1: HUD & Command Central */}
        {activeTab === 'hud' && (() => {
          const hourNow = new Date().getHours();
          const batNow = systemState.batteryLevel;
          let activeTip: ProactiveHudTip | null = null;
          if (batNow <= 20 && !systemState.isCharging && !dismissedTipIds.includes('low-bat')) {
            activeTip = {
              id: 'low-bat',
              title: 'PROACTIVE POWER ADVISOR',
              detail: `Sir, battery is down to ${batNow}%. Shall I engage Eco Power Mode to extend standby?`,
              actionLabel: 'ECO MODE',
              onAction: handleActivatePowerSaving,
            };
          } else if (recentNotifications.length > 0 && !dismissedTipIds.includes('unread-notifs')) {
            const first = recentNotifications[0];
            activeTip = {
              id: 'unread-notifs',
              title: `IMPORTANT ALERT (${recentNotifications.length})`,
              detail: `${first.app} — ${first.sender}: "${first.text.slice(0, 75)}${first.text.length > 75 ? '...' : ''}"`,
              actionLabel: 'READ ALL',
              onAction: () => processJarvisCommand('Read my notifications', false),
            };
          } else if (hourNow >= 6 && hourNow < 11 && !dismissedTipIds.includes('morning-brief')) {
            activeTip = {
              id: 'morning-brief',
              title: 'MORNING BRIEFING READY',
              detail: 'Good morning, Sir. All systems are nominal. Tap Brief Me for your status & alerts summary.',
              actionLabel: 'BRIEF ME',
              onAction: () => processJarvisCommand('Brief me', false),
            };
          } else if (sessionMinutes >= 60 && !dismissedTipIds.includes('screen-break')) {
            activeTip = {
              id: 'screen-break',
              title: 'WELLNESS CHECK',
              detail: `Sir, this session has been active for ${sessionMinutes} minutes. A quick hydration break is advised.`,
              actionLabel: 'GOT IT',
              onAction: () => setDismissedTipIds((prev) => [...prev, 'screen-break']),
            };
          }

          return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Columns: Arc Reactor Visualizer & HUD */}
            <div className="lg:col-span-7 space-y-6">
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
                activeLanguage={voiceSettings.language || 'English'}
                busyCallAutoEnabled={bgStatus.busyCallAutoEnabled}
                onToggleBusyCallMode={() => {
                  const next = !bgStatus.busyCallAutoEnabled;
                  const reason = bgStatus.busyCallReason || 'Hello, boss is busy right now. Boss is outside the home.';
                  setBusyCallAutoMode(next, reason);
                  setBgStatus(getAndroidBackgroundStatus());
                  jarvisAudio.playTaskSuccess();
                  setHudStatus(next ? 'Auto Call Handler ARMED' : 'Auto Call Handler OFF');
                }}
                unreadNotificationsCount={recentNotifications.length}
                onReadNotifications={() => processJarvisCommand('Read my notifications', false)}
                proactiveTip={activeTip}
                onDismissProactiveTip={() => {
                  if (activeTip) {
                    setDismissedTipIds((prev) => [...prev, activeTip!.id]);
                  }
                }}
                onStopSpeaking={handleManualStopSpeaking}
              />

              {/* Android Permissions Quick Setup Banner */}
              {bgStatus.isNativeAndroid && (!bgStatus.canDrawOverlays || !bgStatus.accessibilityEnabled) && (
                <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="text-amber-300 font-semibold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" />
                      <span>Android Background & Auto-Send Permissions Needed</span>
                    </div>
                    <p className="text-slate-300 text-[11px]">
                      Enable both permissions below once so the floating orb appears over other apps and WhatsApp sends directly without tapping Send.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {!bgStatus.canDrawOverlays && (
                      <button
                        onClick={() => requestOverlayDisplayPermission()}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-[11px] transition-colors cursor-pointer"
                      >
                        Enable Display Over Other Apps
                      </button>
                    )}
                    {!bgStatus.accessibilityEnabled && (
                      <button
                        onClick={() => requestAccessibilityAutoSendPermission()}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-[11px] transition-colors cursor-pointer"
                      >
                        Enable WhatsApp Auto-Send
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Hardware Quick Ticker */}
              <div className="p-4 rounded-xl border border-cyan-500/20 bg-black/60 flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-4">
                  <div>
                    <span className="text-slate-500 block text-[10px]">VOLUME</span>
                    <span className="text-cyan-300 font-bold">
                      {systemState.isMuted ? 'MUTED' : `${systemState.volume}%`}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-cyan-900/50" />
                  <div>
                    <span className="text-slate-500 block text-[10px]">BRIGHTNESS</span>
                    <span className="text-amber-300 font-bold">{systemState.brightness}%</span>
                  </div>
                  <div className="h-6 w-px bg-cyan-900/50" />
                  <div>
                    <span className="text-slate-500 block text-[10px]">CPU</span>
                    <span className="text-white font-bold">{systemState.cpuUsage}%</span>
                  </div>
                  <div className="h-6 w-px bg-cyan-900/50" />
                  <div>
                    <span className="text-slate-500 block text-[10px]">MEMORY</span>
                    <span className="text-sky-300 font-bold">{systemState.memoryUsage}%</span>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('pc')}
                  className="text-cyan-400 hover:text-cyan-200 flex items-center gap-1 text-[11px]"
                >
                  <span>ALL CONTROLS</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Right 5 Columns: Command Logs & Quick Input */}
            <div className="lg:col-span-5 space-y-4">
              <CommandFeed
                logs={commandLogs}
                onPlayHindiSpeech={handleManualSpeak}
                onSelectQuickAction={(cmd) => processJarvisCommand(cmd, false)}
                onClearLogs={() => setCommandLogs([])}
                activeLanguage={voiceSettings.language || 'English'}
              />
            </div>
          </div>
          );
        })()}

        {/* Tab 2: Boss Control, Call Reason, Lock Screen, Voice ID & Personal Vault */}
        {activeTab === 'boss' && (
          <BossControlPanel
            ownerProfile={ownerProfile}
            onUpdateOwnerProfile={(updated) => setOwnerProfile(updated)}
            bgStatus={bgStatus}
            onRefreshBgStatus={() => setBgStatus(getAndroidBackgroundStatus())}
            onLockScreenUi={handleLockScreen}
          />
        )}

        {/* Tab 3: PC Operating System Controls & App Launcher */}
        {activeTab === 'pc' && (
          <PCControlsPanel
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
          />
        )}

        {/* Tab 4: Interactive Terminal Console */}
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
                output = `SYSTEM DIAGNOSTICS:\n- CPU: ${systemState.cpuUsage}% across 8 logical cores\n- RAM: ${systemState.memoryUsage}% (11.4 GB alloc)\n- Latency: ${systemState.networkPing} ms to Stark Relays\n- Battery: ${systemState.batteryLevel}% (Arc Powered)\n- Active Wake Word: "${voiceSettings.wakeWord}"`;
                status = 'success';
              } else if (lower === 'ping') {
                output = 'PONG: Stark Relay Asian Pacific Node - 18ms latency.';
                status = 'success';
              } else if (lower === 'clear') {
                setTerminalLogs([]);
                return;
              } else {
                // Route to AI command processor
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
      </main>

      {/* Floating Bottom Command Bar (Type or Voice) */}
      <footer className="shrink-0 z-30 border-t border-cyan-900/60 bg-black/95 backdrop-blur-md p-3 px-4 sm:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!typedCommand.trim()) return;
            processJarvisCommand(typedCommand.trim(), false);
            setTypedCommand('');
          }}
          className="max-w-4xl mx-auto flex items-center gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={typedCommand}
              onChange={(e) => setTypedCommand(e.target.value)}
              placeholder={`Command Jarvis (e.g. "Send message to my mother: I'll be home in 10 mins" or "Set volume 80%")...`}
              className="w-full bg-slate-950/80 border border-cyan-900/80 rounded-xl pl-4 pr-10 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 font-sans shadow-inner"
            />
            <button
              type="submit"
              disabled={!typedCommand.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-30 text-black transition-colors"
            >
              <Zap className="w-4 h-4" />
            </button>
          </div>

          {/* Corner Quick Blank Search Page Button */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsSearchPageOpen(true);
            }}
            className="min-w-[44px] min-h-[44px] p-3 rounded-xl border border-slate-700 bg-slate-900/90 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition-all cursor-pointer"
            title="Open Clean Search Page (Any Language + Mic + Lens)"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Corner Ergonomic Camera Lens Button */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setIsCameraLensOpen(true);
            }}
            className="min-w-[44px] min-h-[44px] p-3 rounded-xl border border-cyan-500/50 bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-300 flex items-center justify-center transition-all cursor-pointer"
            title="Open Camera Lens (Ask AI, Solve Math, Translate, QR Scan)"
          >
            <Scan className="w-5 h-5" />
          </button>

          {/* Corner Live Screen Share & Assist Button */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              setLiveAssistMode('assist');
            }}
            className="min-w-[44px] min-h-[44px] p-3 rounded-xl border border-blue-500/50 bg-blue-950/60 hover:bg-blue-900/70 text-blue-300 flex items-center justify-center transition-all cursor-pointer"
            title="Share Screen with Live & Circle-to-Search"
          >
            <Monitor className="w-5 h-5" />
          </button>

          {/* Quick Voice Trigger Button */}
          <button
            type="button"
            data-no-mic-kick="true"
            onClick={toggleListening}
            className={`min-w-[44px] min-h-[44px] p-3 rounded-xl border font-bold flex items-center justify-center transition-all ${
              wakeWordDetected
                ? 'border-amber-400 bg-amber-950/70 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
                : isListening
                ? 'border-cyan-900/70 bg-slate-900/90 text-cyan-400/80 hover:border-cyan-500/70'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
            title={
              wakeWordDetected
                ? 'Active listening (tap to close)'
                : isListening
                ? 'Standby for "Hey Jarvis" (tap to ask directly)'
                : 'Microphone paused (tap to start)'
            }
          >
            {isListening ? (
              <Mic className={`w-5 h-5 ${wakeWordDetected ? 'text-amber-400' : 'text-cyan-400'}`} />
            ) : (
              <MicOff className="w-5 h-5" />
            )}
          </button>
        </form>
      </footer>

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

      {/* Owner Photo Vault Modal (Opened via voice: "show my photo" / "meri photo dikhao") */}
      {isPhotoVaultOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-lg rounded-2xl border border-cyan-500/40 bg-slate-950 p-5 shadow-[0_0_50px_rgba(0,240,255,0.22)] space-y-4">
            <div className="flex items-center justify-between border-b border-cyan-900/60 pb-3">
              <div>
                <h3 className="font-orbitron font-bold text-sm text-cyan-300">OWNER PHOTO &amp; MEMORY VAULT</h3>
                <p className="text-[11px] font-mono text-slate-400">
                  {ownerProfile.fullName || 'Boss'}{ownerProfile.familyName ? ` // ${ownerProfile.familyName}` : ''}
                </p>
              </div>
              <button
                onClick={() => setIsPhotoVaultOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {ownerProfile.photos && ownerProfile.photos.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto pr-1">
                {ownerProfile.photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="rounded-xl overflow-hidden border border-cyan-500/30 bg-black/70"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.label}
                      className="w-full h-32 object-cover"
                    />
                    <div className="px-2 py-1 text-[10px] font-mono text-cyan-200 truncate border-t border-cyan-900/40">
                      {photo.label}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-xl border border-slate-800 bg-black/50 text-center space-y-3">
                <p className="text-xs text-slate-300">
                  No owner photos uploaded yet. Add your photos inside Voice Settings &gt; Owner Memory Vault.
                </p>
                <button
                  onClick={() => {
                    setIsPhotoVaultOpen(false);
                    setIsSettingsOpen(true);
                  }}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-orbitron font-bold text-xs cursor-pointer"
                >
                  OPEN VAULT SETTINGS
                </button>
              </div>
            )}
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
