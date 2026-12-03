import { base64ToFloat32Array, calculateRMS } from './audioUtils';

export class AudioPlaybackManager {
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private nextStartTime: number = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private onLevelCallback: ((level: number) => void) | null = null;
  private meterInterval: any = null;

  init() {
    if (this.audioCtx && this.audioCtx.state !== 'closed') return;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      // 24,000 Hz is the standard output sample rate from Gemini Live
      this.audioCtx = new AudioContextClass({ sampleRate: 24000 });
      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = 1.0;

      this.analyserNode = this.audioCtx.createAnalyser();
      this.analyserNode.fftSize = 256;

      this.gainNode.connect(this.analyserNode);
      this.analyserNode.connect(this.audioCtx.destination);

      this.startMeter();
    } catch (e) {
      console.error('[AudioPlaybackManager] Failed to init 24kHz AudioContext, falling back to default:', e);
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioContextClass();
      this.gainNode = this.audioCtx.createGain();
      this.analyserNode = this.audioCtx.createAnalyser();
      this.analyserNode.fftSize = 256;
      this.gainNode.connect(this.analyserNode);
      this.analyserNode.connect(this.audioCtx.destination);
      this.startMeter();
    }
  }

  async resumeIfNeeded() {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
  }

  setOnLevel(callback: (level: number) => void) {
    this.onLevelCallback = callback;
  }

  private startMeter() {
    if (this.meterInterval) clearInterval(this.meterInterval);
    const dataArray = new Uint8Array(128);

    this.meterInterval = setInterval(() => {
      if (!this.analyserNode || !this.onLevelCallback) return;
      this.analyserNode.getByteFrequencyData(dataArray);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const avg = sum / dataArray.length;
      const level = Math.min(1, avg / 128);
      this.onLevelCallback(level);
    }, 50);
  }

  queueAudioChunk(base64Data: string) {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.init();
    }
    if (!this.audioCtx || !this.gainNode) return;

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    try {
      const float32 = base64ToFloat32Array(base64Data);
      if (float32.length === 0) return;

      const audioBuffer = this.audioCtx.createBuffer(1, float32.length, 24000);
      audioBuffer.getChannelData(0).set(float32);

      const source = this.audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.gainNode);

      const now = this.audioCtx.currentTime;
      // Schedule gapless audio playback
      const startTime = Math.max(now, this.nextStartTime);
      source.start(startTime);
      this.nextStartTime = startTime + audioBuffer.duration;

      this.activeSources.push(source);
      source.onended = () => {
        const idx = this.activeSources.indexOf(source);
        if (idx !== -1) {
          this.activeSources.splice(idx, 1);
        }
      };
    } catch (err) {
      console.error('[AudioPlaybackManager] Error queuing chunk:', err);
    }
  }

  handleInterruption() {
    // Interrupted: immediately stop all buffered chunks and reset schedule
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch (_) {}
    }
    this.activeSources = [];
    if (this.audioCtx) {
      this.nextStartTime = this.audioCtx.currentTime;
    }
  }

  isPlaying(): boolean {
    return this.activeSources.length > 0;
  }

  stop() {
    this.handleInterruption();
    if (this.meterInterval) {
      clearInterval(this.meterInterval);
      this.meterInterval = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      try {
        this.audioCtx.close();
      } catch (_) {}
      this.audioCtx = null;
    }
    if (this.onLevelCallback) {
      this.onLevelCallback(0);
    }
  }
}
