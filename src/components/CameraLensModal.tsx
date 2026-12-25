import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Calculator,
  Camera,
  Check,
  Copy,
  Crop,
  ExternalLink,
  Globe,
  Image,
  ImagePlus,
  Languages,
  Loader2,
  MessageSquarePlus,
  PlayCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Volume2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { getJarvisApiBaseUrls } from '../utils/localCommandParser';
import { jarvisAudio } from '../utils/audioFx';
import { openExternalWebOrApp } from '../utils/androidBridge';

export type LensMode = 'ask' | 'math' | 'translate' | 'qr';
type LensResultTab = 'all' | 'homework' | 'translate' | 'matches';

interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEFAULT_CROP_BOX: CropBox = { x: 0.1, y: 0.14, w: 0.8, h: 0.6 };

async function cropDataUrlToSelection(dataUrl: string, box: CropBox): Promise<string> {
  if (
    !dataUrl ||
    (box.x <= 0.02 && box.y <= 0.02 && box.w >= 0.96 && box.h >= 0.96)
  ) {
    return dataUrl;
  }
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
        const sw = Math.max(24, Math.min(img.naturalWidth - sx, Math.round(box.w * img.naturalWidth)));
        const sh = Math.max(24, Math.min(img.naturalHeight - sy, Math.round(box.h * img.naturalHeight)));
        const maxDim = 1600;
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
        finish(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        finish(dataUrl);
      }
    };
    img.onerror = () => finish(dataUrl);
    img.src = dataUrl;
  });
}

interface CameraLensModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeLanguage: string;
  activeLanguageCode: string;
  onSpeakReply: (text: string, overrideLangCode?: string) => void;
  isSpeaking?: boolean;
  onStopSpeaking?: () => void;
  onOpenSettings?: () => void;
}

const MODE_OPTIONS: Array<{
  id: LensMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ask', label: 'Search', icon: Search },
  { id: 'translate', label: 'Translate', icon: Languages },
  { id: 'math', label: 'Homework', icon: Calculator },
  { id: 'qr', label: 'QR', icon: QrCode },
];

