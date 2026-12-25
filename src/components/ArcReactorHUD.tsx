import React, { useEffect, useRef } from 'react';
import {
  AudioLines,
  ExternalLink,
  ListVideo,
  MessageCircle,
  Music,
  Phone,
  Play,
  Scan,
  Sparkles,
  Square,
  Volume2,
  Globe,
} from 'lucide-react';
import { CommandLog } from '../types/jarvis';
import { jarvisAudio } from '../utils/audioFx';

export interface ProactiveHudTip {
  id: string;
  title: string;
  detail: string;
  actionLabel: string;
  onAction: () => void;
}

interface ArcReactorHUDProps {
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  wakeWord: string;
  wakeWordDetected: boolean;
  onToggleMic: () => void;
  statusText: string;
  hindiSpeechText: string;
  englishActionText: string;
  latestUserQuery?: string;
  latestLog?: CommandLog | null;
  activeLanguage?: string;
  onStopSpeaking?: () => void;
  onReplaySpeech?: (text: string) => void;
  onRunQuickCommand?: (cmd: string) => void;
  onOpenSearchPage?: () => void;
  onOpenExternalUrl?: (url: string) => void;
  onSearchInApp?: (appId: string, query: string, autoPlay?: boolean) => void;
  // Kept optional for backwards prop compatibility with any callers
  busyCallAutoEnabled?: boolean;
  onToggleBusyCallMode?: () => void;
  unreadNotificationsCount?: number;
  onReadNotifications?: () => void;
  proactiveTip?: ProactiveHudTip | null;
  onDismissProactiveTip?: () => void;
}

interface SpherePoint {
  ox: number;
  oy: number;
  oz: number;
  phase: number;
  size: number;
}

function buildFibonacciSphere(count: number): SpherePoint[] {
  const pts: SpherePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      ox: Math.cos(theta) * r,
      oy: y,
      oz: Math.sin(theta) * r,
      phase: (i * 0.37) % (Math.PI * 2),
      size: i % 7 === 0 ? 1.7 : i % 3 === 0 ? 1.25 : 0.9,
    });
  }
  return pts;
}

const SPHERE_POINTS = buildFibonacciSphere(640);

