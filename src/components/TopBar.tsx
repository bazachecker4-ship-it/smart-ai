import React from 'react';
import { ConnectionStatus, HUDTheme } from '../types';
import { Activity, Radio, Cpu, Camera, Settings, BarChart3, ScanEye } from 'lucide-react';

interface TopBarProps {
  status: ConnectionStatus;
  model: string;
  fps: number;
  uiFps?: number;
  latencyMs: number;
  isMicActive: boolean;
  theme: HUDTheme;
  onOpenSettings: () => void;
  onOpenDiagnostics: () => void;
  onDeepScan: () => void;
  isScanning?: boolean;
}

const STATUS_CONFIG: Record<ConnectionStatus, { label: string; dotClass: string; badgeClass: string }> = {
  connected: {
    label: 'В ЭФИРЕ',
    dotClass: 'bg-emerald-400 animate-pulse shadow-emerald-400/50 shadow-sm',
    badgeClass: 'border-emerald-500/40 text-emerald-300 bg-emerald-950/40',
  },
  connecting: {
    label: 'ПОДКЛЮЧЕНИЕ...',
    dotClass: 'bg-amber-400 animate-ping',
    badgeClass: 'border-amber-500/40 text-amber-300 bg-amber-950/40',
  },
  reconnecting: {
    label: 'ПОВТОР СВЯЗИ',
    dotClass: 'bg-amber-400 animate-ping',
    badgeClass: 'border-amber-500/40 text-amber-300 bg-amber-950/40',
  },
  disconnected: {
    label: 'ОЖИДАНИЕ',
    dotClass: 'bg-zinc-500',
    badgeClass: 'border-zinc-700 text-zinc-400 bg-zinc-900/60',
  },
  error: {
    label: 'СБОЙ СЕТИ',
    dotClass: 'bg-rose-500 animate-pulse',
    badgeClass: 'border-rose-500/50 text-rose-300 bg-rose-950/40',
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  status,
  model,
  fps,
  uiFps = 60,
  latencyMs,
  isMicActive,
  theme,
  onOpenSettings,
  onOpenDiagnostics,
  onDeepScan,
  isScanning = false,
}) => {
  const currentStatus = STATUS_CONFIG[status] || STATUS_CONFIG.disconnected;

  return (
    <header className="pointer-events-auto absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-3 py-2 sm:px-6 sm:py-2.5 bg-gradient-to-b from-black/85 via-black/45 to-transparent backdrop-blur-[2px]">
      {/* Brand & Connection Status */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="relative flex h-2.5 w-2.5 items-center justify-center">
            <span className={`absolute h-full w-full rounded-full ${currentStatus.dotClass}`} />
          </div>
          <span className="font-['Chakra_Petch'] text-sm sm:text-base font-bold tracking-wider text-white uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            LIVE SIGHT
          </span>
        </div>

        {/* Live Status Badge */}
        <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-['JetBrains_Mono'] font-medium border backdrop-blur-md ${currentStatus.badgeClass}`}>
          <Radio className="h-3 w-3" />
          <span>{currentStatus.label}</span>
        </div>
      </div>

      {/* Clean Telemetry Metrics (только самое важное) */}
      <div className="hidden sm:flex items-center gap-3 text-xs font-['JetBrains_Mono'] text-zinc-300 bg-black/50 border border-white/10 px-3 py-1 rounded-md backdrop-blur-md">
        {/* Model */}
        <div className="flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-white font-medium text-[11px]">
            {model.includes('extended') ? 'Gemini Thinking' : 'Gemini 3.8'}
          </span>
        </div>

        <div className="h-3 w-[1px] bg-white/10" />

        {/* UI FPS & Stream FPS */}
        <div className="flex items-center gap-1.5">
          <Camera className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-emerald-300 font-medium">
            {uiFps ? `${uiFps} FPS` : '60 FPS'}
          </span>
          <span className="text-[10px] text-zinc-400">
            ({fps > 0 ? `${fps.toFixed(1)} к/с` : 'видео'})
          </span>
        </div>

        <div className="h-3 w-[1px] bg-white/10" />

        {/* Latency */}
        <div className="flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-amber-300 font-medium">{latencyMs > 0 ? `${latencyMs} мс` : 'N/A'}</span>
        </div>

        <div className="h-3 w-[1px] bg-white/10" />

        {/* Mic Indicator */}
        <div className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${isMicActive ? 'bg-rose-500 animate-pulse' : 'bg-zinc-600'}`} />
          <span className="text-[10px] text-zinc-400 uppercase">{isMicActive ? 'МИКРОФОН' : 'БЕЗ ЗВУКА'}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {/* Deep Snapshot Scan */}
        <button
          onClick={onDeepScan}
          disabled={isScanning}
          title="Глубокий анализ сцены через Gemini"
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-['JetBrains_Mono'] font-medium text-cyan-300 bg-cyan-950/60 hover:bg-cyan-900/70 active:scale-95 border border-cyan-500/40 rounded transition-all shadow-[0_0_12px_rgba(6,182,212,0.15)]"
        >
          <ScanEye className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin text-cyan-200' : ''}`} />
          <span className="hidden sm:inline">{isScanning ? 'АНАЛИЗ...' : 'СКАН СЦЕНЫ'}</span>
        </button>

        {/* Diagnostics Button */}
        <button
          onClick={onOpenDiagnostics}
          title="Диагностика системы"
          className="flex items-center justify-center h-8 w-8 rounded border border-white/10 bg-black/40 text-zinc-300 hover:text-white hover:bg-black/60 active:scale-95 transition-all backdrop-blur-md"
        >
          <BarChart3 className="h-4 w-4" />
        </button>

        {/* Settings Button */}
        <button
          onClick={onOpenSettings}
          title="Настройки"
          className="flex items-center justify-center h-8 w-8 rounded border border-white/10 bg-black/40 text-zinc-300 hover:text-white hover:bg-black/60 active:scale-95 transition-all backdrop-blur-md"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
