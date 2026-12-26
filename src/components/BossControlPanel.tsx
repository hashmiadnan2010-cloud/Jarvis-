import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Camera,
  Check,
  Film,
  LayoutGrid,
  Lock,
  MessageSquare,
  Mic,
  Music,
  PhoneCall,
  Plus,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { jarvisAudio } from '../utils/audioFx';
import {
  AndroidBackgroundStatus,
  MusicAppReadyStatus,
  PreferredMusicAppId,
  ScheduledReminderItem,
  checkMusicAppReady,
  clearOwnerVoiceProfile,
  controlNativeMusicPlayback,
  deleteNativeReminder,
  enrollOwnerVoiceProfile,
  getNativeScheduledReminders,
  getPreferredMusicApp,
  importOwnerVoiceFromMedia,
  lockDeviceScreen,
  openMusicAppToConnect,
  pinJarvisHomeWidget,
  requestAccessibilityAutoSendPermission,
  requestNotificationListenerPermission,
  saveDeviceLockPin,
  scheduleNativeReminder,
  setAutoReadNotifications,
  setAutoWhatsAppBusyCall,
  setBusyCallAutoMode,
  setBusyCallWhatsAppMessage,
  setOwnerCommandShieldEnabled,
  setOwnerVoiceLockEnabled,
  setPreferredMusicApp,
  setProactiveCoachConfig,
  testOwnerVoiceMatch,
  testProactiveCoachNow,
  clearOwnerFaceProfile,
  getSavedOwnerFaceThumb,
  saveOwnerFaceProfile,
  setOwnerFaceWakeUnlockEnabled,
  verifyOwnerFaceLive,
} from '../utils/androidBridge';

interface BossControlPanelProps {
  bgStatus: AndroidBackgroundStatus;
  onRefreshBgStatus: () => void;
  onLockScreenUi?: () => void;
}

