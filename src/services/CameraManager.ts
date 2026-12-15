export class CameraManager {
  private currentStream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private currentFacingMode: 'environment' | 'user' = 'environment';
  private videoDevices: MediaDeviceInfo[] = [];

  constructor(facingMode: 'environment' | 'user' = 'environment') {
    this.currentFacingMode = facingMode;
  }

  setVideoElement(video: HTMLVideoElement) {
    this.videoElement = video;
  }

  async enumerateCameras(): Promise<MediaDeviceInfo[]> {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        return [];
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.videoDevices = devices.filter((d) => d.kind === 'videoinput');
      return this.videoDevices;
    } catch (e) {
      console.warn('[CameraManager] Could not enumerate devices:', e);
      return [];
    }
  }

  async startCamera(facingMode?: 'environment' | 'user'): Promise<MediaStream> {
    if (facingMode) {
      this.currentFacingMode = facingMode;
    }

    this.stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('API камеры недоступно в текущем браузере (требуется HTTPS).');
    }

    const constraints: MediaStreamConstraints = {
      video: {
        facingMode: { ideal: this.currentFacingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.currentStream = stream;

      if (this.videoElement) {
        this.videoElement.srcObject = stream;
        this.videoElement.setAttribute('playsinline', 'true');
        this.videoElement.muted = true;
        await this.videoElement.play().catch((err) => {
          console.warn('[CameraManager] Video play was interrupted:', err);
        });
      }

      await this.enumerateCameras();
      return stream;
    } catch (err: any) {
      console.warn('[CameraManager] Primary camera constraint failed, attempting fallback...', err);

      // Пробуем базовый fallback { video: true }
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        this.currentStream = fallbackStream;
        if (this.videoElement) {
          this.videoElement.srcObject = fallbackStream;
          this.videoElement.setAttribute('playsinline', 'true');
          this.videoElement.muted = true;
          await this.videoElement.play().catch(() => {});
        }
        return fallbackStream;
      } catch (fallbackErr: any) {
        console.warn('[CameraManager] Camera fallback failed:', fallbackErr);
        if (fallbackErr?.name === 'NotAllowedError' || err?.name === 'NotAllowedError') {
          throw new Error('Доступ к камере заблокирован браузером. Нажмите кнопку на экране для предоставления доступа.');
        }
        if (fallbackErr?.name === 'NotFoundError') {
          throw new Error('Камера не обнаружена на данном устройстве.');
        }
        throw new Error(fallbackErr?.message || 'Не удалось активировать камеру.');
      }
    }
  }

  async switchFacingMode(): Promise<'environment' | 'user'> {
    this.currentFacingMode = this.currentFacingMode === 'environment' ? 'user' : 'environment';
    await this.startCamera(this.currentFacingMode);
    return this.currentFacingMode;
  }

  getFacingMode(): 'environment' | 'user' {
    return this.currentFacingMode;
  }

  getResolution(): { width: number; height: number } {
    if (this.videoElement && this.videoElement.videoWidth) {
      return {
        width: this.videoElement.videoWidth,
        height: this.videoElement.videoHeight,
      };
    }
    const track = this.currentStream?.getVideoTracks()[0];
    const settings = track?.getSettings();
    return {
      width: settings?.width || 0,
      height: settings?.height || 0,
    };
  }

  isReady(): boolean {
    return Boolean(
      this.currentStream &&
      this.currentStream.active &&
      this.videoElement &&
      this.videoElement.readyState >= 2
    );
  }

  stopCamera() {
    if (this.currentStream) {
      this.currentStream.getTracks().forEach((track) => track.stop());
      this.currentStream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }
}
