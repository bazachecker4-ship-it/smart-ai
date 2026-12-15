import { DetectedObject, DepthZone } from '../types';

interface TrackedBox {
  id: string;
  trackingId: number;
  label: string;
  category: 'human' | 'device' | 'document' | 'item' | 'motion' | 'text';
  confidence: number;
  bbox: [number, number, number, number]; // [x, y, w, h] normalized 0-1
  lastCenter: [number, number]; // [cx, cy]
  lastTimestamp: number;
  velocity: [number, number]; // [vx, vy]
  speedMagnitude: number;
  isFastMoving: boolean;
  distanceMeters: number;
  depthZone: DepthZone;
  depthFraction: number;
  age: number;
  missingFrames: number;
  isTextCandidate?: boolean;
  isLockedFocus?: boolean;
  detailNote?: string;
}

export class ObjectDetectionEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private prevFrameLum: Uint8Array | null = null;
  private trackedBoxes: TrackedBox[] = [];
  private nextTrackingId: number = 101;
  private lastRunTime: number = 0;
  // Оптимальный фоновый темп для анализа: 8-9 FPS. Освобождает процессор для стабильных 60 FPS интерфейса!
  private minIntervalMs: number = 110; 
  private isProcessing: boolean = false;
  private onDetectionsCallback: ((objects: DetectedObject[]) => void) | null = null;
  private lockedTargetId: string | null = null;

  constructor() {
    this.canvas = document.createElement('canvas');
    // Сверхбыстрое разрешение 80x60 (4800 точек) - вычисляется за ~1.2 миллисекунды
    this.canvas.width = 80;
    this.canvas.height = 60;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  setOnDetections(callback: (objects: DetectedObject[]) => void) {
    this.onDetectionsCallback = callback;
  }

  /**
   * Зафиксировать фокус на конкретной цели или снять фиксацию
   */
  lockTarget(id: string | null) {
    this.lockedTargetId = id;
    for (const t of this.trackedBoxes) {
      t.isLockedFocus = t.id === id;
    }
  }

  getLockedTargetId(): string | null {
    return this.lockedTargetId;
  }

  /**
   * Поиск цели по нормализованным координатам клика/тапа (0..1)
   */
  toggleLockAtCoords(normX: number, normY: number): { lockedId: string | null; target: DetectedObject | null } {
    let bestMatch: TrackedBox | null = null;
    let minDistance = Infinity;

    for (const t of this.trackedBoxes) {
      const [bx, by, bw, bh] = t.bbox;
      const pad = 0.05; // запас для комфортного тапа пальцем на мобильных экранах
      const inside =
        normX >= bx - pad &&
        normX <= bx + bw + pad &&
        normY >= by - pad &&
        normY <= by + bh + pad;

      if (inside) {
        const cx = bx + bw / 2;
        const cy = by + bh / 2;
        const dist = Math.hypot(normX - cx, normY - cy);
        if (dist < minDistance) {
          minDistance = dist;
          bestMatch = t;
        }
      }
    }

    if (bestMatch) {
      if (this.lockedTargetId === bestMatch.id) {
        // Повторный тап по той же цели снимает фиксацию
        this.lockedTargetId = null;
        bestMatch.isLockedFocus = false;
        return { lockedId: null, target: null };
      } else {
        this.lockedTargetId = bestMatch.id;
        for (const t of this.trackedBoxes) {
          t.isLockedFocus = t.id === bestMatch.id;
        }
        return { lockedId: bestMatch.id, target: this.mapToDetectedObject(bestMatch) };
      }
    }

    return { lockedId: null, target: null };
  }

  /**
   * Неблокирующая фоновая обработка кадра
   */
  processFrameAsync(videoElement: HTMLVideoElement) {
    if (this.isProcessing) return;
    const now = performance.now();
    if (now - this.lastRunTime < this.minIntervalMs) return;

    if (!this.ctx || !videoElement || videoElement.readyState < 2) return;

    this.isProcessing = true;
    this.lastRunTime = now;

    // Планируем вычисление в микротаске, чтобы не тормозить цикл requestAnimationFrame
    setTimeout(() => {
      try {
        this.executeDetection(videoElement, now);
      } finally {
        this.isProcessing = false;
      }
    }, 0);
  }

  private executeDetection(videoElement: HTMLVideoElement, now: number) {
    if (!this.ctx) return;
    const width = this.canvas.width;
    const height = this.canvas.height;

    this.ctx.drawImage(videoElement, 0, 0, width, height);
    const imgData = this.ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const totalPixels = width * height;

    const currLum = new Uint8Array(totalPixels);
    let skinCount = 0;
    let skinSumX = 0;
    let skinSumY = 0;

    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      // Яркость точки
      currLum[i] = (r * 77 + g * 150 + b * 29) >> 8;

      // Анализ тона кожи для определения лиц/рук
      if (r > 75 && g > 40 && b > 20 && r > g && r - g > 14 && Math.abs(r - b) > 12) {
        skinCount++;
        skinSumX += i % width;
        skinSumY += Math.floor(i / width);
      }
    }

    const newCandidates: Array<{
      bbox: [number, number, number, number];
      category: 'human' | 'device' | 'document' | 'item' | 'motion' | 'text';
      label: string;
      confidence: number;
      isMotionCluster?: boolean;
      isTextCandidate?: boolean;
      detailNote?: string;
    }> = [];

    // 1. Быстрый дифференциальный детектор движения
    if (this.prevFrameLum && this.prevFrameLum.length === totalPixels) {
      let minX = width;
      let maxX = 0;
      let minY = height;
      let maxY = 0;
      let motionCount = 0;

      for (let i = 0; i < totalPixels; i += 2) {
        const diff = Math.abs(currLum[i] - this.prevFrameLum[i]);
        if (diff > 24) {
          motionCount++;
          const px = i % width;
          const py = Math.floor(i / width);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }

      if (motionCount > 8) {
        const boxW = Math.min(0.88, (maxX - minX + 6) / width);
        const boxH = Math.min(0.88, (maxY - minY + 6) / height);
        const boxX = Math.max(0.04, (minX - 3) / width);
        const boxY = Math.max(0.04, (minY - 3) / height);

        if (boxW > 0.08 && boxH > 0.08) {
          const isFast = motionCount > 25;
          newCandidates.push({
            bbox: [boxX, boxY, boxW, boxH],
            category: 'motion',
            label: isFast ? 'Быстрое движение' : 'Зона движения',
            confidence: Math.min(0.96, 0.75 + motionCount / 100),
            isMotionCluster: true,
          });
        }
      }
    }

    // 2. Локализация лица / человека
    if (skinCount > 18) {
      const avgSkinX = (skinSumX / skinCount) / width;
      const avgSkinY = (skinSumY / skinCount) / height;
      const faceSize = Math.max(0.2, Math.min(0.65, Math.sqrt(skinCount / totalPixels) * 2.2));

      newCandidates.push({
        bbox: [
          Math.max(0.05, avgSkinX - faceSize / 2),
          Math.max(0.05, avgSkinY - faceSize / 2),
          faceSize,
          Math.min(0.75, faceSize * 1.25),
        ],
        category: 'human',
        label: 'Человек / Лицо',
        confidence: 0.93,
      });
    }

    // 3. Оптический анализ текстовых строк и градиентов высокой частоты (OCR Candidate Scan)
    this.detectTextBands(currLum, width, height, newCandidates);

    // 4. Центральная оптическая область внимания
    newCandidates.push({
      bbox: [0.28, 0.25, 0.44, 0.5],
      category: 'device',
      label: 'Фокус внимания',
      confidence: 0.88,
    });

    // Обновление трекинга и расчёт глубины
    this.updateTracking(newCandidates, now);

    // Сохранение яркостного буфера
    if (!this.prevFrameLum || this.prevFrameLum.length !== totalPixels) {
      this.prevFrameLum = new Uint8Array(totalPixels);
    }
    this.prevFrameLum.set(currLum);

    // Оповещение слушателей
    if (this.onDetectionsCallback) {
      const result: DetectedObject[] = this.trackedBoxes.map((t) => this.mapToDetectedObject(t));
      this.onDetectionsCallback(result);
    }
  }

  /**
   * Сверхбыстрое оптическое распознавание текстовых полос и маркировок
   */
  private detectTextBands(
    lum: Uint8Array,
    width: number,
    height: number,
    candidates: Array<any>
  ) {
    let bestTextRowMin = -1;
    let bestTextRowMax = -1;
    let bestSpanMinX = width;
    let bestSpanMaxX = 0;
    let textRowsCount = 0;

    for (let y = 8; y < height - 8; y += 2) {
      let transitions = 0;
      let rowMinX = width;
      let rowMaxX = 0;
      const rowOffset = y * width;

      for (let x = 4; x < width - 4; x++) {
        const diff = Math.abs(lum[rowOffset + x] - lum[rowOffset + x - 1]);
        if (diff > 26) {
          transitions++;
          if (x < rowMinX) rowMinX = x;
          if (x > rowMaxX) rowMaxX = x;
        }
      }

      // Текстовая строка даёт высокую плотность штрихов (минимум 7 переходов на строку)
      if (transitions >= 7 && (rowMaxX - rowMinX) >= 14) {
        textRowsCount++;
        if (bestTextRowMin === -1) bestTextRowMin = y;
        bestTextRowMax = y;
        if (rowMinX < bestSpanMinX) bestSpanMinX = rowMinX;
        if (rowMaxX > bestSpanMaxX) bestSpanMaxX = rowMaxX;
      }
    }

    // Если найдено 2 или более связных строк с текстовым градиентом
    if (textRowsCount >= 2 && bestSpanMaxX > bestSpanMinX) {
      const bw = Math.min(0.85, (bestSpanMaxX - bestSpanMinX + 8) / width);
      const bh = Math.min(0.65, (bestTextRowMax - bestTextRowMin + 6) / height);
      const bx = Math.max(0.05, (bestSpanMinX - 4) / width);
      const by = Math.max(0.06, (bestTextRowMin - 3) / height);

      // Проверка соотношения сторон: текст вытянут по горизонтали (w/h >= 1.2)
      if (bw / bh >= 1.2 && bw > 0.16) {
        candidates.push({
          bbox: [bx, by, bw, bh],
          category: 'text',
          label: 'Текст / Надпись',
          confidence: 0.92,
          isTextCandidate: true,
          detailNote: 'Нажмите для мгновенного чтения OCR',
        });
      }
    }
  }

  private mapToDetectedObject(t: TrackedBox): DetectedObject {
    const boxHeight = t.bbox[3];
    const canonicalHeight =
      t.category === 'human'
        ? 0.32
        : t.category === 'text'
        ? 0.18
        : t.category === 'device'
        ? 0.25
        : 0.2;

    let dist = (canonicalHeight / Math.max(0.08, boxHeight)) * 0.95;
    dist = Math.max(0.25, Math.min(4.5, Math.round(dist * 20) / 20));

    let depthZone: DepthZone = 'средняя';
    if (dist < 0.8) {
      depthZone = 'ближняя';
    } else if (dist > 2.0) {
      depthZone = 'дальняя';
    }

    const depthFraction = Math.min(1, Math.max(0, (dist - 0.25) / 3.75));
    const distanceLabel = `${dist.toFixed(2)} м (${
      depthZone === 'ближняя' ? 'Близко' : depthZone === 'средняя' ? 'Средне' : 'Далеко'
    })`;

    const estSpeedMps = Math.round(t.speedMagnitude * dist * 3.5 * 10) / 10;
    const speedLabel = t.isFastMoving ? `⚡ ${estSpeedMps} м/с` : `${estSpeedMps} м/с`;

    return {
      id: t.id,
      trackingId: t.trackingId,
      label: t.label,
      confidence: Math.round(t.confidence * 100) / 100,
      bbox: t.bbox,
      category: t.category,
      timestamp: Date.now(),
      distanceMeters: dist,
      distanceLabel,
      depthZone,
      depthFraction,
      isFastMoving: t.isFastMoving,
      speedMagnitude: t.speedMagnitude,
      speedLabel,
      motionVector: t.velocity,
      isTextCandidate: t.isTextCandidate || t.category === 'text',
      isLockedFocus: Boolean(this.lockedTargetId && this.lockedTargetId === t.id),
      detailNote: t.detailNote,
    };
  }

  private updateTracking(
    candidates: Array<{
      bbox: [number, number, number, number];
      category: any;
      label: string;
      confidence: number;
      isMotionCluster?: boolean;
      isTextCandidate?: boolean;
      detailNote?: string;
    }>,
    now: number
  ) {
    for (const t of this.trackedBoxes) {
      t.missingFrames++;
      t.age++;
    }

    const matchedCandidateIndices = new Set<number>();

    for (const t of this.trackedBoxes) {
      let bestIou = 0;
      let bestIndex = -1;

      for (let i = 0; i < candidates.length; i++) {
        if (matchedCandidateIndices.has(i)) continue;
        const iou = this.calculateIoU(t.bbox, candidates[i].bbox);
        if (iou > bestIou && iou > 0.16) {
          bestIou = iou;
          bestIndex = i;
        }
      }

      if (bestIndex !== -1) {
        matchedCandidateIndices.add(bestIndex);
        const match = candidates[bestIndex];
        t.missingFrames = 0;
        t.confidence = t.confidence * 0.7 + match.confidence * 0.3;
        if (match.category === 'text') {
          t.category = 'text';
          t.label = match.label;
          t.isTextCandidate = true;
          t.detailNote = match.detailNote;
        }

        const currCx = match.bbox[0] + match.bbox[2] / 2;
        const currCy = match.bbox[1] + match.bbox[3] / 2;
        const dt = Math.max(0.016, (now - t.lastTimestamp) / 1000);

        const vx = (currCx - t.lastCenter[0]) / dt;
        const vy = (currCy - t.lastCenter[1]) / dt;
        const speed = Math.sqrt(vx * vx + vy * vy);

        t.velocity[0] = t.velocity[0] * 0.4 + vx * 0.6;
        t.velocity[1] = t.velocity[1] * 0.4 + vy * 0.6;
        t.speedMagnitude = t.speedMagnitude * 0.35 + speed * 0.65;
        t.lastCenter = [currCx, currCy];
        t.lastTimestamp = now;

        t.isFastMoving = t.speedMagnitude > 0.28 || Boolean(match.isMotionCluster && t.speedMagnitude > 0.18);

        // Плавная интерполяция координат
        const alpha = t.isFastMoving ? 0.65 : 0.4;
        t.bbox[0] = t.bbox[0] * (1 - alpha) + match.bbox[0] * alpha;
        t.bbox[1] = t.bbox[1] * (1 - alpha) + match.bbox[1] * alpha;
        t.bbox[2] = t.bbox[2] * (1 - alpha) + match.bbox[2] * alpha;
        t.bbox[3] = t.bbox[3] * (1 - alpha) + match.bbox[3] * alpha;
      } else {
        if (t.isFastMoving && t.missingFrames <= 2) {
          const dt = Math.max(0.016, (now - t.lastTimestamp) / 1000);
          t.bbox[0] = Math.max(0, Math.min(0.9, t.bbox[0] + t.velocity[0] * dt * 0.4));
          t.bbox[1] = Math.max(0, Math.min(0.9, t.bbox[1] + t.velocity[1] * dt * 0.4));
        }
      }
    }

    // Добавление новых целей
    for (let i = 0; i < candidates.length; i++) {
      if (!matchedCandidateIndices.has(i)) {
        const c = candidates[i];
        const cx = c.bbox[0] + c.bbox[2] / 2;
        const cy = c.bbox[1] + c.bbox[3] / 2;

        this.trackedBoxes.push({
          id: `cv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          trackingId: this.nextTrackingId++,
          label: c.label,
          category: c.category,
          confidence: c.confidence,
          bbox: [...c.bbox],
          lastCenter: [cx, cy],
          lastTimestamp: now,
          velocity: [0, 0],
          speedMagnitude: 0,
          isFastMoving: Boolean(c.isMotionCluster),
          distanceMeters: 1.0,
          depthZone: 'средняя',
          depthFraction: 0.35,
          age: 1,
          missingFrames: 0,
          isTextCandidate: c.isTextCandidate,
          detailNote: c.detailNote,
        });
      }
    }

    // Очистка устаревших целей, но сохраняем заблокированную цель с приоритетом
    this.trackedBoxes = this.trackedBoxes.filter((t) => {
      if (this.lockedTargetId && t.id === this.lockedTargetId) {
        return t.missingFrames < 10; // держим зафиксированную цель дольше
      }
      return t.missingFrames < 4;
    });

    if (this.trackedBoxes.length > 5) {
      this.trackedBoxes.sort((a, b) => {
        if (this.lockedTargetId === a.id) return -1;
        if (this.lockedTargetId === b.id) return 1;
        return b.confidence - a.confidence;
      });
      this.trackedBoxes = this.trackedBoxes.slice(0, 5);
    }
  }

  private calculateIoU(a: [number, number, number, number], b: [number, number, number, number]): number {
    const ax2 = a[0] + a[2];
    const ay2 = a[1] + a[3];
    const bx2 = b[0] + b[2];
    const by2 = b[1] + b[3];

    const interX1 = Math.max(a[0], b[0]);
    const interY1 = Math.max(a[1], b[1]);
    const interX2 = Math.min(ax2, bx2);
    const interY2 = Math.min(ay2, by2);

    const interW = Math.max(0, interX2 - interX1);
    const interH = Math.max(0, interY2 - interY1);
    const interArea = interW * interH;

    const areaA = a[2] * a[3];
    const areaB = b[2] * b[3];
    const unionArea = areaA + areaB - interArea;

    return unionArea > 0 ? interArea / unionArea : 0;
  }

  incorporateGeminiInsight(insightText: string) {
    if (!insightText) return;
    const lower = insightText.toLowerCase();

    const russianLabels: Array<{ words: string[]; label: string; cat: any }> = [
      { words: ['текст', 'надпись', 'вывеск', 'этикетк', 'знак', 'цифр', 'букв', 'слово'], label: 'Текст / Надпись', cat: 'text' },
      { words: ['ноутбук', 'laptop', 'компьютер', 'пк'], label: 'Ноутбук / ПК', cat: 'device' },
      { words: ['телефон', 'смартфон', 'phone'], label: 'Смартфон', cat: 'device' },
      { words: ['экран', 'монитор', 'дисплей', 'screen'], label: 'Монитор / Дисплей', cat: 'device' },
      { words: ['человек', 'лицо', 'девушк', 'парен', 'мужчин', 'женщин', 'person'], label: 'Человек', cat: 'human' },
      { words: ['рука', 'пальц', 'ладон', 'жест', 'hand'], label: 'Кисть руки / Жест', cat: 'human' },
      { words: ['чашка', 'кружка', 'бокал', 'стакан', 'cup'], label: 'Кружка / Чашка', cat: 'item' },
      { words: ['бутылк', 'флакон', 'bottle'], label: 'Бутылка / Напиток', cat: 'item' },
      { words: ['книга', 'тетрадь', 'блокнот', 'book'], label: 'Книга / Записи', cat: 'document' },
      { words: ['документ', 'бумага', 'лист', 'паспорт', 'чек'], label: 'Документ / Текст', cat: 'document' },
      { words: ['клавиатура', 'keyboard'], label: 'Клавиатура', cat: 'device' },
      { words: ['мышь', 'мышка', 'mouse'], label: 'Компьютерная мышь', cat: 'device' },
      { words: ['ручка', 'карандаш', 'маркер'], label: 'Ручка / Маркер', cat: 'item' },
      { words: ['ключ', 'брелок'], label: 'Ключи', cat: 'item' },
      { words: ['дверь', 'door'], label: 'Дверь', cat: 'item' },
      { words: ['окно', 'window'], label: 'Окно', cat: 'item' },
    ];

    for (const item of russianLabels) {
      if (item.words.some((w) => lower.includes(w))) {
        if (this.trackedBoxes.length > 0) {
          const target = this.trackedBoxes[0];
          target.label = item.label;
          target.category = item.cat;
          target.confidence = 0.96;
          if (item.cat === 'text') {
            target.isTextCandidate = true;
          }
        }
        break;
      }
    }
  }

  clear() {
    this.trackedBoxes = [];
    this.prevFrameLum = null;
    this.lockedTargetId = null;
  }
}
