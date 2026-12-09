import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Globe,
  ImagePlus,
  Languages,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getJarvisApiBaseUrls } from '../utils/localCommandParser';
import { jarvisAudio } from '../utils/audioFx';
import { openExternalWebOrApp } from '../utils/androidBridge';

export type LensMode = 'ask' | 'math' | 'translate' | 'qr';

interface CameraLensModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeLanguage: string;
  activeLanguageCode: string;
  onSpeakReply: (text: string) => void;
}

const MODE_OPTIONS: Array<{
  id: LensMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'translate', label: 'Translate', icon: Languages },
  { id: 'ask', label: 'Search', icon: Search },
  { id: 'math', label: 'Homework', icon: Calculator },
  { id: 'qr', label: 'QR / Code', icon: QrCode },
];

export const CameraLensModal: React.FC<CameraLensModalProps> = ({
  isOpen,
  onClose,
  activeLanguage,
  activeLanguageCode,
  onSpeakReply,
}) => {
  const [mode, setMode] = useState<LensMode>('ask');
  const [targetLanguage, setTargetLanguage] = useState<string>(
    activeLanguage === 'English' ? 'Hindi' : activeLanguage || 'Hindi'
  );
  const [promptInput, setPromptInput] = useState<string>('');
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [result, setResult] = useState<{
    extractedText: string;
    englishSummary: string;
    spokenReply: string;
    detectedQrValue?: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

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
  }, []);

  const startCameraStream = useCallback(
    async (facing: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError('');
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera stream unavailable here — pick a photo from Gallery below to scan.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
      } catch {
        setCameraError('Camera access blocked or unavailable. Tap Gallery photo button below to scan.');
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (isOpen && !capturedDataUrl) {
      startCameraStream(facingMode);
    } else if (!isOpen) {
      stopCameraStream();
      setCapturedDataUrl('');
      setResult(null);
      setPromptInput('');
      setCopiedText(false);
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, capturedDataUrl, facingMode, startCameraStream, stopCameraStream]);

  const tryDetectQrLocally = async (dataUrl: string): Promise<string> => {
    try {
      const WinAny = window as any;
      if (!WinAny.BarcodeDetector) return '';
      const detector = new WinAny.BarcodeDetector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'code_128', 'data_matrix'],
      });
      const img = new Image();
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

  const analyzeImage = async (dataUrl: string, chosenMode: LensMode = mode) => {
    setIsAnalyzing(true);
    setResult(null);
    setCopiedText(false);
    jarvisAudio.playTerminalTick();

    try {
      if (chosenMode === 'qr') {
        const qrRaw = await tryDetectQrLocally(dataUrl);
        if (qrRaw) {
          const isHttpUrl = /^https?:\/\//i.test(qrRaw);
          const reply = isHttpUrl
            ? `Yes, Sir. QR code decoded: ${qrRaw}`
            : `Scanned code detected: ${qrRaw}`;
          setResult({
            extractedText: qrRaw,
            englishSummary: reply,
            spokenReply: reply,
            detectedQrValue: qrRaw,
          });
          onSpeakReply(reply);
          setIsAnalyzing(false);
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
          englishSummary: offlineMsg,
          spokenReply: offlineMsg,
        });
        setIsAnalyzing(false);
        return;
      }

      const candidateBases = getJarvisApiBaseUrls();
      let payload: any = null;
      for (const apiBase of candidateBases) {
        try {
          const res = await fetch(`${apiBase}/api/jarvis/vision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: dataUrl,
              mimeType: 'image/jpeg',
              mode: chosenMode,
              prompt: promptInput.trim(),
              targetLanguage,
              activeLanguage,
              activeLanguageCode,
            }),
          });
          if (res.ok) {
            payload = await res.json();
            break;
          }
        } catch {}
      }

      if (payload) {
        const spoken = String(payload.spokenReply || payload.answer || payload.englishSummary || '').trim();
        const english = String(payload.englishSummary || payload.answer || spoken).trim();
        const extracted = String(payload.extractedText || '').trim();
        setResult({
          extractedText: extracted,
          englishSummary: english,
          spokenReply: spoken,
          detectedQrValue: chosenMode === 'qr' && /^https?:\/\//i.test(extracted) ? extracted : undefined,
        });
        if (spoken) {
          onSpeakReply(spoken);
        }
        jarvisAudio.playTaskSuccess();
      } else {
        const errReply = 'Could not reach visual cortex server right now. Check connection and try again.';
        setResult({
          extractedText: '',
          englishSummary: errReply,
          spokenReply: errReply,
        });
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const captureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCameraStream();
    setCapturedDataUrl(dataUrl);
    await analyzeImage(dataUrl, mode);
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        stopCameraStream();
        setCapturedDataUrl(dataUrl);
        await analyzeImage(dataUrl, mode);
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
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
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col">
      {/* Full-Bleed Google-Lens-Style Camera Viewfinder */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center">
        {capturedDataUrl ? (
          <img
            src={capturedDataUrl}
            alt="Captured scene in J.A.R.V.I.S. Lens"
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <>
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            {cameraError && (
              <div className="absolute inset-0 flex items-center justify-center p-6 bg-black/80 text-center">
                <p className="text-sm text-slate-300 max-w-sm leading-relaxed">{cameraError}</p>
              </div>
            )}
          </>
        )}

        {/* Top Floating Controls: Close | J.A.R.V.I.S. Lens | Flip Camera */}
        <div className="absolute top-0 inset-x-0 px-4 pt-4 pb-6 bg-gradient-to-b from-black/75 via-black/30 to-transparent flex items-center justify-between z-10">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/80 cursor-pointer"
            title="Close Lens"
            aria-label="Close Lens"
          >
            <X className="w-5 h-5" />
          </button>

          <span className="text-base font-semibold tracking-tight text-white drop-shadow">
            J.A.R.V.I.S. Lens
          </span>

          {!capturedDataUrl ? (
            <button
              type="button"
              onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/80 cursor-pointer"
              title="Switch Camera"
              aria-label="Switch Camera"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCapturedDataUrl('');
                setResult(null);
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/80 cursor-pointer"
              title="Retake Photo"
              aria-label="Retake Photo"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Classic Google Lens Rounded 4-Corner Viewfinder Brackets */}
        {!result && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center px-8">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72">
              <span className="absolute top-0 left-0 w-9 h-9 rounded-tl-3xl border-t-[3px] border-l-[3px] border-white/95 drop-shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
              <span className="absolute top-0 right-0 w-9 h-9 rounded-tr-3xl border-t-[3px] border-r-[3px] border-white/95 drop-shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
              <span className="absolute bottom-0 left-0 w-9 h-9 rounded-bl-3xl border-b-[3px] border-l-[3px] border-white/95 drop-shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
              <span className="absolute bottom-0 right-0 w-9 h-9 rounded-br-3xl border-b-[3px] border-r-[3px] border-white/95 drop-shadow-[0_0_8px_rgba(34,211,238,0.6)]" />

              {isAnalyzing && (
                <>
                  <span className="absolute top-1/4 left-1/3 w-2.5 h-2.5 rounded-full bg-cyan-300 animate-ping" />
                  <span className="absolute top-1/2 right-1/4 w-2 h-2 rounded-full bg-white animate-ping" />
                  <span className="absolute bottom-1/3 left-1/2 w-2.5 h-2.5 rounded-full bg-sky-300 animate-ping" />
                </>
              )}
            </div>
          </div>
        )}

        {/* Analyzing Overlay */}
        {isAnalyzing && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/75 backdrop-blur-md border border-white/20 flex items-center gap-2.5 z-10">
            <Loader2 className="w-4 h-4 text-cyan-300 animate-spin" />
            <span className="text-xs font-medium text-white">Searching with Lens...</span>
          </div>
        )}

        {/* Floating Question / Translate Target Bar inside bottom of viewfinder */}
        {!result && (
          <div className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-lg flex items-center gap-2 z-10">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={
                mode === 'math'
                  ? 'Add note for homework solver...'
                  : mode === 'translate'
                  ? 'Optional note for translation...'
                  : mode === 'qr'
                  ? 'Point at any QR or barcode...'
                  : 'Ask about what you point at...'
              }
              className="flex-1 min-h-[44px] rounded-full bg-black/65 backdrop-blur-md border border-white/20 px-4 text-xs sm:text-sm text-white placeholder:text-slate-300 focus:outline-none focus:border-cyan-400"
            />
            {mode === 'translate' && (
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="min-h-[44px] rounded-full bg-black/75 backdrop-blur-md border border-white/25 px-3 text-xs font-medium text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                <option value="Hindi">To Hindi</option>
                <option value="English">To English</option>
                <option value="Hinglish">To Hinglish</option>
                <option value="Marathi">To Marathi</option>
                <option value="Urdu">To Urdu</option>
                <option value="Arabic">To Arabic</option>
                <option value="Spanish">To Spanish</option>
              </select>
            )}
          </div>
        )}

        {/* Expandable Google Lens Bottom Results Sheet */}
        {result && (
          <div className="absolute inset-x-0 bottom-0 max-h-[62vh] overflow-y-auto rounded-t-3xl bg-[#0b1220]/98 backdrop-blur-xl border-t border-slate-700/80 p-4 sm:p-5 space-y-3.5 z-20 shadow-[0_-12px_40px_rgba(0,0,0,0.75)]">
            <div className="w-10 h-1 rounded-full bg-slate-600 mx-auto" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Lens Results</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyResult}
                  className="min-h-[36px] px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText ? 'Copied' : 'Copy'}</span>
                </button>
                {result.spokenReply && (
                  <button
                    type="button"
                    onClick={() => onSpeakReply(result.spokenReply)}
                    className="min-h-[36px] px-3 py-1 rounded-full bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="min-w-[36px] min-h-[36px] rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
                  aria-label="Hide results"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {result.extractedText && (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 break-words leading-relaxed">
                {result.extractedText}
              </div>
            )}

            <p className="text-sm sm:text-base text-white leading-relaxed whitespace-pre-wrap">
              {result.spokenReply || result.englishSummary}
            </p>

            {result.englishSummary && result.spokenReply && result.englishSummary !== result.spokenReply && (
              <p className="text-xs text-slate-400 border-t border-slate-800 pt-2 leading-relaxed">
                {result.englishSummary}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {result.detectedQrValue && /^https?:\/\//i.test(result.detectedQrValue) && (
                <button
                  type="button"
                  onClick={() => openExternalWebOrApp(result.detectedQrValue!)}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Scanned Link</span>
                </button>
              )}
              {(result.extractedText || result.englishSummary) && (
                <button
                  type="button"
                  onClick={searchQueryOnGoogle}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-cyan-300" />
                  <span>Search on Google</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Google-Lens Camera Dock: Gallery (Left) | Magnifying Shutter (Center) | Retake/Scan (Right) + Mode Strip */}
      <div className="bg-[#090d16] border-t border-slate-800/80 px-4 pt-3 pb-4 space-y-3">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Gallery Picker Button (Bottom-Left like Google Lens) */}
          <label
            className="min-w-[48px] min-h-[48px] rounded-full bg-slate-900 border border-slate-700 hover:border-cyan-400 flex items-center justify-center text-slate-200 cursor-pointer"
            title="Pick photo from gallery"
          >
            <ImagePlus className="w-5 h-5" />
            <input type="file" accept="image/*" onChange={handleImageFileUpload} className="hidden" />
          </label>

          {/* Iconic Google Lens Center Search Shutter Button */}
          {!capturedDataUrl ? (
            <button
              type="button"
              onClick={captureFromVideo}
              disabled={!cameraActive || isAnalyzing}
              className="w-16 h-16 rounded-full border-[3px] border-white p-1 flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
              title="Tap to scan with Lens"
              aria-label="Scan with Lens"
            >
              <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-slate-950 shadow-[0_0_20px_rgba(255,255,255,0.4)]">
                <Search className="w-6 h-6" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => analyzeImage(capturedDataUrl, mode)}
              disabled={isAnalyzing}
              className="w-16 h-16 rounded-full border-[3px] border-cyan-400 p-1 flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
              title="Re-scan photo"
              aria-label="Re-scan photo"
            >
              <span className="w-full h-full rounded-full bg-cyan-400 flex items-center justify-center text-black">
                <Search className="w-6 h-6" />
              </span>
            </button>
          )}

          {/* New Photo / Live Camera Switch (Bottom-Right) */}
          <div className="min-w-[48px] min-h-[48px] flex items-center justify-end">
            {capturedDataUrl ? (
              <button
                type="button"
                onClick={() => {
                  setCapturedDataUrl('');
                  setResult(null);
                }}
                className="min-w-[48px] min-h-[48px] rounded-full bg-slate-900 border border-slate-700 hover:border-cyan-400 flex items-center justify-center text-slate-200 cursor-pointer"
                title="Live camera"
                aria-label="Back to live camera"
              >
                <Camera className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-12 h-12" aria-hidden="true" />
            )}
          </div>
        </div>

        {/* Google Lens Horizontal Mode Selector Strip */}
        <div className="max-w-lg mx-auto flex items-center justify-center gap-2 overflow-x-auto pb-0.5">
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
                className={`min-h-[40px] shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-black font-semibold shadow-[0_0_14px_rgba(34,211,238,0.35)]'
                    : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
