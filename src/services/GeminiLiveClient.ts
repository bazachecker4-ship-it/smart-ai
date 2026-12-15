import { ConnectionStatus, VoiceName, AssistantPersona } from '../types';

export interface LiveClientCallbacks {
  onStatusChange: (status: ConnectionStatus) => void;
  onSetupComplete: (model: string, voice: string) => void;
  onAudioChunk: (base64Audio: string) => void;
  onInterrupted: () => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onTextChunk: (text: string) => void;
  onTurnComplete: () => void;
  onError: (error: string) => void;
  onLatencyUpdate: (ms: number) => void;
}

export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private callbacks: LiveClientCallbacks;
  private reconnectAttempts: number = 0;
  private reconnectTimer: any = null;
  private pingInterval: any = null;
  private lastPingTime: number = 0;
  private activeModel: string = 'gemini-3.8-live';
  private activeVoice: VoiceName = 'Zephyr';
  private activePersona: AssistantPersona = 'copilot';
  private isExplicitDisconnect: boolean = false;
  private isSetupDone: boolean = false;

  constructor(callbacks: LiveClientCallbacks) {
    this.callbacks = callbacks;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  private setStatus(newStatus: ConnectionStatus) {
    this.status = newStatus;
    this.callbacks.onStatusChange(newStatus);
  }

  connect(model: string = 'gemini-3.8-live', voice: VoiceName = 'Zephyr', persona: AssistantPersona = 'copilot') {
    this.isExplicitDisconnect = false;
    this.isSetupDone = false;
    this.activeModel = model;
    this.activeVoice = voice;
    this.activePersona = persona;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }

    this.setStatus('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live-ws`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('[GeminiLiveClient] WebSocket открыт, отправка setup для:', this.activeModel);
        this.reconnectAttempts = 0;
        this.lastPingTime = performance.now();

        this.send({
          type: 'setup',
          model: this.activeModel,
          voice: this.activeVoice,
          persona: this.activePersona,
        });

        // Регулярный heartbeat-пинг каждые 4 секунды от клиента для удержания соединения
        this.pingInterval = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.lastPingTime = performance.now();
            this.send({ type: 'ping', timestamp: Date.now() });
          }
        }, 4000);
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'setupComplete') {
            this.isSetupDone = true;
            const latency = Math.round(performance.now() - this.lastPingTime);
            this.callbacks.onLatencyUpdate(Math.max(10, Math.min(250, latency)));
            this.setStatus('connected');
            this.callbacks.onSetupComplete(msg.model || this.activeModel, msg.voice || this.activeVoice);
          } else if (msg.type === 'heartbeat' || msg.type === 'pong') {
            if (this.lastPingTime > 0) {
              const rtt = Math.round(performance.now() - this.lastPingTime);
              this.callbacks.onLatencyUpdate(Math.max(10, Math.min(250, rtt)));
            }
          } else if (msg.type === 'sessionReconnecting') {
            this.setStatus('reconnecting');
          } else if (msg.type === 'audio') {
            this.callbacks.onAudioChunk(msg.audio);
          } else if (msg.type === 'interrupted') {
            this.callbacks.onInterrupted();
          } else if (msg.type === 'inputTranscript') {
            this.callbacks.onInputTranscript(msg.text);
          } else if (msg.type === 'outputTranscript') {
            this.callbacks.onOutputTranscript(msg.text);
          } else if (msg.type === 'textChunk') {
            this.callbacks.onTextChunk(msg.text);
          } else if (msg.type === 'turnComplete') {
            this.callbacks.onTurnComplete();
          } else if (msg.type === 'error') {
            console.warn('[GeminiLiveClient] Оповещение от сервера:', msg.error);
          } else if (msg.type === 'sessionClosed') {
            this.isSetupDone = false;
            if (!this.isExplicitDisconnect) {
              this.handleDisconnect();
            }
          }
        } catch (err) {
          console.error('[GeminiLiveClient] Ошибка разбора сообщения:', err);
        }
      };

      this.ws.onerror = (e) => {
        console.warn('[GeminiLiveClient] Предупреждение сокета (авто-восстановление):', e);
      };

      this.ws.onclose = () => {
        console.log('[GeminiLiveClient] WebSocket закрыт, проверка авто-переподключения...');
        this.isSetupDone = false;
        if (this.pingInterval) {
          clearInterval(this.pingInterval);
          this.pingInterval = null;
        }
        if (!this.isExplicitDisconnect) {
          this.handleDisconnect();
        } else {
          this.setStatus('disconnected');
        }
      };
    } catch (err: any) {
      console.warn('[GeminiLiveClient] Ошибка создания сокета, повтор...', err);
      this.handleDisconnect();
    }
  }

  /**
   * Непрерывное и надёжное авто-переподключение без прекращения попыток
   */
  private handleDisconnect() {
    this.isSetupDone = false;
    if (this.isExplicitDisconnect) return;

    this.setStatus('reconnecting');
    this.reconnectAttempts++;

    // Быстрый и плавный интервал переподключения: 1с..2.5с
    const delay = Math.min(1000 + this.reconnectAttempts * 250, 2500);
    console.log(`[GeminiLiveClient] Восстановление связи через ${delay}мс (попытка ${this.reconnectAttempts})...`);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (!this.isExplicitDisconnect) {
        this.connect(this.activeModel, this.activeVoice, this.activePersona);
      }
    }, delay);
  }

  sendAudio(base64Pcm: string) {
    if (this.status !== 'connected' || !this.isSetupDone || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.send({
      type: 'audioChunk',
      audio: base64Pcm,
    });
  }

  sendVideo(base64Jpeg: string) {
    if (this.status !== 'connected' || !this.isSetupDone || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.send({
      type: 'videoFrame',
      video: base64Jpeg,
    });
  }

  sendText(text: string) {
    if (this.status !== 'connected' || !this.isSetupDone || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.send({
      type: 'textPrompt',
      text,
    });
  }

  private send(payload: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  disconnect() {
    this.isExplicitDisconnect = true;
    this.isSetupDone = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.ws) {
      this.send({ type: 'teardown' });
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    this.setStatus('disconnected');
  }
}
