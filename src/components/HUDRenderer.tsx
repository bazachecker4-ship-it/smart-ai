import React, { useEffect, useRef } from 'react';
import { DetectedObject, HUDTheme, ARFilterMode } from '../types';

interface HUDRendererProps {
  objects: DetectedObject[];
  audioInputLevel: number; // 0 to 1
  audioOutputLevel: number; // 0 to 1
  isLiveConnected: boolean;
  theme?: HUDTheme;
  showHUD?: boolean;
  arFilterMode?: ARFilterMode;
  isUserSpeaking?: boolean;
  lockedTargetId?: string | null;
  onFpsUpdate?: (fps: number) => void;
}

const THEME_COLORS: Record<string, { primary: string; glow: string; secondary: string; text: string; gray: string; white: string; dark: string }> = {
  orange: {
    primary: '#f97316', // Яркий тактический оранжевый
    glow: 'rgba(249, 115, 22, 0.6)',
    secondary: '#ea580c',
    text: '#fed7aa',
    gray: '#9ca3af',
    white: '#ffffff',
    dark: 'rgba(5, 5, 5, 0.92)',
  },
  amber: {
    primary: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.6)',
    secondary: '#f97316',
    text: '#ffedd5',
    gray: '#6b7280',
    white: '#ffffff',
    dark: 'rgba(8, 8, 8, 0.92)',
  },
  mono: {
    primary: '#ffffff',
    glow: 'rgba(255, 255, 255, 0.5)',
    secondary: '#9ca3af',
    text: '#f3f4f6',
    gray: '#4b5563',
    white: '#ffffff',
    dark: 'rgba(5, 5, 5, 0.94)',
  },
  cyber: {
    primary: '#ff5500',
    glow: 'rgba(255, 85, 0, 0.65)',
    secondary: '#d97706',
    text: '#ffffff',
    gray: '#9ca3af',
    white: '#ffffff',
    dark: 'rgba(0, 0, 0, 0.95)',
  },
  cyan: {
    primary: '#f97316',
    glow: 'rgba(249, 115, 22, 0.6)',
    secondary: '#ea580c',
    text: '#fed7aa',
    gray: '#9ca3af',
    white: '#ffffff',
    dark: 'rgba(5, 5, 5, 0.92)',
  },
};

