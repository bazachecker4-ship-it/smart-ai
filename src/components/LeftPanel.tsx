import React, { useState } from 'react';
import { DetectedObject } from '../types';
import { ChevronLeft, ChevronRight, Eye, Layers, Compass, Target, Zap } from 'lucide-react';

interface LeftPanelProps {
  objects: DetectedObject[];
  sceneDescription: string | null;
  cameraFacing: 'environment' | 'user';
  fps: number;
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  objects,
  sceneDescription,
  cameraFacing,
  fps,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div
      className={`pointer-events-auto absolute left-3 top-14 sm:top-16 bottom-20 z-20 flex flex-col transition-all duration-300 ease-in-out ${
        isCollapsed ? '-translate-x-[calc(100%-28px)]' : 'translate-x-0'
      }`}
    >
      <div className="relative flex flex-col w-64 sm:w-72 max-h-full rounded-lg border border-cyan-500/25 bg-black/70 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.6)] text-xs font-['JetBrains_Mono'] overflow-hidden">
        {/* Заголовок */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-cyan-500/20 bg-cyan-950/30">
          <div className="flex items-center gap-2 text-cyan-400 font-bold uppercase tracking-wider text-[11px]">
            <Target className="h-3.5 w-3.5 text-cyan-400" />
            <span>ОБНАРУЖЕНИЕ</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-cyan-300/80 bg-cyan-900/40 px-1.5 py-0.5 rounded border border-cyan-500/30 font-semibold">
              {objects.length} ЦЕЛЕЙ
            </span>
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 rounded text-cyan-400 hover:text-white hover:bg-cyan-500/20 transition-colors"
              title={isCollapsed ? 'Развернуть' : 'Свернуть'}
            >
              {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Тело панели */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 scrollbar-thin scrollbar-thumb-cyan-500/30">
          {/* Описание сцены от AI при сканировании */}
          {sceneDescription && (
            <div className="p-2 rounded bg-cyan-950/25 border border-cyan-500/30 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] text-cyan-300 font-bold uppercase">
                <Compass className="h-3 w-3" />
                <span>НАБЛЮДЕНИЕ AI</span>
              </div>
              <p className="text-[11px] text-zinc-200 leading-relaxed font-sans line-clamp-4">
                {sceneDescription}
              </p>
            </div>
          )}

          {/* Список распознанных объектов с удалённостью и скоростью */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-400 uppercase tracking-wider px-1">
              <span className="flex items-center gap-1">
                <Layers className="h-3 w-3" />
                <span>АКТИВНЫЕ ЦЕЛИ</span>
              </span>
              <span>ТОЧНОСТЬ</span>
            </div>

            {objects.length === 0 ? (
              <div className="p-4 text-center text-zinc-500 border border-dashed border-zinc-800 rounded">
                <Eye className="h-5 w-5 mx-auto mb-1 opacity-40 text-cyan-400" />
                <span className="text-[10px]">Сканирование поля зрения...</span>
              </div>
            ) : (
              objects.map((obj) => {
                const confPercent = Math.round(obj.confidence * 100);
                const isFast = obj.isFastMoving;

                return (
                  <div
                    key={obj.id}
                    className={`p-2 rounded border transition-colors space-y-1.5 ${
                      isFast
                        ? 'bg-amber-950/25 border-amber-500/50'
                        : 'bg-black/50 border-white/10 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 truncate">
                        {isFast ? (
                          <Zap className="h-3.5 w-3.5 text-amber-400 animate-pulse shrink-0" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                        )}
                        <span className="font-semibold text-white tracking-wide text-[11px] truncate">
                          {obj.label}
                        </span>
                      </div>
                      <span className={`font-bold text-[10px] shrink-0 ${isFast ? 'text-amber-400' : 'text-cyan-400'}`}>
                        {confPercent}%
                      </span>
                    </div>

                    {/* Полоса уверенности */}
                    <div className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isFast
                            ? 'bg-gradient-to-r from-amber-500 to-red-400'
                            : 'bg-gradient-to-r from-cyan-500 to-emerald-400'
                        }`}
                        style={{ width: `${confPercent}%` }}
                      />
                    </div>

                    {/* Удалённость и Скорость (на русском) */}
                    <div className="flex items-center justify-between text-[10px] text-zinc-300 pt-0.5">
                      <span className={obj.depthZone === 'ближняя' ? 'text-emerald-300 font-semibold' : obj.depthZone === 'средняя' ? 'text-cyan-300' : 'text-amber-300'}>
                        Глубина: {obj.distanceMeters.toFixed(2)} м
                      </span>
                      <span className={isFast ? 'text-amber-300 font-bold' : 'text-zinc-400'}>
                        {obj.speedLabel}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Статус камеры */}
          <div className="pt-2 border-t border-white/10 text-[9px] text-zinc-400 flex items-center justify-between px-1">
            <span>КАМЕРА: {cameraFacing === 'environment' ? 'ОСНОВНАЯ' : 'ФРОНТАЛЬНАЯ'}</span>
            <span>{fps.toFixed(1)} К/С</span>
          </div>
        </div>
      </div>
    </div>
  );
};
