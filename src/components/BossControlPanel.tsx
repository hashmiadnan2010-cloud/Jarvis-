import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ImagePlus,
  Lock,
  Mic,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { OwnerPhoto, OwnerProfile } from '../types/jarvis';
import { jarvisAudio } from '../utils/audioFx';
import {
  AndroidBackgroundStatus,
  clearOwnerVoiceProfile,
  enrollOwnerVoiceProfile,
  getAndroidBackgroundStatus,
  getStoredOwnerProfile,
  lockDeviceScreen,
  requestAccessibilityAutoSendPermission,
  requestNotificationListenerPermission,
  saveDeviceLockPin,
  saveStoredOwnerProfile,
  setAutoHangupBusyCall,
  setAutoReadNotifications,
  setBusyCallAutoMode,
  setOwnerCommandShieldEnabled,
  setOwnerVoiceLockEnabled,
  testOwnerVoiceMatch,
} from '../utils/androidBridge';

interface BossControlPanelProps {
  ownerProfile: OwnerProfile;
  onUpdateOwnerProfile: (profile: OwnerProfile) => void;
  bgStatus: AndroidBackgroundStatus;
  onRefreshBgStatus: () => void;
  onLockScreenUi?: () => void;
}

export const BossControlPanel: React.FC<BossControlPanelProps> = ({
  ownerProfile,
  onUpdateOwnerProfile,
  bgStatus,
  onRefreshBgStatus,
  onLockScreenUi,
}) => {
  const [profileDraft, setProfileDraft] = useState<OwnerProfile>(ownerProfile);
  const [busyReasonInput, setBusyReasonInput] = useState<string>(
    bgStatus.busyCallReason || 'Hello, boss is busy right now. Boss is outside the home.'
  );
  const [lockPinInput, setLockPinInput] = useState<string>('');
  const [pinSavedMsg, setPinSavedMsg] = useState<string>('');
  const [lockActionMsg, setLockActionMsg] = useState<string>('');
  const [callSavedMsg, setCallSavedMsg] = useState<string>('');
  const [vaultSavedMsg, setVaultSavedMsg] = useState<string>('');
  const [photoLabelInput, setPhotoLabelInput] = useState<string>('');
  const [voiceAuthState, setVoiceAuthState] = useState<{ status: string; message: string }>({
    status: 'idle',
    message: '',
  });

  useEffect(() => {
    setProfileDraft(ownerProfile);
  }, [ownerProfile]);

  useEffect(() => {
    if (bgStatus.busyCallReason) {
      setBusyReasonInput(bgStatus.busyCallReason);
    }
  }, [bgStatus.busyCallReason]);

  useEffect(() => {
    const handleOwnerVoiceEvent = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      const status = String(detail.status || 'idle');
      const message = String(detail.message || '');
      setVoiceAuthState({ status, message });
      onRefreshBgStatus();
      if (status === 'saved') {
        jarvisAudio.playTaskSuccess();
      }
    };
    window.addEventListener('jarvis-owner-voice', handleOwnerVoiceEvent);
    return () => window.removeEventListener('jarvis-owner-voice', handleOwnerVoiceEvent);
  }, [onRefreshBgStatus]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 520;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          const newPhoto: OwnerPhoto = {
            id: `ph-${Date.now()}`,
            label: photoLabelInput.trim() || file.name.replace(/\.[^.]+$/, '') || 'Adnan Photo',
            dataUrl,
            addedAt: new Date().toLocaleDateString(),
          };
          const saved = saveStoredOwnerProfile({
            ...profileDraft,
            photos: [newPhoto, ...(profileDraft.photos || [])].slice(0, 8),
          });
          setProfileDraft(saved);
          onUpdateOwnerProfile(saved);
          setPhotoLabelInput('');
          setVaultSavedMsg('Photo saved to Boss Profile Vault!');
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

  return (
    <div className="space-y-5">
      {/* Top Panel Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-cyan-900/50 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-500/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h2 className="font-orbitron font-bold text-sm sm:text-base tracking-wide text-white flex items-center gap-2">
              BOSS CONTROL, CALL REASON &amp; VOICE SECURITY
            </h2>
            <p className="text-xs text-slate-400 font-mono">
              WhatsApp voice messaging remains active hands-free (&quot;Hey Jarvis WhatsApp Mom: ...&quot;)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              bgStatus.hasOwnerVoiceProfile
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
            }`}
          >
            {bgStatus.hasOwnerVoiceProfile ? 'SIRI VOICE ID ARMED' : 'VOICE ID NOT RECORDED'}
          </span>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Column 1: Auto-Call Reason + Phone Lock Screen Security + Siri Owner Voice Recognition */}
        <div className="space-y-4">
          {/* 1. Call Reason / Auto-Call Handler */}
          <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-950/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-amber-400" />
                <span className="font-orbitron font-bold text-xs text-amber-300 tracking-wide">
                  AUTO CALL HANDLER &amp; BUSY CALL REASON
                </span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-mono text-amber-200">
                <span>{bgStatus.busyCallAutoEnabled ? 'ON' : 'OFF'}</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.busyCallAutoEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBusyCallAutoMode(checked, busyReasonInput);
                    onRefreshBgStatus();
                    setCallSavedMsg(checked ? 'Auto-Call Handler ARMED!' : 'Auto-Call Handler turned OFF.');
                    if (checked) jarvisAudio.playTaskSuccess();
                  }}
                  className="w-4 h-4 accent-amber-400 cursor-pointer"
                />
              </label>
            </div>
            <p className="text-xs text-slate-300">
              When active, JARVIS answers incoming calls on speakerphone and announces your exact call reason cleanly.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Outside Home', full: 'Hello, boss is busy right now. Boss is outside the home.' },
                { label: 'Taking a Bath', full: 'Hello, boss is busy right now. Boss is taking a bath.' },
                { label: 'In a Meeting', full: 'Hello, boss is busy right now. Boss is in a meeting.' },
                { label: 'Driving', full: 'Hello, boss is busy right now. Boss is driving and will call back.' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setBusyReasonInput(preset.full);
                    setBusyCallAutoMode(true, preset.full);
                    onRefreshBgStatus();
                    setCallSavedMsg(`Reason set: "${preset.label}"`);
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-900/35 hover:bg-amber-800/50 border border-amber-600/40 text-[11px] font-mono text-amber-200 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={busyReasonInput}
                onChange={(e) => {
                  setBusyReasonInput(e.target.value);
                  setCallSavedMsg('');
                }}
                placeholder="Type call busy message for callers..."
                className="flex-1 bg-slate-900 border border-amber-900/60 text-xs text-amber-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => {
                  setBusyCallAutoMode(Boolean(bgStatus.busyCallAutoEnabled), busyReasonInput);
                  onRefreshBgStatus();
                  setCallSavedMsg('Call reason saved!');
                  jarvisAudio.playTaskSuccess();
                }}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                SAVE
              </button>
            </div>
            {callSavedMsg && <div className="text-[11px] font-mono text-emerald-300">{callSavedMsg}</div>}

            <div className="pt-2 space-y-2 border-t border-amber-900/30">
              <label className="flex items-center justify-between cursor-pointer text-xs font-mono text-slate-300">
                <span>Auto Hang-Up After Speaking Busy Reason</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.autoHangupAfterBusyCall)}
                  onChange={(e) => {
                    setAutoHangupBusyCall(e.target.checked);
                    onRefreshBgStatus();
                  }}
                  className="w-4 h-4 accent-amber-400 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer text-xs font-mono text-slate-300">
                <span>Auto-Read Important Notifications (Filter OTP/Spam)</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.autoReadNotifications)}
                  onChange={(e) => {
                    setAutoReadNotifications(e.target.checked);
                    onRefreshBgStatus();
                  }}
                  className="w-4 h-4 accent-cyan-400 cursor-pointer"
                />
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playTerminalTick();
                    requestNotificationListenerPermission();
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono cursor-pointer ${
                    bgStatus.hasNotificationListenerPermission
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : 'border-amber-500/40 bg-slate-900 text-amber-200 hover:border-amber-400'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    Smart Notifications:{' '}
                    {bgStatus.isNativeAndroid ? (bgStatus.hasNotificationListenerPermission ? 'GRANTED' : 'ENABLE') : 'APK'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Phone Lock Screen & Voice Lock/Unlock */}
          <div className="p-4 rounded-xl border border-cyan-500/35 bg-black/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400" />
                <span className="font-orbitron font-bold text-xs text-cyan-300 tracking-wide">
                  LOCK SCREEN &amp; VOICE LOCK / UNLOCK
                </span>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  bgStatus.hasDeviceLockPin
                    ? 'border-emerald-500/40 bg-emerald-950/70 text-emerald-300'
                    : 'border-amber-500/40 bg-slate-900 text-amber-300'
                }`}
              >
                {bgStatus.hasDeviceLockPin ? 'PIN SAVED ON DEVICE' : 'PIN NOT SET'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Say <span className="text-cyan-300 font-mono">&quot;Phone lock ho jao&quot;</span> or{' '}
              <span className="text-cyan-300 font-mono">&quot;Lock phone&quot;</span> to lock your screen immediately, or{' '}
              <span className="text-cyan-300 font-mono">&quot;Unlock phone&quot;</span> to unlock with your voice + PIN.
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
                placeholder="Enter device lock PIN (4-8 digits)"
                className="flex-1 bg-slate-900 border border-cyan-900 text-xs text-cyan-200 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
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
                  onRefreshBgStatus();
                  setPinSavedMsg('Lock PIN saved securely on device!');
                  jarvisAudio.playTaskSuccess();
                }}
                className="px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                SAVE PIN
              </button>
            </div>
            {pinSavedMsg && <div className="text-[11px] font-mono text-emerald-300">{pinSavedMsg}</div>}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playHardwareTick();
                  const res = lockDeviceScreen();
                  if (res === 'needs_accessibility') {
                    setLockActionMsg('Enable JARVIS Accessibility Service to lock the Android screen.');
                    requestAccessibilityAutoSendPermission();
                  } else if (res === 'web_simulated') {
                    onLockScreenUi?.();
                    setLockActionMsg('Lock Screen engaged!');
                  } else {
                    setLockActionMsg('Phone screen locked!');
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-red-200 text-xs font-mono font-bold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>LOCK PHONE NOW</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestAccessibilityAutoSendPermission();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                  bgStatus.accessibilityEnabled
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                    : 'border-amber-500/40 bg-slate-900 text-amber-200 hover:border-amber-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Accessibility Lock &amp; Auto-Send:{' '}
                  {bgStatus.isNativeAndroid ? (bgStatus.accessibilityEnabled ? 'ACTIVE' : 'ENABLE') : 'APK'}
                </span>
              </button>
            </div>
            {lockActionMsg && <div className="text-[11px] font-mono text-cyan-300">{lockActionMsg}</div>}
          </div>

          {/* 3. Siri-Style Owner Voice Recognition */}
          <div className="p-4 rounded-xl border border-emerald-500/35 bg-emerald-950/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-orbitron font-bold text-xs text-emerald-300 tracking-wide">
                  SIRI-STYLE OWNER VOICE RECOGNITION
                </span>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  bgStatus.hasOwnerVoiceProfile
                    ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300'
                    : 'border-amber-500/40 bg-slate-900 text-amber-300'
                }`}
              >
                {bgStatus.hasSleepyToneSample
                  ? 'NORMAL + SLEEPY'
                  : bgStatus.hasOwnerVoiceProfile
                  ? `ENROLLED (${bgStatus.ownerVoiceSampleCount || 1})`
                  : 'NOT ENROLLED'}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Siri vocal clarity DSP focuses on Boss Adnan&apos;s voice while clearly listening to everyone. When enrolled,{' '}
              <span className="text-emerald-300 font-semibold">both Lock &amp; Unlock</span> check your voice and reject others with{' '}
              <span className="text-red-300 font-mono">&quot;Owner voice did not match&quot;</span>.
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
                    message: 'Speak clearly for 2.5 seconds: "Hey Jarvis, this is Boss Adnan"...',
                  });
                  enrollOwnerVoiceProfile('normal');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>
                  {voiceAuthState.status === 'listening'
                    ? 'LISTENING...'
                    : bgStatus.hasOwnerVoiceProfile
                    ? 'RE-RECORD NORMAL VOICE'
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
                      message: 'Siri clarity calibration requires the Android APK.',
                    });
                    return;
                  }
                  setVoiceAuthState({
                    status: 'listening',
                    message: 'Speak naturally: "Hey Jarvis, lock and unlock my phone"...',
                  });
                  enrollOwnerVoiceProfile('clarity');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-400/50 bg-emerald-950/60 hover:bg-emerald-900/60 disabled:opacity-50 text-emerald-200 text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>CALIBRATE CLARITY</span>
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
                    message: 'Speak softly in a low/sleepy tone for 2.5 seconds...',
                  });
                  enrollOwnerVoiceProfile('sleepy');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/50 bg-cyan-950/60 hover:bg-cyan-900/60 disabled:opacity-50 text-cyan-200 text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{bgStatus.hasSleepyToneSample ? 'UPDATE LOW TONE' : 'ADD LOW / SLEEPY TONE'}</span>
              </button>
              <button
                type="button"
                disabled={voiceAuthState.status === 'listening'}
                onClick={() => {
                  if (!bgStatus.isNativeAndroid) {
                    setVoiceAuthState({
                      status: 'error',
                      message: 'Owner voice match test requires the Android APK.',
                    });
                    return;
                  }
                  setVoiceAuthState({
                    status: 'listening',
                    message: 'Speak for 2 seconds to test Owner Match vs Stranger...',
                  });
                  testOwnerVoiceMatch();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/50 bg-amber-950/40 hover:bg-amber-900/50 disabled:opacity-50 text-amber-200 text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>TEST OWNER MATCH</span>
              </button>
              {bgStatus.hasOwnerVoiceProfile && (
                <button
                  type="button"
                  onClick={() => {
                    clearOwnerVoiceProfile();
                    onRefreshBgStatus();
                    setVoiceAuthState({ status: 'cleared', message: 'Owner voice profile cleared.' });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-red-500/40 bg-red-950/40 hover:bg-red-900/50 text-red-300 text-xs font-mono cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-2 pt-1 border-t border-emerald-900/30">
              <label className="flex items-center justify-between cursor-pointer text-xs font-mono text-slate-200">
                <span>Owner Voice Required to Lock &amp; Unlock Phone</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.ownerVoiceLockEnabled)}
                  disabled={!bgStatus.hasOwnerVoiceProfile && bgStatus.isNativeAndroid}
                  onChange={(e) => {
                    setOwnerVoiceLockEnabled(e.target.checked);
                    onRefreshBgStatus();
                  }}
                  className="w-4 h-4 accent-emerald-400 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer text-xs font-mono text-slate-200">
                <span>Strict Owner Shield (Others get &quot;Owner did not match&quot;)</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.ownerCommandShieldEnabled)}
                  disabled={!bgStatus.hasOwnerVoiceProfile && bgStatus.isNativeAndroid}
                  onChange={(e) => {
                    setOwnerCommandShieldEnabled(e.target.checked);
                    onRefreshBgStatus();
                  }}
                  className="w-4 h-4 accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>

            {voiceAuthState.message && (
              <div
                className={`text-[11px] font-mono ${
                  voiceAuthState.status === 'error' || voiceAuthState.status === 'mismatch'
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
        </div>

        {/* Column 2: Personal Information, Family Dossier & Photo Vault */}
        <div className="p-4 rounded-xl border border-cyan-500/35 bg-cyan-950/15 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              <span className="font-orbitron font-bold text-xs text-cyan-300 tracking-wide">
                PERSONAL INFORMATION, FAMILY &amp; PHOTO VAULT
              </span>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/30">
              {profileDraft.photos?.length || 0} PHOTOS
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Your complete personal &amp; family dossier is pre-loaded so JARVIS knows everything about you. Update anytime and upload your photos below.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-mono text-slate-400 mb-1 flex items-center gap-1">
                <User className="w-3 h-3 text-cyan-400" /> Full Name (पूरा नाम)
              </label>
              <input
                type="text"
                value={profileDraft.fullName}
                onChange={(e) => {
                  setProfileDraft((p) => ({ ...p, fullName: e.target.value }));
                  setVaultSavedMsg('');
                }}
                className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Family / Khandaan Name (खानदान)
              </label>
              <input
                type="text"
                value={profileDraft.familyName}
                onChange={(e) => {
                  setProfileDraft((p) => ({ ...p, familyName: e.target.value }));
                  setVaultSavedMsg('');
                }}
                className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">
              Father, Brothers, Sisters &amp; Age Order (परिवार)
            </label>
            <textarea
              rows={3}
              value={profileDraft.familyMembers}
              onChange={(e) => {
                setProfileDraft((p) => ({ ...p, familyMembers: e.target.value }));
                setVaultSavedMsg('');
              }}
              className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">
              Age, Date of Birth &amp; Personal Notes (उम्र और जन्मतिथि)
            </label>
            <textarea
              rows={2}
              value={profileDraft.notes}
              onChange={(e) => {
                setProfileDraft((p) => ({ ...p, notes: e.target.value }));
                setVaultSavedMsg('');
              }}
              className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="text-[11px] font-mono text-slate-400 block mb-1">
              Assistant Preferences &amp; Habits
            </label>
            <input
              type="text"
              value={profileDraft.preferences}
              onChange={(e) => {
                setProfileDraft((p) => ({ ...p, preferences: e.target.value }));
                setVaultSavedMsg('');
              }}
              className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Photo Vault Upload & Save */}
          <div className="pt-2 border-t border-cyan-900/40 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={photoLabelInput}
                onChange={(e) => setPhotoLabelInput(e.target.value)}
                placeholder="Photo label (e.g. Adnan Portrait)"
                className="flex-1 min-w-[150px] bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
              />
              <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-xs font-mono font-bold cursor-pointer transition-colors">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>UPLOAD PHOTO</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  const saved = saveStoredOwnerProfile(profileDraft);
                  setProfileDraft(saved);
                  onUpdateOwnerProfile(saved);
                  setVaultSavedMsg('All personal & family info saved!');
                  jarvisAudio.playTaskSuccess();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>SAVE ALL INFO</span>
              </button>
            </div>

            {profileDraft.photos && profileDraft.photos.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {profileDraft.photos.map((ph) => (
                  <div
                    key={ph.id}
                    className="relative group rounded-lg overflow-hidden border border-cyan-500/30 bg-black aspect-square"
                  >
                    <img src={ph.dataUrl} alt={ph.label} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        const next = saveStoredOwnerProfile({
                          ...profileDraft,
                          photos: profileDraft.photos.filter((x) => x.id !== ph.id),
                        });
                        setProfileDraft(next);
                        onUpdateOwnerProfile(next);
                      }}
                      className="absolute top-1 right-1 p-1 rounded bg-black/75 text-red-300 hover:text-red-200 cursor-pointer"
                      title="Remove photo"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <div className="absolute bottom-0 inset-x-0 bg-black/75 px-1.5 py-0.5 text-[10px] font-mono text-cyan-200 truncate">
                      {ph.label}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-dashed border-cyan-900/60 text-center text-xs font-mono text-slate-400">
                No personal photos added yet. Tap &quot;UPLOAD PHOTO&quot; to add your photo.
              </div>
            )}

            {vaultSavedMsg && <div className="text-[11px] font-mono text-emerald-300">{vaultSavedMsg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
