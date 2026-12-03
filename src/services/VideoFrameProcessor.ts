export interface FrameStats {
  fps: number;
  byteSize: number;
  width: number;
  height: number;
  totalFrames: number;
}

export class VideoFrameProcessor {
  private offscreenCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private timer: any = null;
  private targetFps: number = 1.0;
  private quality: number = 0.7;
  private isProcessing: boolean = false;
  private totalFrames: number = 0;
  private lastFrameTime: number = 0;
  private measuredFps: number = 0;
  private lastFrameByteSize: number = 0;

  constructor(targetFps: number = 1.0, quality: number = 0.7) {
    this.targetFps = targetFps;
    this.quality = quality;
    this.offscreenCanvas = document.createElement('canvas');
    this.ctx = this.offscreenCanvas.getContext('2d', { willReadFrequently: true });
  }

  setFps(fps: number) {
    this.targetFps = Math.max(0.2, Math.min(3.0, fps));
    if (this.isProcessing) {
      this.restartTimer();
    }
  }

  setQuality(quality: number) {
    this.quality = Math.max(0.3, Math.min(0.95, quality));
  }

  private restartTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  start(
    videoElement: HTMLVideoElement,
    onFrame: (base64Jpeg: string, width: number, height: number) => void
  ) {
    this.stop();
    this.isProcessing = true;
    this.lastFrameTime = performance.now();

    const intervalMs = Math.round(1000 / this.targetFps);

    this.timer = setInterval(() => {
      if (!this.isProcessing) return;
      if (!videoElement || videoElement.readyState < 2) return;

      const vWidth = videoElement.videoWidth;
      const vHeight = videoElement.videoHeight;
      if (vWidth === 0 || vHeight === 0) return;

      // Scale to optimal dimensions for Gemini Live (max 960px width/height preserves rich detail while staying lightweight)
      const maxDim = 960;
      let targetW = vWidth;
      let targetH = vHeight;

      if (vWidth > maxDim || vHeight > maxDim) {
        if (vWidth >= vHeight) {
          targetW = maxDim;
          targetH = Math.round((vHeight / vWidth) * maxDim);
        } else {
          targetH = maxDim;
          targetW = Math.round((vWidth / vHeight) * maxDim);
        }
      }

      this.offscreenCanvas.width = targetW;
      this.offscreenCanvas.height = targetH;

      if (!this.ctx) return;
      this.ctx.drawImage(videoElement, 0, 0, targetW, targetH);

      const dataUrl = this.offscreenCanvas.toDataURL('image/jpeg', this.quality);
      // Strip 'data:image/jpeg;base64,' for Gemini Live API
      const base64 = dataUrl.split(',')[1];

      if (base64) {
        this.totalFrames++;
        const now = performance.now();
        const delta = now - this.lastFrameTime;
        if (delta > 0) {
          this.measuredFps = Math.round((1000 / delta) * 10) / 10;
        }
        this.lastFrameTime = now;
        this.lastFrameByteSize = Math.round((base64.length * 3) / 4);

        onFrame(base64, targetW, targetH);
      }
    }, intervalMs);
  }

  /**
   * Captures a single crisp snapshot frame as data URL or base64
   */
  captureSnapshot(videoElement: HTMLVideoElement, quality: number = 0.85): string | null {
    if (!videoElement || videoElement.readyState < 2) return null;
    const vWidth = videoElement.videoWidth;
    const vHeight = videoElement.videoHeight;
    if (vWidth === 0 || vHeight === 0) return null;

    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = vWidth;
    snapCanvas.height = vHeight;
    const snapCtx = snapCanvas.getContext('2d');
    if (!snapCtx) return null;

    snapCtx.drawImage(videoElement, 0, 0, vWidth, vHeight);
    return snapCanvas.toDataURL('image/jpeg', quality);
  }

  getStats(): FrameStats {
    return {
      fps: this.measuredFps,
      byteSize: this.lastFrameByteSize,
      width: this.offscreenCanvas.width,
      height: this.offscreenCanvas.height,
      totalFrames: this.totalFrames,
    };
  }

  stop() {
    this.isProcessing = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
