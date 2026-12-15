import React, { useEffect, useRef } from 'react';
import { DetectedObject, HUDTheme } from '../types';

interface HUDRendererProps {
  objects: DetectedObject[];
  audioInputLevel: number; // 0 to 1
  audioOutputLevel: number; // 0 to 1
  isLiveConnected: boolean;
  theme?: HUDTheme;
  showHUD?: boolean;
  onFpsUpdate?: (fps: number) => void;
}

const THEME_COLORS: Record<HUDTheme, { primary: string; glow: string; secondary: string; text: string }> = {
  cyan: {
    primary: 'rgba(6, 182, 212, 0.9)',
    glow: 'rgba(6, 182, 212, 0.4)',
    secondary: 'rgba(34, 211, 238, 0.5)',
    text: '#22d3ee',
  },
  emerald: {
    primary: 'rgba(16, 185, 129, 0.9)',
    glow: 'rgba(16, 185, 129, 0.4)',
    secondary: 'rgba(52, 211, 153, 0.5)',
    text: '#34d399',
  },
  amber: {
    primary: 'rgba(245, 158, 11, 0.9)',
    glow: 'rgba(245, 158, 11, 0.4)',
    secondary: 'rgba(251, 191, 36, 0.5)',
    text: '#fbbf24',
  },
  violet: {
    primary: 'rgba(168, 85, 247, 0.9)',
    glow: 'rgba(168, 85, 247, 0.4)',
    secondary: 'rgba(192, 132, 252, 0.5)',
    text: '#c084fc',
  },
};

