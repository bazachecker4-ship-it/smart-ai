import React from 'react';
import { SystemDiagnostics } from '../types';
import { X, Activity, Cpu, Camera, Mic, Wifi, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

interface DiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  diagnostics: SystemDiagnostics;
  onRefreshHealth: () => void;
}

export const DiagnosticsModal: React.FC<DiagnosticsModalProps> = ({
  isOpen,
  onClose,
  diagnostics,
  onRefreshHealth,
}) => {
  if (!isOpen) return null;

  const memoryEstimate = (performance as any).memory
    ? `${Math.round((performance as any).memory.usedJSHeapSize / 1048576)} МБ`
    : 'N/A';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-md border border-orange-500/40 bg-black text-zinc-200 font-['JetBrains_Mono'] shadow-[0_16px_48px_rgba(0,0,0,0.9)] overflow-hidden">
        {/* Шапка */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-orange-500/20 bg-black/80">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-orange-500" />
            <h2 className="font-['Silkscreen'] font-bold text-xs tracking-wider uppercase text-white">
              ТЕХНИЧЕСКАЯ ДИАГНОСТИКА // DIAGNOSTICS
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-sm text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Содержимое */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs scrollbar-thin scrollbar-thumb-zinc-700">
          {/* Предупреждение об API ключе */}
          {!diagnostics.serverHasApiKey && (
            <div className="p-3.5 rounded-lg border border-rose-500/40 bg-rose-950/30 text-rose-200 flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold uppercase tracking-wider text-rose-300">
                  Ключ GEMINI_API_KEY не обнаружен
                </p>
                <p className="font-sans text-[11px] text-zinc-300">
                  Убедитесь, что GEMINI_API_KEY добавлен в панель Settings &gt; Secrets в AI Studio.
                </p>
              </div>
            </div>
          )}

          {/* Сетка основных сенсоров */}
          <div className="grid grid-cols-2 gap-3">
            {/* Камера */}
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1">
              <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] uppercase">
                <Camera className="h-3.5 w-3.5 text-emerald-400" />
                <span>ВИДЕОСЕНСОР</span>
              </div>
              <div className="flex items-center gap-2 text-white font-semibold">
                {diagnostics.cameraReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span>{diagnostics.cameraReady ? 'РАБОТАЕТ' : 'ОТКЛЮЧЕН'}</span>
              </div>
              <div className="text-[10px] text-zinc-400">
                {diagnostics.cameraResolution || 'N/A'} • {diagnostics.cameraFacing === 'environment' ? 'ОСНОВНАЯ' : 'СЕЛФИ'}
              </div>
            </div>

            {/* Микрофон */}
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1">
              <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] uppercase">
                <Mic className="h-3.5 w-3.5 text-cyan-400" />
                <span>АУДИОСЕНСОР</span>
              </div>
              <div className="flex items-center gap-2 text-white font-semibold">
                {diagnostics.micReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span>{diagnostics.micReady ? 'АКТИВЕН' : 'БЕЗ ЗВУКА'}</span>
              </div>
              <div className="text-[10px] text-zinc-400">
                Частота: {diagnostics.micSampleRate ? `${diagnostics.micSampleRate} Гц` : 'N/A'}
              </div>
            </div>

            {/* WebSocket */}
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1">
              <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] uppercase">
                <Wifi className="h-3.5 w-3.5 text-amber-400" />
                <span>WEBSOCKET КАНАЛ</span>
              </div>
              <div className="font-semibold text-white uppercase">
                {diagnostics.wsStatus === 'connected' ? 'ПОДКЛЮЧЕН' : diagnostics.wsStatus === 'connecting' ? 'СОЕДИНЕНИЕ' : 'ОТКЛЮЧЕН'}
              </div>
              <div className="text-[10px] text-zinc-400">
                Шлюз: /api/live-ws
              </div>
            </div>

            {/* Модель */}
            <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-1">
              <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] uppercase">
                <Cpu className="h-3.5 w-3.5 text-pink-400" />
                <span>МОДЕЛЬ И ГОЛОС</span>
              </div>
              <div className="font-semibold text-white truncate">
                {diagnostics.model.includes('extended') ? 'Gemini Thinking' : 'Gemini 3.8'}
              </div>
              <div className="text-[10px] text-zinc-400">
                Голос: {diagnostics.voice}
              </div>
            </div>
          </div>

          {/* Таблица передачи данных */}
          <div className="p-3 rounded-lg border border-white/10 bg-black/40 space-y-2">
            <div className="text-[10px] text-zinc-400 uppercase font-bold tracking-wider">
              ПАРАМЕТРЫ ПЕРЕДАЧИ В РЕАЛЬНОМ ВРЕМЕНИ
            </div>
            <div className="grid grid-cols-2 gap-y-2 text-[11px]">
              <div className="text-zinc-400">Частота интерфейса (UI):</div>
              <div className="text-right text-cyan-300 font-bold">
                {diagnostics.uiFpsActual || 60} FPS (Основной поток)
              </div>

              <div className="text-zinc-400">Частота передачи видео:</div>
              <div className="text-right text-emerald-300 font-medium">
                {diagnostics.videoFpsActual > 0 ? `${diagnostics.videoFpsActual.toFixed(1)} к/с` : 'N/A'}
              </div>

              <div className="text-zinc-400">Задержка сети (RTT):</div>
              <div className="text-right text-amber-300 font-medium">
                {diagnostics.lastLatencyMs > 0 ? `${diagnostics.lastLatencyMs} мс` : 'N/A'}
              </div>

              <div className="text-zinc-400">Отправлено видеокадров:</div>
              <div className="text-right text-white font-medium">
                {diagnostics.videoFramesSent}
              </div>

              <div className="text-zinc-400">Отправлено аудиопакетов:</div>
              <div className="text-right text-white font-medium">
                {diagnostics.audioChunksSent}
              </div>

              <div className="text-zinc-400">Память вкладки браузера:</div>
              <div className="text-right text-cyan-300 font-medium">
                {memoryEstimate}
              </div>
            </div>
          </div>

          {/* Уведомление об ошибке */}
          {diagnostics.lastError && (
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-950/20 text-rose-300 space-y-1">
              <div className="text-[10px] font-bold uppercase text-rose-400">
                ПОСЛЕДНЕЕ СООБЩЕНИЕ СИСТЕМЫ
              </div>
              <p className="text-[11px] font-mono break-all">{diagnostics.lastError}</p>
            </div>
          )}
        </div>

        {/* Подвал */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-white/10 bg-black/60">
          <button
            onClick={onRefreshHealth}
            className="px-3 py-1.5 rounded text-xs font-semibold text-cyan-400 hover:text-white bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-500/30 transition-colors"
          >
            ПРОВЕРИТЬ СВЯЗЬ
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 transition-colors"
          >
            ЗАКРЫТЬ
          </button>
        </div>
      </div>
    </div>
  );
};
