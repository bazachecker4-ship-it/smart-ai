import React from 'react';
import {
  Mic,
  MicOff,
  Camera,
  Power,
  MessageSquare,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  FileText,
  Boxes,
  Layers,
} from 'lucide-react';
import { ConnectionStatus, ARFilterMode } from '../types';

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
  arFilterMode?: ARFilterMode;
  onCycleFilterMode?: () => void;
  isUserSpeaking?: boolean;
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
  arFilterMode = 'all',
  onCycleFilterMode,
  isUserSpeaking = false,
}) => {
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting' || status === 'reconnecting';

  return (
    <div className="pointer-events-auto absolute bottom-4 left-0 right-0 z-30 flex flex-col items-center justify-center gap-2 px-4">
      {/* Подсказка Hands-Free голосовой активности в пиксельном стиле */}
      {isUserSpeaking && (
        <div className="flex items-center gap-2 px-3 py-1 rounded-sm bg-black/90 border border-orange-500 text-orange-400 text-[10px] font-['Silkscreen'] font-bold tracking-wider uppercase animate-pulse shadow-[0_0_16px_rgba(249,115,22,0.4)]">
          <span className="h-2 w-2 rounded-sm bg-orange-500 animate-ping" />
          <span>[ ГОЛОС АКТИВЕН // ИДЕТ ЗАПИСЬ ]</span>
        </div>
      )}

      {/* Пространственная консоль управления */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 p-1.5 sm:p-2 rounded-md border border-orange-500/40 bg-black/90 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.9)]">
        {/* Скрыть/Показать интерфейс */}
        <button
          onClick={onToggleHUD}
          title={showHUD ? 'Скрыть весь HUD' : 'Показать HUD'}
          className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-sm border transition-all active:scale-95 ${
            showHUD
              ? 'border-orange-500/60 bg-orange-950/40 text-orange-400 shadow-[0_0_12px_rgba(249,115,22,0.25)]'
              : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300'
          }`}
        >
          {showHUD ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
        </button>

        {/* Переключатель режима AR-фильтрации */}
        {onCycleFilterMode && (
          <button
            onClick={onCycleFilterMode}
            title={`Режим AR: ${
              arFilterMode === 'all'
                ? 'Все слои'
                : arFilterMode === 'text'
                ? 'Только текст и надписи (OCR)'
                : 'Только объекты'
            }`}
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-sm border transition-all active:scale-95 ${
              arFilterMode === 'text'
                ? 'border-orange-500 bg-orange-600 text-black font-bold shadow-[0_0_15px_rgba(249,115,22,0.4)]'
                : arFilterMode === 'objects'
                ? 'border-orange-500/60 bg-orange-950/50 text-orange-300'
                : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-white hover:border-zinc-700'
            }`}
          >
            {arFilterMode === 'text' ? (
              <FileText className="h-5 w-5" />
            ) : arFilterMode === 'objects' ? (
              <Boxes className="h-5 w-5" />
            ) : (
              <Layers className="h-5 w-5" />
            )}
          </button>
        )}

        {/* Переключить камеру */}
        <button
          onClick={onSwitchCamera}
          title="Сменить камеру"
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-sm border border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-white hover:border-zinc-700 active:scale-95 transition-all"
        >
          <Camera className="h-5 w-5" />
        </button>

        {/* Микрофон / Hands-free индикация */}
        <div className="relative">
          <button
            onClick={onToggleMute}
            title={isMuted ? 'Включить микрофон' : 'Выключить микрофон'}
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-sm border transition-all active:scale-95 ${
              isMuted
                ? 'border-red-500/60 bg-red-950/50 text-red-400'
                : isUserSpeaking
                ? 'border-orange-400 bg-orange-500 text-black font-bold shadow-[0_0_20px_rgba(249,115,22,0.6)]'
                : 'border-orange-500/50 bg-black text-orange-400 shadow-[0_0_12px_rgba(249,115,22,0.2)]'
            }`}
          >
            {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          {!isMuted && audioInputLevel > 0.05 && (
            <span
              className="absolute -inset-1 rounded-sm border-2 border-orange-400 opacity-70 pointer-events-none animate-ping"
              style={{ transform: `scale(${1 + audioInputLevel * 0.4})` }}
            />
          )}
        </div>

        {/* Главная кнопка сеанса */}
        <button
          onClick={onToggleSession}
          disabled={isConnecting}
          title={isConnected ? 'Завершить сеанс AI' : 'Запустить мультимодальный диалог Gemini Live'}
          className={`relative flex items-center gap-2 px-5 sm:px-6 h-12 sm:h-13 rounded-sm font-['Silkscreen'] font-bold text-xs tracking-wider uppercase transition-all duration-300 active:scale-95 shadow-lg ${
            isConnected
              ? 'bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white shadow-[0_0_24px_rgba(239,68,68,0.5)] border border-red-400'
              : isConnecting
              ? 'bg-amber-600 text-black font-bold animate-pulse border border-amber-400'
              : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-bold shadow-[0_0_24px_rgba(249,115,22,0.5)] border border-orange-300'
          }`}
        >
          <Power className={`h-4 w-4 ${isConnecting ? 'animate-spin' : ''}`} />
          <span>
            {isConnected ? 'ОТКЛЮЧИТЬ' : isConnecting ? 'СВЯЗЬ...' : 'ВКЛЮЧИТЬ AI'}
          </span>
        </button>

        {/* Текстовый ввод */}
        <button
          onClick={onOpenTextInput}
          title="Ввести текст без остановки видео"
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-sm border border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-white hover:border-zinc-700 active:scale-95 transition-all"
        >
          <MessageSquare className="h-5 w-5" />
        </button>

        {/* Полноэкранный режим */}
        <button
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Обычный экран' : 'Полный экран'}
          className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-sm border border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:text-white hover:border-zinc-700 active:scale-95 transition-all"
        >
          {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
};
