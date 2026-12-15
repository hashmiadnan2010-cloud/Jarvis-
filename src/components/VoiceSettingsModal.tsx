import React, { useState, useEffect } from 'react';
import {
  Settings,
  Volume2,
  Mic,
  Sparkles,
  Check,
  X,
  Play,
  Radio,
  ShieldCheck,
  Smartphone,
  BatteryCharging,
  Layers,
  Bell,
  Globe,
} from 'lucide-react';
import { PersonalityMode, VoiceSettings } from '../types/jarvis';
import { JarvisSpeechEngine, VoiceOption } from '../utils/speech';
import { jarvisAudio } from '../utils/audioFx';
import { getCustomBackendServerUrl, setCustomBackendServerUrl } from '../utils/localCommandParser';
import {
  AndroidBackgroundStatus,
  getAndroidBackgroundStatus,
  openAndroidDefaultAssistantSettings,
  openAppBatteryUnrestrictedSettings,
  requestAccessibilityAutoSendPermission,
  requestCoreRuntimePermissions,
  requestDndAccessPermission,
  requestNotificationListenerPermission,
  requestOverlayDisplayPermission,
  requestUnrestrictedBatteryPermission,
  requestWriteSystemSettingsPermission,
} from '../utils/androidBridge';

interface VoiceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: VoiceSettings;
  onSaveSettings: (settings: VoiceSettings) => void;
  onTestVoice: (text: string) => void;
}

