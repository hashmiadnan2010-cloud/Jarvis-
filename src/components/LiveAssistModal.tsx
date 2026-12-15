import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  CircleDot,
  Copy,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Mic,
  Monitor,
  PlayCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  Scan,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  captureNativeScreenSnapshot,
  isAndroidNativeApp,
  openAndroidDefaultAssistantSettings,
  openExternalWebOrApp,
  searchInsidePhoneApp,
  startNativeLiveScreenShare,
  stopNativeLiveScreenShare,
} from '../utils/androidBridge';
import { jarvisAudio } from '../utils/audioFx';
import { jarvisSpeech } from '../utils/speech';
import { getJarvisApiBaseUrls } from '../utils/localCommandParser';

export type LiveAssistInitialMode = 'assist' | 'live_screen' | 'circle_screen';

interface LiveAssistModalProps {
  isOpen: boolean;
  initialMode: LiveAssistInitialMode;
  onClose: () => void;
  onOpenLens: () => void;
  onOpenSearch: () => void;
  onActivateVoice: () => void;
  onRunCommand: (commandText: string) => void;
  onSpeakReply: (text: string, overrideLangCode?: string) => void;
  isSpeaking?: boolean;
  onStopSpeaking?: () => void;
  activeLanguage: string;
  activeLanguageCode: string;
}

interface NormPoint {
  x: number;
  y: number;
}

interface NormBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

async function cropImageByBox(dataUrl: string, box: NormBox): Promise<string> {
  if (!dataUrl) return '';
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(dataUrl), 3000);
    const img = new window.Image();
    img.onload = () => {
      try {
        const sx = Math.max(0, Math.round(box.x * img.naturalWidth));
        const sy = Math.max(0, Math.round(box.y * img.naturalHeight));
        const sw = Math.max(28, Math.min(img.naturalWidth - sx, Math.round(box.w * img.naturalWidth)));
        const sh = Math.max(28, Math.min(img.naturalHeight - sy, Math.round(box.h * img.naturalHeight)));
        const maxDim = 1440;
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(sw * scale));
        canvas.height = Math.max(1, Math.round(sh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(dataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        finish(dataUrl);
      }
    };
    img.onerror = () => finish(dataUrl);
    img.src = dataUrl;
  });
}

