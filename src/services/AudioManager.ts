import { float32ToInt16PCM, uint8ArrayToBase64, downsampleBuffer, calculateRMS } from './audioUtils';

export class AudioManager {
  private audioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private isMuted: boolean = false;
  private onChunkCallback: ((base64: string) => void) | null = null;
  private onLevelCallback: ((level: number) => void) | null = null;

  async start(
    onChunk: (base64: string) => void,
    onLevel?: (level: number) => void
  ): Promise<boolean> {
    this.stop();
    this.onChunkCallback = onChunk;
    this.onLevelCallback = onLevel || null;

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioContextClass();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      const inputSampleRate = this.audioCtx.sampleRate;
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);

      // Buffer size 2048 provides balanced latency (~46ms at 44.1k/48k)
      this.processorNode = this.audioCtx.createScriptProcessor(2048, 1, 1);

      this.processorNode.onaudioprocess = (e: AudioProcessingEvent) => {
        if (this.isMuted) {
          if (this.onLevelCallback) this.onLevelCallback(0);
          return;
        }

        const inputData = e.inputBuffer.getChannelData(0);
        const level = calculateRMS(inputData);
        if (this.onLevelCallback) {
          this.onLevelCallback(level);
        }

        // Downsample to 16000 Hz for Gemini Live API
        const resampled = downsampleBuffer(inputData, inputSampleRate, 16000);
        const pcm16 = float32ToInt16PCM(resampled);
        const base64 = uint8ArrayToBase64(pcm16);

        if (this.onChunkCallback) {
          this.onChunkCallback(base64);
        }
      };

      this.sourceNode.connect(this.processorNode);
      // Connect to destination to keep processor alive, but with a muted gain to avoid mic feedback loop
      const silentGain = this.audioCtx.createGain();
      silentGain.gain.value = 0;
      this.processorNode.connect(silentGain);
      silentGain.connect(this.audioCtx.destination);

      return true;
    } catch (err) {
      console.error('[AudioManager] Failed to start audio input:', err);
      this.stop();
      throw err;
    }
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.mediaStream) {
      this.mediaStream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
    }
  }

  getMuted(): boolean {
    return this.isMuted;
  }

  getSampleRate(): number {
    return this.audioCtx ? this.audioCtx.sampleRate : 16000;
  }

  isRecording(): boolean {
    return Boolean(this.mediaStream && this.mediaStream.active && !this.isMuted);
  }

  stop() {
    if (this.processorNode) {
      this.processorNode.disconnect();
      this.processorNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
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