export const CameraLensModal: React.FC<CameraLensModalProps> = ({
  isOpen,
  onClose,
  activeLanguage,
  activeLanguageCode,
  onSpeakReply,
  isSpeaking = false,
  onStopSpeaking,
  onOpenSettings,
}) => {
  const [mode, setMode] = useState<LensMode>('ask');
  const [resultTab, setResultTab] = useState<LensResultTab>('all');
  const [targetLanguage, setTargetLanguage] = useState<string>(
    activeLanguage === 'English' ? 'Hindi' : activeLanguage || 'Hindi'
  );
  const [promptInput, setPromptInput] = useState<string>('');
  const [followUpInput, setFollowUpInput] = useState<string>('');
  const [showNoteBar, setShowNoteBar] = useState<boolean>(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>('');
  const [cropBox, setCropBox] = useState<CropBox>(DEFAULT_CROP_BOX);
  const [cropDirty, setCropDirty] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [maxZoom, setMaxZoom] = useState<number>(4);
  const [hwZoomSupported, setHwZoomSupported] = useState<boolean>(false);
  const [hdEnhance, setHdEnhance] = useState<boolean>(true);
  const [focusPulse, setFocusPulse] = useState<{ x: number; y: number } | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [justStopped, setJustStopped] = useState<boolean>(false);
  const [result, setResult] = useState<{
    extractedText: string;
    finalAnswer?: string;
    steps?: string[];
    visualMatches?: Array<{ title: string; subtitle: string; searchQuery: string }>;
    sources?: Array<{ title: string; url: string }>;
    suggestedVideoQuery?: string;
    quickFollowUps?: string[];
    detectedType?: string;
    detectedLangCode?: string;
    englishSummary: string;
    spokenReply: string;
    detectedQrValue?: string;
    isError?: boolean;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const analysisSeqRef = useRef<number>(0);
  const wasOpenRef = useRef<boolean>(false);
  const stoppedTimerRef = useRef<number | null>(null);
  const imageStageRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    kind: 'move' | 'tl' | 'tr' | 'bl' | 'br';
    startX: number;
    startY: number;
    startBox: CropBox;
  } | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setZoomLevel(1);
    setHwZoomSupported(false);
  }, []);

  const startCameraStream = useCallback(
    async (facing: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError('');
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera stream unavailable here — tap HD Camera or Gallery below to scan.');
        return;
      }
      try {
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: 3840, min: 1280 },
              height: { ideal: 2160, min: 720 },
            },
            audio: false,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: { ideal: facing },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: facing },
              audio: false,
            });
          }
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()?.[0];
        if (track && typeof track.applyConstraints === 'function') {
          try {
            const caps = typeof track.getCapabilities === 'function' ? (track.getCapabilities() as any) : null;
            const adv: Record<string, any> = {};
            if (caps?.focusMode?.includes?.('continuous')) {
              adv.focusMode = 'continuous';
            }
            if (caps?.exposureMode?.includes?.('continuous')) {
              adv.exposureMode = 'continuous';
            }
            if (caps?.whiteBalanceMode?.includes?.('continuous')) {
              adv.whiteBalanceMode = 'continuous';
            }
            if (caps?.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
              setHwZoomSupported(true);
              setMaxZoom(Math.min(8, Math.max(2, Math.floor(caps.zoom.max))));
            } else {
              setHwZoomSupported(false);
              setMaxZoom(4);
            }
            if (Object.keys(adv).length > 0) {
              await track.applyConstraints({ advanced: [adv as any] });
            }
          } catch {}
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
      } catch {
        setCameraError('Live preview blocked — tap HD Camera or Gallery below to capture.');
      }
    },
    [stopCameraStream]
  );

  const handleTapToFocus = async (e: React.MouseEvent<HTMLVideoElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setFocusPulse({
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100,
    });
    window.setTimeout(() => setFocusPulse(null), 900);
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    try {
      const caps = typeof track.getCapabilities === 'function' ? (track.getCapabilities() as any) : null;
      if (caps?.focusMode?.includes?.('single-shot')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' } as any] });
        window.setTimeout(() => {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] }).catch(() => {});
        }, 1200);
      } else if (caps?.focusMode?.includes?.('continuous')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] });
      }
    } catch {}
  };

  const applyLensZoom = async (target: number) => {
    const clamped = Math.max(1, Math.min(maxZoom, target));
    setZoomLevel(clamped);
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (track && hwZoomSupported && typeof track.applyConstraints === 'function') {
      try {
        await track.applyConstraints({ advanced: [{ zoom: clamped } as any] });
      } catch {}
    }
  };

  const onStopSpeakingRef = useRef(onStopSpeaking);
  onStopSpeakingRef.current = onStopSpeaking;

  const stopEverything = useCallback(() => {
    analysisSeqRef.current += 1;
    try {
      activeAbortRef.current?.abort();
    } catch {}
    activeAbortRef.current = null;
    setIsAnalyzing(false);
    onStopSpeakingRef.current?.();
  }, []);

  const handleStopClick = useCallback(() => {
    stopEverything();
    setJustStopped(true);
    if (stoppedTimerRef.current !== null) {
      window.clearTimeout(stoppedTimerRef.current);
    }
    stoppedTimerRef.current = window.setTimeout(() => {
      setJustStopped(false);
      stoppedTimerRef.current = null;
    }, 1500);
  }, [stopEverything]);

  const handleListenClick = useCallback(() => {
    if (!result?.spokenReply) return;
    if (stoppedTimerRef.current !== null) {
      window.clearTimeout(stoppedTimerRef.current);
      stoppedTimerRef.current = null;
    }
    setJustStopped(false);
    if (isSpeaking) return;
    onSpeakReply(result.spokenReply, result.detectedLangCode);
  }, [result, isSpeaking, onSpeakReply]);

  useEffect(() => {
    if (isOpen && !capturedDataUrl) {
      startCameraStream(facingMode);
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, capturedDataUrl, facingMode, startCameraStream, stopCameraStream]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    if (stoppedTimerRef.current !== null) {
      window.clearTimeout(stoppedTimerRef.current);
      stoppedTimerRef.current = null;
    }
    setJustStopped(false);
    stopEverything();
    setCapturedDataUrl('');
    setCropBox(DEFAULT_CROP_BOX);
    setCropDirty(false);
    setResult(null);
    setResultTab('all');
    setPromptInput('');
    setFollowUpInput('');
    setShowNoteBar(false);
    setCopiedText(false);
  }, [isOpen, stopEverything]);

  const startCropDrag = (
    e: React.PointerEvent,
    kind: 'move' | 'tl' | 'tr' | 'bl' | 'br'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...cropBox },
    };

    const onMove = (ev: PointerEvent) => {
      const ds = dragStateRef.current;
      const stage = imageStageRef.current;
      if (!ds || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dx = (ev.clientX - ds.startX) / rect.width;
      const dy = (ev.clientY - ds.startY) / rect.height;
      const minSize = 0.15;
      const b = ds.startBox;
      let next: CropBox = { ...b };

      if (ds.kind === 'move') {
        next.x = Math.max(0, Math.min(1 - b.w, b.x + dx));
        next.y = Math.max(0, Math.min(1 - b.h, b.y + dy));
      } else if (ds.kind === 'tl') {
        const right = b.x + b.w;
        const bottom = b.y + b.h;
        const nx = Math.max(0, Math.min(right - minSize, b.x + dx));
        const ny = Math.max(0, Math.min(bottom - minSize, b.y + dy));
        next = { x: nx, y: ny, w: right - nx, h: bottom - ny };
      } else if (ds.kind === 'tr') {
        const bottom = b.y + b.h;
        const nw = Math.max(minSize, Math.min(1 - b.x, b.w + dx));
        const ny = Math.max(0, Math.min(bottom - minSize, b.y + dy));
        next = { x: b.x, y: ny, w: nw, h: bottom - ny };
      } else if (ds.kind === 'bl') {
        const right = b.x + b.w;
        const nx = Math.max(0, Math.min(right - minSize, b.x + dx));
        const nh = Math.max(minSize, Math.min(1 - b.y, b.h + dy));
        next = { x: nx, y: b.y, w: right - nx, h: nh };
      } else if (ds.kind === 'br') {
        const nw = Math.max(minSize, Math.min(1 - b.x, b.w + dx));
        const nh = Math.max(minSize, Math.min(1 - b.y, b.h + dy));
        next = { x: b.x, y: b.y, w: nw, h: nh };
      }

      setCropBox(next);
      setCropDirty(true);
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as any],
      });
      setTorchOn(next);
    } catch {
      setTorchOn(false);
    }
  };

  const tryDetectQrLocally = async (dataUrl: string): Promise<string> => {
    try {
      const WinAny = window as any;
      if (!WinAny.BarcodeDetector) return '';
      const detector = new WinAny.BarcodeDetector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'code_128', 'data_matrix'],
      });
      const img = new window.Image();
      img.src = dataUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const codes = await detector.detect(img);
      if (Array.isArray(codes) && codes.length > 0 && codes[0]?.rawValue) {
        return String(codes[0].rawValue).trim();
      }
    } catch {}
    return '';
  };

  const analyzeImage = async (
    dataUrl: string,
    chosenMode: LensMode = mode,
    overridePrompt?: string,
    useCropBox: boolean = true
  ) => {
    if (!dataUrl) return;
    onStopSpeaking?.();
    const mySeq = ++analysisSeqRef.current;
    try {
      activeAbortRef.current?.abort();
    } catch {}
    setIsAnalyzing(true);
    setJustStopped(false);
    setResult(null);
    setResultTab(chosenMode === 'math' ? 'homework' : chosenMode === 'translate' ? 'translate' : 'all');
    setCopiedText(false);
    jarvisAudio.playTerminalTick();

    try {
      const croppedOrFull =
        useCropBox && cropDirty
          ? await cropDataUrlToSelection(dataUrl, cropBox)
          : dataUrl;
      const effectiveDataUrl = await downscaleDataUrlIfNeeded(croppedOrFull, 1600, 0.90);

      if (mySeq !== analysisSeqRef.current) return;

      if (chosenMode === 'qr') {
        const qrRaw = await tryDetectQrLocally(effectiveDataUrl);
        if (mySeq !== analysisSeqRef.current) return;
        if (qrRaw) {
          const isHttpUrl = /^https?:\/\//i.test(qrRaw);
          const reply = isHttpUrl
            ? `Yes, Sir. QR code decoded: ${qrRaw}`
            : `Scanned code detected: ${qrRaw}`;
          setResult({
            extractedText: qrRaw,
            finalAnswer: qrRaw,
            steps: [reply],
            detectedType: 'qr',
            detectedLangCode: 'en-IN',
            englishSummary: reply,
            spokenReply: reply,
            detectedQrValue: qrRaw,
          });
          onSpeakReply(reply, 'en-IN');
          return;
        }
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offlineMsg =
          chosenMode === 'qr'
            ? 'Offline: local QR scanning works automatically when a clear code is in frame. Full image AI requires internet.'
            : 'Camera image captured, but AI visual analysis needs Wi-Fi or Mobile Data.';
        setResult({
          extractedText: '',
          finalAnswer: offlineMsg,
          steps: [],
          englishSummary: offlineMsg,
          spokenReply: offlineMsg,
        });
        return;
      }

      const activePrompt = (overridePrompt !== undefined ? overridePrompt : promptInput).trim();
      const candidateBases = getJarvisApiBaseUrls();
      let payload: any = null;
      let serverBusyMsg = '';
      let wasAborted = false;
      for (const apiBase of candidateBases) {
        for (let attempt = 0; attempt < 2; attempt++) {
          if (mySeq !== analysisSeqRef.current) return;
          const controller = new AbortController();
          activeAbortRef.current = controller;
          const tid = window.setTimeout(() => controller.abort(), 20000);
          try {
            const res = await fetch(`${apiBase}/api/jarvis/vision`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                imageBase64: effectiveDataUrl,
                mimeType: 'image/jpeg',
                mode: chosenMode,
                prompt: activePrompt,
                targetLanguage,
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
            if (data && (data.spokenReply || data.englishSummary || data.error)) {
              serverBusyMsg = String(data.spokenReply || data.englishSummary || data.error).trim();
            } else if (res.status === 404) {
              serverBusyMsg =
                'Visual server returned 404 (not published live yet). Please Publish the app in AI Studio or update Server URL in Settings — meanwhile tap Open Google Lens or Search Google Images below.';
            } else if (res.status === 401 || res.status === 403) {
              serverBusyMsg =
                'Visual server requires sign-in. Please Publish the app in AI Studio or set your live Server URL in Settings.';
            }
            if (res.status === 503 && attempt === 0) {
              await new Promise((resolve) => window.setTimeout(resolve, 450));
              continue;
            }
            break;
          } catch (err: any) {
            window.clearTimeout(tid);
            if (mySeq !== analysisSeqRef.current) {
              wasAborted = true;
              break;
            }
            // Per-URL timeout or network blip: fall through cleanly to the next candidate server URL
            break;
          }
        }
        if (payload || wasAborted || mySeq !== analysisSeqRef.current) break;
      }

      if (mySeq !== analysisSeqRef.current) return;
      if (wasAborted && !payload) {
        if (!serverBusyMsg) {
          const timeoutMsg = 'Scan timed out or was cancelled. Please tap Re-scan to try again.';
          setResult({
            extractedText: '',
            finalAnswer: timeoutMsg,
            steps: [],
            englishSummary: timeoutMsg,
            spokenReply: timeoutMsg,
            isError: true,
          });
        }
        return;
      }

      if (payload) {
        const spoken = String(payload.spokenReply || payload.answer || payload.finalAnswer || payload.englishSummary || '').trim();
        const finalAns = String(payload.finalAnswer || spoken || payload.englishSummary || '').trim();
        const english = String(payload.englishSummary || payload.answer || spoken).trim();
        const extracted = String(payload.extractedText || '').trim();
        const stepsList: string[] = Array.isArray(payload.steps)
          ? payload.steps.map((s: any) => String(s || '').trim()).filter(Boolean)
          : [];
        const followUps: string[] = Array.isArray(payload.quickFollowUps)
          ? payload.quickFollowUps.map((s: any) => String(s || '').trim()).filter(Boolean)
          : [];
        const langHint = String(payload.detectedLangCode || '').trim() || undefined;
        const visualMatchesList = Array.isArray(payload.visualMatches)
          ? payload.visualMatches
              .map((m: any) => ({
                title: String(m?.title || '').trim(),
                subtitle: String(m?.subtitle || '').trim(),
                searchQuery: String(m?.searchQuery || m?.title || '').trim(),
              }))
              .filter((m: any) => m.title)
          : [];
        const sourcesList = Array.isArray(payload.sources)
          ? payload.sources
              .map((s: any) => ({
                title: String(s?.title || '').trim(),
                url: String(s?.url || '').trim(),
              }))
              .filter((s: any) => s.title && /^https?:\/\//i.test(s.url))
          : [];
        setResult({
          extractedText: extracted,
          finalAnswer: finalAns,
          steps: stepsList,
          visualMatches: visualMatchesList.length > 0 ? visualMatchesList : undefined,
          sources: sourcesList.length > 0 ? sourcesList : undefined,
          suggestedVideoQuery: payload.suggestedVideoQuery ? String(payload.suggestedVideoQuery).trim() : undefined,
          quickFollowUps: followUps.length > 0 ? followUps : undefined,
          detectedType: String(payload.detectedType || chosenMode),
          detectedLangCode: langHint,
          englishSummary: english,
          spokenReply: spoken,
          detectedQrValue: chosenMode === 'qr' && /^https?:\/\//i.test(extracted) ? extracted : undefined,
        });
        if (spoken) {
          onSpeakReply(spoken, langHint);
        }
        jarvisAudio.playTaskSuccess();
      } else {
        if (activePrompt) {
          try {
            const { resolveLiveKnowledgeAnswer } = await import('../utils/knowledgeEngine');
            const kb = await resolveLiveKnowledgeAnswer(activePrompt, activeLanguageCode || 'en-IN');
            if (kb?.answer) {
              setResult({
                extractedText: '',
                finalAnswer: kb.answer,
                steps: [],
                englishSummary: kb.answer,
                spokenReply: kb.answer,
                detectedLangCode: activeLanguageCode || 'en-IN',
              });
              onSpeakReply(kb.answer, activeLanguageCode || 'en-IN');
              return;
            }
          } catch {}
        }
        const errReply =
          serverBusyMsg ||
          'Apologies, Sir. The visual server is momentarily busy or unreachable. Please tap Re-scan in a moment.';
        setResult({
          extractedText: '',
          finalAnswer: errReply,
          steps: [],
          englishSummary: errReply,
          spokenReply: errReply,
          isError: true,
        });
      }
    } finally {
      if (mySeq === analysisSeqRef.current) {
        activeAbortRef.current = null;
        setIsAnalyzing(false);
      }
    }
  };

  const compressBitmapToJpeg = async (
    source: HTMLImageElement | HTMLVideoElement | ImageBitmap,
    srcWidth: number,
    srcHeight: number,
    maxDim: number = 2048,
    quality: number = 0.94
  ): Promise<string> => {
    const scale = Math.min(1, maxDim / Math.max(1, srcWidth, srcHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcWidth * scale));
    canvas.height = Math.max(1, Math.round(srcHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  const downscaleDataUrlIfNeeded = async (
    dataUrl: string,
    maxDim: number = 1600,
    quality: number = 0.90
  ): Promise<string> => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = async () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (Math.max(w, h) <= maxDim && dataUrl.length < 1_400_000) {
          resolve(dataUrl);
          return;
        }
        try {
          const out = await compressBitmapToJpeg(img, w, h, maxDim, quality);
          resolve(out || dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const captureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    let dataUrl = '';
    try {
      const track = streamRef.current?.getVideoTracks()?.[0];
      const ImageCaptureCtor = (window as any).ImageCapture;
      if (track && typeof ImageCaptureCtor === 'function') {
        const cap = new ImageCaptureCtor(track);
        let photoBlob: Blob | null = null;
        try {
          if (typeof cap.getPhotoCapabilities === 'function') {
            const pc = await cap.getPhotoCapabilities();
            const photoSettings: Record<string, any> = {};
            if (pc?.imageWidth?.max) photoSettings.imageWidth = Math.min(4096, pc.imageWidth.max);
            if (pc?.imageHeight?.max) photoSettings.imageHeight = Math.min(4096, pc.imageHeight.max);
            photoBlob = await cap.takePhoto(Object.keys(photoSettings).length > 0 ? photoSettings : undefined);
          } else {
            photoBlob = await cap.takePhoto();
          }
        } catch {
          photoBlob = await cap.takePhoto();
        }
        if (photoBlob && photoBlob.size > 0) {
          const objUrl = URL.createObjectURL(photoBlob);
          try {
            const img = new window.Image();
            await new Promise<void>((resolve, reject) => {
              img.onload = () => resolve();
              img.onerror = () => reject(new Error('Image load failed'));
              img.src = objUrl;
            });
            dataUrl = await compressBitmapToJpeg(img, img.naturalWidth || img.width, img.naturalHeight || img.height, 2048, 0.94);
          } finally {
            URL.revokeObjectURL(objUrl);
          }
        }
      }
    } catch {}
    if (!dataUrl) {
      if (!hwZoomSupported && zoomLevel > 1) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const cropW = vw / zoomLevel;
        const cropH = vh / zoomLevel;
        const sx = (vw - cropW) / 2;
        const sy = (vh - cropH) / 2;
        const zCanvas = document.createElement('canvas');
        const maxD = 2048;
        const sc = Math.min(1, maxD / Math.max(1, cropW, cropH));
        zCanvas.width = Math.max(1, Math.round(cropW * sc));
        zCanvas.height = Math.max(1, Math.round(cropH * sc));
        const zCtx = zCanvas.getContext('2d');
        if (zCtx) {
          zCtx.imageSmoothingEnabled = true;
          zCtx.imageSmoothingQuality = 'high';
          if (hdEnhance) zCtx.filter = 'contrast(1.06) saturate(1.06)';
          zCtx.drawImage(video, sx, sy, cropW, cropH, 0, 0, zCanvas.width, zCanvas.height);
          dataUrl = zCanvas.toDataURL('image/jpeg', 0.95);
        }
      }
      if (!dataUrl) {
        dataUrl = await compressBitmapToJpeg(video, video.videoWidth, video.videoHeight, 2048, 0.95);
      }
    }
    if (!dataUrl) return;
    stopCameraStream();
    setCropBox(DEFAULT_CROP_BOX);
    setCropDirty(false);
    setCapturedDataUrl(dataUrl);
    await analyzeImage(dataUrl, mode, undefined, false);
  };

  const extractFrameFromVideoFile = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'metadata';

      let settled = false;
      const done = (out: string) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        try {
          vid.pause();
          vid.removeAttribute('src');
          vid.load();
        } catch {}
        URL.revokeObjectURL(url);
        resolve(out);
      };

      const timeout = window.setTimeout(() => done(''), 5500);

      const drawCurrent = async () => {
        if (!vid.videoWidth || !vid.videoHeight) {
          done('');
          return;
        }
        try {
          const out = await compressBitmapToJpeg(vid, vid.videoWidth, vid.videoHeight);
          done(out);
        } catch {
          done('');
        }
      };

      vid.onloadeddata = () => {
        if (vid.duration && Number.isFinite(vid.duration) && vid.duration > 0.6) {
          vid.currentTime = Math.min(0.6, vid.duration * 0.25);
        } else {
          drawCurrent();
        }
      };
      vid.onseeked = () => {
        drawCurrent();
      };
      vid.onerror = () => done('');
      vid.src = url;
    });
  };

  const handleSelectedMediaFile = async (file: File) => {
    const isVideoFile =
      file.type.startsWith('video/') ||
      /\.(mp4|mov|webm|mkv|avi|3gp)$/i.test(file.name || '');

    if (isVideoFile) {
      setIsAnalyzing(true);
      setResult(null);
      const frameUrl = await extractFrameFromVideoFile(file);
      if (!frameUrl) {
        setIsAnalyzing(false);
        const msg = 'Could not read frame from this video. Please upload a photo or screenshot instead.';
        setResult({
          extractedText: '',
          finalAnswer: msg,
          steps: [],
          englishSummary: msg,
          spokenReply: msg,
          isError: true,
        });
        return;
      }
      stopCameraStream();
      setCropBox(DEFAULT_CROP_BOX);
      setCropDirty(false);
      setCapturedDataUrl(frameUrl);
      await analyzeImage(frameUrl, mode, undefined, false);
      return;
    }

    const objUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = async () => {
      try {
        const dataUrl = await compressBitmapToJpeg(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height
        );
        if (!dataUrl) return;
        stopCameraStream();
        setCropBox(DEFAULT_CROP_BOX);
        setCropDirty(false);
        setCapturedDataUrl(dataUrl);
        await analyzeImage(dataUrl, mode, undefined, false);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setIsAnalyzing(false);
      const msg = 'Unsupported media format. Please choose a valid photo or short video.';
      setResult({
        extractedText: '',
        finalAnswer: msg,
        steps: [],
        englishSummary: msg,
        spokenReply: msg,
        isError: true,
      });
    };
    img.src = objUrl;
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    handleSelectedMediaFile(file);
  };

  const handleCopyResult = async () => {
    const textToCopy = result?.extractedText || result?.spokenReply || result?.englishSummary || '';
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {}
  };

  const searchQueryOnGoogle = () => {
    const q = (result?.extractedText || result?.englishSummary || promptInput || '').trim();
    if (!q) return;
    openExternalWebOrApp(`https://www.google.com/search?q=${encodeURIComponent(q.slice(0, 140))}`);
  };

  if (!isOpen) return null;

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer?.files?.[0];
        if (f) handleSelectedMediaFile(f);
      }}
      className="fixed inset-0 z-50 w-full max-w-full overflow-hidden bg-black text-white flex flex-col"
    >
      {/* Full-Bleed Google-Lens Camera Viewfinder */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center rounded-b-3xl">
        {capturedDataUrl ? (
          <div className="relative w-full h-full flex items-center justify-center p-2">
            <div
              ref={imageStageRef}
              className="relative inline-flex items-center justify-center max-w-full max-h-full select-none"
            >
              <img
                src={capturedDataUrl}
                alt="Captured scene in J.A.R.V.I.S. Lens"
                draggable={false}
                className="max-w-full max-h-[68vh] object-contain bg-black rounded-xl select-none block"
              />
              {/* Interactive Draggable White Corner-Bracket Crop Frame */}
              <div
                onPointerDown={(e) => startCropDrag(e, 'move')}
                style={{
                  left: `${cropBox.x * 100}%`,
                  top: `${cropBox.y * 100}%`,
                  width: `${cropBox.w * 100}%`,
                  height: `${cropBox.h * 100}%`,
                }}
                className="absolute border border-white/45 bg-cyan-400/5 rounded-2xl cursor-move touch-none shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              >
                <button
                  type="button"
                  aria-label="Resize top left"
                  onPointerDown={(e) => startCropDrag(e, 'tl')}
                  className="absolute -top-2 -left-2 w-8 h-8 flex items-start justify-start cursor-nwse-resize touch-none"
                >
                  <span className="w-6 h-6 rounded-tl-xl border-t-[3.5px] border-l-[3.5px] border-white block" />
                </button>
                <button
                  type="button"
                  aria-label="Resize top right"
                  onPointerDown={(e) => startCropDrag(e, 'tr')}
                  className="absolute -top-2 -right-2 w-8 h-8 flex items-start justify-end cursor-nesw-resize touch-none"
                >
                  <span className="w-6 h-6 rounded-tr-xl border-t-[3.5px] border-r-[3.5px] border-white block" />
                </button>
                <button
                  type="button"
                  aria-label="Resize bottom left"
                  onPointerDown={(e) => startCropDrag(e, 'bl')}
                  className="absolute -bottom-2 -left-2 w-8 h-8 flex items-end justify-start cursor-nesw-resize touch-none"
                >
                  <span className="w-6 h-6 rounded-bl-xl border-b-[3.5px] border-l-[3.5px] border-white block" />
                </button>
                <button
                  type="button"
                  aria-label="Resize bottom right"
                  onPointerDown={(e) => startCropDrag(e, 'br')}
                  className="absolute -bottom-2 -right-2 w-8 h-8 flex items-end justify-end cursor-nwse-resize touch-none"
                >
                  <span className="w-6 h-6 rounded-br-xl border-b-[3.5px] border-r-[3.5px] border-white block" />
                </button>
              </div>
            </div>

            {!isAnalyzing && !result && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => analyzeImage(capturedDataUrl, mode, undefined, true)}
                  className="min-h-[42px] px-4 rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] font-semibold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>{cropDirty ? 'Search Selected Area' : 'Analyze Area'}</span>
                </button>
                {cropDirty && (
                  <button
                    type="button"
                    onClick={() => {
                      setCropBox(DEFAULT_CROP_BOX);
                      setCropDirty(false);
                    }}
                    className="min-h-[42px] px-3 rounded-full bg-black/75 border border-white/20 text-white text-xs cursor-pointer"
                  >
                    Reset Crop
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onClick={handleTapToFocus}
              style={{
                transform: !hwZoomSupported && zoomLevel > 1 ? `scale(${zoomLevel})` : undefined,
                filter: hdEnhance ? 'contrast(1.06) saturate(1.06) brightness(1.02)' : undefined,
              }}
              className="w-full h-full object-cover cursor-crosshair transition-transform duration-150"
            />
            {focusPulse && (
              <div
                style={{ left: `${focusPulse.x}%`, top: `${focusPulse.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-2 border-cyan-300 pointer-events-none animate-ping"
              />
            )}
            {cameraActive && !result && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 z-10">
                {[1, 2, 3, 4].filter((z) => z <= maxZoom).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => applyLensZoom(z)}
                    className={`min-w-[34px] h-7 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      Math.round(zoomLevel) === z
                        ? 'bg-cyan-400 text-black'
                        : 'text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {z}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setHdEnhance((v) => !v)}
                  className={`ml-1 px-2 h-7 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                    hdEnhance
                      ? 'border-cyan-300/70 bg-cyan-500/25 text-cyan-200'
                      : 'border-white/20 text-white/65 hover:text-white'
                  }`}
                  title="Toggle HD Clarity Boost"
                >
                  HDR+
                </button>
              </div>
            )}
            {cameraError && (
              <div className="absolute inset-0 flex items-center justify-center p-6 bg-black/80 text-center">
                <p className="text-sm text-[#BDC1C6] max-w-sm leading-relaxed">{cameraError}</p>
              </div>
            )}
          </>
        )}

        {/* Top Bar: Back + Flash | J.A.R.V.I.S. Lens | Stop Speaking + Flip / Retake */}
        <div className="absolute top-0 inset-x-0 px-3 pt-3 pb-6 bg-gradient-to-b from-black/70 via-black/25 to-transparent flex items-center justify-between z-10 pointer-events-none">
          <div className="flex items-center gap-1 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                stopEverything();
                onClose();
              }}
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-black/45 cursor-pointer"
              title="Back"
              aria-label="Close Lens"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {!capturedDataUrl && facingMode === 'environment' && (
              <button
                type="button"
                onClick={toggleTorch}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-black/45 cursor-pointer"
                title="Flash"
                aria-label="Toggle flash"
              >
                {torchOn ? <Zap className="w-5 h-5 text-amber-300" /> : <ZapOff className="w-5 h-5" />}
              </button>
            )}
          </div>

          <span className="text-base font-medium tracking-tight text-white drop-shadow">
            J.A.R.V.I.S. Lens
          </span>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            {(isSpeaking || isAnalyzing) && (
              <button
                type="button"
                data-no-mic-kick="true"
                onClick={handleStopClick}
                className="min-h-[40px] px-3 rounded-full bg-red-600/90 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer"
                title="Stop speaking or scanning"
                aria-label="Stop"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{justStopped ? 'Stopped' : 'Stop'}</span>
              </button>
            )}
            {!capturedDataUrl ? (
              <button
                type="button"
                onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-black/45 cursor-pointer"
                title="Flip camera"
                aria-label="Switch Camera"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopEverything();
                  setCapturedDataUrl('');
                  setCropBox(DEFAULT_CROP_BOX);
                  setCropDirty(false);
                  setResult(null);
                }}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-black/45 cursor-pointer"
                title="Retake photo"
                aria-label="Retake Photo"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Pure Google-Lens 4 White Rounded Corner Arcs (Live Viewfinder Only) */}
        {!capturedDataUrl && !result && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center px-10">
            <div className="relative w-60 h-60 sm:w-72 sm:h-72">
              <span className="absolute top-0 left-0 w-9 h-9 rounded-tl-3xl border-t-[3px] border-l-[3px] border-white/95" />
              <span className="absolute top-0 right-0 w-9 h-9 rounded-tr-3xl border-t-[3px] border-r-[3px] border-white/95" />
              <span className="absolute bottom-0 left-0 w-9 h-9 rounded-bl-3xl border-b-[3px] border-l-[3px] border-white/95" />
              <span className="absolute bottom-0 right-0 w-9 h-9 rounded-br-3xl border-b-[3px] border-r-[3px] border-white/95" />
            </div>
          </div>
        )}

        {/* Analyzing Badge with Cancel */}
        {isAnalyzing && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pl-4 pr-2 py-1.5 rounded-full bg-black/80 backdrop-blur-md border border-white/15 flex items-center gap-2.5 z-10">
            <Loader2 className="w-4 h-4 text-cyan-300 animate-spin" />
            <span className="text-xs font-medium text-white whitespace-nowrap">Solving with Lens...</span>
            <button
              type="button"
              data-no-mic-kick="true"
              onClick={handleStopClick}
              className="min-h-[32px] px-2.5 rounded-full bg-red-600/85 hover:bg-red-500 text-white text-[11px] font-semibold cursor-pointer"
            >
              {justStopped ? 'Stopped' : 'Stop'}
            </button>
          </div>
        )}

        {/* Optional Note / Translate Language Bar (Only shown when Translate selected or user opens Ask note) */}
        {!result && (showNoteBar || mode === 'translate') && (
          <div className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md flex items-center gap-2 z-10">
            {showNoteBar && (
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder={
                  mode === 'math'
                    ? 'Add homework note (e.g. Marathi / Hindi)...'
                    : mode === 'translate'
                    ? 'Optional note...'
                    : 'Ask about this scene (Marathi / Hindi / English)...'
                }
                className="flex-1 min-h-[42px] rounded-full bg-black/75 backdrop-blur-md border border-white/20 px-4 text-xs sm:text-sm text-white placeholder:text-slate-300 focus:outline-none focus:border-cyan-400"
              />
            )}
            {mode === 'translate' && (
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="min-h-[42px] mx-auto rounded-full bg-black/80 backdrop-blur-md border border-white/25 px-4 text-xs font-medium text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                <option value="Hindi">To Hindi</option>
                <option value="Marathi">To Marathi (मराठी)</option>
                <option value="English">To English</option>
                <option value="Hinglish">To Hinglish</option>
                <option value="Urdu">To Urdu</option>
                <option value="Arabic">To Arabic</option>
                <option value="Spanish">To Spanish</option>
              </select>
            )}
          </div>
        )}

        {/* Google-Lens-Style Bottom Results Sheet with Result Tabs & Inline Follow-Up */}
        {result && (
          <div className="absolute inset-x-0 bottom-0 max-h-[70vh] overflow-y-auto rounded-t-3xl bg-[#18191D]/98 backdrop-blur-xl border-t border-white/15 p-4 sm:p-5 space-y-3.5 z-20 shadow-[0_-12px_40px_rgba(0,0,0,0.85)]">
            <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#8AB4F8] text-xs font-semibold">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  {result.detectedType === 'math'
                    ? 'Homework Solution'
                    : result.detectedType === 'translate'
                    ? 'Translation'
                    : 'J.A.R.V.I.S. Lens'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleCopyResult}
                  className="min-h-[40px] px-3 py-1.5 rounded-full bg-[#28292D] hover:bg-[#33353A] text-[#E8EAED] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText ? 'Copied' : 'Copy'}</span>
                </button>
                {result.spokenReply && (
                  <button
                    type="button"
                    data-no-mic-kick="true"
                    onClick={handleListenClick}
                    className={`min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isSpeaking
                        ? 'bg-cyan-500/35 border-cyan-300 text-white shadow-[0_0_14px_rgba(34,211,238,0.4)]'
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
                  onClick={handleStopClick}
                  className={`min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isSpeaking
                      ? 'bg-red-600 hover:bg-red-500 border-red-400 text-white shadow-[0_0_16px_rgba(239,68,68,0.45)]'
                      : justStopped
                      ? 'bg-emerald-950/70 border-emerald-400/60 text-emerald-300'
                      : 'bg-[#28292D] hover:bg-red-600/30 border-red-400/40 text-red-300'
                  }`}
                  title="Stop voice reading"
                  aria-label="Stop voice"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{justStopped ? 'Stopped' : 'Stop'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopEverything();
                    setResult(null);
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-full bg-[#28292D] hover:bg-[#33353A] flex items-center justify-center text-[#C4C7C5] cursor-pointer"
                  aria-label="Hide results"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Google-Lens Tab Strip (All | Homework | Translate | Matches) */}
            <div className="flex items-center gap-5 border-b border-white/10 overflow-x-auto text-xs font-medium px-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'homework', label: 'Homework' },
                  { id: 'translate', label: 'Translate' },
                  { id: 'matches', label: 'Matches' },
                ] as Array<{ id: LensResultTab; label: string }>
              ).map((tab) => {
                const active = resultTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setResultTab(tab.id);
                      if (tab.id === 'homework' && mode !== 'math' && capturedDataUrl) {
                        setMode('math');
                        analyzeImage(capturedDataUrl, 'math');
                      } else if (tab.id === 'translate' && mode !== 'translate' && capturedDataUrl) {
                        setMode('translate');
                        analyzeImage(capturedDataUrl, 'translate');
                      }
                    }}
                    className={`min-h-[38px] pb-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[#8AB4F8] text-[#8AB4F8]'
                        : 'border-transparent text-[#9AA0A6] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {resultTab === 'translate' && (
              <div className="flex items-center gap-2">
                <select
                  value={targetLanguage}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setTargetLanguage(nextLang);
                    setMode('translate');
                  }}
                  className="min-h-[40px] rounded-xl bg-[#242529] border border-white/15 px-3 text-xs text-white focus:outline-none focus:border-[#8AB4F8]"
                >
                  <option value="Hindi">To Hindi</option>
                  <option value="Marathi">To Marathi (मराठी)</option>
                  <option value="English">To English</option>
                  <option value="Hinglish">To Hinglish</option>
                  <option value="Urdu">To Urdu</option>
                  <option value="Arabic">To Arabic</option>
                  <option value="Spanish">To Spanish</option>
                </select>
                {capturedDataUrl && (
                  <button
                    type="button"
                    onClick={() => analyzeImage(capturedDataUrl, 'translate')}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#8AB4F8] text-[#1A1B1E] text-xs font-semibold cursor-pointer"
                  >
                    Re-translate
                  </button>
                )}
              </div>
            )}

            {resultTab !== 'matches' ? (
              <>
                {result.extractedText && (
                  <div className="p-3.5 rounded-2xl bg-[#222328] border border-white/10 space-y-1">
                    <div className="text-[11px] font-medium text-[#9AA0A6]">Scanned Question / Text</div>
                    <div className="text-sm text-[#E8EAED] break-words leading-relaxed whitespace-pre-wrap">
                      {result.extractedText}
                    </div>
                  </div>
                )}

                {result.finalAnswer && (
                  <div className="p-4 rounded-2xl bg-[#1E2A38] border border-[#8AB4F8]/35 space-y-1">
                    <div className="text-[11px] font-semibold text-[#8AB4F8]">Answer</div>
                    <div className="text-base sm:text-lg font-semibold text-white leading-relaxed whitespace-pre-wrap">
                      {result.finalAnswer}
                    </div>
                  </div>
                )}

                {result.steps && result.steps.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-[#222328] border border-white/10 space-y-2">
                    <div className="text-[11px] font-medium text-[#9AA0A6]">Step-by-Step Explanation</div>
                    <ol className="space-y-1.5 text-sm text-[#E8EAED] leading-relaxed">
                      {result.steps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="text-xs font-semibold text-[#8AB4F8] tabular-nums mt-0.5 shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="whitespace-pre-wrap">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {result.spokenReply && result.spokenReply !== result.finalAnswer && (
                  <p className="text-sm text-[#D2D5DB] leading-relaxed whitespace-pre-wrap">
                    {result.spokenReply}
                  </p>
                )}

                {result.visualMatches && result.visualMatches.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-[#8AB4F8]">Worldwide Visual Matches</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {result.visualMatches.map((m, idx) => (
                        <button
                          key={`${m.title}-${idx}`}
                          type="button"
                          onClick={() =>
                            openExternalWebOrApp(
                              `https://www.google.com/search?q=${encodeURIComponent(m.searchQuery || m.title)}`
                            )
                          }
                          className="p-3 rounded-2xl bg-[#222328] hover:bg-[#2C2E35] border border-white/10 text-left space-y-1 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                            <span className="truncate">{m.title}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-[#8AB4F8] shrink-0" />
                          </div>
                          {m.subtitle && (
                            <p className="text-[11px] text-[#9AA0A6] line-clamp-2">{m.subtitle}</p>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {result.sources && result.sources.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[#9AA0A6]">Grounded Web Sources</div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.sources.map((src, idx) => (
                        <button
                          key={`${src.url}-${idx}`}
                          type="button"
                          onClick={() => openExternalWebOrApp(src.url)}
                          className="px-3 py-1.5 rounded-full bg-[#222328] hover:bg-[#2C2E35] border border-white/10 text-[11px] text-[#8AB4F8] inline-flex items-center gap-1.5 cursor-pointer max-w-full"
                        >
                          <Globe className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[180px]">{src.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!result.isError && (result.finalAnswer || result.extractedText) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        openExternalWebOrApp(
                          `https://www.google.com/search?q=${encodeURIComponent(
                            (result.visualMatches?.[0]?.searchQuery || result.extractedText || result.finalAnswer || promptInput)
                              .slice(0, 120)
                          )}`
                        )
                      }
                      className="min-h-[38px] px-3.5 rounded-full bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 border border-[#8AB4F8]/40 text-[#8AB4F8] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Search on Google</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {result.isError && (
                  <div className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/35 space-y-2">
                    <p className="text-xs text-amber-200">
                      Instant fallback actions:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openExternalWebOrApp('https://lens.google.com/')}
                        className="min-h-[40px] px-3.5 rounded-full bg-[#8AB4F8] text-[#1A1B1E] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Open Google Lens</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openExternalWebOrApp(
                            `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                              (promptInput || 'identify object fabric logo').slice(0, 100)
                            )}`
                          )
                        }
                        className="min-h-[40px] px-3.5 rounded-full bg-[#28292D] text-white border border-white/15 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Image className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Search Google Images</span>
                      </button>
                      {onOpenSettings && (
                        <button
                          type="button"
                          onClick={onOpenSettings}
                          className="min-h-[40px] px-3.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-medium cursor-pointer"
                        >
                          Server URL Settings
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-[#9AA0A6]">
                  Explore worldwide web, image, or video matches for this scanned item:
                </p>
                {result.visualMatches && result.visualMatches.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {result.visualMatches.map((m, idx) => (
                      <button
                        key={`match-tab-${m.title}-${idx}`}
                        type="button"
                        onClick={() =>
                          openExternalWebOrApp(
                            `https://www.google.com/search?q=${encodeURIComponent(m.searchQuery || m.title)}`
                          )
                        }
                        className="p-3 rounded-2xl bg-[#222328] hover:bg-[#2C2E35] border border-white/10 text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{m.title}</div>
                          {m.subtitle && (
                            <div className="text-[11px] text-[#9AA0A6] truncate">{m.subtitle}</div>
                          )}
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#8AB4F8] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
                {result.sources && result.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {result.sources.map((src, idx) => (
                      <button
                        key={`match-src-${src.url}-${idx}`}
                        type="button"
                        onClick={() => openExternalWebOrApp(src.url)}
                        className="px-3 py-1.5 rounded-full bg-[#222328] hover:bg-[#2C2E35] border border-white/10 text-[11px] text-[#8AB4F8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Globe className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[200px]">{src.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={searchQueryOnGoogle}
                    className="min-h-[46px] p-3 rounded-2xl bg-[#222328] hover:bg-[#2C2E35] border border-white/10 flex items-center justify-between text-left text-xs text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-[#8AB4F8]" />
                      <span>Google Web Matches</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#9AA0A6]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const q = (result.extractedText || result.finalAnswer || result.englishSummary || '').trim();
                      if (!q) return;
                      openExternalWebOrApp(`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q.slice(0, 120))}`);
                    }}
                    className="min-h-[46px] p-3 rounded-2xl bg-[#222328] hover:bg-[#2C2E35] border border-white/10 flex items-center justify-between text-left text-xs text-white cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Image className="w-4 h-4 text-emerald-400" />
                      <span>Google Image Matches</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#9AA0A6]" />
                  </button>
                  {(result.suggestedVideoQuery || result.extractedText) && (
                    <button
                      type="button"
                      onClick={() => {
                        const q = (result.suggestedVideoQuery || result.extractedText || result.finalAnswer || '').trim();
                        if (!q) return;
                        openExternalWebOrApp(`https://www.youtube.com/results?search_query=${encodeURIComponent(q.slice(0, 120))}`);
                      }}
                      className="min-h-[46px] p-3 rounded-2xl bg-[#222328] hover:bg-[#2C2E35] border border-white/10 flex items-center justify-between text-left text-xs text-white cursor-pointer sm:col-span-2"
                    >
                      <span className="flex items-center gap-2">
                        <PlayCircle className="w-4 h-4 text-red-400" />
                        <span>Watch Explanation on YouTube</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#9AA0A6]" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {result.detectedQrValue && /^https?:\/\//i.test(result.detectedQrValue) && (
                <button
                  type="button"
                  onClick={() => openExternalWebOrApp(result.detectedQrValue!)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Scanned Link</span>
                </button>
              )}
              {result.isError && (result.extractedText || result.englishSummary) && (
                <button
                  type="button"
                  onClick={searchQueryOnGoogle}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-[#28292D] hover:bg-[#33353A] text-white font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-[#8AB4F8]" />
                  <span>Search Web</span>
                </button>
              )}
            </div>

            {/* Inline "Ask anything" follow-up bar over the cropped scan */}
            {capturedDataUrl && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = followUpInput.trim();
                  if (!q || isAnalyzing) return;
                  setPromptInput(q);
                  setFollowUpInput('');
                  analyzeImage(capturedDataUrl, mode, q, true);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={followUpInput}
                  onChange={(e) => setFollowUpInput(e.target.value)}
                  placeholder="Ask anything about this photo (Hindi / Marathi / English)..."
                  className="flex-1 min-w-0 min-h-[44px] rounded-full bg-[#28292D] border border-white/15 px-4 text-xs sm:text-sm text-white placeholder:text-[#9AA0A6] focus:outline-none focus:border-[#8AB4F8]"
                />
                <button
                  type="submit"
                  disabled={!followUpInput.trim() || isAnalyzing}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] disabled:opacity-40 text-[#1A1B1E] flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Ask follow-up"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Exact Google-Lens Bottom Camera Dock */}
      <div className="bg-black px-4 pt-3 pb-4 space-y-3 shrink-0">
        <div className="max-w-sm mx-auto flex items-center justify-between">
          {/* Bottom-Left Gallery & Native HD Camera Controls */}
          <div className="flex items-center gap-2">
            <label
              className="w-11 h-11 rounded-full bg-[#242529] border border-white/15 hover:border-white/40 flex items-center justify-center text-[#E8EAED] cursor-pointer"
              title="Pick photo or video from gallery"
            >
              <ImagePlus className="w-5 h-5" />
              <input type="file" accept="image/*,video/*" onChange={handleImageFileUpload} className="hidden" />
            </label>
            <label
              className="w-11 h-11 rounded-full bg-[#242529] border border-cyan-500/35 hover:border-cyan-400 flex items-center justify-center text-cyan-300 cursor-pointer"
              title="Capture crisp HD photo with Phone Camera"
            >
              <Camera className="w-5 h-5" />
              <input type="file" accept="image/*" capture="environment" onChange={handleImageFileUpload} className="hidden" />
            </label>
          </div>

          {/* Center Large White Circular Search Shutter */}
          {!capturedDataUrl ? (
            <button
              type="button"
              onClick={captureFromVideo}
              disabled={!cameraActive || isAnalyzing}
              className="w-[68px] h-[68px] rounded-full border-[3px] border-white p-1 flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
              title="Tap to search with Lens"
              aria-label="Scan with Lens"
            >
              <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-[#1A1B1E] shadow-[0_0_20px_rgba(255,255,255,0.35)]">
                <Search className="w-6 h-6" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => analyzeImage(capturedDataUrl, mode)}
              disabled={isAnalyzing}
              className="w-[68px] h-[68px] rounded-full border-[3px] border-[#8AB4F8] p-1 flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
              title="Re-scan photo"
              aria-label="Re-scan photo"
            >
              <span className="w-full h-full rounded-full bg-[#8AB4F8] flex items-center justify-center text-[#1A1B1E]">
                <Search className="w-6 h-6" />
              </span>
            </button>
          )}

          {/* Bottom-Right Note Toggle or Live Camera Reset */}
          {capturedDataUrl ? (
            <button
              type="button"
              onClick={() => {
                stopEverything();
                setCapturedDataUrl('');
                setCropBox(DEFAULT_CROP_BOX);
                setCropDirty(false);
                setResult(null);
              }}
              className="w-12 h-12 rounded-full bg-[#242529] border border-white/15 hover:border-white/40 flex items-center justify-center text-[#E8EAED] cursor-pointer"
              title="Back to live camera"
              aria-label="Back to live camera"
            >
              <Camera className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowNoteBar((v) => !v)}
              className={`w-12 h-12 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                showNoteBar || promptInput
                  ? 'bg-[#3C4043] border-[#8AB4F8]/70 text-[#8AB4F8]'
                  : 'bg-[#242529] border-white/15 text-[#E8EAED] hover:border-white/40'
              }`}
              title="Ask question about image"
              aria-label="Ask question"
            >
              <MessageSquarePlus className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Single Dark Rounded Pill Mode Tabs (Search | Translate | Homework | QR) matching Screenshot */}
        <div className="max-w-sm mx-auto rounded-full bg-[#1F2024] p-1 grid grid-cols-4 gap-0.5">
          {MODE_OPTIONS.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if (capturedDataUrl) {
                    analyzeImage(capturedDataUrl, m.id);
                  }
                }}
                className={`min-h-[46px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2D2F36] text-[#8AB4F8]'
                    : 'text-[#C4C7C5] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