export const LiveAssistModal: React.FC<LiveAssistModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onOpenLens,
  onOpenSearch,
  onActivateVoice,
  onRunCommand,
  onSpeakReply,
  isSpeaking = false,
  onStopSpeaking,
  activeLanguage,
  activeLanguageCode,
}) => {
  const [viewMode, setViewMode] = useState<LiveAssistInitialMode>(initialMode);
  const [assistInput, setAssistInput] = useState<string>('');
  const [screenDataUrl, setScreenDataUrl] = useState<string>('');
  const [screenTextContext, setScreenTextContext] = useState<string>('');
  const [captureError, setCaptureError] = useState<string>('');
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [screenPrompt, setScreenPrompt] = useState<string>('');
  const [isMicActive, setIsMicActive] = useState<boolean>(false);
  const [miniPillActive, setMiniPillActive] = useState<boolean>(false);
  const [copiedAnswer, setCopiedAnswer] = useState<boolean>(false);

  // Freehand Circle / Lasso state
  const [lassoPoints, setLassoPoints] = useState<NormPoint[]>([]);
  const [circleBox, setCircleBox] = useState<NormBox | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const analysisSeqRef = useRef<number>(0);
  const wasOpenRef = useRef<boolean>(false);

  const [visionResult, setVisionResult] = useState<{
    extractedText: string;
    finalAnswer: string;
    steps: string[];
    spokenReply: string;
    englishSummary: string;
    detectedLangCode?: string;
    suggestedVideoQuery?: string;
    quickFollowUps?: string[];
  } | null>(null);

  const isNative = isAndroidNativeApp();

  const stopMic = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsMicActive(false);
    jarvisSpeech.resumeAfterExternalMic();
  }, []);

  const onStopSpeakingRef = useRef(onStopSpeaking);
  onStopSpeakingRef.current = onStopSpeaking;

  const stopAll = useCallback(() => {
    analysisSeqRef.current += 1;
    try {
      activeAbortRef.current?.abort();
    } catch {}
    activeAbortRef.current = null;
    setIsAnalyzing(false);
    stopMic();
    onStopSpeakingRef.current?.();
  }, [stopMic]);

  const captureWebDisplayFrame = async (): Promise<string> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      return '';
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { cursor: 'always' } as any,
      audio: false,
    });
    try {
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => window.setTimeout(r, 250));
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const maxDim = 1500;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vw * scale));
      canvas.height = Math.max(1, Math.round(vh * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.9);
      }
      return '';
    } finally {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
    }
  };

  const captureCurrentScreen = useCallback(
    async (enableMiniPill: boolean = true) => {
      setCaptureError('');
      setIsCapturing(true);
      setVisionResult(null);
      setLassoPoints([]);
      setCircleBox(null);

      try {
        if (isAndroidNativeApp()) {
          const snap = await captureNativeScreenSnapshot(8000);
          if (snap.screenText) setScreenTextContext(snap.screenText);
          if (snap.ok && snap.dataUrl) {
            setScreenDataUrl(snap.dataUrl);
            if (enableMiniPill) {
              const started = startNativeLiveScreenShare('Live Screen');
              setMiniPillActive(started);
            }
          } else {
            setCaptureError(
              snap.error === 'accessibility_required'
                ? 'Enable JARVIS Accessibility Service or grant Screen Capture permission to capture apps over your screen.'
                : 'Tap "Capture Screen" or upload any screenshot below to ask or circle.'
            );
          }
        } else {
          try {
            const webFrame = await captureWebDisplayFrame();
            if (webFrame) {
              setScreenDataUrl(webFrame);
            } else {
              setCaptureError('Screen share permission cancelled. Tap "Share Screen" or upload a screenshot.');
            }
          } catch {
            setCaptureError('Browser screen capture needs user approval or HTTPS. Tap "Share Screen" or upload a screenshot.');
          }
        }
      } finally {
        setIsCapturing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!isOpen) {
      if (!wasOpenRef.current) return;
      wasOpenRef.current = false;
      stopAll();
      setScreenDataUrl('');
      setVisionResult(null);
      setLassoPoints([]);
      setCircleBox(null);
      setCaptureError('');
      setScreenPrompt('');
      setAssistInput('');
      return;
    }

    wasOpenRef.current = true;
    setViewMode(initialMode);
    jarvisAudio.playTerminalTick();

    if (initialMode === 'live_screen' || initialMode === 'circle_screen') {
      captureCurrentScreen(true);
    }
  }, [isOpen, initialMode, captureCurrentScreen, stopAll]);

  const analyzeScreen = async (
    customPrompt?: string,
    overrideBox?: NormBox | null
  ) => {
    const activeUrl = screenDataUrl;
    if (!activeUrl) return;
    onStopSpeaking?.();
    const mySeq = ++analysisSeqRef.current;
    try {
      activeAbortRef.current?.abort();
    } catch {}

    const boxToUse = overrideBox !== undefined ? overrideBox : circleBox;
    const isCircleMode = Boolean(boxToUse) || viewMode === 'circle_screen';
    const userQuestion = (customPrompt !== undefined ? customPrompt : screenPrompt).trim();
    const combinedPrompt = [
      userQuestion ||
        (isCircleMode
          ? 'Identify and explain the circled or highlighted part on my screen. If it is a question, solve it cleanly.'
          : 'Explain what is on my screen and help me with it.'),
      screenTextContext ? `Visible screen text hint: ${screenTextContext.slice(0, 600)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    setIsAnalyzing(true);
    setVisionResult(null);
    setCopiedAnswer(false);
    jarvisAudio.playTerminalTick();

    try {
      const imageForVision = boxToUse ? await cropImageByBox(activeUrl, boxToUse) : activeUrl;
      if (mySeq !== analysisSeqRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setVisionResult({
          extractedText: screenTextContext,
          finalAnswer: 'Screen captured, but AI analysis requires internet connection.',
          steps: [],
          spokenReply: 'Please connect Wi-Fi or Mobile Data to analyze this screen.',
          englishSummary: 'Offline — connect internet to analyze screen.',
        });
        return;
      }

      const bases = getJarvisApiBaseUrls();
      let payload: any = null;
      let serverBusyMsg = '';
      for (const apiBase of bases) {
        let wasAborted = false;
        for (let attempt = 0; attempt < 2; attempt++) {
          if (mySeq !== analysisSeqRef.current) return;
          const controller = new AbortController();
          activeAbortRef.current = controller;
          const tid = window.setTimeout(() => controller.abort(), 22000);
          try {
            const res = await fetch(`${apiBase}/api/jarvis/vision`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                imageBase64: imageForVision,
                mimeType: 'image/jpeg',
                mode: isCircleMode ? 'circle_search' : 'screen_live',
                prompt: combinedPrompt,
                activeLanguage,
                activeLanguageCode,
              }),
            });
            window.clearTimeout(tid);
            if (mySeq !== analysisSeqRef.current) return;
            const data = await res.json().catch(() => null);
            if (res.ok && data) {
              payload = data;
              break;
            }
            if (data?.spokenReply || data?.error) {
              serverBusyMsg = String(data.spokenReply || data.error);
            }
            if (res.status === 503 && attempt === 0) {
              await new Promise((resolve) => window.setTimeout(resolve, 450));
              continue;
            }
            break;
          } catch (err: any) {
            window.clearTimeout(tid);
            if (err?.name === 'AbortError') {
              wasAborted = true;
              break;
            }
            break;
          }
        }
        if (payload || wasAborted || mySeq !== analysisSeqRef.current) break;
      }

      if (mySeq !== analysisSeqRef.current) return;

      if (payload) {
        const spoken = String(
          payload.spokenReply || payload.finalAnswer || payload.englishSummary || payload.answer || ''
        ).trim();
        const finalAns = String(payload.finalAnswer || spoken).trim();
        const steps = Array.isArray(payload.steps)
          ? payload.steps.map((s: any) => String(s || '').trim()).filter(Boolean)
          : [];
        const followUps = Array.isArray(payload.quickFollowUps)
          ? payload.quickFollowUps.map((s: any) => String(s || '').trim()).filter(Boolean)
          : [];
        const langHint = payload.detectedLangCode ? String(payload.detectedLangCode).trim() : undefined;

        setVisionResult({
          extractedText: String(payload.extractedText || '').trim(),
          finalAnswer: finalAns,
          steps,
          spokenReply: spoken,
          englishSummary: String(payload.englishSummary || finalAns).trim(),
          detectedLangCode: langHint,
          suggestedVideoQuery: payload.suggestedVideoQuery
            ? String(payload.suggestedVideoQuery).trim()
            : undefined,
          quickFollowUps: followUps.length > 0 ? followUps : undefined,
        });
        if (spoken) {
          onSpeakReply(spoken, langHint);
        }
        jarvisAudio.playTaskSuccess();
      } else {
        const msg = serverBusyMsg || 'Could not analyze the screen right now. Please try again.';
        setVisionResult({
          extractedText: '',
          finalAnswer: msg,
          steps: [],
          spokenReply: msg,
          englishSummary: msg,
        });
      }
    } finally {
      if (mySeq === analysisSeqRef.current) {
        activeAbortRef.current = null;
        setIsAnalyzing(false);
      }
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!screenDataUrl || !stageRef.current) return;
    e.preventDefault();
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    isDrawingRef.current = true;
    setLassoPoints([{ x, y }]);
    setCircleBox(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setLassoPoints((prev) => [...prev, { x, y }]);
  };

  const handleStagePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    setLassoPoints((pts) => {
      if (pts.length < 4) return [];
      let minX = 1;
      let minY = 1;
      let maxX = 0;
      let maxY = 0;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = 0.025;
      const box: NormBox = {
        x: Math.max(0, minX - pad),
        y: Math.max(0, minY - pad),
        w: Math.min(1 - Math.max(0, minX - pad), Math.max(0.12, maxX - minX + pad * 2)),
        h: Math.min(1 - Math.max(0, minY - pad), Math.max(0.1, maxY - minY + pad * 2)),
      };
      setCircleBox(box);
      return pts;
    });
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi)$/i.test(file.name || '');
    const objUrl = URL.createObjectURL(file);

    if (isVideo) {
      const vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'metadata';
      const finishVid = (ok: boolean) => {
        if (ok && vid.videoWidth && vid.videoHeight) {
          const maxDim = 1440;
          const scale = Math.min(1, maxDim / Math.max(vid.videoWidth, vid.videoHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vid.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(vid.videoHeight * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            setScreenDataUrl(canvas.toDataURL('image/jpeg', 0.88));
            setCaptureError('');
            setVisionResult(null);
            setLassoPoints([]);
            setCircleBox(null);
          }
        } else {
          setCaptureError('Could not load video frame. Please upload a screenshot.');
        }
        URL.revokeObjectURL(objUrl);
      };
      vid.onloadeddata = () => {
        if (vid.duration && Number.isFinite(vid.duration) && vid.duration > 0.5) {
          vid.currentTime = Math.min(0.5, vid.duration * 0.25);
        } else {
          finishVid(true);
        }
      };
      vid.onseeked = () => finishVid(true);
      vid.onerror = () => finishVid(false);
      vid.src = objUrl;
      return;
    }

    const img = new window.Image();
    img.onload = () => {
      try {
        const maxDim = 1440;
        const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        const out = ctx
          ? ((ctx.imageSmoothingEnabled = true),
            (ctx.imageSmoothingQuality = 'high'),
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height),
            canvas.toDataURL('image/jpeg', 0.88))
          : '';
        if (out) {
          setScreenDataUrl(out);
          setCaptureError('');
          setVisionResult(null);
          setLassoPoints([]);
          setCircleBox(null);
        }
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setCaptureError('Unsupported file. Please upload a valid screenshot.');
    };
    img.src = objUrl;
  };

  const toggleScreenVoiceQuestion = () => {
    if (isMicActive) {
      stopMic();
      return;
    }
    const WinAny = window as any;
    const SpeechRec = WinAny.SpeechRecognition || WinAny.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      jarvisSpeech.pauseForExternalMic();
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = activeLanguageCode || 'en-IN';
      recognitionRef.current = rec;
      setIsMicActive(true);
      jarvisAudio.playWakeWordDetected();

      rec.onresult = (ev: any) => {
        const res = ev.results?.[ev.resultIndex];
        if (!res) return;
        const transcript = String(res[0]?.transcript || '').trim();
        if (transcript) setScreenPrompt(transcript);
        if (res.isFinal && transcript) {
          stopMic();
          analyzeScreen(transcript);
        }
      };
      rec.onerror = () => stopMic();
      rec.onend = () => {
        setIsMicActive(false);
        recognitionRef.current = null;
        jarvisSpeech.resumeAfterExternalMic();
      };
      rec.start();
    } catch {
      stopMic();
    }
  };

  const toggleMiniPill = () => {
    if (!isNative) return;
    if (miniPillActive) {
      stopNativeLiveScreenShare();
      setMiniPillActive(false);
    } else {
      const ok = startNativeLiveScreenShare('Live');
      setMiniPillActive(ok);
    }
  };

  if (!isOpen) return null;

  // Compact Gemini-style Power-Button Assistant Sheet
  if (viewMode === 'assist') {
    return (
      <div
        onClick={() => {
          stopAll();
          onClose();
        }}
        className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#18191D]/98 border-t sm:border border-cyan-500/30 p-5 pb-6 space-y-4 shadow-[0_-12px_48px_rgba(0,0,0,0.85)]"
        >
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto sm:hidden" />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-[0_0_16px_rgba(34,211,238,0.45)]">
                <Sparkles className="w-4 h-4 text-black" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white leading-tight">J.A.R.V.I.S. Live</h2>
                <p className="text-xs text-[#9AA0A6]">Power &amp; Screen Assistant</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {isSpeaking && (
                <button
                  type="button"
                  data-no-mic-kick="true"
                  onClick={() => onStopSpeaking?.()}
                  className="min-h-[40px] px-3 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopAll();
                  onClose();
                }}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[#28292D] hover:bg-[#33353A] flex items-center justify-center text-[#C4C7C5] cursor-pointer"
                aria-label="Close Assistant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Primary Gemini-Style Action: Share Screen with Live */}
          <button
            type="button"
            onClick={() => {
              setViewMode('live_screen');
              captureCurrentScreen(true);
            }}
            className="w-full min-h-[54px] px-4 py-3 rounded-2xl bg-gradient-to-r from-[#8AB4F8]/20 via-cyan-500/20 to-blue-600/20 hover:from-[#8AB4F8]/30 hover:to-blue-600/30 border border-[#8AB4F8]/50 flex items-center justify-between text-left cursor-pointer transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#8AB4F8] text-[#1A1B1E] flex items-center justify-center shrink-0">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">Share screen with Live</div>
                <div className="text-xs text-[#BDC1C6]">
                  Show your screen, highlight anything &amp; ask live
                </div>
              </div>
            </div>
            <Radio className="w-4 h-4 text-[#8AB4F8] shrink-0" />
          </button>

          {/* 2x2 Quick Tools Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setViewMode('circle_screen');
                captureCurrentScreen(true);
              }}
              className="min-h-[56px] p-3 rounded-2xl bg-[#242529] hover:bg-[#2E3036] border border-white/10 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <CircleDot className="w-5 h-5 text-cyan-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">Circle &amp; Ask</div>
                <div className="text-[11px] text-[#9AA0A6]">Circle screen area</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onActivateVoice();
              }}
              className="min-h-[56px] p-3 rounded-2xl bg-[#242529] hover:bg-[#2E3036] border border-white/10 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <Mic className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">Voice Live</div>
                <div className="text-[11px] text-[#9AA0A6]">Speak command</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLens();
              }}
              className="min-h-[56px] p-3 rounded-2xl bg-[#242529] hover:bg-[#2E3036] border border-white/10 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <Scan className="w-5 h-5 text-emerald-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-white">Camera Lens</div>
                <div className="text-[11px] text-[#9AA0A6]">Math, Marathi, QR</div>
              </div>
            </button>

            {isNative ? (
              <button
                type="button"
                onClick={() => openAndroidDefaultAssistantSettings()}
                className="min-h-[56px] p-3 rounded-2xl bg-[#242529] hover:bg-[#2E3036] border border-white/10 flex items-center gap-2.5 text-left cursor-pointer"
              >
                <Sliders className="w-5 h-5 text-[#8AB4F8] shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">Power Key Setup</div>
                  <div className="text-[11px] text-[#9AA0A6]">Default Assistant</div>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                className="min-h-[56px] p-3 rounded-2xl bg-[#242529] hover:bg-[#2E3036] border border-white/10 flex items-center gap-2.5 text-left cursor-pointer"
              >
                <Globe className="w-5 h-5 text-[#8AB4F8] shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">AI Search</div>
                  <div className="text-[11px] text-[#9AA0A6]">Web, Videos, All</div>
                </div>
              </button>
            )}
          </div>

          {/* Ask J.A.R.V.I.S. Quick Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = assistInput.trim();
              if (!q) return;
              onClose();
              onRunCommand(q);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={assistInput}
              onChange={(e) => setAssistInput(e.target.value)}
              placeholder="Ask J.A.R.V.I.S. anything..."
              className="flex-1 min-w-0 min-h-[46px] rounded-full bg-[#28292D] border border-white/15 px-4 text-sm text-white placeholder:text-[#9AA0A6] focus:outline-none focus:border-[#8AB4F8]"
            />
            <button
              type="submit"
              disabled={!assistInput.trim()}
              className="min-w-[46px] min-h-[46px] rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] disabled:opacity-40 text-[#1A1B1E] flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Submit"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Live Screen Share + Circle-to-Search Screen Modal
  const svgPointsAttr = lassoPoints.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="px-3 sm:px-5 py-2.5 bg-[#121316] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setViewMode('assist')}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#242529] hover:bg-[#303238] flex items-center justify-center text-white cursor-pointer"
            title="Assistant Menu"
            aria-label="Back to Assistant Menu"
          >
            <Sparkles className="w-4 h-4 text-[#8AB4F8]" />
          </button>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">
              {viewMode === 'circle_screen' ? 'Circle & Ask Screen' : 'Live Screen Share'}
            </div>
            <div className="text-[11px] text-[#9AA0A6] truncate">
              {screenDataUrl
                ? 'Draw a circle on screen or ask any question'
                : 'Capture screen or upload screenshot'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isNative && (
            <button
              type="button"
              onClick={toggleMiniPill}
              className={`min-h-[40px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer border ${
                miniPillActive
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#242529] border-white/15 text-[#E8EAED]'
              }`}
              title="Float mini pill over other apps"
            >
              <Radio className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{miniPillActive ? 'Mini Pill ON' : 'Float Pill'}</span>
            </button>
          )}
          {(isSpeaking || isAnalyzing) && (
            <button
              type="button"
              onClick={stopAll}
              className="min-h-[40px] px-3 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopAll();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#242529] hover:bg-[#33353A] flex items-center justify-center text-[#C4C7C5] cursor-pointer"
            aria-label="Close Live Screen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Screen Canvas Stage */}
      <main className="relative flex-1 overflow-hidden bg-black flex items-center justify-center p-2 sm:p-4">
        {isCapturing ? (
          <div className="flex flex-col items-center gap-3 text-cyan-300">
            <Loader2 className="w-8 h-8 animate-spin" />
            <span className="text-sm text-[#C4C7C5]">Capturing live screen...</span>
          </div>
        ) : screenDataUrl ? (
          <div className="relative w-full h-full flex items-center justify-center">
            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              className="relative inline-flex items-center justify-center max-w-full max-h-full select-none touch-none cursor-crosshair"
            >
              <img
                src={screenDataUrl}
                alt="Captured screen for Live Ask & Circle-to-Search"
                draggable={false}
                className="max-w-full max-h-[64vh] object-contain rounded-xl border border-white/15 select-none block"
              />

              {/* Freehand Circle / Lasso SVG Trail */}
              {lassoPoints.length > 1 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <polyline
                    fill="rgba(138, 180, 248, 0.14)"
                    stroke="#38BDF8"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={svgPointsAttr}
                  />
                </svg>
              )}

              {/* Bounding Highlight around Circled Area */}
              {circleBox && (
                <div
                  style={{
                    left: `${circleBox.x * 100}%`,
                    top: `${circleBox.y * 100}%`,
                    width: `${circleBox.w * 100}%`,
                    height: `${circleBox.h * 100}%`,
                  }}
                  className="absolute border-2 border-[#8AB4F8] bg-[#8AB4F8]/10 rounded-2xl pointer-events-none shadow-[0_0_24px_rgba(138,180,248,0.45)]"
                />
              )}
            </div>

            {circleBox && !visionResult && !isAnalyzing && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => analyzeScreen()}
                  className="min-h-[42px] px-4 rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] font-semibold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <CircleDot className="w-4 h-4" />
                  <span>Ask About Circled Area</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLassoPoints([]);
                    setCircleBox(null);
                  }}
                  className="min-h-[42px] px-3 rounded-full bg-black/80 border border-white/20 text-white text-xs cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-md w-full rounded-3xl bg-[#18191D] border border-white/10 p-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#8AB4F8]/15 border border-[#8AB4F8]/40 flex items-center justify-center">
              <Monitor className="w-7 h-7 text-[#8AB4F8]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-white">Share Screen with J.A.R.V.I.S. Live</h3>
              <p className="text-xs text-[#9AA0A6] leading-relaxed">
                {captureError ||
                  'Capture your current screen to circle any question, Marathi text, video editing step, or app error.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => captureCurrentScreen(true)}
                className="min-h-[44px] px-5 rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Monitor className="w-4 h-4" />
                <span>Capture Screen Now</span>
              </button>
              <label className="min-h-[44px] px-4 rounded-full bg-[#28292D] hover:bg-[#33353A] text-white text-xs inline-flex items-center gap-2 cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                <span>Upload Screenshot / Video</span>
                <input type="file" accept="image/*,video/*" onChange={handleScreenshotUpload} className="hidden" />
              </label>
            </div>
          </div>
        )}

        {isAnalyzing && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pl-4 pr-2 py-1.5 rounded-full bg-black/85 border border-white/15 flex items-center gap-2.5 z-20">
            <Loader2 className="w-4 h-4 text-[#8AB4F8] animate-spin" />
            <span className="text-xs text-white whitespace-nowrap">Analyzing screen...</span>
            <button
              type="button"
              onClick={stopAll}
              className="min-h-[32px] px-2.5 rounded-full bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {/* Vision Results Sheet */}
        {visionResult && (
          <div className="absolute inset-x-0 bottom-0 max-h-[62vh] overflow-y-auto rounded-t-3xl bg-[#18191D]/98 backdrop-blur-xl border-t border-white/15 p-4 sm:p-5 space-y-3 z-20 shadow-[0_-12px_40px_rgba(0,0,0,0.85)]">
            <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#8AB4F8] text-xs font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Live Screen Answer</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(visionResult.finalAnswer || visionResult.spokenReply);
                      setCopiedAnswer(true);
                      window.setTimeout(() => setCopiedAnswer(false), 1600);
                    } catch {}
                  }}
                  className="min-h-[36px] px-2.5 rounded-full bg-[#28292D] text-xs text-white flex items-center gap-1 cursor-pointer"
                >
                  {copiedAnswer ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
                </button>
                {visionResult.spokenReply && (
                  <button
                    type="button"
                    data-no-mic-kick="true"
                    onClick={() => {
                      if (!isSpeaking) {
                        onSpeakReply(visionResult.spokenReply, visionResult.detectedLangCode);
                      }
                    }}
                    className={`min-h-[36px] px-2.5 rounded-full border text-xs flex items-center gap-1 cursor-pointer transition-colors ${
                      isSpeaking
                        ? 'bg-cyan-500/35 border-cyan-300 text-white shadow-[0_0_12px_rgba(34,211,238,0.4)]'
                        : 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/40 text-cyan-200'
                    }`}
                  >
                    <Volume2 className={`w-3.5 h-3.5 ${isSpeaking ? 'animate-pulse' : ''}`} />
                    <span>{isSpeaking ? 'Speaking...' : 'Listen'}</span>
                  </button>
                )}
                <button
                  type="button"
                  data-no-mic-kick="true"
                  onClick={stopAll}
                  className={`min-h-[36px] px-2.5 rounded-full border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                    isSpeaking
                      ? 'bg-red-600 hover:bg-red-500 border-red-400 text-white shadow-[0_0_14px_rgba(239,68,68,0.45)]'
                      : 'bg-red-600/85 hover:bg-red-500 border-red-400/60 text-white'
                  }`}
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisionResult(null)}
                  className="min-w-[36px] min-h-[36px] rounded-full bg-[#28292D] flex items-center justify-center text-[#C4C7C5] cursor-pointer"
                  aria-label="Hide result"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {visionResult.finalAnswer && (
              <div className="p-3.5 rounded-2xl bg-[#1E2A38] border border-[#8AB4F8]/35 text-sm sm:text-base font-medium text-white whitespace-pre-wrap leading-relaxed">
                {visionResult.finalAnswer}
              </div>
            )}

            {visionResult.steps.length > 0 && (
              <ol className="p-3.5 rounded-2xl bg-[#222328] border border-white/10 space-y-1.5 text-xs sm:text-sm text-[#E8EAED]">
                {visionResult.steps.map((st, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-[#8AB4F8] font-semibold shrink-0">{idx + 1}.</span>
                    <span>{st}</span>
                  </li>
                ))}
              </ol>
            )}

            {visionResult.quickFollowUps && visionResult.quickFollowUps.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {visionResult.quickFollowUps.map((q, idx) => (
                  <button
                    key={`${q}-${idx}`}
                    type="button"
                    onClick={() => analyzeScreen(q)}
                    className="min-h-[36px] px-3 py-1 rounded-full bg-[#242529] hover:bg-[#303238] border border-cyan-500/30 text-cyan-200 text-xs cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {visionResult.suggestedVideoQuery && (
                <button
                  type="button"
                  onClick={() => searchInsidePhoneApp('youtube', visionResult.suggestedVideoQuery!, true)}
                  className="min-h-[42px] px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Watch Tutorial on YouTube</span>
                </button>
              )}
              {(visionResult.extractedText || visionResult.finalAnswer) && (
                <button
                  type="button"
                  onClick={() =>
                    openExternalWebOrApp(
                      `https://www.google.com/search?q=${encodeURIComponent(
                        (visionResult.extractedText || visionResult.finalAnswer).slice(0, 120)
                      )}`
                    )
                  }
                  className="min-h-[42px] px-4 rounded-full bg-[#28292D] hover:bg-[#33353A] text-white text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-[#8AB4F8]" />
                  <span>Search on Google</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Ask & Capture Bar */}
      <footer className="px-3 sm:px-5 py-3 bg-[#121316] border-t border-white/10 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!screenDataUrl || isAnalyzing) return;
            analyzeScreen();
          }}
          className="max-w-2xl mx-auto flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => captureCurrentScreen(true)}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#242529] hover:bg-[#303238] border border-white/15 flex items-center justify-center text-[#E8EAED] cursor-pointer shrink-0"
            title="Re-capture current screen"
            aria-label="Re-capture screen"
          >
            {screenDataUrl ? <RotateCcw className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={screenPrompt}
            onChange={(e) => setScreenPrompt(e.target.value)}
            placeholder="Ask anything about this screen (or circle above)..."
            className="flex-1 min-w-0 min-h-[44px] rounded-full bg-[#242529] border border-white/15 px-4 text-xs sm:text-sm text-white placeholder:text-[#9AA0A6] focus:outline-none focus:border-[#8AB4F8]"
          />

          <button
            type="button"
            data-no-mic-kick="true"
            onClick={toggleScreenVoiceQuestion}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer shrink-0 ${
              isMicActive
                ? 'bg-amber-500/25 text-amber-300 border border-amber-400/50'
                : 'bg-[#242529] text-[#E8EAED] border border-white/15'
            }`}
            title="Speak question about screen"
            aria-label="Voice ask"
          >
            <Mic className={`w-4 h-4 ${isMicActive ? 'animate-pulse' : ''}`} />
          </button>

          <button
            type="submit"
            disabled={!screenDataUrl || isAnalyzing}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] disabled:opacity-40 text-[#1A1B1E] flex items-center justify-center cursor-pointer shrink-0"
            title="Analyze screen"
            aria-label="Analyze screen"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
      </footer>
    </div>
  );
};
