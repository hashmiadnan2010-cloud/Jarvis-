import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, Shield, Activity, Radio, PhoneCall, Bell, Sparkles, Square, X } from 'lucide-react';
import { jarvisAudio } from '../utils/audioFx';
import { getPrimaryWakeDisplay } from '../utils/wakeWord';

export interface ProactiveHudTip {
  id: string;
  title: string;
  detail: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ArcReactorHUDProps {
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  wakeWord: string;
  wakeWordDetected: boolean;
  onToggleMic: () => void;
  statusText: string;
  hindiSpeechText?: string;
  englishActionText?: string;
  activeLanguage?: string;
  busyCallAutoEnabled?: boolean;
  onToggleBusyCallMode?: () => void;
  unreadNotificationsCount?: number;
  onReadNotifications?: () => void;
  proactiveTip?: ProactiveHudTip | null;
  onDismissProactiveTip?: () => void;
  onStopSpeaking?: () => void;
}

export const ArcReactorHUD: React.FC<ArcReactorHUDProps> = ({
  isListening,
  isSpeaking,
  isProcessing,
  wakeWord,
  wakeWordDetected,
  onToggleMic,
  statusText,
  hindiSpeechText,
  englishActionText,
  activeLanguage = 'English',
  busyCallAutoEnabled = false,
  onToggleBusyCallMode,
  unreadNotificationsCount = 0,
  onReadNotifications,
  proactiveTip,
  onDismissProactiveTip,
  onStopSpeaking,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Audio wave visualization on canvas (throttled to ~24fps, cached gradients, paused when hidden)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const amberGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    amberGrad.addColorStop(0, '#f59e0b');
    amberGrad.addColorStop(0.5, '#fbbf24');
    amberGrad.addColorStop(1, '#f59e0b');

    const speakingGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    speakingGrad.addColorStop(0, '#38bdf8');
    speakingGrad.addColorStop(0.5, '#00f0ff');
    speakingGrad.addColorStop(1, '#0284c7');

    const idleGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    idleGrad.addColorStop(0, '#0284c7');
    idleGrad.addColorStop(0.5, '#00f0ff');
    idleGrad.addColorStop(1, 'rgba(0, 240, 255, 0.25)');

    let animationFrameId: number;
    let phase = 0;
    let lastDrawMs = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      // Draw horizontal baseline
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      const bars = 28;
      const barWidth = width / bars;
      ctx.fillStyle = wakeWordDetected || isProcessing ? amberGrad : isSpeaking ? speakingGrad : idleGrad;

      for (let i = 0; i < bars; i++) {
        const x = i * barWidth;
        const normalizedX = (i - bars / 2) / (bars / 2);
        const bellCurve = Math.exp(-Math.pow(normalizedX * 1.8, 2));

        let amplitude = isListening ? 5 * bellCurve + 3 : 3;
        if (isSpeaking) {
          amplitude = (Math.sin(phase * 4 + i * 0.4) * 0.5 + 0.5) * 38 * bellCurve + 7;
        } else if (wakeWordDetected) {
          amplitude = (Math.sin(phase * 2.4 + i * 0.3) * 0.5 + 0.5) * 24 * bellCurve + 7;
        } else if (isProcessing) {
          amplitude = (Math.sin(phase * 6 + i * 0.6) * 0.5 + 0.5) * 30 * bellCurve + 7;
        }

        const barHeight = Math.max(3, amplitude);
        ctx.fillRect(x + 2, centerY - barHeight / 2, barWidth - 4, barHeight);
      }

      phase += 0.12;
    };

    drawFrame();

    const shouldAnimate = isSpeaking || isProcessing || wakeWordDetected;
    if (!shouldAnimate) {
      return;
    }

    const render = (now: number) => {
      animationFrameId = requestAnimationFrame(render);
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (now - lastDrawMs < 85) return;
      lastDrawMs = now;
      drawFrame();
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isListening, isSpeaking, isProcessing, wakeWordDetected]);

