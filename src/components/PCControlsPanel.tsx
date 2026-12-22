import React, { useEffect, useMemo, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Sun,
  Cpu,
  HardDrive,
  Wifi,
  Battery,
  Lock,
  Layers,
  ExternalLink,
  RotateCcw,
  Zap,
  Bell,
  Vibrate,
  BellOff,
  Bluetooth,
  Flashlight,
  MapPin,
  Signal,
  Smartphone,
  Search,
  Activity,
  Trash2,
} from 'lucide-react';
import { SystemState, PCApp } from '../types/jarvis';
import { jarvisAudio } from '../utils/audioFx';
import {
  BehaviorInsights,
  clearBehaviorData,
  getBehaviorInsights,
} from '../utils/behaviorEngine';

interface PCControlsPanelProps {
  section?: 'device' | 'apps' | 'all';
  systemState: SystemState;
  apps: PCApp[];
  onUpdateVolume: (volume: number, isMuted?: boolean) => void;
  onUpdateBrightness: (brightness: number) => void;
  onLaunchApp: (appId: string) => void;
  onLockScreen: () => void;
  onBoostMemory: () => void;
  onSetBatteryLevel?: (level: number) => void;
  onTogglePowerSaving?: () => void;
  onSetRingerMode?: (mode: 'normal' | 'vibrate' | 'silent') => void;
  onControlDeviceSetting?: (
    settingType: string,
    action: 'on' | 'off' | 'toggle' | 'open',
    label?: string
  ) => void;
  onRunQuickProtocol?: (kind: 'briefing' | 'scan' | 'stealth') => void;
}