type BossSectionTab = 'voice_vault' | 'call_lock' | 'music_link' | 'coach_routines';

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
  bgStatus,
  onRefreshBgStatus,
  onLockScreenUi,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<BossSectionTab>('voice_vault');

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
  const [preferredMusicApp, setPreferredMusicAppState] = useState<PreferredMusicAppId>(() =>
    getPreferredMusicApp()
  );
  const [musicConnectMsg, setMusicConnectMsg] = useState<string>('');
  const [musicReadyStatus, setMusicReadyStatus] = useState<MusicAppReadyStatus>(() =>
    checkMusicAppReady(getPreferredMusicApp())
  );
  const [testSongInput, setTestSongInput] = useState<string>('');

  // Guided 3-step Owner Voice Vault state + live audio level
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
    bgStatus.screenBreakMessage ||
      'Sir, aapka screen time badh gaya hai. Thoda aankhon ko aaram dein aur paani pi lijiye.'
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

  // Owner Face Scan Unlock state
  const [faceThumb, setFaceThumb] = useState<string>(() => getSavedOwnerFaceThumb());
  const [faceCameraMode, setFaceCameraMode] = useState<'off' | 'enroll' | 'verify'>('off');
  const [faceStatus, setFaceStatus] = useState<{ status: 'idle' | 'ok' | 'err'; message: string }>({
    status: 'idle',
    message: '',
  });
  const faceVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const faceStreamRef = React.useRef<MediaStream | null>(null);

  const stopFaceCamera = useCallback(() => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
    }
    setFaceCameraMode('off');
  }, []);

  useEffect(() => () => stopFaceCamera(), [stopFaceCamera]);

  const startFaceCamera = async (mode: 'enroll' | 'verify') => {
    setFaceStatus({ status: 'idle', message: '' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      faceStreamRef.current = stream;
      setFaceCameraMode(mode);
      window.setTimeout(() => {
        if (faceVideoRef.current) {
          faceVideoRef.current.srcObject = stream;
          faceVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setFaceStatus({ status: 'err', message: 'Camera access denied. Allow camera permission and try again.' });
    }
  };

  const captureFaceFrame = async () => {
    const video = faceVideoRef.current;
    if (!video || video.videoWidth < 10) return;
    const canvas = document.createElement('canvas');
    const maxDim = 320;
    const scale = Math.min(maxDim / video.videoWidth, maxDim / video.videoHeight, 1);
    canvas.width = Math.max(64, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(64, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const mode = faceCameraMode;
    stopFaceCamera();
    if (mode === 'enroll') {
      const res = await saveOwnerFaceProfile(dataUrl);
      if (res.ok) {
        setFaceThumb(dataUrl);
        jarvisAudio.playTaskSuccess();
        onRefreshBgStatus();
        setFaceStatus({
          status: 'ok',
          message: res.faceDetected
            ? `Owner Face Scan saved${res.poseCount ? ` (${res.poseCount}/5 angles)` : ''}! Add a lying-down or dim-light pose too for best unlock accuracy.`
            : 'Photo saved on-device (use a brighter front-facing photo for best accuracy).',
        });
      } else {
        setFaceStatus({ status: 'err', message: 'Could not save face photo. Please try again.' });
      }
    } else if (mode === 'verify') {
      const res = await verifyOwnerFaceLive(dataUrl);
      if (res.matched) {
        jarvisAudio.playTaskSuccess();
        setFaceStatus({ status: 'ok', message: `Owner Face VERIFIED (${res.score}% match).` });
      } else {
        setFaceStatus({ status: 'err', message: `Face did not match (${res.score}% match).` });
      }
    }
  };

  const handleFaceFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const res = await saveOwnerFaceProfile(dataUrl);
      if (res.ok) {
        setFaceThumb(dataUrl);
        jarvisAudio.playTaskSuccess();
        onRefreshBgStatus();
        setFaceStatus({
          status: 'ok',
          message: res.faceDetected ? 'Owner photo saved & face mapped!' : 'Owner photo saved (front-facing clear photo works best).',
        });
      } else {
        setFaceStatus({ status: 'err', message: 'Could not read this photo. Try another clear selfie.' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const refreshReminders = useCallback(() => {
    setReminders(getNativeScheduledReminders());
  }, []);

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

  const activeStepDef = VOICE_MATCH_STEPS[Math.max(0, Math.min(2, wizardStep - 1))];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass-silver-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-slate-100" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-white">Boss Vault &amp; Security Centre</h2>
            <p className="text-xs text-slate-400">
              Owner Voice Biometrics, Busy Call WhatsApp, Direct Music Link, Screen PIN &amp; Daily Coach
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`min-h-[38px] px-3 rounded-xl border flex items-center font-medium ${
              bgStatus.hasOwnerVoiceProfile
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
            }`}
          >
            {bgStatus.hasOwnerVoiceProfile
              ? `Owner Voice Armed (${bgStatus.ownerVoiceSampleCount || 1})`
              : 'Owner Voice Not Set'}
          </span>
          <span
            className={`min-h-[38px] px-3 rounded-xl border flex items-center font-medium ${
              bgStatus.busyCallAutoEnabled
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            Busy Reply: {bgStatus.busyCallAutoEnabled ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {/* Separated Section Tabs inside Boss Vault */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { id: 'voice_vault' as const, label: 'Voice Vault', icon: Mic },
          { id: 'call_lock' as const, label: 'Busy Call & Lock', icon: PhoneCall },
          { id: 'music_link' as const, label: 'Music Link', icon: Music },
          { id: 'coach_routines' as const, label: 'Coach & Routines', icon: CalendarClock },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                setActiveSubTab(tab.id);
              }}
              className={`min-h-[46px] px-3 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-white text-black border-white shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                  : 'glass-silver-card text-slate-300 hover:text-white border-white/15'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: OWNER VOICE VAULT */}
      {activeSubTab === 'voice_vault' && (
        <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div>
              <h3 className="text-sm font-bold text-white">Owner Voice Vault (Biometric Match)</h3>
              <p className="text-xs text-slate-400">
                Siri-grade far-field (1–4m) vocal clarity for normal + low/sleepy tones to unlock or command Jarvis
              </p>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-lg border font-medium ${
                bgStatus.hasOwnerVoiceProfile
                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              }`}
            >
              {bgStatus.hasOwnerVoiceProfile
                ? `${bgStatus.ownerVoiceSampleCount || 1} Samples${bgStatus.hasSleepyToneSample ? ' + Low Tone' : ''}`
                : 'Setup Required'}
            </span>
          </div>

          {/* 3-Step Guided Phrase Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {VOICE_MATCH_STEPS.map((st) => {
              const isActive = wizardStep === st.stepNum;
              const isDone =
                Boolean(completedSteps[st.stepKey]) || (bgStatus.ownerVoiceSampleCount || 0) >= st.stepNum;
              return (
                <button
                  key={st.stepKey}
                  type="button"
                  disabled={voiceAuthState.status === 'listening'}
                  onClick={() => setWizardStep(st.stepNum)}
                  className={`min-h-[54px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isActive
                      ? 'border-white/60 bg-white/10'
                      : isDone
                      ? 'border-emerald-500/40 bg-emerald-950/25'
                      : 'border-white/10 bg-black/40 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className={isActive ? 'text-white font-bold' : 'text-slate-400'}>
                      STEP {st.stepNum}
                    </span>
                    {isDone && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-xs text-slate-200 mt-1 truncate">&quot;{st.phrase}&quot;</div>
                </button>
              );
            })}
          </div>

          {/* Active Step Record Box + Live Level Bar */}
          <div className="p-4 rounded-xl border border-white/15 bg-black/50 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-300">{activeStepDef.title}</div>
                <div className="text-sm text-white font-medium mt-0.5">
                  Tap Record &amp; say: <span className="text-emerald-300">&quot;{activeStepDef.phrase}&quot;</span>
                </div>
              </div>
              <button
                type="button"
                disabled={voiceAuthState.status === 'listening'}
                onClick={() => {
                  if (!bgStatus.isNativeAndroid) {
                    setVoiceAuthState({
                      status: 'error',
                      message: 'Voice Match biometric enrollment requires the Android APK.',
                    });
                    return;
                  }
                  setVoiceAuthState({
                    status: 'listening',
                    message: `Speak naturally: "${activeStepDef.phrase}"`,
                  });
                  enrollOwnerVoiceProfile(activeStepDef.stepKey);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>
                  {voiceAuthState.status === 'listening' ? 'Listening...' : `Record Step ${activeStepDef.stepNum}`}
                </span>
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>
                  MIC LEVEL (
                  {voiceLevel.phase === 'capturing'
                    ? 'VOICE DETECTED'
                    : voiceLevel.phase === 'waiting'
                    ? 'WAITING...'
                    : 'IDLE'}
                  )
                </span>
                <span>{voiceLevel.level}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    voiceLevel.phase === 'capturing' ? 'bg-emerald-400' : 'bg-slate-300'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, voiceLevel.level))}%` }}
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
                    message: 'Full continuous voice capture requires the Android APK.',
                  });
                  return;
                }
                setVoiceAuthState({
                  status: 'listening',
                  message: 'Speak naturally for 5 sec (Hindi/English, soft + normal + loud tones)...',
                });
                enrollOwnerVoiceProfile('full_voice');
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-cyan-400/40 bg-cyan-950/40 hover:bg-cyan-900/50 disabled:opacity-50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Add Full Voice (5s Any Tone)</span>
            </button>

            <button
              type="button"
              disabled={voiceAuthState.status === 'listening'}
              onClick={() => {
                if (!bgStatus.isNativeAndroid) {
                  setVoiceAuthState({
                    status: 'error',
                    message: 'Video / audio voice import requires the Android APK.',
                  });
                  return;
                }
                setVoiceAuthState({
                  status: 'listening',
                  message: 'Select a clear solo video or audio clip of your voice...',
                });
                importOwnerVoiceFromMedia();
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-sky-400/40 bg-sky-950/40 hover:bg-sky-900/50 disabled:opacity-50 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Film className="w-4 h-4" />
              <span>Import Voice from Video / Audio</span>
            </button>

            <button
              type="button"
              disabled={voiceAuthState.status === 'listening'}
              onClick={() => {
                if (!bgStatus.isNativeAndroid) {
                  setVoiceAuthState({
                    status: 'error',
                    message: 'Low/sleepy tone calibration requires the Android APK.',
                  });
                  return;
                }
                setVoiceAuthState({
                  status: 'listening',
                  message: 'Speak softly in your low / sleepy voice...',
                });
                enrollOwnerVoiceProfile('sleepy');
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-white/20 bg-white/8 hover:bg-white/14 disabled:opacity-50 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{bgStatus.hasSleepyToneSample ? 'Update Low / Sleepy Tone' : 'Add Low / Sleepy Tone'}</span>
            </button>

            <button
              type="button"
              disabled={voiceAuthState.status === 'listening'}
              onClick={() => {
                if (!bgStatus.isNativeAndroid) {
                  setVoiceAuthState({
                    status: 'error',
                    message: 'Owner voice match verification requires the Android APK.',
                  });
                  return;
                }
                setVoiceAuthState({
                  status: 'listening',
                  message: 'Speak to verify Owner Match vs Stranger...',
                });
                testOwnerVoiceMatch();
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-950/35 hover:bg-amber-900/45 disabled:opacity-50 text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Test Match</span>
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
                className="min-h-[44px] px-3.5 rounded-xl border border-red-500/40 bg-red-950/35 hover:bg-red-900/45 text-red-200 text-xs font-semibold cursor-pointer"
              >
                Reset Voice Profile
              </button>
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <label className="min-h-[44px] flex items-center justify-between gap-3 cursor-pointer text-xs text-slate-200">
              <span>Owner Voice Required to Lock &amp; Unlock Phone</span>
              <input
                type="checkbox"
                checked={Boolean(bgStatus.ownerVoiceLockEnabled)}
                disabled={!bgStatus.hasOwnerVoiceProfile && bgStatus.isNativeAndroid}
                onChange={(e) => {
                  setOwnerVoiceLockEnabled(e.target.checked);
                  onRefreshBgStatus();
                }}
                className="w-5 h-5 accent-emerald-400 cursor-pointer shrink-0"
              />
            </label>
            <label className="min-h-[44px] flex items-center justify-between gap-3 cursor-pointer text-xs text-slate-200">
              <span>Strict Owner Shield (Others get &quot;Owner did not match&quot;)</span>
              <input
                type="checkbox"
                checked={Boolean(bgStatus.ownerCommandShieldEnabled)}
                disabled={!bgStatus.hasOwnerVoiceProfile && bgStatus.isNativeAndroid}
                onChange={(e) => {
                  setOwnerCommandShieldEnabled(e.target.checked);
                  onRefreshBgStatus();
                }}
                className="w-5 h-5 accent-white cursor-pointer shrink-0"
              />
            </label>
          </div>

          {voiceAuthState.message && (
            <div
              className={`text-xs font-medium ${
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

          {/* Owner Face Scan Unlock Card (On-Device, Zero Cloud Upload) */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-cyan-300" />
                <div>
                  <div className="text-xs font-bold text-white">Owner Face Scan Unlock (Power-On)</div>
                  <div className="text-[11px] text-slate-400">
                    Upload your photo or capture a selfie for offline face verification.
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-semibold ${
                  bgStatus.hasOwnerFaceProfile || faceThumb
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                    : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                {bgStatus.hasOwnerFaceProfile || faceThumb ? 'Face Enrolled' : 'Not Set'}
              </span>
            </div>

            {faceThumb && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-black/40 border border-white/10">
                <img
                  src={faceThumb}
                  alt="Owner face reference"
                  className="w-12 h-12 rounded-xl object-cover border border-cyan-400/40 shrink-0"
                />
                <div className="text-[11px] text-slate-300 leading-snug">
                  Saved securely on this device only. For Android system PIN/Fingerprint lock, keep Samsung/Android Face Recognition enabled as well.
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <label className="min-h-[42px] px-3.5 rounded-xl border border-cyan-400/40 bg-cyan-950/35 hover:bg-cyan-900/45 text-cyan-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Owner Photo</span>
                <input type="file" accept="image/*" onChange={handleFaceFileUpload} className="hidden" />
              </label>

              <button
                type="button"
                onClick={() => startFaceCamera('enroll')}
                className="min-h-[42px] px-3.5 rounded-xl border border-white/20 bg-white/8 hover:bg-white/14 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Capture Selfie</span>
              </button>

              {(bgStatus.hasOwnerFaceProfile || faceThumb) && (
                <>
                  <button
                    type="button"
                    onClick={() => startFaceCamera('verify')}
                    className="min-h-[42px] px-3.5 rounded-xl border border-emerald-400/40 bg-emerald-950/35 hover:bg-emerald-900/45 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ScanFace className="w-3.5 h-3.5" />
                    <span>Test Live Face Scan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearOwnerFaceProfile();
                      setFaceThumb('');
                      onRefreshBgStatus();
                      setFaceStatus({ status: 'ok', message: 'Owner face photo removed.' });
                    }}
                    className="min-h-[42px] px-3 rounded-xl border border-red-500/40 bg-red-950/35 hover:bg-red-900/45 text-red-200 text-xs font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>

            {faceCameraMode !== 'off' && (
              <div className="p-3 rounded-xl bg-black/70 border border-cyan-400/35 space-y-2.5">
                <video
                  ref={faceVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-w-[260px] mx-auto rounded-xl border border-white/20 aspect-square object-cover -scale-x-100"
                />
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={captureFaceFrame}
                    className="min-h-[40px] px-4 rounded-xl bg-cyan-400 text-black text-xs font-bold cursor-pointer"
                  >
                    {faceCameraMode === 'enroll' ? 'Save This Face' : 'Scan & Verify Now'}
                  </button>
                  <button
                    type="button"
                    onClick={stopFaceCamera}
                    className="min-h-[40px] px-4 rounded-xl border border-white/20 bg-black/50 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <label className="min-h-[42px] flex items-center justify-between gap-3 cursor-pointer text-xs text-slate-200">
              <span>Enable Face Scan Wake Unlock</span>
              <input
                type="checkbox"
                checked={Boolean(bgStatus.faceWakeUnlockEnabled)}
                disabled={!bgStatus.hasOwnerFaceProfile && !faceThumb}
                onChange={(e) => {
                  setOwnerFaceWakeUnlockEnabled(e.target.checked);
                  onRefreshBgStatus();
                }}
                className="w-5 h-5 accent-cyan-400 cursor-pointer shrink-0"
              />
            </label>

            {faceStatus.message && (
              <div
                className={`text-xs font-medium ${
                  faceStatus.status === 'err' ? 'text-red-300' : 'text-emerald-300'
                }`}
              >
                {faceStatus.message}
              </div>
            )}
          </div>

        </div>
      )}

      {/* SUB-TAB 3: DIRECT MUSIC PLAYER LINK */}
      {activeSubTab === 'music_link' && (
        <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Music className="w-4 h-4 text-emerald-300" />
              <div>
                <h3 className="text-sm font-bold text-white">Direct Lock-Screen Music Link</h3>
                <p className="text-xs text-slate-400">
                  Plays songs directly in the background without unlocking or opening the player screen
                </p>
              </div>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-lg border font-medium ${
                musicReadyStatus === 'headless_ready'
                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                  : musicReadyStatus === 'not_installed'
                  ? 'border-red-500/40 bg-red-950/40 text-red-200'
                  : 'border-sky-500/40 bg-sky-950/40 text-sky-200'
              }`}
            >
              {musicReadyStatus === 'headless_ready'
                ? 'Direct Play Ready'
                : musicReadyStatus === 'installed_headless'
                ? 'Enable Notification Access'
                : musicReadyStatus === 'installed_ui_mode'
                ? 'YouTube App Ready'
                : musicReadyStatus === 'not_installed'
                ? 'Player Not Installed'
                : bgStatus.isNativeAndroid
                ? 'Open Once to Link'
                : 'APK Required'}
            </span>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-200">Preferred Player</div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'spotify', label: 'Spotify' },
                  { id: 'ytmusic', label: 'YouTube Music' },
                  { id: 'youtube', label: 'YouTube' },
                ] as const
              ).map((player) => {
                const selected = preferredMusicApp === player.id;
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => {
                      setPreferredMusicAppState(player.id);
                      setPreferredMusicApp(player.id);
                      setMusicReadyStatus(checkMusicAppReady(player.id));
                      setMusicConnectMsg(`${player.label} set as your direct music player, Sir.`);
                      jarvisAudio.playTaskSuccess();
                    }}
                    className={`min-h-[42px] px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-200'
                    }`}
                  >
                    {selected ? `✓ ${player.label}` : player.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const ok = openMusicAppToConnect(preferredMusicApp);
                setMusicReadyStatus(checkMusicAppReady(preferredMusicApp));
                setMusicConnectMsg(
                  ok
                    ? `Opened ${preferredMusicApp === 'ytmusic' ? 'YouTube Music' : preferredMusicApp === 'youtube' ? 'YouTube' : 'Spotify'}. Sign in once so background lock-screen play works directly.`
                    : 'Please install Spotify or YouTube Music on this phone first.'
                );
              }}
              className="min-h-[44px] px-4 rounded-xl border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-xs font-semibold cursor-pointer"
            >
              Connect / Open Player
            </button>
            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestNotificationListenerPermission();
              }}
              className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold cursor-pointer ${
                bgStatus.hasNotificationListenerPermission
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              }`}
            >
              Media Session Access:{' '}
              {bgStatus.isNativeAndroid ? (bgStatus.hasNotificationListenerPermission ? 'Active' : 'Enable') : 'APK'}
            </button>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="text-xs font-semibold text-slate-200">
              Optional Playback Test (Works for ANY Song You Speak)
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={testSongInput}
                onChange={(e) => setTestSongInput(e.target.value)}
                placeholder="Type any song name (e.g. Jugni 2.0, Kesariya, any mood song)..."
                className="flex-1 min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-emerald-400/60"
              />
              <button
                type="button"
                onClick={() => {
                  const song = testSongInput.trim();
                  if (!song) {
                    setMusicConnectMsg('Please type any song name to test, or just speak it with "Hey Jarvis".');
                    return;
                  }
                  controlNativeMusicPlayback('play', song);
                  setMusicConnectMsg(`Sent direct play command for "${song}", Sir.`);
                  jarvisAudio.playTaskSuccess();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer"
              >
                Play Now
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              No song is locked or saved here—this box is only for testing. Just connect Spotify or YouTube Music once and enable Media Session Access above, then say any song or mood on the lock screen (e.g. &ldquo;Hey Jarvis, play Jugni 2.0&rdquo; or &ldquo;Jarvis, stop&rdquo;).
            </p>
          </div>

          {musicConnectMsg && (
            <div className="text-xs font-medium text-emerald-300">{musicConnectMsg}</div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: AUTO CALL HANDLER & LOCK SCREEN */}
      {activeSubTab === 'call_lock' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Auto Call Handler & WhatsApp Follow-Up */}
          <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-amber-300" />
                <h3 className="text-sm font-bold text-white">Call-End WhatsApp &amp; Auto-Lock</h3>
              </div>
              <label className="min-h-[44px] flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-200">
                <span>{bgStatus.busyCallAutoEnabled ? 'ON' : 'OFF'}</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.busyCallAutoEnabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBusyCallAutoMode(checked, waFollowUpMsg || busyReasonInput);
                    if (checked) {
                      setAutoWhatsAppBusyCall(true);
                    }
                    onRefreshBgStatus();
                    setCallSavedMsg(checked ? 'Call-End WhatsApp Auto-Lock ARMED!' : 'Call-End WhatsApp Mode turned OFF.');
                    if (checked) jarvisAudio.playTaskSuccess();
                  }}
                  className="w-5 h-5 accent-amber-400 cursor-pointer"
                />
              </label>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              When Busy Mode is ON, missed/unanswered calls trigger an automatic WhatsApp message to the caller — answered calls are ignored. If the phone was locked, Jarvis unlocks with your PIN, sends the message, and re-locks immediately (if it was already unlocked, it stays unlocked). If the number isn&apos;t on WhatsApp or anyone touches the screen, Jarvis aborts immediately.
            </p>

            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Outside Home', full: 'Boss abhi ghar ke bahar busy hain, thodi der mein phone lagao.' },
                { label: 'Taking a Bath', full: 'Boss abhi naha rahe hain, thodi der mein call karenge.' },
                { label: 'In a Meeting', full: 'Boss abhi meeting mein busy hain, baad mein call karenge.' },
                { label: 'Driving', full: 'Boss abhi driving kar rahe hain, pahunch kar call karenge.' },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setBusyReasonInput(preset.full);
                    setWaFollowUpMsg(preset.full);
                    setBusyCallAutoMode(true, preset.full);
                    setBusyCallWhatsAppMessage(preset.full);
                    setAutoWhatsAppBusyCall(true);
                    onRefreshBgStatus();
                    setCallSavedMsg(`WhatsApp reply armed: "${preset.label}"`);
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/12 border border-white/15 text-xs text-slate-200 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="pt-2 space-y-2.5 border-t border-white/10">
              <div className="flex items-center justify-between text-xs text-emerald-200">
                <span className="flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-emerald-400" />
                  WhatsApp Message Sent After Call Ends
                </span>
                <span className="text-[11px] font-mono text-emerald-300/90">Auto-Unlock &amp; Re-Lock</span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={waFollowUpMsg}
                  onChange={(e) => {
                    setWaFollowUpMsg(e.target.value);
                    setBusyReasonInput(e.target.value);
                    setCallSavedMsg('');
                  }}
                  placeholder="WhatsApp message sent automatically to caller..."
                  className="flex-1 min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-emerald-400/60"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBusyCallWhatsAppMessage(waFollowUpMsg);
                    setBusyCallAutoMode(Boolean(bgStatus.busyCallAutoEnabled), waFollowUpMsg);
                    setAutoWhatsAppBusyCall(true);
                    onRefreshBgStatus();
                    setCallSavedMsg('WhatsApp busy message saved!');
                    jarvisAudio.playTaskSuccess();
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold cursor-pointer"
                >
                  Save WA
                </button>
              </div>

              <div className="px-3 py-2 rounded-xl border border-cyan-500/30 bg-cyan-950/20 text-[11px] text-cyan-200">
                Anti-Tamper Touch Shield Active: Any human touch or leaving WhatsApp during unlock &amp; send immediately aborts and locks the phone.
              </div>

              <label className="min-h-[40px] flex items-center justify-between cursor-pointer text-xs text-slate-300">
                <span>Auto-Read Important Notifications (Filter OTP/Spam)</span>
                <input
                  type="checkbox"
                  checked={Boolean(bgStatus.autoReadNotifications)}
                  onChange={(e) => {
                    setAutoReadNotifications(e.target.checked);
                    onRefreshBgStatus();
                  }}
                  className="w-5 h-5 accent-white cursor-pointer"
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playTerminalTick();
                    requestNotificationListenerPermission();
                  }}
                  className={`min-h-[40px] flex items-center gap-1.5 px-3 rounded-xl border cursor-pointer ${
                    bgStatus.hasNotificationListenerPermission
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : 'border-amber-500/40 bg-black/50 text-amber-200'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    Notifications:{' '}
                    {bgStatus.isNativeAndroid ? (bgStatus.hasNotificationListenerPermission ? 'Granted' : 'Enable') : 'APK'}
                  </span>
                </button>
                <span
                  className={`min-h-[40px] px-3 rounded-xl border flex items-center ${
                    bgStatus.hasAnswerCallsPermission
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : 'border-white/15 bg-black/40 text-slate-400'
                  }`}
                >
                  Answer Calls: {bgStatus.hasAnswerCallsPermission ? 'Ready' : 'APK'}
                </span>
                <span
                  className={`min-h-[40px] px-3 rounded-xl border flex items-center ${
                    bgStatus.hasCallLogPermission
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : 'border-white/15 bg-black/40 text-slate-400'
                  }`}
                >
                  Caller ID: {bgStatus.hasCallLogPermission ? 'Ready' : 'APK'}
                </span>
              </div>
            </div>
            {callSavedMsg && <div className="text-xs text-emerald-300 font-medium">{callSavedMsg}</div>}
          </div>

          {/* Phone Lock Screen & PIN */}
          <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-200" />
                <h3 className="text-sm font-bold text-white">Device Lock &amp; Security PIN</h3>
              </div>
              <span
                className={`text-xs px-2.5 py-1 rounded-lg border ${
                  bgStatus.hasDeviceLockPin
                    ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                    : 'border-amber-500/40 bg-black/50 text-amber-200'
                }`}
              >
                {bgStatus.hasDeviceLockPin ? 'PIN Saved' : 'PIN Not Set'}
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Saved locally inside your device for hands-free Voice Unlock and unattended Auto-WhatsApp follow-up when your phone is locked.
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
                className="flex-1 min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl font-mono focus:outline-none focus:border-white/40"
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
                className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold cursor-pointer"
              >
                Save PIN
              </button>
            </div>
            {pinSavedMsg && <div className="text-xs text-emerald-300 font-medium">{pinSavedMsg}</div>}

            <div className="flex flex-wrap gap-2 pt-2">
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
                className="min-h-[44px] flex items-center gap-2 px-4 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-red-200 text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Lock Phone Now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  requestAccessibilityAutoSendPermission();
                }}
                className={`min-h-[44px] flex items-center gap-2 px-4 rounded-xl border text-xs font-semibold cursor-pointer ${
                  bgStatus.accessibilityEnabled
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                    : 'border-amber-500/40 bg-black/50 text-amber-200'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  Auto-Send &amp; Lock Accessibility:{' '}
                  {bgStatus.isNativeAndroid ? (bgStatus.accessibilityEnabled ? 'Active' : 'Enable') : 'APK'}
                </span>
              </button>
            </div>
            {lockActionMsg && <div className="text-xs text-slate-200">{lockActionMsg}</div>}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: COACH & SCHEDULED ROUTINES */}
      {activeSubTab === 'coach_routines' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Proactive Screen-Time & Study Coach */}
          <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-slate-200" />
                <h3 className="text-sm font-bold text-white">Proactive Study &amp; Wellness Coach</h3>
              </div>
              <label className="min-h-[40px] flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-200">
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
                  className="w-5 h-5 accent-white cursor-pointer"
                />
              </label>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1.5">
                Break Alert After Continuous Screen Time (Minutes)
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
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                      breakMinutes === mins
                        ? 'border-white bg-white text-black font-bold'
                        : 'border-white/15 bg-black/45 text-slate-300 hover:border-white/35'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1.5">
                Spoken Break Alert Line (Hindi / English)
              </label>
              <input
                type="text"
                value={breakMessage}
                onChange={(e) => {
                  setBreakMessage(e.target.value);
                  setCoachSavedMsg('');
                }}
                className="w-full min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs text-slate-400 block">
                Custom Routine Suggestions
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSuggestionInput}
                  onChange={(e) => setNewSuggestionInput(e.target.value)}
                  placeholder='e.g. "Padhai par dhyaan do, mobile rakho"'
                  className="flex-1 min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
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
                  className="min-h-[44px] flex items-center gap-1 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
              {customSuggestions.length > 0 && (
                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {customSuggestions.map((sugg, idx) => (
                    <div
                      key={`${idx}-${sugg.slice(0, 12)}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs text-slate-200"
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
                        className="text-red-400 hover:text-red-300 shrink-0 cursor-pointer p-1"
                        title="Remove suggestion"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
                className="min-h-[44px] flex items-center gap-1.5 px-4 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Save Coach</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  testProactiveCoachNow();
                  setCoachSavedMsg('Triggered Proactive Coach speech test!');
                }}
                className="min-h-[44px] px-4 rounded-xl border border-amber-500/40 bg-amber-950/35 hover:bg-amber-900/45 text-amber-200 text-xs font-semibold cursor-pointer"
              >
                Test Alert Now
              </button>
            </div>
            {coachSavedMsg && <div className="text-xs text-emerald-300 font-medium">{coachSavedMsg}</div>}
          </div>

          {/* Scheduled Reminders + Home Widget */}
          <div className="glass-silver-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-slate-200" />
                <h3 className="text-sm font-bold text-white">Scheduled Reminders &amp; Routines</h3>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-lg bg-white/8 text-slate-200 border border-white/15">
                {reminders.length} Active
              </span>
            </div>

            <p className="text-xs text-slate-300">
              Say &quot;Shaam ko 6 baje padhai ki yaad dila dena&quot; or schedule below. Jarvis speaks reminders automatically.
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
                className="flex-1 min-w-[160px] min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
              />
              <input
                type="time"
                value={remTimeInput}
                onChange={(e) => setRemTimeInput(e.target.value)}
                className="min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-2.5 rounded-xl font-mono focus:outline-none focus:border-white/40"
              />
              <label className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-xl border border-white/15 bg-black/45 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remDailyInput}
                  onChange={(e) => setRemDailyInput(e.target.checked)}
                  className="w-4 h-4 accent-white cursor-pointer"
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
                className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-bold cursor-pointer"
              >
                Add
              </button>
            </div>

            {reminders.length > 0 ? (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {reminders.map((rem) => {
                  const when = new Date(rem.triggerAtMs).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  });
                  return (
                    <div
                      key={rem.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-black/50 border border-white/10 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-white truncate">{rem.text}</div>
                        <div className="text-[11px] text-slate-400">
                          {when} • {rem.daily ? 'Daily Routine' : 'One-Time'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          deleteNativeReminder(rem.id);
                          refreshReminders();
                        }}
                        className="p-2 text-red-400 hover:text-red-300 shrink-0 cursor-pointer"
                        title="Delete reminder"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-dashed border-white/15 text-center text-xs text-slate-400">
                No scheduled reminders yet.
              </div>
            )}
            {remSavedMsg && <div className="text-xs text-emerald-300 font-medium">{remSavedMsg}</div>}

            <div className="pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  const res = pinJarvisHomeWidget();
                  if (!res.supported) {
                    setWidgetPinMsg('Available on Android home screen (Widgets > Jarvis AI).');
                  } else if (res.ok) {
                    setWidgetPinMsg('Widget pin prompt opened! Confirm "Add" on your home screen.');
                    jarvisAudio.playTaskSuccess();
                  } else {
                    setWidgetPinMsg('Long-press home screen > Widgets > drag Jarvis Search Bar.');
                  }
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-white/20 bg-white/8 hover:bg-white/14 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Add Jarvis Home Screen Widget</span>
              </button>
              {widgetPinMsg && <div className="text-xs text-emerald-300">{widgetPinMsg}</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