const LANGUAGE_OPTIONS = [
  { label: 'English', code: 'en-US', display: 'English (Default)' },
  { label: 'Hindi', code: 'hi-IN', display: 'Hindi (हिंदी)' },
  { label: 'Marathi', code: 'mr-IN', display: 'Marathi (मराठी)' },
  { label: 'Spanish', code: 'es-ES', display: 'Spanish (Español)' },
  { label: 'French', code: 'fr-FR', display: 'French (Français)' },
  { label: 'German', code: 'de-DE', display: 'German (Deutsch)' },
  { label: 'Tamil', code: 'ta-IN', display: 'Tamil (தமிழ்)' },
  { label: 'Telugu', code: 'te-IN', display: 'Telugu (తెలుగు)' },
  { label: 'Bengali', code: 'bn-IN', display: 'Bengali (বাংলা)' },
  { label: 'Punjabi', code: 'pa-IN', display: 'Punjabi (ਪੰਜਾਬੀ)' },
  { label: 'Japanese', code: 'ja-JP', display: 'Japanese (日本語)' },
  { label: 'Arabic', code: 'ar-SA', display: 'Arabic (العربية)' },
];

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  onTestVoice,
}) => {
  const [wakeWord, setWakeWord] = useState(settings.wakeWord);
  const [speechRate, setSpeechRate] = useState(settings.speechRate);
  const [speechPitch, setSpeechPitch] = useState(settings.speechPitch);
  const [autoSpeakHindi, setAutoSpeakHindi] = useState(settings.autoSpeakHindi);
  const [autoOpenWhatsApp, setAutoOpenWhatsApp] = useState(settings.autoOpenWhatsApp);
  const [soundEffects, setSoundEffects] = useState(settings.soundEffects);
  const [backgroundMode, setBackgroundMode] = useState(settings.backgroundMode ?? true);
  const [alwaysOnWakeWord, setAlwaysOnWakeWord] = useState(settings.alwaysOnWakeWord ?? true);
  const [personalityMode, setPersonalityMode] = useState<PersonalityMode>(settings.personalityMode || 'balanced');
  const [language, setLanguage] = useState<string>(settings.language || 'English');
  const [languageCode, setLanguageCode] = useState<string>(settings.languageCode || 'en-US');
  const [selectedVoiceName, setSelectedVoiceName] = useState(settings.preferredHindiVoiceName || '');
  const [availableVoices, setAvailableVoices] = useState<VoiceOption[]>([]);
  const [bgStatus, setBgStatus] = useState<AndroidBackgroundStatus>(() => getAndroidBackgroundStatus());
  const [serverUrlInput, setServerUrlInput] = useState<string>(() => getCustomBackendServerUrl());
  const [serverUrlSavedMsg, setServerUrlSavedMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setWakeWord(settings.wakeWord);
      setSpeechRate(settings.speechRate);
      setSpeechPitch(settings.speechPitch);
      setAutoSpeakHindi(settings.autoSpeakHindi);
      setAutoOpenWhatsApp(settings.autoOpenWhatsApp);
      setSoundEffects(settings.soundEffects);
      setBackgroundMode(settings.backgroundMode ?? true);
      setAlwaysOnWakeWord(settings.alwaysOnWakeWord ?? true);
      setPersonalityMode(settings.personalityMode || 'balanced');
      setLanguage(settings.language || 'English');
      setLanguageCode(settings.languageCode || 'en-US');
      setSelectedVoiceName(settings.preferredHindiVoiceName || '');
      const nextStatus = getAndroidBackgroundStatus();
      setBgStatus(nextStatus);
      setServerUrlInput(getCustomBackendServerUrl() || nextStatus.customServerUrl || '');
      setServerUrlSavedMsg('');
    }
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const refreshStatus = () => setBgStatus(getAndroidBackgroundStatus());
    window.addEventListener('focus', refreshStatus);
    document.addEventListener('visibilitychange', refreshStatus);
    return () => {
      window.removeEventListener('focus', refreshStatus);
      document.removeEventListener('visibilitychange', refreshStatus);
    };
  }, [isOpen]);

  useEffect(() => {
    JarvisSpeechEngine.getAvailableVoices().then((voices) => {
      setAvailableVoices(voices);
    });
  }, []);

  if (!isOpen) return null;

  const handleSave = () => {
    setCustomBackendServerUrl(serverUrlInput);
    onSaveSettings({
      wakeWord: wakeWord.trim() || 'Jarvis',
      speechRate,
      speechPitch,
      autoSpeakHindi,
      autoOpenWhatsApp,
      soundEffects,
      backgroundMode,
      alwaysOnWakeWord,
      personalityMode,
      language,
      languageCode,
      preferredHindiVoiceName: selectedVoiceName,
      continuousListening: settings.continuousListening,
    });
    jarvisAudio.playTaskSuccess();
    onClose();
  };

  const testVoiceSpeech = () => {
    jarvisAudio.playWakeWordDetected();
    if (language === 'Hindi') {
      onTestVoice(
        personalityMode === 'friend'
          ? 'अरे दोस्त! मैं जार्विस हूँ, बताओ आज क्या प्लान है?'
          : 'नमस्ते सर, मैं जार्विस हूँ। आपकी क्या सेवा करूँ?'
      );
    } else if (language === 'Marathi') {
      onTestVoice('नमस्कार सर, मी जार्विस आहे. आज मी तुमची काय मदत करू शकतो?');
    } else {
      onTestVoice(
        personalityMode === 'friend'
          ? "Hey buddy! I'm Jarvis AI, ready to help you out. What's the plan today?"
          : 'Hello sir, I am Jarvis AI. All systems are online and at your service.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-xl rounded-2xl border border-white/20 bg-[#080B11] p-5 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.85)] max-h-[90vh] overflow-y-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5 text-slate-100" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Voice &amp; AI Settings</h3>
              <p className="text-xs text-slate-400">
                Wake word, voice clarity, language, personality &amp; device permissions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Custom Wake Word */}
        <div className="glass-silver-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-white flex items-center gap-2">
              <Mic className="w-4 h-4 text-slate-200" />
              <span>Wake Word (Hands-Free Trigger)</span>
            </label>
          </div>
          <input
            type="text"
            value={wakeWord}
            onChange={(e) => setWakeWord(e.target.value)}
            placeholder="e.g. Jarvis, Hey Jarvis, Ok Jarvis"
            className="w-full min-h-[44px] bg-black/55 border border-white/15 text-sm text-white px-3.5 rounded-xl focus:outline-none focus:border-white/40"
          />
          <div className="flex flex-wrap gap-2 pt-1 text-xs">
            {['Jarvis', 'Hey Jarvis', 'Ok Jarvis', 'Friday', 'Computer'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setWakeWord(preset)}
                className={`min-h-[38px] px-3 rounded-xl border transition-colors cursor-pointer ${
                  wakeWord.toLowerCase() === preset.toLowerCase()
                    ? 'border-white bg-white text-black font-bold'
                    : 'border-white/15 bg-black/45 text-slate-300 hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Speech Engine, Language & Voice Clarity */}
        <div className="glass-silver-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-white flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-slate-200" />
              <span>Voice Engine &amp; Language</span>
            </label>
            <button
              type="button"
              onClick={testVoiceSpeech}
              className="min-h-[38px] flex items-center gap-1.5 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Test Voice</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Spoken Language</label>
              <select
                value={language}
                onChange={(e) => {
                  const chosen = LANGUAGE_OPTIONS.find((opt) => opt.label === e.target.value);
                  if (chosen) {
                    setLanguage(chosen.label);
                    setLanguageCode(chosen.code);
                  }
                }}
                className="w-full min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code + opt.label} value={opt.label}>
                    {opt.display}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Installed Voice</label>
              <select
                value={selectedVoiceName}
                onChange={(e) => setSelectedVoiceName(e.target.value)}
                className="w-full min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
              >
                <option value="">Auto Match ({language})</option>
                {availableVoices.map((v, idx) => (
                  <option key={`${v.name}-${v.lang}-${idx}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Response Speed</span>
                <span className="text-white font-mono">{speechRate.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.35"
                step="0.05"
                value={speechRate}
                onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                className="w-full accent-white bg-slate-800 h-2 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Voice Pitch</span>
                <span className="text-white font-mono">{speechPitch.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.25"
                step="0.05"
                value={speechPitch}
                onChange={(e) => setSpeechPitch(parseFloat(e.target.value))}
                className="w-full accent-white bg-slate-800 h-2 rounded-lg cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Personality Mode */}
        <div className="glass-silver-card rounded-2xl p-4 space-y-2.5">
          <label className="text-xs font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-slate-200" />
            <span>AI Tone &amp; Personality</span>
          </label>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { id: 'balanced', label: 'Sir + Friend', desc: 'Crisp & friendly' },
              { id: 'friend', label: 'Best Friend', desc: 'Casual & warm' },
              { id: 'formal', label: 'Formal Sir', desc: 'Classic butler' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPersonalityMode(mode.id as PersonalityMode)}
                className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  personalityMode === mode.id
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-black/45 text-slate-300 hover:text-white'
                }`}
              >
                <div className="font-bold text-xs">{mode.label}</div>
                <div
                  className={`text-[10px] mt-0.5 ${
                    personalityMode === mode.id ? 'text-slate-700' : 'text-slate-400'
                  }`}
                >
                  {mode.desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Always-On Mic & System Permissions */}
        <div className="glass-silver-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>Always-On Background Mic</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Stays ready on Home Screen, YouTube &amp; music without blocking playback
              </p>
            </div>
            <input
              type="checkbox"
              checked={alwaysOnWakeWord}
              onChange={(e) => {
                const checked = e.target.checked;
                setAlwaysOnWakeWord(checked);
                if (checked) setBackgroundMode(true);
              }}
              className="w-5 h-5 accent-emerald-400 shrink-0 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestOverlayDisplayPermission();
              }}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.canDrawOverlays
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" /> Pop-Up Over Apps
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid ? (bgStatus.canDrawOverlays ? 'Granted' : 'Allow') : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestUnrestrictedBatteryPermission();
              }}
              onDoubleClick={() => openAppBatteryUnrestrictedSettings()}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.ignoringBatteryOptimizations && !bgStatus.isBackgroundRestricted
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <BatteryCharging className="w-3.5 h-3.5" /> Unrestricted BG
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid
                    ? bgStatus.ignoringBatteryOptimizations && !bgStatus.isBackgroundRestricted
                      ? 'Active'
                      : 'Allow'
                    : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestAccessibilityAutoSendPermission();
              }}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.accessibilityEnabled
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Direct Auto-Send
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid ? (bgStatus.accessibilityEnabled ? 'Active' : 'Enable') : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestDndAccessPermission();
              }}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.hasDndAccess
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" /> Silent / Vibrate
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid ? (bgStatus.hasDndAccess ? 'Granted' : 'Allow') : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestWriteSystemSettingsPermission();
              }}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.canWriteSettings
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5" /> System Controls
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid ? (bgStatus.canWriteSettings ? 'Granted' : 'Allow') : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestCoreRuntimePermissions();
              }}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.hasCallPermission &&
                bgStatus.hasContactsPermission &&
                bgStatus.hasMicPermission &&
                bgStatus.hasAnswerCallsPermission
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5" /> Calls &amp; Contacts
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid
                    ? bgStatus.hasCallPermission &&
                      bgStatus.hasContactsPermission &&
                      bgStatus.hasAnswerCallsPermission
                      ? 'Granted'
                      : 'Allow'
                    : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestNotificationListenerPermission();
              }}
              className={`min-h-[48px] p-2.5 rounded-xl border text-left cursor-pointer ${
                bgStatus.hasNotificationListenerPermission
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/40 bg-black/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" /> Smart Alerts
                </span>
                <span className="text-[10px]">
                  {bgStatus.isNativeAndroid ? (bgStatus.hasNotificationListenerPermission ? 'Granted' : 'Allow') : 'APK'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                openAndroidDefaultAssistantSettings();
              }}
              className="min-h-[48px] p-2.5 rounded-xl border border-white/20 bg-white/8 text-white text-left cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Default Assistant
                </span>
                <span className="text-[10px] text-slate-300">Open</span>
              </div>
            </button>
          </div>
        </div>

        {/* Cloud Server Override */}
        <div className="glass-silver-card rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Globe className="w-4 h-4 text-slate-300" />
            <span>Cloud AI &amp; Lens Server URL (Optional)</span>
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              value={serverUrlInput}
              onChange={(e) => {
                setServerUrlInput(e.target.value);
                setServerUrlSavedMsg('');
              }}
              placeholder="https://ais-pre-....run.app"
              className="flex-1 min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl font-mono focus:outline-none focus:border-white/40"
            />
            <button
              type="button"
              onClick={() => {
                const savedUrl = setCustomBackendServerUrl(serverUrlInput);
                setServerUrlInput(savedUrl);
                setServerUrlSavedMsg(savedUrl ? 'Cloud URL saved!' : 'Reset to default URL.');
                jarvisAudio.playTaskSuccess();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold cursor-pointer"
            >
              Save
            </button>
          </div>
          {serverUrlSavedMsg && <div className="text-xs text-emerald-300">{serverUrlSavedMsg}</div>}
        </div>

        {/* Core Audio & Service Toggles */}
        <div className="space-y-2">
          <label className="min-h-[48px] flex items-center justify-between p-3 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-400" /> Run Background Service
              </div>
              <div className="text-[11px] text-slate-400">Keep voice standby active over other apps</div>
            </div>
            <input
              type="checkbox"
              checked={backgroundMode}
              onChange={(e) => setBackgroundMode(e.target.checked)}
              className="w-5 h-5 accent-emerald-400 cursor-pointer"
            />
          </label>

          <label className="min-h-[48px] flex items-center justify-between p-3 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">Speak Voice Replies Aloud</div>
              <div className="text-[11px] text-slate-400">Read responses clearly via voice synthesis</div>
            </div>
            <input
              type="checkbox"
              checked={autoSpeakHindi}
              onChange={(e) => setAutoSpeakHindi(e.target.checked)}
              className="w-5 h-5 accent-white cursor-pointer"
            />
          </label>

          <label className="min-h-[48px] flex items-center justify-between p-3 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">Direct Phone App Launch</div>
              <div className="text-[11px] text-slate-400">Open WhatsApp, YouTube, Spotify &amp; Dialer directly</div>
            </div>
            <input
              type="checkbox"
              checked={autoOpenWhatsApp}
              onChange={(e) => setAutoOpenWhatsApp(e.target.checked)}
              className="w-5 h-5 accent-white cursor-pointer"
            />
          </label>

          <label className="min-h-[48px] flex items-center justify-between p-3 rounded-xl border border-white/10 bg-white/5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">HUD Sound Effects</div>
              <div className="text-[11px] text-slate-400">Wake chimes and subtle confirmation ticks</div>
            </div>
            <input
              type="checkbox"
              checked={soundEffects}
              onChange={(e) => setSoundEffects(e.target.checked)}
              className="w-5 h-5 accent-white cursor-pointer"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-white/10 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[44px] flex items-center gap-2 px-5 rounded-xl bg-white hover:bg-slate-200 text-xs font-bold text-black transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Save Voice Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
};