  return (
    <div className="relative w-full max-w-full min-w-0 flex flex-col items-center justify-center p-4 sm:p-6 border border-cyan-500/20 bg-gradient-to-b from-cyan-950/25 via-black/80 to-black/95 rounded-2xl shadow-[0_0_32px_rgba(0,240,255,0.08)] overflow-hidden">
      {/* Corner Sci-Fi Tech Accents */}
      <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-cyan-400" />
      <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-cyan-400" />
      <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-cyan-400" />
      <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-cyan-400" />

      {/* Top telemetry ticker */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-cyan-400/70 border-b border-cyan-900/40 pb-2 mb-6">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate">CORE // MK-85 ARC REACTOR</span>
        </div>
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex items-center gap-1 truncate">
            <Radio className={`w-3.5 h-3.5 shrink-0 ${isListening ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span className="truncate">WAKE WORD: <strong className="text-cyan-300 font-bold uppercase tracking-wider">"{wakeWord}"</strong></span>
          </span>
          <span className="hidden sm:inline text-slate-500">|</span>
          <span className="hidden sm:inline text-slate-400">OUTPUT: {activeLanguage.toUpperCase()} VOICE / ENGLISH LOGS</span>
        </div>
      </div>

      {/* Central Interactive Arc Reactor */}
      <div className="relative my-2 flex items-center justify-center max-w-full">
        {/* Outer Rotating Calibration Ring */}
        <div
          className={`w-48 h-48 sm:w-64 sm:h-64 rounded-full border border-dashed border-cyan-500/40 absolute flex items-center justify-center transition-all duration-700 ${
            isSpeaking ? 'animate-spin-reverse-slow border-cyan-400' : 'animate-spin-slow'
          } ${wakeWordDetected ? 'border-amber-400 shadow-[0_0_30px_rgba(245,158,11,0.5)]' : ''}`}
        >
          {/* Segment marks */}
          <div className="absolute top-0 w-2 h-2 bg-cyan-400 -translate-y-1 shadow-[0_0_8px_#00f0ff]" />
          <div className="absolute bottom-0 w-2 h-2 bg-cyan-400 translate-y-1 shadow-[0_0_8px_#00f0ff]" />
          <div className="absolute left-0 w-2 h-2 bg-cyan-400 -translate-x-1 shadow-[0_0_8px_#00f0ff]" />
          <div className="absolute right-0 w-2 h-2 bg-cyan-400 translate-x-1 shadow-[0_0_8px_#00f0ff]" />
        </div>

        {/* Secondary Inner Ring with Triangular Segments */}
        <div className="w-40 h-40 sm:w-52 sm:h-52 rounded-full border-2 border-cyan-500/30 absolute flex items-center justify-center animate-spin-reverse-slow">
          <div className="w-full h-full rounded-full border-t-2 border-b-2 border-cyan-400/60" />
        </div>

        {/* Pulsating Arc Reactor Core */}
        <button
          type="button"
          data-no-mic-kick="true"
          onClick={onToggleMic}
          title={
            wakeWordDetected
              ? 'Active listening open (tap to return to standby)'
              : isListening
              ? `Always-On Standby for "${getPrimaryWakeDisplay(wakeWord)}" (tap to speak immediately)`
              : 'Tap to enable Always-On Mic Standby'
          }
          className={`group relative w-32 h-32 sm:w-36 sm:h-36 rounded-full flex flex-col items-center justify-center cursor-pointer transition-all duration-500 z-10 ${
            wakeWordDetected
              ? 'bg-gradient-to-tr from-amber-600/40 via-amber-400/20 to-black shadow-[0_0_50px_rgba(245,158,11,0.7)] border-2 border-amber-400 animate-pulse-glow'
              : isSpeaking
              ? 'bg-gradient-to-tr from-cyan-600/40 via-sky-400/20 to-black shadow-[0_0_50px_rgba(0,240,255,0.7)] border-2 border-cyan-300'
              : isListening
              ? 'bg-slate-950/90 border border-emerald-500/45 hover:border-cyan-400/70'
              : 'bg-black/80 border border-slate-700 hover:border-cyan-500/60'
          }`}
        >
          {/* Inner Core Glow */}
          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ${
              wakeWordDetected
                ? 'bg-amber-400/30'
                : isSpeaking
                ? 'bg-cyan-400/30'
                : isListening
                ? 'bg-emerald-950/50'
                : 'bg-slate-800/40'
            }`}
          >
            {isSpeaking ? (
              <Volume2 className="w-8 h-8 text-cyan-300 animate-bounce" />
            ) : isListening ? (
              <Mic
                className={`w-8 h-8 group-hover:scale-110 transition-transform ${
                  wakeWordDetected ? 'text-amber-300' : 'text-emerald-400'
                }`}
              />
            ) : (
              <MicOff className="w-8 h-8 text-slate-500 group-hover:text-cyan-400 transition-colors" />
            )}
          </div>

          <span className="text-[10px] font-orbitron font-bold tracking-widest mt-1 uppercase text-cyan-300/90">
            {wakeWordDetected ? 'ACTIVE' : isSpeaking ? 'VOICE OUT' : isListening ? 'STANDBY ON' : 'OFFLINE'}
          </span>
        </button>
      </div>

      {/* Real-time Audio Frequency Spectrum Visualizer */}
      <div className="w-full max-w-lg mt-6 px-4">
        <canvas
          ref={canvasRef}
          width={400}
          height={40}
          className="w-full h-10 rounded border border-cyan-900/40 bg-black/50"
        />
      </div>

      {/* Voice Status & Subtitle Cards */}
      <div className="w-full max-w-xl mt-4 flex flex-col items-center text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono bg-cyan-950/60 border border-cyan-500/30 text-cyan-300">
          <span
            className={`w-2 h-2 rounded-full ${
              wakeWordDetected
                ? 'bg-amber-400 animate-pulse'
                : isSpeaking || isProcessing
                ? 'bg-cyan-400 animate-pulse'
                : isListening
                ? 'bg-emerald-400'
                : 'bg-slate-500'
            }`}
          />
          <span>STATUS: {statusText.toUpperCase()}</span>
        </div>

        {/* Quick 1-Tap Controls Row (Stop, Auto Call & Unread Alerts) */}
        {(onStopSpeaking || onToggleBusyCallMode || onReadNotifications) && (
          <div className="w-full flex flex-wrap items-center justify-center gap-2 pt-1">
            {onStopSpeaking && (isSpeaking || isProcessing || wakeWordDetected) && (
              <button
                type="button"
                data-no-mic-kick="true"
                onClick={onStopSpeaking}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-red-400 bg-red-600/85 hover:bg-red-500 text-white text-[11px] font-mono font-bold transition-colors cursor-pointer shadow-[0_0_15px_rgba(239,68,68,0.45)]"
                title="Stop speaking and cancel current task"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>STOP</span>
              </button>
            )}
            {onToggleBusyCallMode && (
              <button
                type="button"
                onClick={onToggleBusyCallMode}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  busyCallAutoEnabled
                    ? 'border-amber-400/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200'
                }`}
              >
                <PhoneCall className={`w-3.5 h-3.5 ${busyCallAutoEnabled ? 'text-amber-400' : 'text-slate-400'}`} />
                <span>AUTO CALL: {busyCallAutoEnabled ? 'ON' : 'OFF'}</span>
              </button>
            )}
            {onReadNotifications && (
              <button
                type="button"
                onClick={onReadNotifications}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  unreadNotificationsCount > 0
                    ? 'border-cyan-400/70 bg-cyan-950/60 text-cyan-200 hover:bg-cyan-900/60'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200'
                }`}
              >
                <Bell className={`w-3.5 h-3.5 ${unreadNotificationsCount > 0 ? 'text-cyan-300' : 'text-slate-400'}`} />
                <span>ALERTS{unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount})` : ''}</span>
              </button>
            )}
          </div>
        )}

        {/* Proactive Advisor Card ("Sir, Do This") */}
        {proactiveTip && (
          <div className="w-full p-3 rounded-lg bg-amber-950/20 border border-amber-500/40 text-left flex items-start justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                  {proactiveTip.title}
                </div>
                <div className="text-xs text-slate-200 leading-snug mt-0.5">
                  {proactiveTip.detail}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {proactiveTip.actionLabel && proactiveTip.onAction && (
                <button
                  type="button"
                  onClick={proactiveTip.onAction}
                  className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-black text-[10px] font-mono font-bold transition-colors cursor-pointer"
                >
                  {proactiveTip.actionLabel}
                </button>
              )}
              {onDismissProactiveTip && (
                <button
                  type="button"
                  onClick={onDismissProactiveTip}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hindi Speech Voice Bubble */}
        {hindiSpeechText && (
          <div className="w-full p-3 rounded-lg bg-cyan-900/20 border border-cyan-500/40 text-cyan-200 text-sm font-medium shadow-[0_0_20px_rgba(0,240,255,0.1)] flex items-start gap-2 text-left">
            <Volume2 className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0 animate-pulse" />
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400/70 mb-0.5">
                JARVIS VOICE RESPONSE ({activeLanguage.toUpperCase()}):
              </div>
              <div className="text-base text-cyan-100 font-sans leading-relaxed">
                "{hindiSpeechText}"
              </div>
            </div>
          </div>
        )}

        {/* English Execution Telemetry */}
        {englishActionText && (
          <div className="w-full p-2.5 rounded-lg bg-slate-900/60 border border-slate-700/60 text-slate-300 text-xs font-mono flex items-center justify-between text-left">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>EXECUTION: <strong className="text-slate-100">{englishActionText}</strong></span>
            </div>
            <span className="text-[10px] text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/30">
              CONFIRMED
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
