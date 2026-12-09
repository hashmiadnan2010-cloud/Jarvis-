import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  ImagePlus,
  LayoutGrid,
  Lock,
  MessageSquare,
  Mic,
  PhoneCall,
  Plus,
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
  ScheduledReminderItem,
  clearOwnerVoiceProfile,
  deleteNativeReminder,
  enrollOwnerVoiceProfile,
  getNativeScheduledReminders,
  getStoredOwnerProfile,
  lockDeviceScreen,
  pinJarvisHomeWidget,
  requestAccessibilityAutoSendPermission,
  requestNotificationListenerPermission,
  saveDeviceLockPin,
  saveStoredOwnerProfile,
  scheduleNativeReminder,
  setAutoHangupBusyCall,
  setAutoReadNotifications,
  setAutoWhatsAppBusyCall,
  setBusyCallAutoMode,
  setBusyCallWhatsAppMessage,
  setOwnerCommandShieldEnabled,
  setOwnerVoiceLockEnabled,
  setProactiveCoachConfig,
  testOwnerVoiceMatch,
  testProactiveCoachNow,
} from '../utils/androidBridge';

interface BossControlPanelProps {
  ownerProfile: OwnerProfile;
  onUpdateOwnerProfile: (profile: OwnerProfile) => void;
  bgStatus: AndroidBackgroundStatus;
  onRefreshBgStatus: () => void;
  onLockScreenUi?: () => void;
}

