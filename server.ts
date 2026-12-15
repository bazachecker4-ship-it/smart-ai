import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json({ limit: '20mb' }));

// Health and Diagnostics API
app.get('/api/health', (req, res) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  res.json({
    status: 'ok',
    hasApiKey: hasKey,
    timestamp: new Date().toISOString(),
    supportedModels: [
      { id: 'gemini-3.8-live', name: 'Gemini 3.8 Live (Основная)', tier: 'default' },
      { id: 'gemini-3.8-live-extended-thinking', name: 'Gemini 3.8 Live (Глубокое рассуждение)', tier: 'reasoning' },
    ],
    supportedVoices: ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'],
  });
});

// Snapshot analysis endpoint (высокоточный тактический анализ кадра)
app.post('/api/analyze-snapshot', async (req, res) => {
  try {
    const { imageBase64, prompt } = req.body;
    if (!process.env.GEMINI_API_KEY) {
      return res.status(401).json({ error: 'GEMINI_API_KEY не установлен в секретах сервера.' });
    }
    if (!imageBase64) {
      return res.status(400).json({ error: 'Отсутствует imageBase64' });
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64,
            },
          },
          {
            text: prompt || 'Внимательно проанализируй кадр с камеры. Опиши на русском языке ключевые объекты, их удаленность, текст и происходящее в 2-3 емких предложениях.',
          },
        ],
      },
      config: {
        systemInstruction: 'Ты — визуальный модуль LIVE SIGHT. Твой язык — русский. Отвечай кратко, ёмко и структурированно.',
      },
    });

    return res.json({
      text: response.text ?? 'Описание сцены не получено.',
    });
  } catch (error: any) {
    console.error('Snapshot analysis error:', error);
    return res.status(500).json({
      error: error?.message || 'Не удалось выполнить анализ снимка.',
    });
  }
});

const server = http.createServer(app);

