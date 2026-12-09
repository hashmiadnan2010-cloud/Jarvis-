import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  Languages,
  Loader2,
  QrCode,
  RefreshCw,
  Scan,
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

const MODE_OPTIONS: Array<{ id: LensMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
  { id: 'math', label: 'Math', icon: Calculator },
  { id: 'translate', label: 'Translate', icon: Languages },
  { id: 'qr', label: 'QR / Scan', icon: QrCode },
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
    activeLanguage === 'Hindi' ? 'Hindi' : 'Hindi'
  );
  const [promptInput, setPromptInput] = useState<string>('');
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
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
        setCameraError('Camera stream unavailable here — upload a photo below to scan.');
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
        setCameraError('Camera access blocked or unavailable. Tap "UPLOAD IMAGE" to scan any photo.');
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
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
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
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        stopCameraStream();
        setCapturedDataUrl(dataUrl);
        await analyzeImage(dataUrl, mode);
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-cyan-500/45 bg-slate-950 p-4 sm:p-5 shadow-[0_0_55px_rgba(0,240,255,0.22)] space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyan-900/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-400/50 flex items-center justify-center">
              <Scan className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-orbitron font-bold text-sm sm:text-base text-white tracking-wide">
                J.A.R.V.I.S. OPTICAL LENS
              </h2>
              <p className="text-[11px] font-mono text-cyan-300/80">
                Ask AI • Math Solver • Live Translate • QR / Product Scan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:border-cyan-500/60 cursor-pointer"
            title="Close Camera Lens"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                className={`min-h-[44px] px-3 py-2 rounded-xl border font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'border-cyan-400 bg-cyan-500 text-black shadow-[0_0_16px_rgba(0,240,255,0.4)]'
                    : 'border-cyan-900/60 bg-slate-900/80 text-slate-300 hover:border-cyan-500/50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Optional Prompt / Target Language */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={
              mode === 'math'
                ? 'Optional note (e.g. Solve for x step by step)...'
                : mode === 'translate'
                ? 'Optional note (e.g. Translate menu prices too)...'
                : mode === 'qr'
                ? 'Optional note (or tap Capture/Upload to scan QR)...'
                : 'Ask a question about what you capture (e.g. What is this?)...'
            }
            className="flex-1 min-h-[44px] bg-slate-900 border border-cyan-900/80 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          {mode === 'translate' && (
            <select
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              className="min-h-[44px] bg-slate-900 border border-cyan-900/80 rounded-xl px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="Hindi">To: Hindi</option>
              <option value="English">To: English</option>
              <option value="Hinglish">To: Hinglish</option>
              <option value="Marathi">To: Marathi</option>
              <option value="Urdu">To: Urdu</option>
              <option value="Arabic">To: Arabic</option>
              <option value="Spanish">To: Spanish</option>
            </select>
          )}
        </div>

        {/* Viewport: Live Camera or Captured Image */}
        <div className="relative rounded-xl overflow-hidden border border-cyan-800/70 bg-black aspect-[4/3] sm:aspect-video flex items-center justify-center">
          {capturedDataUrl ? (
            <img src={capturedDataUrl} alt="Captured for J.A.R.V.I.S. Lens" className="w-full h-full object-contain" />
          ) : (
            <>
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              {cameraError && (
                <div className="absolute inset-0 flex items-center justify-center p-4 bg-black/80 text-center">
                  <p className="text-xs font-mono text-slate-300 max-w-sm">{cameraError}</p>
                </div>
              )}
              {/* Tactical Reticle Overlay */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-40 h-40 rounded-2xl border border-cyan-400/50 relative">
                  <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-2 border-l-2 border-cyan-400" />
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-2 border-r-2 border-cyan-400" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-2 border-l-2 border-cyan-400" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-2 border-r-2 border-cyan-400" />
                </div>
              </div>
            </>
          )}

          {isAnalyzing && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
              <span className="text-xs font-orbitron text-cyan-200 tracking-wider">ANALYZING OPTICAL FEED...</span>
            </div>
          )}
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!capturedDataUrl ? (
              <>
                <button
                  type="button"
                  onClick={captureFromVideo}
                  disabled={!cameraActive || isAnalyzing}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-black font-orbitron font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>CAPTURE &amp; SCAN</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-cyan-800 bg-slate-900 hover:border-cyan-400 text-cyan-200 font-mono text-xs flex items-center gap-1.5 cursor-pointer"
                  title="Switch Front / Rear Camera"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>FLIP</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => analyzeImage(capturedDataUrl, mode)}
                  disabled={isAnalyzing}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-black font-orbitron font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>RE-ANALYZE</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedDataUrl('');
                    setResult(null);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 text-slate-200 font-mono text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>NEW PHOTO</span>
                </button>
              </>
            )}
          </div>

          <label className="min-h-[44px] px-3.5 py-2 rounded-xl border border-cyan-500/45 bg-cyan-950/50 hover:bg-cyan-900/60 text-cyan-200 font-mono font-bold text-xs flex items-center gap-1.5 cursor-pointer">
            <ImagePlus className="w-4 h-4" />
            <span>UPLOAD IMAGE</span>
            <input type="file" accept="image/*" onChange={handleImageFileUpload} className="hidden" />
          </label>
        </div>

        {/* Lens Result Panel */}
        {result && (
          <div className="p-4 rounded-xl border border-cyan-500/40 bg-black/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-orbitron font-bold text-cyan-300 tracking-wide">
                OPTICAL INTELLIGENCE RESULT
              </span>
              {result.spokenReply && (
                <button
                  type="button"
                  onClick={() => onSpeakReply(result.spokenReply)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-cyan-700 bg-cyan-950/60 text-cyan-200 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>SPEAK</span>
                </button>
              )}
            </div>

            {result.extractedText && (
              <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs font-mono text-slate-300 break-words">
                <span className="text-slate-500 block text-[10px] mb-0.5">DETECTED TEXT / CODE</span>
                {result.extractedText}
              </div>
            )}

            <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
              {result.spokenReply || result.englishSummary}
            </p>

            {result.englishSummary && result.spokenReply && result.englishSummary !== result.spokenReply && (
              <p className="text-xs font-mono text-cyan-200/80 border-t border-cyan-900/40 pt-2">
                {result.englishSummary}
              </p>
            )}

            {result.detectedQrValue && /^https?:\/\//i.test(result.detectedQrValue) && (
              <button
                type="button"
                onClick={() => openExternalWebOrApp(result.detectedQrValue!)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-mono font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>OPEN SCANNED LINK</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
