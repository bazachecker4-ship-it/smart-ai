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

    const constraints: MediaStreamConstraints = {
      video: {
        facingMode: { ideal: this.currentFacingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false, // Audio is managed separately by AudioManager
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.currentStream = stream;

      if (this.videoElement) {
        this.videoElement.srcObject = stream;
        this.videoElement.setAttribute('playsinline', 'true');
        this.videoElement.muted = true;
        await this.videoElement.play().catch((err) => {
          console.warn('[CameraManager] Auto-play was interrupted:', err);
        });
      }

      await this.enumerateCameras();
      return stream;
    } catch (err: any) {
      console.error('[CameraManager] Failed to start camera with facingMode:', this.currentFacingMode, err);
      // Fallback to basic video constraint if ideal facingMode failed
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        this.currentStream = fallbackStream;
        if (this.videoElement) {
          this.videoElement.srcObject = fallbackStream;
          this.videoElement.setAttribute('playsinline', 'true');
          this.videoElement.muted = true;
          await this.videoElement.play();
        }
        return fallbackStream;
      } catch (fallbackErr) {
        console.error('[CameraManager] Total camera failure:', fallbackErr);
        throw fallbackErr;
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