// WebSocket server for Gemini Live Multimodal streaming
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname;
  if (pathname === '/api/live-ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', (clientWs: WebSocket) => {
  console.log('[LiveSight WS] Клиент подключился к шлюзу Live');

  let session: any = null;
  let isClosing = false;
  let isSessionReady = false;
  let pingInterval: any = null;
  let activeModel = 'gemini-3.8-live';
  let activeVoice = 'Zephyr';
  let activePersona = 'copilot';

  // Быстрый keep-alive пинг каждые 5 секунд для предотвращения разрыва прокси и Cloud Run
  pingInterval = setInterval(() => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.ping();
      clientWs.send(JSON.stringify({ type: 'heartbeat', timestamp: Date.now() }));
    }
  }, 5000);

  const initGeminiSession = async (model: string, voiceName: string, persona: string) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({
          type: 'error',
          error: 'В секретах сервера не найден GEMINI_API_KEY.',
        }));
      }
      return;
    }

    activeModel = model;
    activeVoice = voiceName;
    activePersona = persona;

    let systemInstruction = 'Ты — LIVE SIGHT, передовая система мультимодального голосового ИИ. Ты непрерывно видишь видеопоток с камеры и слышишь речь пользователя в реальном времени. Всегда отвечай исключительно на чистом русском языке. Отвечай ультракратко и строго по существу (1-2 ёмких предложения, не более 15-25 слов для голосового синтеза). Если в фокусе или перед камерой есть текст, вывеска, этикетка, экран, прибор или документ — прочитай и озвучь его содержимое мгновенно и точно. Никаких шаблонных приветствий и лишней болтовни — только суть увиденного и конкретные ответы на вопросы.';

    if (persona === 'tactical') {
      systemInstruction = 'Ты — тактический наблюдатель LIVE SIGHT. Твой язык — русский. Докладывай телеграфно, чётко и мгновенно: ключевые объекты, точные расстояния, векторы движения, надписи и угрозы. Ответ строго до 15-20 слов.';
    } else if (persona === 'analyst') {
      systemInstruction = 'Ты — технический аналитик LIVE SIGHT. Твой язык — русский. Давай ёмкую, исчерпывающую расшифровку текста, кодов, приборов, деталей и надписей в поле зрения. Формат: 1-2 кратких предложения строго по сути.';
    }

    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1alpha',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const liveConfig: any = {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
      systemInstruction,
      outputAudioTranscription: {},
      inputAudioTranscription: {},
    };

    if (model === 'gemini-3.8-live-extended-thinking') {
      liveConfig.thinkingConfig = { thinkingLevel: 'HIGH' };
    }

    try {
      if (session) {
        try { session.close(); } catch (_) {}
      }

      session = await ai.live.connect({
        model,
        config: liveConfig,
        callbacks: {
          onopen: () => {
            console.log('[LiveSight WS] Gemini Live сессия активна для:', model);
            isSessionReady = true;
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({
                type: 'setupComplete',
                model,
                voice: voiceName,
              }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;

            // Аудиоответ (24 кГц PCM base64)
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({
                  type: 'audio',
                  audio: part.inlineData.data,
                }));
              }
              if (part.text) {
                clientWs.send(JSON.stringify({
                  type: 'textChunk',
                  text: part.text,
                }));
              }
            }

            // Прерывание (пользователь начал говорить во время ответа модели)
            if (message.serverContent?.interrupted) {
              clientWs.send(JSON.stringify({
                type: 'interrupted',
              }));
            }

            // Транскрипция речи пользователя
            if (message.serverContent?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({
                type: 'inputTranscript',
                text: message.serverContent.inputTranscription.text,
              }));
            }

            // Транскрипция ответа модели
            if (message.serverContent?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({
                type: 'outputTranscript',
                text: message.serverContent.outputTranscription.text,
              }));
            }

            // Завершение хода
            if (message.serverContent?.turnComplete) {
              clientWs.send(JSON.stringify({
                type: 'turnComplete',
              }));
            }
          },
          onerror: (err: any) => {
            console.error('[LiveSight WS] Ошибка Gemini Live:', err);
            // Если ошибка соединения, инициируем фоновое восстановление
            isSessionReady = false;
            setTimeout(() => {
              if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
                initGeminiSession(activeModel, activeVoice, activePersona).catch(() => {});
              }
            }, 1000);
          },
          onclose: () => {
            console.log('[LiveSight WS] Сессия закрылась, авто-восстановление соединения...');
            isSessionReady = false;
            if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'sessionReconnecting' }));
              setTimeout(() => {
                if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
                  initGeminiSession(activeModel, activeVoice, activePersona).catch(() => {});
                }
              }, 1000);
            }
          },
        },
      });

      isSessionReady = true;
    } catch (connErr: any) {
      console.error('[LiveSight WS] Ошибка подключения к Gemini Live:', connErr);
      isSessionReady = false;
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({
          type: 'sessionReconnecting',
          error: connErr?.message,
        }));
        // Повторяем попытку через 2 секунды
        setTimeout(() => {
          if (!isClosing && clientWs.readyState === WebSocket.OPEN) {
            initGeminiSession(activeModel, activeVoice, activePersona).catch(() => {});
          }
        }, 2000);
      }
    }
  };

  clientWs.on('message', async (rawMsg: Buffer | string) => {
    try {
      const data = JSON.parse(rawMsg.toString());

      // Heartbeat ping от клиента
      if (data.type === 'ping') {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        }
        return;
      }

      // 1. Session Setup
      if (data.type === 'setup') {
        await initGeminiSession(
          data.model || 'gemini-3.8-live',
          data.voice || 'Zephyr',
          data.persona || 'copilot'
        );
      }

      // 2. Аудиопоток пользователя (16 кГц PCM)
      else if (data.type === 'audioChunk') {
        if (data.audio && session && isSessionReady) {
          try {
            session.sendRealtimeInput({
              audio: {
                data: data.audio,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } catch (sendErr) {
            console.warn('[LiveSight WS] Предупреждение при отправке аудио:', sendErr);
          }
        }
      }

      // 3. Видеокадр с камеры (JPEG)
      else if (data.type === 'videoFrame') {
        if (data.video && session && isSessionReady) {
          try {
            session.sendRealtimeInput({
              video: {
                data: data.video,
                mimeType: 'image/jpeg',
              },
            });
          } catch (sendErr) {
            console.warn('[LiveSight WS] Предупреждение при отправке видео:', sendErr);
          }
        }
      }

      // 4. Текстовое сообщение
      else if (data.type === 'textPrompt') {
        if (data.text && session && isSessionReady) {
          session.sendRealtimeInput({
            text: data.text,
          });
        }
      }

      // 5. Завершение сессии
      else if (data.type === 'teardown') {
        isClosing = true;
        isSessionReady = false;
        if (session) {
          try {
            session.close();
          } catch (_) {}
          session = null;
        }
      }
    } catch (parseErr) {
      console.error('[LiveSight WS] Ошибка парсинга сообщения:', parseErr);
    }
  });

  clientWs.on('close', () => {
    console.log('[LiveSight WS] Клиент отключился');
    if (pingInterval) clearInterval(pingInterval);
    if (session && !isClosing) {
      isClosing = true;
      isSessionReady = false;
      try {
        session.close();
      } catch (_) {}
      session = null;
    }
  });

  clientWs.on('error', (err) => {
    console.error('[LiveSight WS] Ошибка сокета клиента:', err);
    if (pingInterval) clearInterval(pingInterval);
  });
});

// Vite middleware in dev or static serving in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  server.listen(port, () => {
    console.log(`[LIVE SIGHT] Сервер слушает http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[LIVE SIGHT] Не удалось запустить сервер:', err);
});
