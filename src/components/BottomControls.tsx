import React from 'react';
import { Mic, MicOff, Camera, Power, MessageSquare, Maximize2, Minimize2, Eye, EyeOff } from 'lucide-react';
import { ConnectionStatus } from '../types';

interface BottomControlsProps {
  status: ConnectionStatus;
  isMuted: boolean;
  onToggleMute: () => void;
  onSwitchCamera: () => void;
  onToggleSession: () => void;
  onOpenTextInput: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  showHUD: boolean;
  onToggleHUD: () => void;
  audioInputLevel: number;
  audioOutputLevel: number;
}

export const BottomControls: React.FC<BottomControlsProps> = ({
  status,
  isMuted,
  onToggleMute,
  onSwitchCamera,
  onToggleSession,
  onOpenTextInput,
  isFullscreen,
  onToggleFullscreen,
  showHUD,
  onToggleHUD,
  audioInputLevel,
}) => {
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting' || status === 'reconnecting';

  return (
    <div className="pointer-events-auto absolute bottom-4 left-0 right-0 z-30 flex items-center justify-center px-4">
      <div className="flex items-center gap-2 sm:gap-3 p-1.5 sm:p-2 rounded-full border border-white/15 bg-black/80 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.8)]">
        {/* Скрыть/Показать интерфейс */}
        <button
          onClick={onToggleHUD}
          title={showHUD ? 'Скрыть весь HUD' : 'Показать HUD'}
          className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border transition-all active:scale-95 ${
            showHUD
              ? 'border-cyan-500/40 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/50'
              : 'border-zinc-700 bg-zinc-900/60 text-zinc-500 hover:text-zinc-300'
          }`}
        >
          {showHUD ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
        </button>

        {/* Переключить камеру */}
        <button
          onClick={onSwitchCamera}
          title="Сменить камеру (Основная / Фронтальная)"
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/10 bg-zinc-900/80 text-zinc-300 hover:text-white hover:bg-zinc-800 active:scale-95 transition-all"
        >
          <Camera className="h-5 w-5" />
        </button>

        {/* Микрофон */}
        <div className="relative">
          <button
            onClick={onToggleMute}
            title={isMuted ? 'Включить микрофон' : 'Выключить микрофон'}
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border transition-all active:scale-95 ${
              isMuted
                ? 'border-rose-500/50 bg-rose-950/50 text-rose-300 hover:bg-rose-900/60'
                : 'border-cyan-500/50 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/60 shadow-[0_0_15px_rgba(6,182,212,0.25)]'
            }`}
          >
            {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          {!isMuted && audioInputLevel > 0.05 && (
            <span
              className="absolute -inset-1 rounded-full border-2 border-cyan-400 opacity-70 pointer-events-none animate-ping"
              style={{ transform: `scale(${1 + audioInputLevel * 0.4})` }}
            />
          )}
        </div>

        {/* Главная кнопка сеанса */}
        <button
          onClick={onToggleSession}
          disabled={isConnecting}
          title={isConnected ? 'Завершить сеанс AI' : 'Запустить мультимодальный диалог Gemini Live'}
          className={`relative flex items-center gap-2 px-5 sm:px-6 h-12 sm:h-13 rounded-full font-['Chakra_Petch'] font-bold text-sm tracking-wider uppercase transition-all duration-300 active:scale-95 shadow-lg ${
            isConnected
              ? 'bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 text-white shadow-[0_0_24px_rgba(244,63,94,0.45)] border border-rose-400/50'
              : isConnecting
              ? 'bg-amber-600 text-amber-100 animate-pulse border border-amber-400/50'
              : 'bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-[0_0_24px_rgba(16,185,129,0.45)] border border-emerald-400/50'
          }`}
        >
          <Power className={`h-5 w-5 ${isConnecting ? 'animate-spin' : ''}`} />
          <span>
            {isConnected ? 'ЗАВЕРШИТЬ' : isConnecting ? 'СВЯЗЬ...' : 'ВКЛЮЧИТЬ AI'}
          </span>
        </button>

        {/* Текстовый ввод */}
        <button
          onClick={onOpenTextInput}
          title="Ввести текст без остановки видео"
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/10 bg-zinc-900/80 text-zinc-300 hover:text-white hover:bg-zinc-800 active:scale-95 transition-all"
        >
          <MessageSquare className="h-5 w-5" />
        </button>

        {/* Полноэкранный режим */}
        <button
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Обычный экран' : 'Полный экран'}
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/10 bg-zinc-900/80 text-zinc-300 hover:text-white hover:bg-zinc-800 active:scale-95 transition-all"
        >
          {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
};