export const ArcReactorHUD: React.FC<ArcReactorHUDProps> = ({
  isListening,
  isSpeaking,
  isProcessing,
  wakeWord,
  wakeWordDetected,
  onToggleMic,
  hindiSpeechText,
  englishActionText,
  latestUserQuery,
  latestLog,
  onStopSpeaking,
  onReplaySpeech,
  onRunQuickCommand,
  onSearchInApp,
  onOpenExternalUrl,
  proactiveTip,
  onDismissProactiveTip,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    isListening,
    isSpeaking,
    isProcessing,
    wakeWordDetected,
  });
  stateRef.current = { isListening, isSpeaking, isProcessing, wakeWordDetected };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let rotY = 0;
    let rotX = 0.18;
    let lastTime = performance.now();
    let lastDraw = 0;
    const projected: Array<{ x: number; y: number; z: number; alpha: number; r: number }> =
      SPHERE_POINTS.map(() => ({ x: 0, y: 0, z: 0, alpha: 0, r: 0 }));

    const render = (now: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const {
        isListening: activeMic,
        isSpeaking: speakingNow,
        isProcessing: processingNow,
        wakeWordDetected: wakeHot,
      } = stateRef.current;

      const isActive = speakingNow || processingNow || wakeHot;
      const minFrameMs = isActive ? 33 : activeMic ? 45 : 55; // ~30 FPS active, ~18 FPS idle (stops mobile heat)
      if (lastDraw > 0 && now - lastDraw < minFrameMs) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      lastDraw = now;

      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const cssSize = canvas.clientWidth || 260;
      const targetPx = Math.round(cssSize * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const baseRadius = cssSize * 0.31;
      const t = now * 0.001;

      const energy = speakingNow
        ? 1.0
        : processingNow
        ? 0.82
        : wakeHot
        ? 0.68
        : activeMic
        ? 0.36
        : 0.18;

      rotY += dt * (0.28 + energy * 0.62);
      rotX = 0.22 + Math.sin(t * 0.45) * 0.12;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      // Soft atmospheric sphere halo
      const halo = ctx.createRadialGradient(cx, cy, baseRadius * 0.15, cx, cy, baseRadius * 1.48);
      halo.addColorStop(0, `rgba(241, 245, 249, ${0.12 + energy * 0.09})`);
      halo.addColorStop(0.58, `rgba(203, 213, 225, ${0.05 + energy * 0.04})`);
      halo.addColorStop(1, 'rgba(5, 7, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.48, 0, Math.PI * 2);
      ctx.fill();

      // Tilted glowing orbital rings without expensive GPU shadowBlur
      const drawOrbit = (rx: number, ry: number, angle: number, alpha: number, width: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.strokeStyle = `rgba(226, 232, 240, ${alpha * 0.28})`;
        ctx.lineWidth = width + 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(226, 232, 240, ${alpha})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      drawOrbit(
        baseRadius * 1.38,
        baseRadius * 0.54,
        -0.28 + Math.sin(t * 0.35) * 0.06,
        0.22 + energy * 0.22,
        1.15
      );
      drawOrbit(
        baseRadius * 1.34,
        baseRadius * 0.56,
        0.48 + Math.cos(t * 0.3) * 0.06,
        0.16 + energy * 0.18,
        1.0
      );
      drawOrbit(
        baseRadius * 1.24,
        baseRadius * 1.18,
        t * 0.12,
        0.09 + energy * 0.08,
        0.8
      );

      // Project 3D particle cloud into pre-allocated buffer (zero GC churn)
      for (let i = 0; i < SPHERE_POINTS.length; i++) {
        const p = SPHERE_POINTS[i];
        const wave =
          Math.sin(p.oy * 5.2 + t * (2.2 + energy * 3.4) + p.phase) *
          Math.cos(p.ox * 4.4 - t * (1.7 + energy * 2.2)) *
          (0.055 + energy * 0.11);
        const rad = baseRadius * (1 + wave);

        const x1 = p.ox * cosY - p.oz * sinY;
        const z1 = p.ox * sinY + p.oz * cosY;
        const y2 = p.oy * cosX - z1 * sinX;
        const z2 = p.oy * sinX + z1 * cosX;

        const perspective = 3.1 / (3.1 - z2 * 0.85);
        const sx = cx + x1 * rad * perspective;
        const sy = cy + y2 * rad * perspective;
        const depthNorm = (z2 + 1) * 0.5;
        const alpha = Math.min(0.98, 0.14 + depthNorm * (0.68 + energy * 0.22));
        const dotRadius = p.size * (0.62 + depthNorm * 0.72) * perspective;

        const slot = projected[i];
        slot.x = sx;
        slot.y = sy;
        slot.z = z2;
        slot.alpha = alpha;
        slot.r = dotRadius;
      }

      projected.sort((a, b) => a.z - b.z);

      for (let i = 0; i < projected.length; i++) {
        const pt = projected[i];
        ctx.fillStyle = `rgba(241, 245, 249, ${pt.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    const handleVis = () => {
      if (!document.hidden) {
        lastTime = performance.now();
        lastDraw = 0;
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, []);

  const primaryWake = wakeWord.split(/[,/|\n]/)[0].trim() || 'Jarvis';

  const statusHeadline = isSpeaking
    ? 'Jarvis is speaking...'
    : isProcessing
    ? 'Jarvis is thinking...'
    : wakeWordDetected
    ? 'Jarvis is listening...'
    : isListening
    ? 'Jarvis is standing by...'
    : 'Tap mic to talk to Jarvis';

  const replyText =
    hindiSpeechText?.trim() ||
    englishActionText?.trim() ||
    `Ready whenever you are, Sir. Say "${primaryWake}" or tap the mic below.`;

  const userPromptText =
    latestUserQuery?.trim() || `Say "Hey ${primaryWake}" or tap the mic below...`;

  // Infer contextual right-side icon & primary action buttons from latestLog
  const intent = latestLog?.intent || '';
  const payload = latestLog?.actionPayload || {};
  const appId = String(payload.appId || '').toLowerCase();
  const isYouTube =
    appId === 'youtube' ||
    /\byoutube\b/i.test(`${payload.target || ''} ${latestUserQuery || ''} ${englishActionText || ''}`);
  const isWhatsApp =
    intent === 'WHATSAPP_SEND' ||
    appId === 'whatsapp' ||
    /\bwhatsapp\b/i.test(`${payload.target || ''} ${latestUserQuery || ''}`);
  const isCall = intent === 'CALL_CONTACT' || intent === 'CALL_CONTROL';
  const isSpotify = appId === 'spotify' || intent === 'PLAY_MUSIC';
  const searchQuery = String(payload.searchQuery || '').trim();

  const renderContextAppIcon = () => {
    if (isYouTube) {
      return (
        <div
          className="w-8 h-8 rounded-lg bg-red-600/95 flex items-center justify-center shadow-[0_0_14px_rgba(220,38,38,0.45)] shrink-0"
          title="YouTube"
        >
          <Play className="w-4 h-4 text-white fill-white ml-0.5" />
        </div>
      );
    }
    if (isWhatsApp) {
      return (
        <div
          className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0"
          title="WhatsApp"
        >
          <MessageCircle className="w-4 h-4" />
        </div>
      );
    }
    if (isCall) {
      return (
        <div
          className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/50 flex items-center justify-center text-sky-300 shrink-0"
          title="Phone Call"
        >
          <Phone className="w-4 h-4" />
        </div>
      );
    }
    if (isSpotify) {
      return (
        <div
          className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0"
          title="Music"
        >
          <Music className="w-4 h-4" />
        </div>
      );
    }
    if (appId === 'google' || intent === 'SEARCH_WEB') {
      return (
        <div
          className="w-8 h-8 rounded-lg bg-slate-200/10 border border-slate-300/30 flex items-center justify-center text-slate-200 shrink-0"
          title="Web Search"
        >
          <Globe className="w-4 h-4" />
        </div>
      );
    }
    return null;
  };

  const renderReplyActions = () => {
    if (isYouTube && searchQuery) {
      return (
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              onSearchInApp?.('youtube', searchQuery, true);
            }}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-medium text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Play className="w-3 h-3 fill-white" />
            <span>Play First Video</span>
          </button>
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              onSearchInApp?.('youtube', searchQuery, false);
            }}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ListVideo className="w-3.5 h-3.5" />
            <span>Show More</span>
          </button>
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              onOpenExternalUrl?.(`https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`);
            }}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>Open YouTube</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      );
    }

    if (isWhatsApp) {
      return (
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              onRunQuickCommand?.('Open WhatsApp');
            }}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-medium text-emerald-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Open WhatsApp</span>
          </button>
          {replyText && (
            <button
              type="button"
              data-no-mic-kick="true"
              onClick={() => (isSpeaking ? onStopSpeaking?.() : onReplaySpeech?.(replyText))}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isSpeaking ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
            </button>
          )}
        </div>
      );
    }

    const followUps = (latestLog?.quickFollowUps || []).slice(0, 2);
    return (
      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-white/10">
        {replyText && (
          <button
            type="button"
            data-no-mic-kick="true"
            onClick={() => (isSpeaking ? onStopSpeaking?.() : onReplaySpeech?.(replyText))}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-medium text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {isSpeaking ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
          </button>
        )}
        {followUps.map((chip, idx) => (
          <button
            key={`${chip}-${idx}`}
            type="button"
            onClick={() => onRunQuickCommand?.(chip)}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            {chip}
          </button>
        ))}
        {followUps.length === 0 && (
          <button
            type="button"
            onClick={() => onRunQuickCommand?.('Open Camera Lens')}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Scan className="w-3.5 h-3.5" />
            <span>Open Lens</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center justify-between gap-3 sm:gap-4 px-1">
      {/* Flanked Listening Status Capsule */}
      <div className="w-full flex items-center justify-center gap-2.5 pt-1">
        <div className="flex items-center gap-0.5 h-4 opacity-70" aria-hidden="true">
          {[0.4, 0.75, 1, 0.65, 0.45].map((h, idx) => (
            <span
              key={idx}
              style={{
                height: `${Math.round(h * 14)}px`,
                animationDelay: `${idx * 0.14}s`,
              }}
              className={`w-[2px] rounded-full bg-slate-300 ${
                isListening || isSpeaking || isProcessing ? 'animate-eq-bar' : 'opacity-45'
              }`}
            />
          ))}
        </div>

        <div className="glass-silver-pill px-4 py-1.5 rounded-full flex items-center gap-2 max-w-[72%]">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSpeaking || wakeWordDetected || isProcessing
                ? 'bg-white shadow-[0_0_10px_#ffffff] animate-pulse'
                : isListening
                ? 'bg-slate-200 shadow-[0_0_8px_rgba(226,232,240,0.85)]'
                : 'bg-slate-500'
            }`}
          />
          <span className="text-xs sm:text-[13px] font-medium text-slate-100 truncate tracking-wide">
            {statusHeadline}
          </span>
        </div>

        <div className="flex items-center gap-0.5 h-4 opacity-70" aria-hidden="true">
          {[0.45, 0.65, 1, 0.75, 0.4].map((h, idx) => (
            <span
              key={idx}
              style={{
                height: `${Math.round(h * 14)}px`,
                animationDelay: `${idx * 0.16}s`,
              }}
              className={`w-[2px] rounded-full bg-slate-300 ${
                isListening || isSpeaking || isProcessing ? 'animate-eq-bar' : 'opacity-45'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Centerpiece: 3D Rotating Particle Sphere */}
      <button
        type="button"
        data-no-mic-kick="true"
        onClick={onToggleMic}
        aria-label="Activate Jarvis Listening"
        className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center rounded-full focus:outline-none cursor-pointer group my-0.5"
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block transition-transform duration-300 group-active:scale-95"
        />
      </button>

      {/* Optional Critical Power / Urgent Alert (only if low battery or urgent tip) */}
      {proactiveTip && proactiveTip.id === 'low-bat' && (
        <div className="w-full glass-silver-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-200 truncate">{proactiveTip.detail}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={proactiveTip.onAction}
              className="px-2.5 py-1 rounded-lg bg-white text-black font-semibold text-[11px] cursor-pointer"
            >
              {proactiveTip.actionLabel}
            </button>
            {onDismissProactiveTip && (
              <button
                type="button"
                onClick={onDismissProactiveTip}
                className="px-1.5 py-1 text-slate-400 hover:text-white cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean 2-Card Conversation Stack (User Prompt + Jarvis Reply) */}
      <div className="w-full space-y-2.5">
        {/* Card 1: User Prompt */}
        <div className="glass-silver-card rounded-2xl px-3.5 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/15 flex items-center justify-center text-slate-200 shrink-0">
            <AudioLines className="w-4 h-4" />
          </div>
          <p className="text-[13px] sm:text-sm text-slate-100 leading-snug line-clamp-2 flex-1">
            {userPromptText}
          </p>
        </div>

        {/* Card 2: Jarvis Reply + App Icon + Contextual Action Row */}
        <div className="glass-silver-card rounded-2xl px-3.5 py-3 space-y-2.5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/8 border border-white/20 flex items-center justify-center text-white shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] sm:text-sm text-slate-100 leading-relaxed break-words">
                {replyText}
              </p>
            </div>
            {renderContextAppIcon()}
          </div>

          {renderReplyActions()}
        </div>
      </div>
    </div>
  );
};