export const HUDRenderer: React.FC<HUDRendererProps> = ({
  objects,
  audioInputLevel,
  audioOutputLevel,
  isLiveConnected,
  theme = 'cyan',
  showHUD = true,
  onFpsUpdate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const angleRef = useRef<number>(0);
  const smoothedAudioRef = useRef<number>(0);

  // Измерение реального FPS основного потока отрисовки (60 FPS)
  const lastTimeRef = useRef<number>(performance.now());
  const frameCountRef = useRef<number>(0);
  const lastFpsCalcRef = useRef<number>(performance.now());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let isMounted = true;

    const render = (time: number) => {
      if (!isMounted) return;

      // Подсчет реального UI FPS
      frameCountRef.current++;
      if (time - lastFpsCalcRef.current >= 1000) {
        const measuredFps = Math.round((frameCountRef.current * 1000) / (time - lastFpsCalcRef.current));
        if (onFpsUpdate) onFpsUpdate(measuredFps);
        frameCountRef.current = 0;
        lastFpsCalcRef.current = time;
      }
      lastTimeRef.current = time;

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

      const colors = THEME_COLORS[theme] || THEME_COLORS.cyan;
      const activeAudio = Math.max(audioInputLevel, audioOutputLevel);
      smoothedAudioRef.current = smoothedAudioRef.current * 0.82 + activeAudio * 0.18;
      const audioPulse = smoothedAudioRef.current;

      // 1. Центральное оптическое перекрестие (высокопроизводительный 60 FPS прицел)
      const cx = width / 2;
      const cy = height / 2;
      angleRef.current += 0.012;

      ctx.save();
      ctx.translate(cx, cy);

      const reticleRadius = 40 + audioPulse * 28;
      ctx.strokeStyle = colors.secondary;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.35 + audioPulse * 0.45;

      ctx.beginPath();
      ctx.arc(0, 0, reticleRadius, 0, Math.PI * 2);
      ctx.stroke();

      if (audioPulse > 0.04) {
        ctx.strokeStyle = audioOutputLevel > 0.08 ? '#f43f5e' : colors.primary;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.85;
        const waves = 20;
        ctx.beginPath();
        for (let i = 0; i <= waves; i++) {
          const theta = (i / waves) * Math.PI * 2;
          const r = reticleRadius + Math.sin(theta * 5 + angleRef.current * 6) * (audioPulse * 16);
          const px = Math.cos(theta) * r;
          const py = Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }

      ctx.strokeStyle = colors.primary;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.stroke();

      ctx.restore();

      // 2. Отрисовка рамок объектов, глубины и векторов скорости
      ctx.globalAlpha = 1.0;

      objects.forEach((obj) => {
        const [normX, normY, normW, normH] = obj.bbox;
        const boxX = Math.max(12, Math.min(width - 40, normX * width));
        const boxY = Math.max(24, Math.min(height - 40, normY * height));
        const boxW = Math.max(30, Math.min(width - boxX - 12, normW * width));
        const boxH = Math.max(30, Math.min(height - boxY - 12, normH * height));

        const isFast = obj.isFastMoving;
        const boxColor = isFast ? '#f59e0b' : colors.primary;
        const glowColor = isFast ? 'rgba(245, 158, 11, 0.6)' : colors.glow;

        ctx.strokeStyle = boxColor;
        // Толщина рамки зависит от глубины: близкие объекты выделяются ярче
        const strokeW = obj.depthZone === 'ближняя' ? 2.5 : 1.8;
        ctx.lineWidth = strokeW;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = isFast ? 14 : 8;

        // Вектор траектории и упреждения для быстрых объектов
        if (isFast && (Math.abs(obj.motionVector[0]) > 0.04 || Math.abs(obj.motionVector[1]) > 0.04)) {
          const centerObjX = boxX + boxW / 2;
          const centerObjY = boxY + boxH / 2;
          const vectorLen = Math.min(120, Math.max(30, obj.speedMagnitude * 90));
          const targetVecX = centerObjX + obj.motionVector[0] * vectorLen;
          const targetVecY = centerObjY + obj.motionVector[1] * vectorLen;

          ctx.beginPath();
          ctx.setLineDash([4, 4]);
          ctx.moveTo(centerObjX, centerObjY);
          ctx.lineTo(targetVecX, targetVecY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Стрелка вектора направления
          const arrowAngle = Math.atan2(targetVecY - centerObjY, targetVecX - centerObjX);
          ctx.beginPath();
          ctx.moveTo(targetVecX, targetVecY);
          ctx.lineTo(
            targetVecX - 11 * Math.cos(arrowAngle - Math.PI / 6),
            targetVecY - 11 * Math.sin(arrowAngle - Math.PI / 6)
          );
          ctx.lineTo(
            targetVecX - 11 * Math.cos(arrowAngle + Math.PI / 6),
            targetVecY - 11 * Math.sin(arrowAngle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fillStyle = '#f59e0b';
          ctx.fill();
        }

        // Кибернетические угловые скобки рамки
        const bLen = Math.min(boxW, boxH, 22);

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

        ctx.shadowBlur = 0;

        // Верхняя плашка: Категория объекта + скорость
        const titleText = isFast
          ? `⚡ ${obj.label.toUpperCase()} [${obj.speedLabel}]`
          : `${obj.label.toUpperCase()} [${Math.round(obj.confidence * 100)}%]`;

        ctx.font = '700 11px "JetBrains Mono", monospace';
        const titleMetrics = ctx.measureText(titleText);
        const tagW = titleMetrics.width + 16;
        const tagH = 20;
        const tagY = Math.max(6, boxY - tagH - 4);

        ctx.fillStyle = isFast ? 'rgba(25, 15, 0, 0.92)' : 'rgba(5, 10, 20, 0.88)';
        ctx.strokeStyle = boxColor;
        ctx.lineWidth = 1;
        ctx.fillRect(boxX, tagY, tagW, tagH);
        ctx.strokeRect(boxX, tagY, tagW, tagH);

        ctx.fillStyle = isFast ? '#fbbf24' : colors.text;
        ctx.fillText(titleText, boxX + 8, tagY + 14);

        // Нижняя плашка: Глубина, точное расстояние в метрах и индикатор шкалы
        // Формат шкалы глубины: [■■■□]
        const depthBars = obj.depthZone === 'ближняя' ? '■■■■' : obj.depthZone === 'средняя' ? '■■□□' : '■□□□';
        const distColor = obj.depthZone === 'ближняя' ? '#34d399' : obj.depthZone === 'средняя' ? '#38bdf8' : '#fbbf24';
        const distText = `⟪ ГЛУБИНА: ${obj.distanceLabel} [${depthBars}] ⟫`;

        ctx.font = '600 10px "JetBrains Mono", monospace';
        const distMetrics = ctx.measureText(distText);
        const distW = distMetrics.width + 16;
        const distH = 20;
        const distY = Math.min(height - distH - 6, boxY + boxH + 4);

        ctx.fillStyle = 'rgba(5, 10, 20, 0.9)';
        ctx.strokeStyle = distColor;
        ctx.lineWidth = 1;
        ctx.fillRect(boxX, distY, distW, distH);
        ctx.strokeRect(boxX, distY, distW, distH);

        ctx.fillStyle = distColor;
        ctx.fillText(distText, boxX + 8, distY + 14);
      });

      // 3. Аудиовизуализация потока (Аудиоспектр / Волны в нижней части по центру)
      if (audioPulse > 0.01) {
        const barCount = 28;
        const barW = 3;
        const gap = 3;
        const totalW = barCount * (barW + gap);
        const startX = (width - totalW) / 2;
        const startY = height - 90;

        ctx.save();
        ctx.fillStyle = audioOutputLevel > 0.05 ? 'rgba(236, 72, 153, 0.75)' : 'rgba(6, 182, 212, 0.75)';
        ctx.shadowColor = audioOutputLevel > 0.05 ? 'rgba(236, 72, 153, 0.5)' : 'rgba(6, 182, 212, 0.5)';
        ctx.shadowBlur = 8;

        for (let i = 0; i < barCount; i++) {
          const factor = Math.sin((i / barCount) * Math.PI + angleRef.current * 4) * 0.5 + 0.5;
          const h = Math.max(4, audioPulse * 45 * factor + Math.random() * 6);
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
  }, [objects, audioInputLevel, audioOutputLevel, isLiveConnected, theme, showHUD, onFpsUpdate]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
    />
  );
};
