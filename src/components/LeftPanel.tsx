import React, { useState } from 'react';
import { DetectedObject } from '../types';
import { ChevronLeft, ChevronRight, Eye, Layers, Compass, Target, Zap, Lock, FileText } from 'lucide-react';

interface LeftPanelProps {
  objects: DetectedObject[];
  sceneDescription: string | null;
  cameraFacing: 'environment' | 'user';
  fps: number;
  onSelectTarget?: (id: string) => void;
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  objects,
  sceneDescription,
  cameraFacing,
  fps,
  onSelectTarget,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div
      className={`pointer-events-auto absolute left-3 top-14 sm:top-16 bottom-20 z-20 flex flex-col transition-all duration-300 ease-in-out ${
        isCollapsed ? '-translate-x-[calc(100%-28px)]' : 'translate-x-0'
      }`}
      style={{ perspective: '800px' }}
    >
      <div className="relative flex flex-col w-64 sm:w-72 max-h-full rounded-md border border-orange-500/30 bg-black/90 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.85)] text-xs font-['JetBrains_Mono'] overflow-hidden">
        {/* Заголовок */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-orange-500/25 bg-orange-950/20">
          <div className="flex items-center gap-2 text-orange-400 font-bold uppercase tracking-wider text-[10px] font-['Silkscreen']">
            <Target className="h-3.5 w-3.5 text-orange-500" />
            <span>ОБНАРУЖЕНИЕ</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-['Silkscreen'] text-orange-300 bg-orange-950/60 px-1.5 py-0.5 rounded-sm border border-orange-500/40 font-bold">
              {objects.length} ЦЕЛЕЙ
            </span>
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 rounded-sm text-orange-400 hover:text-white hover:bg-orange-500/20 transition-colors"
              title={isCollapsed ? 'Развернуть' : 'Свернуть'}
            >
              {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Тело панели */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 scrollbar-thin scrollbar-thumb-orange-500/30">
          {/* Описание сцены от AI при сканировании */}
          {sceneDescription && (
            <div className="p-2 rounded-sm bg-black/60 border border-orange-500/30 space-y-1">
              <div className="flex items-center gap-1.5 text-[9px] font-['Silkscreen'] text-orange-400 font-bold uppercase">
                <Compass className="h-3 w-3 text-orange-500" />
                <span>НАБЛЮДЕНИЕ AI</span>
              </div>
              <p className="text-[11px] text-zinc-200 leading-relaxed font-sans line-clamp-4">
                {sceneDescription}
              </p>
            </div>
          )}

          {/* Список распознанных объектов с удалённостью и скоростью */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-['Silkscreen'] text-zinc-400 uppercase tracking-wider px-1">
              <span className="flex items-center gap-1">
                <Layers className="h-3 w-3 text-orange-400" />
                <span>АКТИВНЫЕ ЦЕЛИ</span>
              </span>
              <span>ТОЧНОСТЬ</span>
            </div>

            {objects.length === 0 ? (
              <div className="p-4 text-center text-zinc-500 border border-dashed border-zinc-800 rounded-sm">
                <Eye className="h-5 w-5 mx-auto mb-1 opacity-40 text-orange-400" />
                <span className="text-[10px] font-['Silkscreen']">СКАНИРОВАНИЕ...</span>
              </div>
            ) : (
              objects.map((obj) => {
                const confPercent = Math.round(obj.confidence * 100);
                const isFast = obj.isFastMoving;
                const isLocked = Boolean(obj.isLockedFocus);
                const isText = Boolean(obj.isTextCandidate || obj.category === 'text');

                return (
                  <div
                    key={obj.id}
                    onClick={() => onSelectTarget && onSelectTarget(obj.id)}
                    title={isLocked ? 'Снять фиксацию фокуса' : 'Зафиксировать фокус для голосового анализа'}
                    className={`p-2 rounded-sm border transition-all cursor-pointer space-y-1.5 ${
                      isLocked
                        ? 'bg-black border-white ring-1 ring-white/50 shadow-[0_0_14px_rgba(255,255,255,0.3)]'
                        : isText
                        ? 'bg-black/80 border-orange-500/60 hover:border-orange-400'
                        : isFast
                        ? 'bg-black/80 border-amber-500/50'
                        : 'bg-black/60 border-zinc-800 hover:border-orange-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 truncate">
                        {isLocked ? (
                          <Lock className="h-3.5 w-3.5 text-white shrink-0" />
                        ) : isText ? (
                          <FileText className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                        ) : isFast ? (
                          <Zap className="h-3.5 w-3.5 text-orange-500 animate-pulse shrink-0" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-sm bg-orange-500 shrink-0" />
                        )}
                        <span
                          className={`font-semibold tracking-wide text-[11px] truncate ${
                            isLocked ? 'text-white font-bold' : isText ? 'text-orange-300' : 'text-zinc-200'
                          }`}
                        >
                          {obj.label}
                        </span>
                      </div>
                      <span
                        className={`font-bold text-[10px] font-['Silkscreen'] shrink-0 ${
                          isLocked ? 'text-white' : isText ? 'text-orange-400' : isFast ? 'text-orange-300' : 'text-zinc-400'
                        }`}
                      >
                        {confPercent}%
                      </span>
                    </div>

                    {/* Полоса уверенности в пиксельном стиле */}
                    <div className="h-1.5 w-full bg-zinc-900 rounded-none border border-zinc-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isLocked
                            ? 'bg-white'
                            : isText
                            ? 'bg-orange-500'
                            : isFast
                            ? 'bg-amber-500'
                            : 'bg-zinc-400'
                        }`}
                        style={{ width: `${confPercent}%` }}
                      />
                    </div>

                    {/* Удалённость и Скорость (на русском) */}
                    <div className="flex items-center justify-between text-[10px] text-zinc-300 pt-0.5">
                      <span
                        className={
                          isLocked
                            ? 'text-white font-bold'
                            : obj.depthZone === 'ближняя'
                            ? 'text-orange-400 font-semibold'
                            : 'text-zinc-400'
                        }
                      >
                        ДИСТ: {obj.distanceMeters.toFixed(2)} м
                      </span>
                      <span className={isFast ? 'text-orange-400 font-bold' : 'text-zinc-400'}>
                        {isLocked ? '[!] ФОКУС' : isText ? '[#] ТЕКСТ' : obj.speedLabel}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Статус камеры */}
          <div className="pt-2 border-t border-zinc-800 text-[9px] font-['Silkscreen'] text-zinc-400 flex items-center justify-between px-1">
            <span>КАМЕРА: {cameraFacing === 'environment' ? 'ОСНОВНАЯ' : 'ФРОНТ'}</span>
            <span className="text-orange-400">{fps.toFixed(1)} FPS</span>
          </div>
        </div>
      </div>
    </div>
  );
};
