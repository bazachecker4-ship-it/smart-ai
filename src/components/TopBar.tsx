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
    label: 'В ЭФИРЕ // LIVE',
    dotClass: 'bg-orange-500 animate-pulse shadow-orange-500/50 shadow-sm',
    badgeClass: 'border-orange-500/60 text-orange-400 bg-black/90 shadow-[0_0_12px_rgba(249,115,22,0.25)]',
  },
  connecting: {
    label: 'ПОДКЛЮЧЕНИЕ...',
    dotClass: 'bg-amber-400 animate-ping',
    badgeClass: 'border-amber-500/50 text-amber-300 bg-black/90',
  },
  reconnecting: {
    label: 'СВЯЗЬ: АВТО-ПОВТОР',
    dotClass: 'bg-amber-500 animate-ping',
    badgeClass: 'border-amber-500/50 text-amber-300 bg-black/90 animate-pulse',
  },
  disconnected: {
    label: 'ГОТОВ // ОЖИДАНИЕ',
    dotClass: 'bg-zinc-500',
    badgeClass: 'border-zinc-700 text-zinc-400 bg-black/80',
  },
  error: {
    label: 'СБОЙ СЕТИ',
    dotClass: 'bg-red-500 animate-pulse',
    badgeClass: 'border-red-500/50 text-red-300 bg-black/90',
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  status,
  model,
  fps,
  uiFps = 60,
  latencyMs,
  isMicActive,
  onOpenSettings,
  onOpenDiagnostics,
  onDeepScan,
  isScanning = false,
}) => {
  const currentStatus = STATUS_CONFIG[status] || STATUS_CONFIG.disconnected;

  return (
    <header className="pointer-events-auto absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-3 py-2 sm:px-6 sm:py-2.5 bg-gradient-to-b from-black/95 via-black/80 to-transparent backdrop-blur-sm border-b border-orange-500/20">
      {/* Brand & Connection Status в пиксельном стиле */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="relative flex h-2.5 w-2.5 items-center justify-center">
            <span className={`absolute h-full w-full rounded-sm ${currentStatus.dotClass}`} />
          </div>
          <span className="font-['Silkscreen'] text-xs sm:text-sm font-bold tracking-widest text-white uppercase drop-shadow-[0_2px_8px_rgba(249,115,22,0.4)]">
            LIVE SIGHT <span className="text-orange-500">// HUD</span>
          </span>
        </div>

        {/* Live Status Badge */}
        <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10px] font-['Silkscreen'] font-medium border ${currentStatus.badgeClass}`}>
          <Radio className="h-3 w-3 text-orange-400" />
          <span>{currentStatus.label}</span>
        </div>
      </div>

      {/* Clean Telemetry Metrics (Оранжевый, Серый, Белый, Черный) */}
      <div className="hidden sm:flex items-center gap-3 text-xs font-['JetBrains_Mono'] text-zinc-300 bg-black/90 border border-orange-500/30 px-3 py-1 rounded-sm shadow-md">
        {/* Model */}
        <div className="flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-orange-400" />
          <span className="text-white font-medium text-[11px] font-['Silkscreen']">
            {model.includes('extended') ? 'GEMINI THINK' : 'GEMINI 3.8'}
          </span>
        </div>

        <div className="h-3 w-[1px] bg-zinc-800" />

        {/* UI FPS & Stream FPS */}
        <div className="flex items-center gap-1.5">
          <Camera className="h-3.5 w-3.5 text-zinc-300" />
          <span className="text-white font-bold font-['Silkscreen'] text-[11px]">
            {uiFps ? `${uiFps} FPS` : '60 FPS'}
          </span>
          <span className="text-[10px] text-zinc-400">
            ({fps > 0 ? `${fps.toFixed(1)} к/с` : 'видео'})
          </span>
        </div>

        <div className="h-3 w-[1px] bg-zinc-800" />

        {/* Latency */}
        <div className="flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5 text-orange-400" />
          <span className="text-orange-300 font-bold font-['Silkscreen'] text-[11px]">
            {latencyMs > 0 ? `${latencyMs} МС` : 'OK'}
          </span>
        </div>

        <div className="h-3 w-[1px] bg-zinc-800" />

        {/* Mic Indicator */}
        <div className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-sm ${isMicActive ? 'bg-orange-500 animate-pulse' : 'bg-zinc-600'}`} />
          <span className="text-[10px] text-zinc-400 uppercase font-['Silkscreen']">
            {isMicActive ? 'MIC ON' : 'MUTE'}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {/* Deep Snapshot Scan */}
        <button
          onClick={onDeepScan}
          disabled={isScanning}
          title="Глубокий анализ кадра через Gemini"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-['Silkscreen'] font-bold text-orange-400 bg-black/90 hover:bg-orange-950/60 active:scale-95 border border-orange-500/50 rounded-sm transition-all shadow-[0_0_12px_rgba(249,115,22,0.25)]"
        >
          <ScanEye className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin text-orange-200' : ''}`} />
          <span className="hidden sm:inline">{isScanning ? 'АНАЛИЗ...' : 'СКАН СЦЕНЫ'}</span>
        </button>

        {/* Diagnostics Button */}
        <button
          onClick={onOpenDiagnostics}
          title="Диагностика системы"
          className="flex items-center justify-center h-8 w-8 rounded-sm border border-zinc-700 bg-black/80 text-zinc-300 hover:text-white hover:border-orange-500/50 active:scale-95 transition-all"
        >
          <BarChart3 className="h-4 w-4" />
        </button>

        {/* Settings Button */}
        <button
          onClick={onOpenSettings}
          title="Настройки"
          className="flex items-center justify-center h-8 w-8 rounded-sm border border-zinc-700 bg-black/80 text-zinc-300 hover:text-white hover:border-orange-500/50 active:scale-95 transition-all"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
