import React, { useState, useEffect } from 'react';
import { Settings, Volume2, Mic, Sparkles, Check, X, Play, Radio, ShieldCheck, Smartphone, BatteryCharging, Layers, Lock, PhoneCall, User, Users, ImagePlus, Trash2, Bell, Globe } from 'lucide-react';
import { OwnerPhoto, OwnerProfile, PersonalityMode, VoiceSettings } from '../types/jarvis';
import { JarvisSpeechEngine, VoiceOption } from '../utils/speech';
import { jarvisAudio } from '../utils/audioFx';
import { getCustomBackendServerUrl, setCustomBackendServerUrl } from '../utils/localCommandParser';
import {
  AndroidBackgroundStatus,
  clearOwnerVoiceProfile,
  enrollOwnerVoiceProfile,
  getAndroidBackgroundStatus,
  getStoredOwnerProfile,
  openAndroidDefaultAssistantSettings,
  openAppBatteryUnrestrictedSettings,
  requestAccessibilityAutoSendPermission,
  requestCoreRuntimePermissions,
  requestDndAccessPermission,
  requestNotificationListenerPermission,
  requestOverlayDisplayPermission,
  requestUnrestrictedBatteryPermission,
  requestWriteSystemSettingsPermission,
  saveDeviceLockPin,
  saveStoredOwnerProfile,
  setAutoHangupBusyCall,
  setAutoReadNotifications,
  setAutoWhatsAppBusyCall,
  setBusyCallAutoMode,
  setBusyCallWhatsAppMessage,
  setOwnerCommandShieldEnabled,
  setOwnerVoiceLockEnabled,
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
  { label: 'Spanish', code: 'es-ES', display: 'Spanish (Español)' },
  { label: 'French', code: 'fr-FR', display: 'French (Français)' },
  { label: 'German', code: 'de-DE', display: 'German (Deutsch)' },
  { label: 'Marathi', code: 'mr-IN', display: 'Marathi (मराठी)' },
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
  const [lockPinInput, setLockPinInput] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState('');
  const [busyReasonInput, setBusyReasonInput] = useState('Hello, boss is busy right now. Boss is outside the home.');
  const [busyWaMsgInput, setBusyWaMsgInput] = useState('Boss abhi busy hain, 5 minute ke baad phone lagao.');
  const [callSectionMsg, setCallSectionMsg] = useState('');
  const [ownerProfile, setOwnerProfile] = useState<OwnerProfile>(() => getStoredOwnerProfile());
  const [vaultSavedMsg, setVaultSavedMsg] = useState('');
  const [photoLabelInput, setPhotoLabelInput] = useState('');
  const [voiceAuthState, setVoiceAuthState] = useState<{ status: string; message: string }>({
    status: 'idle',
    message: '',
  });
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
      setBusyReasonInput(nextStatus.busyCallReason || 'Hello, boss is busy right now. Boss is outside the home.');
      setBusyWaMsgInput(nextStatus.busyCallWhatsAppMessage || 'Boss abhi busy hain, 5 minute ke baad phone lagao.');
      setCallSectionMsg('');
      setOwnerProfile(getStoredOwnerProfile());
      setVaultSavedMsg('');
      setVoiceAuthState({ status: 'idle', message: '' });
      setServerUrlInput(getCustomBackendServerUrl() || nextStatus.customServerUrl || '');
      setServerUrlSavedMsg('');
    }
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const refreshStatus = () => setBgStatus(getAndroidBackgroundStatus());
    const handleOwnerVoiceEvent = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      const status = String(detail.status || 'idle');
      const message = String(detail.message || '');
      setVoiceAuthState({ status, message });
      setBgStatus(getAndroidBackgroundStatus());
      if (status === 'saved') {
        jarvisAudio.playTaskSuccess();
      }
    };
    window.addEventListener('focus', refreshStatus);
    document.addEventListener('visibilitychange', refreshStatus);
    window.addEventListener('jarvis-owner-voice', handleOwnerVoiceEvent);
    return () => {
      window.removeEventListener('focus', refreshStatus);
      document.removeEventListener('visibilitychange', refreshStatus);
      window.removeEventListener('jarvis-owner-voice', handleOwnerVoiceEvent);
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
    saveStoredOwnerProfile(ownerProfile);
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

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          const newPhoto: OwnerPhoto = {
            id: `ph-${Date.now()}`,
            label: photoLabelInput.trim() || file.name.replace(/\.[^.]+$/, '') || 'Owner Photo',
            dataUrl,
            addedAt: new Date().toLocaleDateString(),
          };
          setOwnerProfile((prev) => {
            const updated = saveStoredOwnerProfile({
              ...prev,
              photos: [newPhoto, ...(prev.photos || [])].slice(0, 8),
            });
            return updated;
          });
          setPhotoLabelInput('');
          setVaultSavedMsg('Photo saved to JARVIS Memory Vault!');
          jarvisAudio.playTaskSuccess();
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const testVoiceSpeech = () => {
    jarvisAudio.playWakeWordDetected();
    if (language === 'Hindi') {
      onTestVoice(
        personalityMode === 'friend'
          ? 'अरे दोस्त! मैं जार्विस हूँ, बताओ आज क्या प्लान है?'
          : 'नमस्ते सर, मैं जार्विस हूँ। आपकी क्या सेवा करूँ?'
      );
    } else {
      onTestVoice(
        personalityMode === 'friend'
          ? "Hey buddy! I'm JARVIS, ready to help you out. What's the plan today?"
          : 'Hello sir, I am JARVIS. All systems are online and at your service.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-xl rounded-2xl border border-cyan-500/40 bg-slate-950 p-6 shadow-[0_0_60px_rgba(0,240,255,0.2)] max-h-[90vh] overflow-y-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyan-900/60 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-500/50 flex items-center justify-center">
              <Settings className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h3 className="font-orbitron font-bold text-base text-white">
                JARVIS VOICE & AUTOMATION SETTINGS
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                Default language is English — say "Turn to Hindi" anytime to switch
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Custom Wake Word Setting */}
        <div className="p-4 rounded-xl border border-cyan-500/30 bg-black/60 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-orbitron font-bold text-white flex items-center gap-2">
              <Mic className="w-4 h-4 text-cyan-400" />
              CUSTOM WAKE-WORD (HANDS-FREE ACTIVATION)
            </label>
            <span className="text-[10px] font-mono text-cyan-400">VOICE TRIGGER</span>
          </div>
          <p className="text-xs text-slate-400 font-sans">
            Give any custom name (or comma-separated names like <span className="text-cyan-300 font-mono">Jarvis, Hey Jarvis, Ok Jarvis</span>). Saying that name alone or with <span className="text-cyan-300 font-mono">Hey / Ok / Hi</span> reacts anywhere!
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={wakeWord}
              onChange={(e) => setWakeWord(e.target.value)}
              placeholder="e.g. Jarvis, Hey Jarvis, Ok Jarvis, Friday, Alex"
              className="flex-1 bg-slate-900 border border-cyan-900 text-sm text-cyan-200 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400 tracking-wide"
            />
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap gap-2 pt-1 text-xs font-mono">
            {['Jarvis', 'Hey Jarvis', 'Ok Jarvis', 'Friday', 'Edith', 'Computer'].map((preset) => (
              <button
                key={preset}
                onClick={() => setWakeWord(preset)}
                className={`px-2.5 py-1 rounded border transition-colors ${
                  wakeWord.toLowerCase() === preset.toLowerCase()
                    ? 'border-cyan-400 bg-cyan-950 text-cyan-300 font-bold'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Speech Engine, Language & Voice Selector */}
        <div className="p-4 rounded-xl border border-cyan-500/30 bg-black/60 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-orbitron font-bold text-white flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-cyan-400" />
              VOICE SYNTHESIS & LANGUAGE (TTS)
            </label>
            <button
              onClick={testVoiceSpeech}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-950 border border-cyan-500/50 text-cyan-300 text-xs font-mono hover:bg-cyan-900 transition-colors"
            >
              <Play className="w-3 h-3" />
              <span>TEST ({language.toUpperCase()})</span>
            </button>
          </div>

          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">
              SPOKEN RESPONSE LANGUAGE (DEFAULT: ENGLISH):
            </label>
            <select
              value={language}
              onChange={(e) => {
                const chosen = LANGUAGE_OPTIONS.find((opt) => opt.label === e.target.value);
                if (chosen) {
                  setLanguage(chosen.label);
                  setLanguageCode(chosen.code);
                }
              }}
              className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-200 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code + opt.label} value={opt.label}>
                  {opt.display}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 font-mono mt-1">
              Tip: Just say "Jarvis turn to Hindi" or "Jarvis turn back to English" anytime by voice.
            </p>
          </div>

          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">
              SELECT INSTALLED VOICE ENGINE:
            </label>
            <select
              value={selectedVoiceName}
              onChange={(e) => setSelectedVoiceName(e.target.value)}
              className="w-full bg-slate-900 border border-cyan-900 text-xs text-slate-200 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
            >
              <option value="">Auto Match Active Language ({language})</option>
              {availableVoices.map((v, idx) => (
                <option key={`${v.name}-${v.lang}-${idx}`} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>

          {/* Voice rate & pitch */}
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div>
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                <span>SPEECH SPEED</span>
                <span className="text-cyan-400">{speechRate.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.3"
                step="0.05"
                value={speechRate}
                onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                className="w-full accent-cyan-400 bg-slate-800 h-1.5 rounded-lg"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                <span>VOICE PITCH</span>
                <span className="text-cyan-400">{speechPitch.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.25"
                step="0.05"
                value={speechPitch}
                onChange={(e) => setSpeechPitch(parseFloat(e.target.value))}
                className="w-full accent-cyan-400 bg-slate-800 h-1.5 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Assistant Personality Mode */}
        <div className="p-4 rounded-xl border border-cyan-500/30 bg-black/60 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-orbitron font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              AI PERSONALITY &amp; CONVERSATION TONE
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            {[
              { id: 'balanced', label: 'Sir + Friend', desc: 'Respectful on tasks, friendly in chat' },
              { id: 'friend', label: 'Best Friend', desc: 'Warm, casual & witty buddy tone' },
              { id: 'formal', label: 'Formal Sir', desc: 'Classic Stark AI protocol' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPersonalityMode(mode.id as PersonalityMode)}
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  personalityMode === mode.id
                    ? 'border-cyan-400 bg-cyan-950/70 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-white'
                }`}
              >
                <div className="font-bold text-[11px]">{mode.label}</div>
                <div className="text-[9px] text-slate-400 mt-0.5 leading-tight">{mode.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Behavior Toggles */}
        <div className="space-y-2.5">
          {/* Always-On Google Assistant Style Background Wake-Up */}
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-950/15 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-orbitron font-bold text-emerald-300 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  ALWAYS-ON HOME SCREEN &amp; BACKGROUND MIC
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Active by default. Keeps the steady green mic indicator ON across your Home Screen, YouTube &amp; music apps without interrupting songs — reacting immediately from 1–2m away when you say &quot;{wakeWord || 'Jarvis'}&quot;, and pausing only during calls &amp; screen-off.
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
                className="w-4 h-4 accent-emerald-400 shrink-0 ml-3 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestOverlayDisplayPermission();
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  bgStatus.canDrawOverlays
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    Pop-Up Over Apps
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                    {bgStatus.isNativeAndroid ? (bgStatus.canDrawOverlays ? 'GRANTED' : 'ALLOW') : 'APK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Lets "Hey {wakeWord || 'Jarvis'}" launch JARVIS over other apps
                </div>
              </button>

              <div
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  bgStatus.ignoringBatteryOptimizations && !bgStatus.isBackgroundRestricted
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playTerminalTick();
                    requestUnrestrictedBatteryPermission();
                  }}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                    <span className="flex items-center gap-1">
                      <BatteryCharging className="w-3.5 h-3.5" />
                      Unrestricted BG
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                      {bgStatus.isNativeAndroid
                        ? bgStatus.isBackgroundRestricted
                          ? 'RESTRICTED'
                          : bgStatus.ignoringBatteryOptimizations
                          ? 'ACTIVE'
                          : 'ALLOW'
                        : 'APK'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                    Prevents Samsung/Android from sleeping calls &amp; background voice
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playTerminalTick();
                    openAppBatteryUnrestrictedSettings();
                  }}
                  className="mt-1.5 w-full px-2 py-1 rounded bg-black/50 hover:bg-black/70 border border-amber-500/30 text-[10px] font-mono text-cyan-300 text-center cursor-pointer"
                >
                  Open App Info &rarr; Battery &rarr; Unrestricted
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestAccessibilityAutoSendPermission();
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  bgStatus.accessibilityEnabled
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Direct Auto-Send
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                    {bgStatus.isNativeAndroid ? (bgStatus.accessibilityEnabled ? 'ACTIVE' : 'ENABLE') : 'APK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Auto-sends WhatsApp &amp; Instagram DMs directly without tapping Send
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestDndAccessPermission();
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  bgStatus.hasDndAccess
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5" />
                    Silent / Vibrate
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                    {bgStatus.isNativeAndroid ? (bgStatus.hasDndAccess ? 'GRANTED' : 'ALLOW') : 'APK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Lets JARVIS switch Silent, Vibration &amp; Normal modes directly
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestWriteSystemSettingsPermission();
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  bgStatus.canWriteSettings
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <Settings className="w-3.5 h-3.5" />
                    System Controls
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                    {bgStatus.isNativeAndroid ? (bgStatus.canWriteSettings ? 'GRANTED' : 'ALLOW') : 'APK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Full phone Brightness, Auto-Rotate &amp; System Settings control
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestCoreRuntimePermissions();
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  bgStatus.hasCallPermission && bgStatus.hasContactsPermission && bgStatus.hasMicPermission && bgStatus.hasAnswerCallsPermission
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <Mic className="w-3.5 h-3.5" />
                    Calls &amp; Contacts
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                    {bgStatus.isNativeAndroid
                      ? bgStatus.hasCallPermission && bgStatus.hasContactsPermission && bgStatus.hasAnswerCallsPermission
                        ? 'GRANTED'
                        : 'ALLOW'
                      : 'APK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Direct phone calling, incoming call pickup &amp; real contact lookup
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestNotificationListenerPermission();
                }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  bgStatus.hasNotificationListenerPermission
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/40 bg-slate-900/80 text-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <Bell className="w-3.5 h-3.5" />
                    Smart Notifications
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">
                    {bgStatus.isNativeAndroid ? (bgStatus.hasNotificationListenerPermission ? 'GRANTED' : 'ALLOW') : 'APK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Filters OTP/spam &amp; reads important WhatsApp/SMS messages aloud
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  openAndroidDefaultAssistantSettings();
                }}
                className="p-2.5 rounded-lg border border-cyan-500/40 bg-cyan-950/40 text-cyan-200 hover:border-cyan-400 text-left transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Default Assistant
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/50">OPEN</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-tight">
                  Set JARVIS as default Digital Assistant in Android Settings
                </div>
              </button>
            </div>

            {/* On-Device Phone Lock PIN for Voice Unlock */}
            <div className="p-3 rounded-lg border border-cyan-500/30 bg-black/50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold font-mono text-cyan-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-cyan-400" />
                  PHONE LOCK PIN (VOICE UNLOCK)
                </span>
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                    bgStatus.hasDeviceLockPin
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-amber-300 border border-amber-500/40'
                  }`}
                >
                  {bgStatus.hasDeviceLockPin ? 'SAVED ON DEVICE' : 'NOT SET'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Stored strictly inside your phone's local storage. Say "Hey Jarvis unlock phone" or "lock khol do" to swipe &amp; enter PIN automatically (requires Direct Auto-Send Accessibility).
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={12}
                  value={lockPinInput}
                  onChange={(e) => {
                    setLockPinInput(e.target.value.replace(/\D/g, ''));
                    setPinSavedMsg('');
                  }}
                  placeholder="Enter phone PIN (e.g. 4-8 digits)"
                  className="flex-1 bg-slate-900 border border-cyan-900 text-xs text-cyan-200 px-3 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = lockPinInput.replace(/\D/g, '');
                    if (cleaned.length < 4) {
                      setPinSavedMsg('Enter at least 4 digits');
                      return;
                    }
                    saveDeviceLockPin(cleaned);
                    setLockPinInput('');
                    setBgStatus(getAndroidBackgroundStatus());
                    setPinSavedMsg('PIN saved locally!');
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                >
                  SAVE PIN
                </button>
              </div>
              {pinSavedMsg && <div className="text-[10px] font-mono text-emerald-300">{pinSavedMsg}</div>}
            </div>

            {/* Owner Voice Recognition Lock & Command Shield */}
            <div className="p-3 rounded-lg border border-emerald-500/30 bg-black/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold font-mono text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  OWNER VOICE RECOGNITION (MULTI-TONE)
                </span>
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                    bgStatus.hasOwnerVoiceProfile
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-amber-300 border border-amber-500/40'
                  }`}
                >
                  {bgStatus.hasSleepyToneSample
                    ? 'NORMAL + SLEEPY'
                    : bgStatus.hasOwnerVoiceProfile
                    ? `ENROLLED (${bgStatus.ownerVoiceSampleCount || 1})`
                    : 'NOT ENROLLED'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Enroll both your normal voice and a sleepy/low-tone sample for reliable biometric verification across morning or tired vocal states while blocking unauthorized speakers.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={voiceAuthState.status === 'listening'}
                  onClick={() => {
                    if (!bgStatus.isNativeAndroid) {
                      setVoiceAuthState({
                        status: 'error',
                        message: 'Owner voice biometric recording requires the Android APK.',
                      });
                      return;
                    }
                    setVoiceAuthState({
                      status: 'listening',
                      message: 'Speak clearly for 3 seconds in your normal voice: "Hey Jarvis unlock my phone"...',
                    });
                    enrollOwnerVoiceProfile('normal');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>
                    {voiceAuthState.status === 'listening'
                      ? 'LISTENING (3s)...'
                      : bgStatus.hasOwnerVoiceProfile
                      ? 'RE-RECORD NORMAL'
                      : 'RECORD OWNER VOICE'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={voiceAuthState.status === 'listening'}
                  onClick={() => {
                    if (!bgStatus.isNativeAndroid) {
                      setVoiceAuthState({
                        status: 'error',
                        message: 'Sleepy/low-tone calibration requires the Android APK.',
                      });
                      return;
                    }
                    setVoiceAuthState({
                      status: 'listening',
                      message: 'Speak naturally in a low or sleepy tone for 3 seconds...',
                    });
                    enrollOwnerVoiceProfile('sleepy');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/50 bg-cyan-950/60 hover:bg-cyan-900/60 disabled:opacity-50 text-cyan-200 text-xs font-mono font-bold transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{bgStatus.hasSleepyToneSample ? 'UPDATE SLEEPY TONE' : 'ADD SLEEPY / LOW TONE'}</span>
                </button>

                {bgStatus.hasOwnerVoiceProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      clearOwnerVoiceProfile();
                      setBgStatus(getAndroidBackgroundStatus());
                      setVoiceAuthState({ status: 'cleared', message: 'Owner voice profile cleared.' });
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-red-500/40 bg-red-950/40 hover:bg-red-900/50 text-red-300 text-xs font-mono transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-[11px] font-mono text-slate-200">
                  Only Owner Can Unlock Phone
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.ownerVoiceLockEnabled)}
                  disabled={!bgStatus.hasOwnerVoiceProfile && bgStatus.isNativeAndroid}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOwnerVoiceLockEnabled(checked);
                    setBgStatus(getAndroidBackgroundStatus());
                  }}
                  className="w-4 h-4 accent-emerald-400"
                />
              </label>

              <label className="flex items-center justify-between pt-0.5 cursor-pointer">
                <span className="text-[11px] font-mono text-slate-200">
                  Owner Command Shield (Verify BG Commands)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.ownerCommandShieldEnabled)}
                  disabled={!bgStatus.hasOwnerVoiceProfile && bgStatus.isNativeAndroid}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOwnerCommandShieldEnabled(checked);
                    setBgStatus(getAndroidBackgroundStatus());
                  }}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>

              {voiceAuthState.message && (
                <div
                  className={`text-[10px] font-mono ${
                    voiceAuthState.status === 'error'
                      ? 'text-red-300'
                      : voiceAuthState.status === 'listening'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {voiceAuthState.message}
                </div>
              )}
            </div>

            {/* Automated Call Answer + Caller Speech + Direct WhatsApp Handler */}
            <div className="p-3 rounded-lg border border-amber-500/35 bg-amber-950/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold font-mono text-amber-300 flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
                  AUTO CALL ANSWER + CALLER SPEECH + WHATSAPP
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.busyCallAutoEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBusyCallAutoMode(checked, busyReasonInput);
                    setBusyCallWhatsAppMessage(busyWaMsgInput);
                    setBgStatus(getAndroidBackgroundStatus());
                    setCallSectionMsg(checked ? 'Auto Call Handler ARMED!' : 'Auto Call Handler OFF.');
                    if (checked) jarvisAudio.playTaskSuccess();
                  }}
                  className="w-4 h-4 accent-amber-400 cursor-pointer"
                />
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Call aane par JARVIS call answer karega, caller ko speaker par aapka exact message bolega, call cut hote hi turant WhatsApp direct message bhejega.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Boss outside home', full: 'Hello, boss is busy right now. Boss is outside the home.' },
                  { label: 'Taking a bath', full: 'Hello, boss is busy right now. Boss is taking a bath.' },
                  { label: 'In a meeting', full: 'Hello, boss is busy right now. Boss is in a meeting.' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setBusyReasonInput(preset.full);
                      setBusyCallAutoMode(true, preset.full);
                      setBgStatus(getAndroidBackgroundStatus());
                      setCallSectionMsg(`Saved spoken message: "${preset.label}"`);
                      jarvisAudio.playTaskSuccess();
                    }}
                    className="px-2 py-1 rounded bg-amber-900/30 hover:bg-amber-800/40 border border-amber-700/40 text-[10px] font-mono text-amber-200 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-amber-200/80 block">
                  1. Call Answer Hone Par Caller Ko Kya Bolna Hai (Spoken Message):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={busyReasonInput}
                    onChange={(e) => {
                      setBusyReasonInput(e.target.value);
                      setCallSectionMsg('');
                    }}
                    placeholder="Type exact message to speak to the caller..."
                    className="flex-1 bg-slate-900 border border-amber-900/60 text-xs text-amber-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setBusyCallAutoMode(Boolean(bgStatus.busyCallAutoEnabled), busyReasonInput);
                      setBgStatus(getAndroidBackgroundStatus());
                      setCallSectionMsg('Caller spoken message saved!');
                      jarvisAudio.playTaskSuccess();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                  >
                    SAVE
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-amber-900/30">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[10px] font-mono text-emerald-200">
                    2. Call Hote Hi Direct WhatsApp Message Bhejein
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(bgStatus.autoWhatsAppAfterBusyCall)}
                    onChange={(e) => {
                      setAutoWhatsAppBusyCall(e.target.checked);
                      setBgStatus(getAndroidBackgroundStatus());
                      if (e.target.checked) jarvisAudio.playTaskSuccess();
                    }}
                    className="w-3.5 h-3.5 accent-emerald-400 cursor-pointer"
                  />
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={busyWaMsgInput}
                    onChange={(e) => {
                      setBusyWaMsgInput(e.target.value);
                      setCallSectionMsg('');
                    }}
                    placeholder="Direct WhatsApp message to send to caller..."
                    className="flex-1 bg-slate-900 border border-emerald-900/60 text-xs text-emerald-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setBusyCallWhatsAppMessage(busyWaMsgInput);
                      setAutoWhatsAppBusyCall(true);
                      setBgStatus(getAndroidBackgroundStatus());
                      setCallSectionMsg('WhatsApp direct message saved!');
                      jarvisAudio.playTaskSuccess();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                  >
                    SAVE WA
                  </button>
                </div>
              </div>

              {callSectionMsg && (
                <div className="text-[10px] font-mono text-emerald-300">{callSectionMsg}</div>
              )}

              <div className="pt-1 space-y-1.5 border-t border-amber-900/30">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[10px] font-mono text-slate-300">
                    Auto Hang-Up After Speaking Message
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(bgStatus.autoHangupAfterBusyCall)}
                    onChange={(e) => {
                      setAutoHangupBusyCall(e.target.checked);
                      setBgStatus(getAndroidBackgroundStatus());
                    }}
                    className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[10px] font-mono text-slate-300">
                    Auto-Read Important Incoming Notifications (Filter OTP/Spam)
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(bgStatus.autoReadNotifications)}
                    onChange={(e) => {
                      setAutoReadNotifications(e.target.checked);
                      setBgStatus(getAndroidBackgroundStatus());
                    }}
                    className="w-3.5 h-3.5 accent-cyan-400 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Owner Personal, Family/Khandaan & Photos Vault */}
            <div className="p-3 rounded-lg border border-cyan-500/35 bg-cyan-950/15 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold font-mono text-cyan-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-400" />
                  OWNER MEMORY VAULT (NAME, KHANDAAN &amp; PHOTOS)
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                  {ownerProfile.photos?.length || 0} PHOTOS
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                Store your full name, family/khandaan name, family members, habits, and personal photos so JARVIS remembers everything about you and your family.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-mono text-slate-400 block mb-0.5 flex items-center gap-1">
                    <User className="w-3 h-3 text-cyan-400" /> Your Full Name
                  </label>
                  <input
                    type="text"
                    value={ownerProfile.fullName}
                    onChange={(e) => setOwnerProfile((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="e.g. Arhaan Khan"
                    className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-slate-400 block mb-0.5">
                    Family / Khandaan Name
                  </label>
                  <input
                    type="text"
                    value={ownerProfile.familyName}
                    onChange={(e) => setOwnerProfile((p) => ({ ...p, familyName: e.target.value }))}
                    placeholder="e.g. Khan Khandaan / Sharma Family"
                    className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-mono text-slate-400 block mb-0.5">
                  Family Members &amp; Relations
                </label>
                <input
                  type="text"
                  value={ownerProfile.familyMembers}
                  onChange={(e) => setOwnerProfile((p) => ({ ...p, familyMembers: e.target.value }))}
                  placeholder="e.g. Dad: Imran, Mom: Ayesha, Brother: Zaid"
                  className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-mono text-slate-400 block mb-0.5">
                    Habits / Preferences / Style
                  </label>
                  <input
                    type="text"
                    value={ownerProfile.preferences}
                    onChange={(e) => setOwnerProfile((p) => ({ ...p, preferences: e.target.value }))}
                    placeholder="e.g. Coffee lover, coding late night, Hindi music"
                    className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-slate-400 block mb-0.5">
                    Personal Bio / Extra Info
                  </label>
                  <input
                    type="text"
                    value={ownerProfile.notes}
                    onChange={(e) => setOwnerProfile((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="e.g. Birthday 14 Aug, City: Hyderabad"
                    className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Photo Vault Upload & Strip */}
              <div className="pt-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={photoLabelInput}
                    onChange={(e) => setPhotoLabelInput(e.target.value)}
                    placeholder="Photo label (optional, e.g. My Portrait)"
                    className="flex-1 min-w-[140px] bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                  />
                  <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-xs font-mono font-bold cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>ADD MY PHOTO</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const saved = saveStoredOwnerProfile(ownerProfile);
                      setOwnerProfile(saved);
                      setVaultSavedMsg('Owner profile & family vault saved!');
                      jarvisAudio.playTaskSuccess();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                  >
                    SAVE INFO
                  </button>
                </div>

                {ownerProfile.photos && ownerProfile.photos.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {ownerProfile.photos.map((ph) => (
                      <div key={ph.id} className="relative group rounded-lg overflow-hidden border border-cyan-500/30 bg-black aspect-square">
                        <img src={ph.dataUrl} alt={ph.label} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            const next = saveStoredOwnerProfile({
                              ...ownerProfile,
                              photos: ownerProfile.photos.filter((x) => x.id !== ph.id),
                            });
                            setOwnerProfile(next);
                          }}
                          className="absolute top-1 right-1 p-1 rounded bg-black/75 text-red-300 hover:text-red-200 opacity-85 hover:opacity-100 cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <div className="absolute bottom-0 inset-x-0 bg-black/75 px-1 py-0.5 text-[9px] font-mono text-cyan-200 truncate">
                          {ph.label}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {vaultSavedMsg && <div className="text-[10px] font-mono text-emerald-300">{vaultSavedMsg}</div>}
            </div>

            {/* Cloud AI Backend URL Override (Useful if AI Studio Share URL rotates) */}
            <div className="p-3 rounded-lg border border-sky-500/35 bg-sky-950/15 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold font-mono text-sky-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-sky-400" />
                  CLOUD AI &amp; LENS SERVER URL (OPTIONAL)
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-tight">
                If Lens or Search shows server unavailable on your APK, paste your active Share URL (`https://...run.app`) here without rebuilding the APK.
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={serverUrlInput}
                  onChange={(e) => {
                    setServerUrlInput(e.target.value);
                    setServerUrlSavedMsg('');
                  }}
                  placeholder="https://ais-pre-....run.app"
                  className="flex-1 bg-slate-900 border border-sky-900/60 text-xs text-sky-100 px-2.5 py-1.5 rounded-lg font-mono focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const savedUrl = setCustomBackendServerUrl(serverUrlInput);
                    setServerUrlInput(savedUrl);
                    setServerUrlSavedMsg(savedUrl ? 'Cloud server URL saved!' : 'Reset to built-in default URL.');
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                >
                  SAVE
                </button>
              </div>
              {serverUrlSavedMsg && (
                <div className="text-[10px] font-mono text-emerald-300">{serverUrlSavedMsg}</div>
              )}
            </div>
          </div>

          {/* Background Active Mode */}
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-black/40 cursor-pointer hover:border-slate-700">
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                Run JARVIS Foreground Service in Background
              </div>
              <div className="text-[11px] text-slate-400">
                Keep Android Foreground Service &amp; voice standby active while using WhatsApp, YouTube, or Spotify
              </div>
            </div>
            <input
              type="checkbox"
              checked={backgroundMode}
              onChange={(e) => setBackgroundMode(e.target.checked)}
              className="w-4 h-4 accent-emerald-400"
            />
          </label>

          {/* Spoken Voice Reply */}
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-black/40 cursor-pointer hover:border-slate-700">
            <div>
              <div className="text-xs font-bold text-white">Speak Voice Replies Aloud</div>
              <div className="text-[11px] text-slate-400">
                Jarvis speaks replies in English by default, or in Hindi/other language when switched
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoSpeakHindi}
              onChange={(e) => setAutoSpeakHindi(e.target.checked)}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          {/* Auto Open WhatsApp */}
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-black/40 cursor-pointer hover:border-slate-700">
            <div>
              <div className="text-xs font-bold text-white">Direct Phone App / WhatsApp Launch</div>
              <div className="text-[11px] text-slate-400">
                Open WhatsApp, YouTube, Spotify &amp; Dialer directly on your device
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoOpenWhatsApp}
              onChange={(e) => setAutoOpenWhatsApp(e.target.checked)}
              className="w-4 h-4 accent-emerald-400"
            />
          </label>

          {/* Sound Effects */}
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-800 bg-black/40 cursor-pointer hover:border-slate-700">
            <div>
              <div className="text-xs font-bold text-white">Synthesized Sci-Fi Sound FX</div>
              <div className="text-[11px] text-slate-400">
                Arc reactor chimes, wake-word alerts, and dispatch sounds
              </div>
            </div>
            <input
              type="checkbox"
              checked={soundEffects}
              onChange={(e) => setSoundEffects(e.target.checked)}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-mono text-slate-400 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-orbitron font-bold text-black transition-colors shadow-[0_0_20px_rgba(0,240,255,0.4)]"
          >
            <Check className="w-4 h-4" />
            <span>SAVE PREFERENCES</span>
          </button>
        </div>
      </div>
    </div>
  );
};