const VOICE_MATCH_STEPS: Array<{
  stepKey: 'step1' | 'step2' | 'step3';
  stepNum: number;
  title: string;
  phrase: string;
}> = [
  { stepKey: 'step1', stepNum: 1, title: 'Step 1: Wake Word Calibration', phrase: 'Hey Jarvis' },
  { stepKey: 'step2', stepNum: 2, title: 'Step 2: Screen Lock Phrase', phrase: 'Ok Jarvis, phone lock ho jao' },
  { stepKey: 'step3', stepNum: 3, title: 'Step 3: Screen Unlock Phrase', phrase: 'Jarvis, phone unlock karo' },
];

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
  const [waFollowUpMsg, setWaFollowUpMsg] = useState<string>(
    bgStatus.busyCallWhatsAppMessage || 'Boss abhi busy hain, 5 minute ke baad phone lagao.'
  );
  const [lockPinInput, setLockPinInput] = useState<string>('');
  const [pinSavedMsg, setPinSavedMsg] = useState<string>('');
  const [lockActionMsg, setLockActionMsg] = useState<string>('');
  const [callSavedMsg, setCallSavedMsg] = useState<string>('');
  const [vaultSavedMsg, setVaultSavedMsg] = useState<string>('');
  const [photoLabelInput, setPhotoLabelInput] = useState<string>('');

  // Guided 3-step Voice Match Wizard state + live audio level
  const [wizardStep, setWizardStep] = useState<number>(() => {
    const cnt = bgStatus.ownerVoiceSampleCount || 0;
    if (cnt >= 3) return 3;
    if (cnt === 2) return 3;
    if (cnt === 1) return 2;
    return 1;
  });
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [voiceAuthState, setVoiceAuthState] = useState<{ status: string; message: string }>({
    status: 'idle',
    message: '',
  });
  const [voiceLevel, setVoiceLevel] = useState<{ level: number; phase: string }>({
    level: 0,
    phase: 'idle',
  });

  // Proactive Screen-Time & Study Coach state
  const [coachEnabled, setCoachEnabled] = useState<boolean>(bgStatus.proactiveCoachEnabled !== false);
  const [breakMinutes, setBreakMinutes] = useState<number>(bgStatus.screenBreakMinutes || 25);
  const [breakMessage, setBreakMessage] = useState<string>(
    bgStatus.screenBreakMessage || 'Sir, aapka screen time badh gaya hai. Thoda aankhon ko aaram dein aur paani pi lijiye.'
  );
  const [customSuggestions, setCustomSuggestions] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(bgStatus.customSuggestionsJson || '[]');
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {}
    return ['Padhai par dhyaan do, kal exam ki taiyari karni hai', 'Paani piyo aur 5 minute stretch karo'];
  });
  const [newSuggestionInput, setNewSuggestionInput] = useState<string>('');
  const [coachSavedMsg, setCoachSavedMsg] = useState<string>('');
  const [widgetPinMsg, setWidgetPinMsg] = useState<string>('');

  // Scheduled Reminders & Routines state
  const [reminders, setReminders] = useState<ScheduledReminderItem[]>(() => getNativeScheduledReminders());
  const [remTextInput, setRemTextInput] = useState<string>('');
  const [remTimeInput, setRemTimeInput] = useState<string>('18:00');
  const [remDailyInput, setRemDailyInput] = useState<boolean>(false);
  const [remSavedMsg, setRemSavedMsg] = useState<string>('');

  const refreshReminders = useCallback(() => {
    setReminders(getNativeScheduledReminders());
  }, []);

  useEffect(() => {
    setProfileDraft(ownerProfile);
  }, [ownerProfile]);

  useEffect(() => {
    if (bgStatus.busyCallReason) {
      setBusyReasonInput(bgStatus.busyCallReason);
    }
    if (bgStatus.busyCallWhatsAppMessage) {
      setWaFollowUpMsg(bgStatus.busyCallWhatsAppMessage);
    }
    setCoachEnabled(bgStatus.proactiveCoachEnabled !== false);
    if (bgStatus.screenBreakMinutes) setBreakMinutes(bgStatus.screenBreakMinutes);
    if (bgStatus.screenBreakMessage) setBreakMessage(bgStatus.screenBreakMessage);
    try {
      const parsed = JSON.parse(bgStatus.customSuggestionsJson || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) {
        setCustomSuggestions(parsed.map(String).filter(Boolean));
      }
    } catch {}
  }, [
    bgStatus.busyCallReason,
    bgStatus.busyCallWhatsAppMessage,
    bgStatus.proactiveCoachEnabled,
    bgStatus.screenBreakMinutes,
    bgStatus.screenBreakMessage,
    bgStatus.customSuggestionsJson,
  ]);

  useEffect(() => {
    const handleOwnerVoiceEvent = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      const status = String(detail.status || 'idle');
      const message = String(detail.message || '');
      setVoiceAuthState({ status, message });
      onRefreshBgStatus();
      if (status === 'saved') {
        jarvisAudio.playTaskSuccess();
        setVoiceLevel({ level: 0, phase: 'idle' });
        if (/step\s*1/i.test(message)) {
          setCompletedSteps((p) => ({ ...p, step1: true }));
          setWizardStep(2);
        } else if (/step\s*2/i.test(message)) {
          setCompletedSteps((p) => ({ ...p, step1: true, step2: true }));
          setWizardStep(3);
        } else if (/voice\s*match\s*complete|step\s*3/i.test(message)) {
          setCompletedSteps((p) => ({ ...p, step1: true, step2: true, step3: true }));
          setWizardStep(3);
        }
      } else if (status === 'failed' || status === 'error' || status === 'matched' || status === 'mismatch') {
        setVoiceLevel({ level: 0, phase: 'idle' });
      }
    };
    const handleVoiceLevel = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      setVoiceLevel({
        level: Math.max(0, Math.min(100, Number(detail.level || 0))),
        phase: String(detail.phase || 'idle'),
      });
    };
    window.addEventListener('jarvis-owner-voice', handleOwnerVoiceEvent);
    window.addEventListener('jarvis-voice-level', handleVoiceLevel);
    window.addEventListener('jarvis-reminders-updated', refreshReminders);
    return () => {
      window.removeEventListener('jarvis-owner-voice', handleOwnerVoiceEvent);
      window.removeEventListener('jarvis-voice-level', handleVoiceLevel);
      window.removeEventListener('jarvis-reminders-updated', refreshReminders);
    };
  }, [onRefreshBgStatus, refreshReminders]);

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

  const activeStepDef = VOICE_MATCH_STEPS[Math.max(0, Math.min(2, wizardStep - 1))];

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
              WhatsApp voice messaging active (&quot;Hey Jarvis WhatsApp Mom: ...&quot;) + Automatic Call &amp; Study Coach
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              const res = pinJarvisHomeWidget();
              if (!res.supported) {
                setWidgetPinMsg('Available on Android home screen (Widgets > J.A.R.V.I.S.).');
              } else if (res.ok) {
                setWidgetPinMsg('Widget pin prompt opened! Confirm "Add" on your home screen.');
                jarvisAudio.playTaskSuccess();
              } else {
                setWidgetPinMsg('Long-press home screen > Widgets > drag J.A.R.V.I.S. Search Bar.');
              }
            }}
            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-cyan-500/50 bg-cyan-950/60 hover:bg-cyan-900/60 text-cyan-200 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4 text-cyan-300" />
            <span>ADD HOME WIDGET</span>
          </button>
          <span
            className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border flex items-center ${
              bgStatus.hasOwnerVoiceProfile
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
            }`}
          >
            {bgStatus.hasOwnerVoiceProfile
              ? `VOICE MATCH ARMED (${bgStatus.ownerVoiceSampleCount || 1})`
              : 'VOICE MATCH NOT SET'}
          </span>
        </div>
      </div>
      {widgetPinMsg && (
        <div className="text-[11px] font-mono text-emerald-300 -mt-2">{widgetPinMsg}</div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Column 1: Auto-Call + WhatsApp Follow-Up + Lock Screen + Google/Siri 3-Step Voice Match */}
        <div className="space-y-4">
          {/* 1. Auto Call Handler & WhatsApp Follow-Up */}
          <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-950/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-amber-400" />
                <span className="font-orbitron font-bold text-xs text-amber-300 tracking-wide">
                  AUTO CALL HANDLER &amp; WHATSAPP FOLLOW-UP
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
              When active, JARVIS answers incoming calls on loudspeaker, speaks your busy reason clearly, hangs up, and automatically sends your WhatsApp follow-up to the caller.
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

              <label className="flex items-center justify-between cursor-pointer text-xs font-mono text-emerald-200">
                <span className="flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  Auto-Send WhatsApp After Busy Call
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.autoWhatsAppAfterBusyCall)}
                  onChange={(e) => {
                    setAutoWhatsAppBusyCall(e.target.checked);
                    onRefreshBgStatus();
                  }}
                  className="w-4 h-4 accent-emerald-400 cursor-pointer"
                />
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={waFollowUpMsg}
                  onChange={(e) => {
                    setWaFollowUpMsg(e.target.value);
                    setCallSavedMsg('');
                  }}
                  placeholder="WhatsApp message sent automatically to caller..."
                  className="flex-1 bg-slate-900 border border-emerald-900/60 text-xs text-emerald-100 px-3 py-1.5 rounded-lg font-mono focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBusyCallWhatsAppMessage(waFollowUpMsg);
                    onRefreshBgStatus();
                    setCallSavedMsg('WhatsApp follow-up message saved!');
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-mono font-bold transition-colors cursor-pointer"
                >
                  SAVE WA
                </button>
              </div>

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

              <div className="flex flex-wrap gap-2 pt-1 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playTerminalTick();
                    requestNotificationListenerPermission();
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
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
                <span
                  className={`px-2.5 py-1.5 rounded-lg border ${
                    bgStatus.hasAnswerCallsPermission
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  Answer Calls: {bgStatus.hasAnswerCallsPermission ? 'READY' : 'APK'}
                </span>
                <span
                  className={`px-2.5 py-1.5 rounded-lg border ${
                    bgStatus.hasCallLogPermission
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  Caller ID Log: {bgStatus.hasCallLogPermission ? 'READY' : 'APK'}
                </span>
              </div>
            </div>
            {callSavedMsg && <div className="text-[11px] font-mono text-emerald-300">{callSavedMsg}</div>}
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
              <span className="text-cyan-300 font-mono">&quot;Unlock phone&quot;</span> to lock/unlock with your voice + PIN.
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

          {/* 3. Google / Siri 3-Step Guided Owner Voice Match */}
          <div className="p-4 rounded-xl border border-emerald-500/35 bg-emerald-950/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-orbitron font-bold text-xs text-emerald-300 tracking-wide">
                  VOICE MATCH WIZARD (GOOGLE / SIRI STYLE)
                </span>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  bgStatus.hasOwnerVoiceProfile
                    ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-300'
                    : 'border-amber-500/40 bg-slate-900 text-amber-300'
                }`}
              >
                {bgStatus.hasOwnerVoiceProfile
                  ? `${bgStatus.ownerVoiceSampleCount || 1} SAMPLES${bgStatus.hasSleepyToneSample ? ' + LOW' : ''}`
                  : 'SETUP REQUIRED'}
              </span>
            </div>

            {/* 3-Step Guided Phrase Cards */}
            <div className="grid grid-cols-3 gap-2">
              {VOICE_MATCH_STEPS.map((st) => {
                const isActive = wizardStep === st.stepNum;
                const isDone = Boolean(completedSteps[st.stepKey]) || (bgStatus.ownerVoiceSampleCount || 0) >= st.stepNum;
                return (
                  <button
                    key={st.stepKey}
                    type="button"
                    disabled={voiceAuthState.status === 'listening'}
                    onClick={() => setWizardStep(st.stepNum)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-emerald-400 bg-emerald-950/70'
                        : isDone
                        ? 'border-emerald-600/40 bg-emerald-950/30'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className={isActive ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
                        STEP {st.stepNum}
                      </span>
                      {isDone && <Check className="w-3 h-3 text-emerald-400" />}
                    </div>
                    <div className="text-[11px] font-mono text-white mt-0.5 truncate">&quot;{st.phrase}&quot;</div>
                  </button>
                );
              })}
            </div>

            {/* Active Guided Phrase Prompt + Live Audio Meter */}
            <div className="p-3 rounded-lg border border-emerald-500/30 bg-black/60 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-emerald-300 font-bold">{activeStepDef.title}</div>
                  <div className="text-xs text-white font-semibold mt-0.5">
                    Tap Record &amp; say: <span className="text-cyan-300">&quot;{activeStepDef.phrase}&quot;</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={voiceAuthState.status === 'listening'}
                  onClick={() => {
                    if (!bgStatus.isNativeAndroid) {
                      setVoiceAuthState({
                        status: 'error',
                        message: 'Guided Voice Match enrollment requires the Android APK.',
                      });
                      return;
                    }
                    setVoiceAuthState({
                      status: 'listening',
                      message: `Speak naturally: "${activeStepDef.phrase}"`,
                    });
                    enrollOwnerVoiceProfile(activeStepDef.stepKey);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-mono font-bold shrink-0 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{voiceAuthState.status === 'listening' ? 'LISTENING...' : `RECORD STEP ${activeStepDef.stepNum}`}</span>
                </button>
              </div>

              {/* Live Mic Audio Level Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>
                    MIC LEVEL ({voiceLevel.phase === 'capturing' ? 'VOICE DETECTED' : voiceLevel.phase === 'waiting' ? 'WAITING FOR VOICE...' : 'IDLE'})
                  </span>
                  <span>{voiceLevel.level}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-emerald-900/50">
                  <div
                    className={`h-full transition-all duration-100 ${
                      voiceLevel.phase === 'capturing' ? 'bg-emerald-400' : 'bg-cyan-400'
                    } ${
                      voiceLevel.level <= 2
                        ? 'w-0'
                        : voiceLevel.level < 15
                        ? 'w-1/12'
                        : voiceLevel.level < 25
                        ? 'w-2/12'
                        : voiceLevel.level < 35
                        ? 'w-3/12'
                        : voiceLevel.level < 45
                        ? 'w-5/12'
                        : voiceLevel.level < 58
                        ? 'w-6/12'
                        : voiceLevel.level < 70
                        ? 'w-8/12'
                        : voiceLevel.level < 85
                        ? 'w-10/12'
                        : 'w-full'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                    message: 'Speak softly in your low / sleepy voice...',
                  });
                  enrollOwnerVoiceProfile('sleepy');
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-cyan-500/50 bg-cyan-950/60 hover:bg-cyan-900/60 disabled:opacity-50 text-cyan-200 text-xs font-mono font-bold cursor-pointer"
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
                    message: 'Speak to verify Owner Match vs Stranger...',
                  });
                  testOwnerVoiceMatch();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/50 bg-amber-950/40 hover:bg-amber-900/50 disabled:opacity-50 text-amber-200 text-xs font-mono font-bold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>TEST MATCH</span>
              </button>
              {bgStatus.hasOwnerVoiceProfile && (
                <button
                  type="button"
                  onClick={() => {
                    clearOwnerVoiceProfile();
                    setCompletedSteps({});
                    setWizardStep(1);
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
                  voiceAuthState.status === 'error' ||
                  voiceAuthState.status === 'failed' ||
                  voiceAuthState.status === 'mismatch'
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

        {/* Column 2: Personal Vault + Proactive Screen-Time Coach + Scheduled Reminders & Routines */}
        <div className="space-y-4">
          {/* 4. Proactive Screen-Time & Study Coach + Custom Self-Suggestions */}
          <div className="p-4 rounded-xl border border-cyan-500/40 bg-cyan-950/15 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <span className="font-orbitron font-bold text-xs text-cyan-300 tracking-wide">
                  PROACTIVE SCREEN-TIME &amp; STUDY COACH
                </span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-mono text-cyan-200">
                <span>{coachEnabled ? 'ON' : 'OFF'}</span>
                <input
                  type="checkbox"
                  checked={coachEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setCoachEnabled(next);
                    setProactiveCoachConfig(next, breakMinutes, breakMessage, customSuggestions);
                    onRefreshBgStatus();
                    setCoachSavedMsg(next ? 'Proactive Coach enabled!' : 'Proactive Coach paused.');
                  }}
                  className="w-4 h-4 accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
            <p className="text-xs text-slate-300">
              Tracks continuous screen usage automatically and speaks your break alert or personal self-suggestions out loud.
            </p>

            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Alert After Continuous Screen Time (Minutes)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[1, 10, 20, 25, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setBreakMinutes(mins);
                      setCoachSavedMsg('');
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer ${
                      breakMinutes === mins
                        ? 'border-cyan-400 bg-cyan-500 text-black font-bold'
                        : 'border-cyan-900/60 bg-slate-900 text-cyan-200 hover:border-cyan-500/50'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-mono text-slate-400 block mb-1">
                Screen-Break Alert Voice Line (Hindi / English)
              </label>
              <input
                type="text"
                value={breakMessage}
                onChange={(e) => {
                  setBreakMessage(e.target.value);
                  setCoachSavedMsg('');
                }}
                className="w-full bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-mono text-slate-400 block">
                Your Custom Self-Suggestions (Routine Advice JARVIS Speaks to You)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSuggestionInput}
                  onChange={(e) => setNewSuggestionInput(e.target.value)}
                  placeholder='e.g. "Padhai par dhyaan do, mobile rakho"'
                  className="flex-1 bg-slate-900 border border-cyan-900 text-xs text-cyan-100 px-3 py-1.5 rounded-lg font-mono focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newSuggestionInput.trim();
                    if (!clean) return;
                    const updated = [clean, ...customSuggestions.filter((x) => x !== clean)].slice(0, 12);
                    setCustomSuggestions(updated);
                    setNewSuggestionInput('');
                    setProactiveCoachConfig(coachEnabled, breakMinutes, breakMessage, updated);
                    onRefreshBgStatus();
                    setCoachSavedMsg('Suggestion added & saved!');
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 text-xs font-mono font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ADD</span>
                </button>
              </div>
              {customSuggestions.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                  {customSuggestions.map((sugg, idx) => (
                    <div
                      key={`${idx}-${sugg.slice(0, 12)}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/50 border border-cyan-900/40 text-[11px] font-mono text-cyan-100"
                    >
                      <span className="truncate">{sugg}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = customSuggestions.filter((_, i) => i !== idx);
                          setCustomSuggestions(updated);
                          setProactiveCoachConfig(coachEnabled, breakMinutes, breakMessage, updated);
                          onRefreshBgStatus();
                        }}
                        className="text-red-400 hover:text-red-300 shrink-0 cursor-pointer"
                        title="Remove suggestion"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setProactiveCoachConfig(coachEnabled, breakMinutes, breakMessage, customSuggestions);
                  onRefreshBgStatus();
                  setCoachSavedMsg('Proactive Screen Coach saved!');
                  jarvisAudio.playTaskSuccess();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-mono font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>SAVE COACH</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  testProactiveCoachNow();
                  setCoachSavedMsg('Triggered Proactive Coach speech test!');
                }}
                className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 hover:bg-amber-900/50 text-amber-200 text-xs font-mono font-bold cursor-pointer"
              >
                TEST COACH ALERT NOW
              </button>
            </div>
            {coachSavedMsg && <div className="text-[11px] font-mono text-emerald-300">{coachSavedMsg}</div>}
          </div>

          {/* 5. Scheduled Reminders & Daily Routines */}
          <div className="p-4 rounded-xl border border-indigo-500/35 bg-indigo-950/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-indigo-400" />
                <span className="font-orbitron font-bold text-xs text-indigo-300 tracking-wide">
                  SCHEDULED REMINDERS &amp; DAILY ROUTINES
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-950 text-indigo-200 border border-indigo-500/30">
                {reminders.length} ACTIVE
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Speak <span className="text-indigo-200 font-mono">&quot;Shaam ko 6 baje padhai ki yaad dila dena&quot;</span> or add below. JARVIS speaks your reminder even if closed.
            </p>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={remTextInput}
                onChange={(e) => {
                  setRemTextInput(e.target.value);
                  setRemSavedMsg('');
                }}
                placeholder="Reminder (e.g. Padhai karo / Paani piyo)"
                className="flex-1 min-w-[160px] bg-slate-900 border border-indigo-900 text-xs text-indigo-100 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-indigo-400"
              />
              <input
                type="time"
                value={remTimeInput}
                onChange={(e) => setRemTimeInput(e.target.value)}
                className="bg-slate-900 border border-indigo-900 text-xs text-indigo-100 px-2.5 py-2 rounded-lg font-mono focus:outline-none focus:border-indigo-400"
              />
              <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-indigo-900/60 bg-slate-900 text-xs font-mono text-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remDailyInput}
                  onChange={(e) => setRemDailyInput(e.target.checked)}
                  className="w-3.5 h-3.5 accent-indigo-400 cursor-pointer"
                />
                <span>Daily</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  const text = remTextInput.trim();
                  if (!text) {
                    setRemSavedMsg('Type a reminder message first.');
                    return;
                  }
                  const [hh, mm] = (remTimeInput || '18:00').split(':').map((n) => parseInt(n, 10));
                  const target = new Date();
                  target.setHours(Number.isFinite(hh) ? hh : 18, Number.isFinite(mm) ? mm : 0, 0, 0);
                  if (target.getTime() <= Date.now() + 5000) {
                    target.setDate(target.getDate() + 1);
                  }
                  scheduleNativeReminder(text, target.getTime(), remDailyInput);
                  refreshReminders();
                  setRemTextInput('');
                  setRemSavedMsg(
                    `Scheduled for ${target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}${
                      remDailyInput ? ' (Daily)' : ''
                    }`
                  );
                  jarvisAudio.playTaskSuccess();
                }}
                className="px-3 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-black text-xs font-mono font-bold cursor-pointer"
              >
                ADD
              </button>
            </div>

            {reminders.length > 0 ? (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {reminders.map((rem) => {
                  const when = new Date(rem.triggerAtMs).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  });
                  return (
                    <div
                      key={rem.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/55 border border-indigo-900/50 text-xs font-mono"
                    >
                      <div className="min-w-0">
                        <div className="text-indigo-100 truncate">{rem.text}</div>
                        <div className="text-[10px] text-indigo-300">
                          {when} {rem.daily ? '• DAILY ROUTINE' : '• ONE-TIME'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          deleteNativeReminder(rem.id);
                          refreshReminders();
                        }}
                        className="p-1 text-red-400 hover:text-red-300 shrink-0 cursor-pointer"
                        title="Delete reminder"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-2.5 rounded-lg border border-dashed border-indigo-900/60 text-center text-[11px] font-mono text-slate-400">
                No scheduled reminders yet. Say &quot;Shaam ko 6 baje padhai ki yaad dila dena&quot; or add above.
              </div>
            )}
            {remSavedMsg && <div className="text-[11px] font-mono text-emerald-300">{remSavedMsg}</div>}
          </div>

          {/* 6. Personal Information, Family Dossier & Photo Vault */}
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
                rows={2}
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
    </div>
  );
};