export const HUDRenderer: React.FC<HUDRendererProps> = ({
  objects,
  audioInputLevel,
  audioOutputLevel,
  isLiveConnected,
  theme = 'orange',
  showHUD = true,
  arFilterMode = 'all',
  isUserSpeaking = false,
  lockedTargetId = null,
  onFpsUpdate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const angleRef = useRef<number>(0);
  const smoothedAudioRef = useRef<number>(0);

  // Измерение реального FPS основного потока отрисовки (60 FPS)
  const frameCountRef = useRef<number>(0);
  const lastFpsCalcRef = useRef<number>(performance.now());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let isMounted = true;

    const render = (time: number) => {
      if (!isMounted) return;

      frameCountRef.current++;
      if (time - lastFpsCalcRef.current >= 1000) {
        const measuredFps = Math.round((frameCountRef.current * 1000) / (time - lastFpsCalcRef.current));
        if (onFpsUpdate) onFpsUpdate(measuredFps);
        frameCountRef.current = 0;
        lastFpsCalcRef.current = time;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const width = window.innerWidth;
      const height = window.innerHeight;

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      if (!showHUD) {
        ctx.restore();
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      const colors = THEME_COLORS[theme] || THEME_COLORS.orange;
      const activeAudio = Math.max(audioInputLevel, audioOutputLevel);
      smoothedAudioRef.current = smoothedAudioRef.current * 0.82 + activeAudio * 0.18;
      const audioPulse = smoothedAudioRef.current;

      const cx = width / 2;
      const cy = height / 2;
      angleRef.current += 0.015;

      // -------------------------------------------------------------
      // 1. ПРОСТРАНСТВЕННАЯ 3D СЕТКА ПЕРСПЕКТИВЫ (SPATIAL GROUND GRID)
      // В цветах: Оранжевый, Серый, Белый, Черный
      // -------------------------------------------------------------
      ctx.save();
      const horizonY = cy + 20;

      // Перспективные лучи на нижней полусфере (3D-земля)
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.12)';
      ctx.lineWidth = 1;
      const numRays = 10;
      for (let i = -numRays; i <= numRays; i++) {
        const bottomX = cx + i * (width / (numRays * 1.5));
        ctx.beginPath();
        ctx.moveTo(cx + i * 8, horizonY);
        ctx.lineTo(bottomX, height);
        ctx.stroke();
      }

      // Горизонтальные линии перспективы с нарастающим расстоянием
      ctx.strokeStyle = 'rgba(156, 163, 175, 0.15)';
      for (let step = 1; step <= 5; step++) {
        const py = horizonY + Math.pow(step / 5, 2.2) * (height - horizonY);
        ctx.beginPath();
        ctx.moveTo(cx - (width * 0.45 * (step / 5)), py);
        ctx.lineTo(cx + (width * 0.45 * (step / 5)), py);
        ctx.stroke();
      }

      // Линия горизонта с угловыми насечками (Pitch & Horizon)
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 120, horizonY);
      ctx.lineTo(cx - 35, horizonY);
      ctx.moveTo(cx + 35, horizonY);
      ctx.lineTo(cx + 120, horizonY);
      ctx.stroke();

      // Шкала тангажа (вертикальные питч-метки)
      ctx.fillStyle = colors.primary;
      ctx.font = '700 8px "Silkscreen", "VT323", monospace';
      [-40, -20, 20, 40].forEach((offsetY) => {
        const tickY = cy + offsetY;
        ctx.strokeStyle = 'rgba(156, 163, 175, 0.35)';
        ctx.beginPath();
        ctx.moveTo(cx - 50, tickY);
        ctx.lineTo(cx - 30, tickY);
        ctx.moveTo(cx + 30, tickY);
        ctx.lineTo(cx + 50, tickY);
        ctx.stroke();

        ctx.fillStyle = colors.gray;
        ctx.fillText(`${offsetY > 0 ? '+' : ''}${offsetY}`, cx + 55, tickY + 3);
      });

      // 4 угловых пространственных визора (Beveled Corner Brackets)
      const edgePad = 18;
      const bracketLen = 36;
      ctx.strokeStyle = colors.primary;
      ctx.lineWidth = 2;

      // Верх-Лево
      ctx.beginPath();
      ctx.moveTo(edgePad, edgePad + bracketLen);
      ctx.lineTo(edgePad, edgePad);
      ctx.lineTo(edgePad + bracketLen, edgePad);
      ctx.stroke();

      // Верх-Право
      ctx.beginPath();
      ctx.moveTo(width - edgePad - bracketLen, edgePad);
      ctx.lineTo(width - edgePad, edgePad);
      ctx.lineTo(width - edgePad, edgePad + bracketLen);
      ctx.stroke();

      // Низ-Лево
      ctx.beginPath();
      ctx.moveTo(edgePad, height - edgePad - bracketLen);
      ctx.lineTo(edgePad, height - edgePad);
      ctx.lineTo(edgePad + bracketLen, height - edgePad);
      ctx.stroke();

      // Низ-Право
      ctx.beginPath();
      ctx.moveTo(width - edgePad - bracketLen, height - edgePad);
      ctx.lineTo(width - edgePad, height - edgePad);
      ctx.lineTo(width - edgePad, height - edgePad - bracketLen);
      ctx.stroke();

      ctx.restore();

      // -------------------------------------------------------------
      // 2. ЦЕНТРАЛЬНЫЙ ПРОСТРАНСТВЕННЫЙ 3D-ПРИЦЕЛ (3D SPATIAL RETICLE)
      // -------------------------------------------------------------
      ctx.save();
      ctx.translate(cx, cy);

      const reticleBaseR = 42 + audioPulse * 24;

      // Наклонное пространственное эллиптическое кольцо 3D-глубины
      ctx.save();
      ctx.scale(1, 0.55); // Пространственный 3D-наклон плоскости
      ctx.strokeStyle = colors.primary;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, reticleBaseR * 1.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Внутреннее пиксельное кольцо
      ctx.strokeStyle = colors.white;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, reticleBaseR, 0, Math.PI * 2);
      ctx.stroke();

      // Пиксельное перекрестие (chunky pixel crosshair)
      ctx.fillStyle = colors.primary;
      const tick = 3;
      const dist = 12;
      // Лево
      ctx.fillRect(-dist - 8, -tick / 2, 8, tick);
      // Право
      ctx.fillRect(dist, -tick / 2, 8, tick);
      // Верх
      ctx.fillRect(-tick / 2, -dist - 8, tick, 8);
      // Низ
      ctx.fillRect(-tick / 2, dist, tick, 8);
      // Центр (белая микроточка)
      ctx.fillStyle = colors.white;
      ctx.fillRect(-1.5, -1.5, 3, 3);

      // Индикация активного голоса (Hands-free VAD) в пиксельном стиле
      if (isUserSpeaking) {
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2;
        ctx.shadowColor = 'rgba(249, 115, 22, 0.8)';
        ctx.shadowBlur = 14;

        const pulseRing = reticleBaseR + 18 + Math.sin(time * 0.01) * 6;
        ctx.beginPath();
        ctx.arc(0, 0, pulseRing, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '700 9px "Silkscreen", "Press Start 2P", monospace';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText('>>> ГОЛОС АКТИВЕН // HANDS-FREE <<<', 0, reticleBaseR + 36);
        ctx.textAlign = 'left';
        ctx.shadowBlur = 0;
      }

      ctx.restore();

      // -------------------------------------------------------------
      // 3. ОБЪЕКТЫ И РАСПОЗНАВАНИЕ ТЕКСТА/OCR (SPATIAL AR OVERLAY)
      // -------------------------------------------------------------
      const filteredObjects = objects.filter((obj) => {
        if (obj.isLockedFocus) return true;
        if (arFilterMode === 'text') {
          return obj.isTextCandidate || obj.category === 'text' || obj.category === 'document';
        }
        if (arFilterMode === 'objects') {
          return !obj.isTextCandidate && obj.category !== 'text';
        }
        return true;
      });

      filteredObjects.forEach((obj) => {
        const [normX, normY, normW, normH] = obj.bbox;
        const boxX = Math.max(12, Math.min(width - 40, normX * width));
        const boxY = Math.max(24, Math.min(height - 40, normY * height));
        const boxW = Math.max(30, Math.min(width - boxX - 12, normW * width));
        const boxH = Math.max(30, Math.min(height - boxY - 12, normH * height));

        const isLocked = Boolean(obj.isLockedFocus || (lockedTargetId && lockedTargetId === obj.id));
        const isText = Boolean(obj.isTextCandidate || obj.category === 'text');
        const isFast = obj.isFastMoving;

        // Палитра объекта: Оранжевый, Белый, Серый, Черный
        let boxColor = colors.primary;
        let glowColor = colors.glow;
        if (isLocked) {
          boxColor = '#ffffff'; // Белый яркий фокус захвата
          glowColor = 'rgba(255, 255, 255, 0.8)';
        } else if (isText) {
          boxColor = '#f97316'; // Оранжевый для текста/OCR
          glowColor = 'rgba(249, 115, 22, 0.8)';
        } else if (isFast) {
          boxColor = '#ea580c';
          glowColor = 'rgba(234, 88, 12, 0.8)';
        }

        ctx.strokeStyle = boxColor;
        ctx.lineWidth = isLocked ? 2.5 : 1.8;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = isLocked ? 16 : isText ? 12 : 8;

        // Угловые пиксельные скобки рамки объекта
        const bLen = Math.min(boxW, boxH, 20);

        // Верх-Лево
        ctx.beginPath();
        ctx.moveTo(boxX, boxY + bLen);
        ctx.lineTo(boxX, boxY);
        ctx.lineTo(boxX + bLen, boxY);
        ctx.stroke();

        // Верх-Право
        ctx.beginPath();
        ctx.moveTo(boxX + boxW - bLen, boxY);
        ctx.lineTo(boxX + boxW, boxY);
        ctx.lineTo(boxX + boxW, boxY + bLen);
        ctx.stroke();

        // Низ-Лево
        ctx.beginPath();
        ctx.moveTo(boxX, boxY + boxH - bLen);
        ctx.lineTo(boxX, boxY + boxH);
        ctx.lineTo(boxX + bLen, boxY + boxH);
        ctx.stroke();

        // Низ-Право
        ctx.beginPath();
        ctx.moveTo(boxX + boxW - bLen, boxY + boxH);
        ctx.lineTo(boxX + boxW, boxY + boxH);
        ctx.lineTo(boxX + boxW, boxY + boxH - bLen);
        ctx.stroke();

        // Пиксельная подсветка захваченной цели
        if (isLocked) {
          ctx.fillStyle = 'rgba(249, 115, 22, 0.12)';
          ctx.fillRect(boxX, boxY, boxW, boxH);

          // Пространственный прицел цели
          const midX = boxX + boxW / 2;
          const midY = boxY + boxH / 2;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(midX, midY, 6, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Анимированная пиксельная линия сканирования для текста
        if (isText && !isLocked) {
          const scanY = boxY + ((time * 0.09) % boxH);
          ctx.beginPath();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.moveTo(boxX, scanY);
          ctx.lineTo(boxX + boxW, scanY);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.shadowBlur = 0;

        // ВЕРХНЯЯ ПЛАШКА В ПИКСЕЛЬНОМ СТИЛЕ
        let titleText = `${obj.label.toUpperCase()} [${Math.round(obj.confidence * 100)}%]`;
        if (isLocked) {
          titleText = `[!] ФОКУС: ${obj.label.toUpperCase()}`;
        } else if (isText) {
          titleText = `[#] OCR ТЕКСТ: ${obj.label.toUpperCase()}`;
        } else if (isFast) {
          titleText = `[>] ДВИЖЕНИЕ: ${obj.speedLabel}`;
        }

        ctx.font = '700 9px "Silkscreen", "Press Start 2P", monospace';
        const titleMetrics = ctx.measureText(titleText);
        const tagW = titleMetrics.width + 16;
        const tagH = 19;
        const tagY = Math.max(6, boxY - tagH - 4);

        // Черный фон плашки с оранжево-серой рамкой
        ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.strokeStyle = boxColor;
        ctx.lineWidth = 1;
        ctx.fillRect(boxX, tagY, tagW, tagH);
        ctx.strokeRect(boxX, tagY, tagW, tagH);

        ctx.fillStyle = isLocked ? '#ffffff' : isText ? '#f97316' : '#fdba74';
        ctx.fillText(titleText, boxX + 8, tagY + 13);

        // НИЖНЯЯ ПЛАШКА: Глубина в метрах + пиксельный бар
        const depthBars = obj.depthZone === 'ближняя' ? '■■■■' : obj.depthZone === 'средняя' ? '■■□□' : '■□□□';
        const note = isLocked ? ' [ТАП: СНЯТЬ]' : isText ? ' [ТАП: ЧИТАТЬ]' : '';
        const distText = `ДИСТ: ${obj.distanceLabel} [${depthBars}]${note}`;

        ctx.font = '700 8px "Silkscreen", "VT323", monospace';
        const distMetrics = ctx.measureText(distText);
        const distW = distMetrics.width + 16;
        const distH = 19;
        const distY = Math.min(height - distH - 6, boxY + boxH + 4);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.strokeStyle = colors.gray;
        ctx.lineWidth = 1;
        ctx.fillRect(boxX, distY, distW, distH);
        ctx.strokeRect(boxX, distY, distW, distH);

        ctx.fillStyle = isLocked ? '#ffffff' : colors.white;
        ctx.fillText(distText, boxX + 8, distY + 13);
      });

      // -------------------------------------------------------------
      // 4. ПИКСЕЛЬНЫЙ АУДИОЭКВАЛАЙЗЕР ВНИЗУ (CHUNKY PIXEL SOUND SPECTRUM)
      // -------------------------------------------------------------
      if (audioPulse > 0.01) {
        const barCount = 28;
        const barW = 4;
        const gap = 3;
        const totalW = barCount * (barW + gap);
        const startX = (width - totalW) / 2;
        const startY = height - 90;

        ctx.save();
        const barColor = audioOutputLevel > 0.05
          ? '#ffffff'
          : isUserSpeaking
          ? '#f97316'
          : '#ea580c';

        ctx.fillStyle = barColor;
        ctx.shadowColor = barColor;
        ctx.shadowBlur = 6;

        for (let i = 0; i < barCount; i++) {
          const factor = Math.sin((i / barCount) * Math.PI + angleRef.current * 4) * 0.5 + 0.5;
          const h = Math.max(4, Math.floor(audioPulse * 44 * factor / 4) * 4); // Квантование высоты по 4px (пиксельные ступени)
          const bx = startX + i * (barW + gap);
          const by = startY - h;
          ctx.fillRect(bx, by, barW, h);
        }
        ctx.restore();
      }

      ctx.restore();
      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);

    return () => {
      isMounted = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [
    objects,
    audioInputLevel,
    audioOutputLevel,
    isLiveConnected,
    theme,
    showHUD,
    arFilterMode,
    isUserSpeaking,
    lockedTargetId,
    onFpsUpdate,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
    />
  );
};
