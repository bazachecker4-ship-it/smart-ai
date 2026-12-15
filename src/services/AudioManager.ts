import { float32ToInt16PCM, uint8ArrayToBase64, downsampleBuffer, calculateRMS } from './audioUtils';

export class AudioManager {
  private audioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private isMuted: boolean = false;
  private onChunkCallback: ((base64: string) => void) | null = null;
  private onLevelCallback: ((level: number) => void) | null = null;

  // Адаптивный VAD (Voice Activity Detection)
  private isHandsFree: boolean = true;
  private noiseFloor: number = 0.02;
  private isSpeakingState: boolean = false;
  private lastSpeechTime: number = 0;
  private hangoverMs: number = 650; // время удержания активности речи при микропаузах
  private isModelPlaybackActive: boolean = false;
  private onSpeechActivityCallback: ((isSpeaking: boolean, level: number, noiseFloor: number) => void) | null = null;
  private onBargeInCallback: (() => void) | null = null;

  setOnSpeechActivity(callback: (isSpeaking: boolean, level: number, noiseFloor: number) => void) {
    this.onSpeechActivityCallback = callback;
  }

  setOnBargeIn(callback: () => void) {
    this.onBargeInCallback = callback;
  }

  setHandsFree(enabled: boolean) {
    this.isHandsFree = enabled;
  }

  getHandsFree(): boolean {
    return this.isHandsFree;
  }

  getNoiseFloor(): number {
    return this.noiseFloor;
  }

  isSpeaking(): boolean {
    return this.isSpeakingState;
  }

  notifyPlaybackActive(active: boolean) {
    this.isModelPlaybackActive = active;
  }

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
          if (this.isSpeakingState) {
            this.isSpeakingState = false;
            if (this.onSpeechActivityCallback) this.onSpeechActivityCallback(false, 0, this.noiseFloor);
          }
          return;
        }

        const inputData = e.inputBuffer.getChannelData(0);
        const level = calculateRMS(inputData);

        // 1. Адаптивная калибровка уровня фонового шума помещения
        if (level < 0.05) {
          this.noiseFloor = this.noiseFloor * 0.94 + level * 0.06;
        }

        // Динамический адаптивный порог активации голоса: выше шума помещения
        const dynamicThreshold = Math.max(0.035, this.noiseFloor * 2.2 + 0.016);
        const now = Date.now();

        if (level >= dynamicThreshold) {
          this.lastSpeechTime = now;
          if (!this.isSpeakingState) {
            this.isSpeakingState = true;
            if (this.onSpeechActivityCallback) {
              this.onSpeechActivityCallback(true, level, this.noiseFloor);
            }
          }

          // Мгновенный Barge-in: если ассистент говорит, а человек начинает говорить
          if (this.isModelPlaybackActive && level > dynamicThreshold * 1.25) {
            if (this.onBargeInCallback) {
              this.onBargeInCallback();
            }
          }
        } else {
          // Удержание активности речи (hangover), чтобы не рвать окончания фраз
          if (this.isSpeakingState && now - this.lastSpeechTime > this.hangoverMs) {
            this.isSpeakingState = false;
            if (this.onSpeechActivityCallback) {
              this.onSpeechActivityCallback(false, level, this.noiseFloor);
            }
          }
        }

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
    this.isSpeakingState = false;
    if (this.onLevelCallback) {
      this.onLevelCallback(0);
    }
  }
}