export const PCControlsPanel: React.FC<PCControlsPanelProps> = ({
  section = 'all',
  systemState,
  apps,
  onUpdateVolume,
  onUpdateBrightness,
  onLaunchApp,
  onLockScreen,
  onBoostMemory,
  onSetBatteryLevel,
  onTogglePowerSaving,
  onSetRingerMode,
  onControlDeviceSetting,
  onRunQuickProtocol,
}) => {
  const [appSearch, setAppSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [behavior, setBehavior] = useState<BehaviorInsights>(() => getBehaviorInsights());

  useEffect(() => {
    const sync = () => setBehavior(getBehaviorInsights());
    window.addEventListener('jarvis-behavior-updated', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('jarvis-behavior-updated', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(apps.map((a) => a.category).filter(Boolean)));
    return ['All', ...unique];
  }, [apps]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return apps.filter((app) => {
      const catMatch = selectedCategory === 'All' || app.category === selectedCategory;
      const qMatch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q) ||
        (app.description || '').toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [apps, appSearch, selectedCategory]);

  const showDeviceControls = section === 'device' || section === 'all';
  const showAppsLauncher = section === 'apps' || section === 'all';

  return (
    <div className="space-y-5">
      {showDeviceControls && (
        <>
          {/* Hardware Strips */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-silver-card p-3.5 rounded-2xl">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                  <Cpu className="w-3.5 h-3.5" /> CPU
                </span>
                <span className="font-bold text-white font-mono">{systemState.cpuUsage}%</span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-200 transition-all duration-500"
                  style={{ width: `${systemState.cpuUsage}%` }}
                />
              </div>
            </div>

            <div className="glass-silver-card p-3.5 rounded-2xl">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                  <HardDrive className="w-3.5 h-3.5" /> Memory
                </span>
                <span className="font-bold text-white font-mono">{systemState.memoryUsage}%</span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-300 transition-all duration-500"
                  style={{ width: `${systemState.memoryUsage}%` }}
                />
              </div>
            </div>

            <div
              className={`glass-silver-card p-3.5 rounded-2xl ${
                systemState.batteryLevel < 15 ? 'border-red-500/60 bg-red-950/35' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span
                  className={`flex items-center gap-1.5 font-medium ${
                    systemState.batteryLevel < 15 ? 'text-red-300' : 'text-emerald-300'
                  }`}
                >
                  <Battery className="w-3.5 h-3.5" /> Battery
                </span>
                <span
                  className={`font-bold font-mono ${
                    systemState.batteryLevel < 15 ? 'text-red-300' : 'text-emerald-200'
                  }`}
                >
                  {systemState.batteryLevel}%
                </span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    systemState.batteryLevel < 15 ? 'bg-red-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${systemState.batteryLevel}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                {systemState.isCharging && <Zap className="w-2.5 h-2.5 text-emerald-400" />}
                {systemState.batteryLevel < 15
                  ? 'Low battery'
                  : systemState.isPowerSavingMode
                  ? 'Power saving'
                  : systemState.isCharging
                  ? 'Charging'
                  : 'Battery active'}
              </span>
            </div>

            <div className="glass-silver-card p-3.5 rounded-2xl">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                  <Wifi className="w-3.5 h-3.5" /> Network
                </span>
                <span className="font-bold text-white uppercase text-[11px]">
                  {systemState.networkType || (systemState.wifiEnabled ? 'Wi-Fi' : 'Online')}
                </span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-300 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(15, 100 - systemState.networkPing))}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">{systemState.networkPing} ms</span>
            </div>
          </div>

          {/* Iron Man 2 Phone Core Diagnostics & Quick Protocols */}
          <div className="glass-silver-card p-4 rounded-2xl space-y-3 border border-cyan-500/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Phone Core Diagnostics
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300">
                <span>
                  Temp:{' '}
                  <strong className={
                    typeof systemState.batteryTempC === 'number' && systemState.batteryTempC >= 40
                      ? 'text-red-300'
                      : 'text-white'
                  }>
                    {typeof systemState.batteryTempC === 'number'
                      ? `${systemState.batteryTempC}°C`
                      : 'Normal'}
                  </strong>
                </span>
                <span>
                  Health:{' '}
                  <strong className="text-emerald-300">
                    {systemState.batteryHealth || 'Good'}
                  </strong>
                </span>
                {typeof systemState.availableMemoryGb === 'number' && (
                  <span>
                    RAM Free:{' '}
                    <strong className="text-sky-300">
                      {systemState.availableMemoryGb} GB
                    </strong>
                  </span>
                )}
                {typeof systemState.freeStorageGb === 'number' && (
                  <span>
                    Storage Free:{' '}
                    <strong className={
                      systemState.freeStorageGb < 3 ? 'text-amber-300' : 'text-white'
                    }>
                      {systemState.freeStorageGb} GB
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {onRunQuickProtocol && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playHardwareTick();
                    onRunQuickProtocol('briefing');
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-cyan-400/35 bg-cyan-950/35 hover:bg-cyan-900/45 text-cyan-100 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Start Work Briefing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playHardwareTick();
                    onRunQuickProtocol('scan');
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-400/30 bg-sky-950/30 hover:bg-sky-900/40 text-sky-100 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Run Core Health Scan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playHardwareTick();
                    onRunQuickProtocol('stealth');
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-amber-400/30 bg-amber-950/30 hover:bg-amber-900/40 text-amber-100 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Stealth Silence Mode
                </button>
              </div>
            )}
          </div>

          {/* Adaptive Behavior & Pattern Analysis (Real local data only) */}
          <div className="glass-silver-card p-4 rounded-2xl space-y-3 border border-indigo-400/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-300">
                <Activity className="w-3.5 h-3.5" />
                <span>Adaptive Behavior Analysis</span>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300">
                <span>
                  Events: <strong className="text-white">{behavior.totalEvents}</strong>
                </span>
                {behavior.peakSlot && (
                  <span>
                    Peak: <strong className="text-cyan-300">{behavior.peakSlot}</strong>
                  </span>
                )}
                {behavior.totalEvents > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      jarvisAudio.playHardwareTick();
                      clearBehaviorData();
                    }}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 bg-black/40 hover:bg-red-950/40 text-slate-300 hover:text-red-200 text-[10px] font-sans cursor-pointer transition-colors"
                    title="Reset analyzed behavior data"
                  >
                    <Trash2 className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            {behavior.totalEvents === 0 ? (
              <p className="text-xs text-slate-400">
                No patterns recorded yet. As you run voice commands, J.A.R.V.I.S. tracks your real usage locally to adapt answers without fake emotions.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-black/40 border border-white/10 p-2.5 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Top Tasks</div>
                  {behavior.topCategories.length === 0 ? (
                    <div className="text-slate-500">—</div>
                  ) : (
                    behavior.topCategories.map((item) => (
                      <div key={item.label} className="flex justify-between gap-2 text-slate-200">
                        <span className="truncate capitalize">{item.label}</span>
                        <span className="font-mono text-cyan-300">{item.count}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="rounded-xl bg-black/40 border border-white/10 p-2.5 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Top Apps</div>
                  {behavior.topApps.length === 0 ? (
                    <div className="text-slate-500">—</div>
                  ) : (
                    behavior.topApps.map((item) => (
                      <div key={item.label} className="flex justify-between gap-2 text-slate-200">
                        <span className="truncate">{item.label}</span>
                        <span className="font-mono text-sky-300">{item.count}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="rounded-xl bg-black/40 border border-white/10 p-2.5 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Top Contacts</div>
                  {behavior.topContacts.length === 0 ? (
                    <div className="text-slate-500">—</div>
                  ) : (
                    behavior.topContacts.map((item) => (
                      <div key={item.label} className="flex justify-between gap-2 text-slate-200">
                        <span className="truncate">{item.label}</span>
                        <span className="font-mono text-emerald-300">{item.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Volume & Display Brightness */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-silver-card p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      jarvisAudio.playHardwareTick();
                      onUpdateVolume(systemState.volume, !systemState.isMuted);
                    }}
                    className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                      systemState.isMuted
                        ? 'border-red-500/50 bg-red-950/40 text-red-300'
                        : 'border-white/20 bg-white/8 text-white'
                    }`}
                    title={systemState.isMuted ? 'Unmute' : 'Mute'}
                  >
                    {systemState.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <div>
                    <div className="text-xs font-bold text-white">Master Volume</div>
                    <div className="text-[11px] text-slate-400">
                      {systemState.isMuted ? 'Muted' : `${systemState.volume}% level`}
                    </div>
                  </div>
                </div>
                <span className="text-lg font-bold font-mono text-white">
                  {systemState.isMuted ? '0%' : `${systemState.volume}%`}
                </span>
              </div>

              <input
                type="range"
                min="0"
                max="100"
                value={systemState.isMuted ? 0 : systemState.volume}
                onChange={(e) => {
                  jarvisAudio.playHardwareTick();
                  onUpdateVolume(parseInt(e.target.value, 10), false);
                }}
                className="w-full accent-white bg-slate-800 h-2 rounded-lg cursor-pointer"
              />

              <div className="flex items-center justify-between gap-1.5 text-xs font-mono">
                {[0, 25, 50, 75, 100].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      jarvisAudio.playHardwareTick();
                      onUpdateVolume(val, val === 0);
                    }}
                    className={`flex-1 min-h-[38px] rounded-xl border cursor-pointer ${
                      systemState.volume === val && !systemState.isMuted
                        ? 'border-white bg-white text-black font-bold'
                        : 'border-white/12 bg-black/45 text-slate-300 hover:text-white'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-silver-card p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="min-w-[44px] min-h-[44px] rounded-xl border border-amber-400/35 bg-amber-950/35 text-amber-300 flex items-center justify-center">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">Display Brightness</div>
                    <div className="text-[11px] text-slate-400">Screen luminance</div>
                  </div>
                </div>
                <span className="text-lg font-bold font-mono text-amber-300">{systemState.brightness}%</span>
              </div>

              <input
                type="range"
                min="10"
                max="100"
                value={systemState.brightness}
                onChange={(e) => {
                  jarvisAudio.playHardwareTick();
                  onUpdateBrightness(parseInt(e.target.value, 10));
                }}
                className="w-full accent-amber-300 bg-slate-800 h-2 rounded-lg cursor-pointer"
              />

              <div className="flex items-center justify-between gap-1.5 text-xs">
                {[
                  { label: 'Night', val: 20 },
                  { label: 'Eco', val: 50 },
                  { label: 'Vivid', val: 80 },
                  { label: 'Max', val: 100 },
                ].map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => {
                      jarvisAudio.playHardwareTick();
                      onUpdateBrightness(p.val);
                    }}
                    className={`flex-1 min-h-[38px] rounded-xl border cursor-pointer ${
                      systemState.brightness === p.val
                        ? 'border-amber-300 bg-amber-300 text-black font-bold'
                        : 'border-white/12 bg-black/45 text-slate-300 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sound Profiles & Connectivity */}
          <div className="glass-silver-card p-4 rounded-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-slate-200" />
                <span>Device Sound &amp; Connectivity</span>
              </div>
              <span className="text-[11px] text-slate-400 uppercase font-mono">
                {systemState.ringerMode || 'normal'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs text-slate-400">Ringer Mode</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'normal' as const, label: 'Normal', icon: Bell },
                    { id: 'vibrate' as const, label: 'Vibrate', icon: Vibrate },
                    { id: 'silent' as const, label: 'Silent', icon: BellOff },
                  ].map((profile) => {
                    const Icon = profile.icon;
                    const active = (systemState.ringerMode || 'normal') === profile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => onSetRingerMode?.(profile.id)}
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'border-white bg-white text-black'
                            : 'border-white/15 bg-black/45 text-slate-300 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{profile.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs text-slate-400">Hardware Toggles</div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { type: 'wifi', action: 'toggle' as const, label: 'Wi-Fi', icon: Wifi },
                    { type: 'network', action: 'open' as const, label: 'Mobile Data', icon: Signal },
                    { type: 'bluetooth', action: 'open' as const, label: 'Bluetooth', icon: Bluetooth },
                    { type: 'flashlight', action: 'on' as const, label: 'Torch On', icon: Flashlight },
                    { type: 'flashlight', action: 'off' as const, label: 'Torch Off', icon: Flashlight },
                    { type: 'battery_saver', action: 'open' as const, label: 'Battery Saver', icon: Battery },
                    { type: 'location', action: 'open' as const, label: 'Location', icon: MapPin },
                  ].map((ctrl) => {
                    const Icon = ctrl.icon;
                    return (
                      <button
                        key={`${ctrl.type}-${ctrl.action}`}
                        type="button"
                        onClick={() => onControlDeviceSetting?.(ctrl.type, ctrl.action, ctrl.label)}
                        className="min-h-[42px] px-3 rounded-xl border border-white/15 bg-black/45 hover:bg-white/10 text-slate-200 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5 text-slate-300" />
                        <span>{ctrl.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Quick System Actions */}
          <div className="glass-silver-card p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-200 font-medium">
              <Zap className="w-4 h-4 text-amber-300" />
              <span>Quick System Actions</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onTogglePowerSaving && (
                <button
                  type="button"
                  onClick={() => {
                    jarvisAudio.playHardwareTick();
                    onTogglePowerSaving();
                  }}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    systemState.isPowerSavingMode
                      ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                      : 'border-white/15 bg-black/45 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{systemState.isPowerSavingMode ? 'Power Saving: ON' : 'Power Saving: OFF'}</span>
                </button>
              )}

              {onSetBatteryLevel && (
                <div className="flex items-center gap-1 bg-black/45 p-1 rounded-xl border border-white/12">
                  <button
                    type="button"
                    onClick={() => onSetBatteryLevel(12)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-red-950/60 border border-red-500/40 text-red-300 text-xs cursor-pointer"
                  >
                    12% Low
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetBatteryLevel(95)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs cursor-pointer"
                  >
                    95% Full
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  onBoostMemory();
                }}
                className="min-h-[42px] px-3.5 rounded-xl border border-white/15 bg-white/8 hover:bg-white/14 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Boost RAM</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  onLockScreen();
                }}
                className="min-h-[42px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-950/35 hover:bg-amber-900/45 text-amber-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock HUD</span>
              </button>
            </div>
          </div>
        </>
      )}

      {showAppsLauncher && (
        <div className="space-y-4">
          {/* Launcher Header & Search */}
          <div className="glass-silver-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-200" />
                <h2 className="text-sm font-bold text-white">Application Launcher</h2>
              </div>
              <span className="text-xs text-slate-400">
                {filteredApps.length} of {apps.length} apps ready
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Search installed phone & system apps..."
                  className="w-full min-h-[44px] bg-black/55 border border-white/15 rounded-xl pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-white text-black border-white font-bold'
                          : 'bg-black/45 border-white/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Apps Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {filteredApps.map((app) => {
              const isActive = systemState.activeAppId === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onLaunchApp(app.id)}
                  className={`min-h-[112px] p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    isActive
                      ? 'glass-silver-card border-white/55'
                      : 'bg-black/45 border-white/12 hover:border-white/35 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <span className="text-2xl">{app.icon}</span>
                    {app.url && <ExternalLink className="w-3.5 h-3.5 text-slate-500" />}
                  </div>

                  <div className="mt-2">
                    <div className="font-semibold text-xs text-white truncate">{app.name}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{app.category}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
