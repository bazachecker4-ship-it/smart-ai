/**
 * LIVE SIGHT — Full Real-Time Multimodal AI Vision & Voice System
 * Powered by Gemini Live API (@google/genai)
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { CameraManager } from './services/CameraManager';
import { AudioManager } from './services/AudioManager';
import { AudioPlaybackManager } from './services/AudioPlaybackManager';
import { VideoFrameProcessor, FrameStats } from './services/VideoFrameProcessor';
import { GeminiLiveClient } from './services/GeminiLiveClient';
import { ObjectDetectionEngine } from './services/ObjectDetectionEngine';
import { playUISound } from './services/audioUtils';
import { HUDRenderer } from './components/HUDRenderer';
import { TopBar } from './components/TopBar';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { BottomControls } from './components/BottomControls';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { SettingsModal } from './components/SettingsModal';
import { TextPromptModal } from './components/TextPromptModal';
import {
  ConnectionStatus,
  AppSettings,
  DetectedObject,
  ChatMessage,
  SystemDiagnostics,
} from './types';
import { ShieldAlert, VideoOff, Play, RefreshCw, Sparkles } from 'lucide-react';

const DEFAULT_SETTINGS: AppSettings = {
  model: 'gemini-3.8-live',
  voice: 'Zephyr',
  persona: 'copilot',
  fps: 1.0,
  jpegQuality: 0.75,
  facingMode: 'environment',
  soundEffects: true,
  theme: 'cyan',
  showHUD: true,
  enableLocalCV: true,
};

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('livesight_settings');
      const parsed = saved ? JSON.parse(saved) : {};
      return { ...DEFAULT_SETTINGS, ...parsed, enableLocalCV: true };
    } catch {
      return { ...DEFAULT_SETTINGS, enableLocalCV: true };
    }
  });

  const [hasStartedSensors, setHasStartedSensors] = useState<boolean>(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(settings.facingMode);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showHUD, setShowHUD] = useState<boolean>(settings.showHUD);
  const [isDeepScanning, setIsDeepScanning] = useState<boolean>(false);

  // Audio Levels for UI Reactive Animations
  const [audioInputLevel, setAudioInputLevel] = useState<number>(0);
  const [audioOutputLevel, setAudioOutputLevel] = useState<number>(0);
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState<boolean>(false);

  // Video & Stream Telemetry
  const [videoFps, setVideoFps] = useState<number>(0);
  const [uiFps, setUiFps] = useState<number>(60);
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [detectedObjects, setDetectedObjects] = useState<DetectedObject[]>([]);
  const [sceneObservation, setSceneObservation] = useState<string | null>(null);

  // Dialogue & Transcriptions
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentInputTranscript, setCurrentInputTranscript] = useState<string>('');
  const [currentOutputTranscript, setCurrentOutputTranscript] = useState<string>('');

  // Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState<boolean>(false);
  const [isTextPromptOpen, setIsTextPromptOpen] = useState<boolean>(false);

  // Diagnostics counters
  const [audioChunksSent, setAudioChunksSent] = useState<number>(0);
  const [videoFramesSent, setVideoFramesSent] = useState<number>(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [serverHasApiKey, setServerHasApiKey] = useState<boolean>(true);

  // Refs for persistent managers and video elements
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraManagerRef = useRef<CameraManager>(new CameraManager(settings.facingMode));
  const audioManagerRef = useRef<AudioManager>(new AudioManager());
  const playbackManagerRef = useRef<AudioPlaybackManager>(new AudioPlaybackManager());
  const frameProcessorRef = useRef<VideoFrameProcessor>(new VideoFrameProcessor(settings.fps, settings.jpegQuality));
  const cvEngineRef = useRef<ObjectDetectionEngine>(new ObjectDetectionEngine());
  const liveClientRef = useRef<GeminiLiveClient | null>(null);

  // Save settings helper
  const handleUpdateSettings = (updates: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...updates };
      try {
        localStorage.setItem('livesight_settings', JSON.stringify(next));
      } catch (_) {}
      return next;
    });

    if (updates.fps !== undefined) {
      frameProcessorRef.current.setFps(updates.fps);
    }
    if (updates.jpegQuality !== undefined) {
      frameProcessorRef.current.setQuality(updates.jpegQuality);
    }
  };

  // Check backend health & API key status
  const checkBackendHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = await res.json();
        setServerHasApiKey(data.hasApiKey);
      }
    } catch (e) {
      console.warn('[LiveSight] Failed to fetch server health:', e);
    }
  }, []);

  useEffect(() => {
    checkBackendHealth();
  }, [checkBackendHealth]);

  // Асинхронный фоновый цикл компьютерного зрения (не блокирует 60 FPS интерфейса)
  useEffect(() => {
    if (!settings.enableLocalCV) {
      setDetectedObjects([]);
      return;
    }

    cvEngineRef.current.setOnDetections((objects) => {
      setDetectedObjects(objects);
    });

    const intervalId = setInterval(() => {
      if (videoRef.current && cameraManagerRef.current.isReady()) {
        cvEngineRef.current.processFrameAsync(videoRef.current);
      }
    }, 110); // ~9 раз в секунду в фоне, освобождая основной поток для честных 60 FPS

    return () => clearInterval(intervalId);
  }, [settings.enableLocalCV, hasStartedSensors]);

  // Audio Playback level listener for voice indicator
  useEffect(() => {
    playbackManagerRef.current.setOnLevel((lvl) => {
      setAudioOutputLevel(lvl);
      setIsAiSpeaking(lvl > 0.08);
    });
  }, []);

  // Initialize Sensors (Camera + Mic) on user click
  const startSensors = async () => {
    setPermissionError(null);
    try {
      playUISound('connect', settings.soundEffects);
      playbackManagerRef.current.init();
      await playbackManagerRef.current.resumeIfNeeded();

      if (videoRef.current) {
        cameraManagerRef.current.setVideoElement(videoRef.current);
        await cameraManagerRef.current.startCamera(facingMode);
      }

      await audioManagerRef.current.start(
        (base64Pcm) => {
          // Send 16kHz audio chunk to Gemini Live if session is connected
          if (liveClientRef.current && liveClientRef.current.getStatus() === 'connected') {
            liveClientRef.current.sendAudio(base64Pcm);
            setAudioChunksSent((c) => c + 1);
          }
        },
        (lvl) => {
          setAudioInputLevel(lvl);
          setIsUserSpeaking(lvl > 0.12);
        }
      );

      setHasStartedSensors(true);
    } catch (err: any) {
      console.error('[LiveSight] Sensor init error:', err);
      setPermissionError(
        err?.message || 'Доступ к камере или микрофону отклонён. Разрешите доступ в браузере (требуется HTTPS).'
      );
    }
  };

  // Start or Stop Gemini Live Multimodal Session
  const toggleLiveSession = () => {
    if (!hasStartedSensors) {
      startSensors().then(() => {
        initiateLiveConnection();
      });
      return;
    }

    if (status === 'connected' || status === 'connecting') {
      // Disconnect
      playUISound('beep', settings.soundEffects);
      frameProcessorRef.current.stop();
      if (liveClientRef.current) {
        liveClientRef.current.disconnect();
      }
      playbackManagerRef.current.handleInterruption();
      setStatus('disconnected');
    } else {
      // Connect
      initiateLiveConnection();
    }
  };

  const initiateLiveConnection = () => {
    playUISound('click', settings.soundEffects);
    playbackManagerRef.current.resumeIfNeeded();

    if (!liveClientRef.current) {
      liveClientRef.current = new GeminiLiveClient({
        onStatusChange: (newStatus) => {
          setStatus(newStatus);
          if (newStatus === 'connected') {
            playUISound('connect', settings.soundEffects);
          } else if (newStatus === 'error') {
            playUISound('alert', settings.soundEffects);
          }
        },
        onSetupComplete: (modelName, voiceName) => {
          console.log('[LiveSight] Setup complete with model:', modelName, 'voice:', voiceName);
          // Start transmitting video frames in parallel with audio
          if (videoRef.current) {
            frameProcessorRef.current.start(videoRef.current, (base64Jpeg) => {
              if (liveClientRef.current && liveClientRef.current.getStatus() === 'connected') {
                liveClientRef.current.sendVideo(base64Jpeg);
                setVideoFramesSent((c) => c + 1);
                const stats: FrameStats = frameProcessorRef.current.getStats();
                setVideoFps(stats.fps);
              }
            });
          }
        },
        onAudioChunk: (base64Pcm) => {
          // Play incoming 24kHz audio chunk immediately
          playbackManagerRef.current.queueAudioChunk(base64Pcm);
        },
        onInterrupted: () => {
          console.log('[LiveSight] Interruption detected: cancelling playback');
          playbackManagerRef.current.handleInterruption();
          setIsAiSpeaking(false);
        },
        onInputTranscript: (text) => {
          setCurrentInputTranscript((prev) => (prev ? `${prev} ${text}` : text));
        },
        onOutputTranscript: (text) => {
          setCurrentOutputTranscript((prev) => (prev ? `${prev} ${text}` : text));
          cvEngineRef.current.incorporateGeminiInsight(text);
        },
        onTextChunk: (text) => {
          cvEngineRef.current.incorporateGeminiInsight(text);
        },
        onTurnComplete: () => {
          // Commit current user and model transcript to message history
          setCurrentInputTranscript((userText) => {
            if (userText.trim()) {
              setMessages((prev) => [
                ...prev.slice(-30),
                {
                  id: `user_${Date.now()}`,
                  sender: 'user',
                  text: userText.trim(),
                  timestamp: Date.now(),
                },
              ]);
            }
            return '';
          });

          setCurrentOutputTranscript((modelText) => {
            if (modelText.trim()) {
              setMessages((prev) => [
                ...prev.slice(-30),
                {
                  id: `model_${Date.now()}`,
                  sender: 'model',
                  text: modelText.trim(),
                  timestamp: Date.now(),
                },
              ]);
            }
            return '';
          });
        },
        onError: (errMsg) => {
          setLastError(errMsg);
          playUISound('alert', settings.soundEffects);
        },
        onLatencyUpdate: (ms) => {
          setLatencyMs(ms);
        },
      });
    }

    liveClientRef.current.connect(settings.model, settings.voice, settings.persona);
  };

  // Toggle Microphone Mute
  const handleToggleMute = () => {
    playUISound('click', settings.soundEffects);
    const newMuted = !isMicMuted;
    setIsMicMuted(newMuted);
    audioManagerRef.current.setMuted(newMuted);
  };

  // Switch Camera (Front <-> Rear)
  const handleSwitchCamera = async () => {
    playUISound('click', settings.soundEffects);
    try {
      const newFacing = await cameraManagerRef.current.switchFacingMode();
      setFacingMode(newFacing);
      handleUpdateSettings({ facingMode: newFacing });
    } catch (e) {
      console.error('[LiveSight] Camera switch error:', e);
    }
  };

  // Fullscreen toggle
  const handleToggleFullscreen = () => {
    playUISound('click', settings.soundEffects);
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Send Text Prompt to Gemini Live
  const handleSendTextPrompt = (text: string) => {
    playUISound('click', settings.soundEffects);
    if (liveClientRef.current && status === 'connected') {
      liveClientRef.current.sendText(text);
      setMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `user_${Date.now()}`,
          sender: 'user',
          text,
          timestamp: Date.now(),
        },
      ]);
    } else {
      // If not connected, start session and send
      initiateLiveConnection();
      setTimeout(() => {
        liveClientRef.current?.sendText(text);
      }, 1500);
    }
  };

  // Deep Snapshot Scan (High-Res Multimodal Analysis)
  const handleDeepScan = async () => {
    if (!videoRef.current) return;
    playUISound('beep', settings.soundEffects);
    setIsDeepScanning(true);

    try {
      const snapshot = frameProcessorRef.current.captureSnapshot(videoRef.current, 0.85);
      if (!snapshot) {
        setIsDeepScanning(false);
        return;
      }

      const res = await fetch('/api/analyze-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: snapshot,
          prompt: 'Внимательно проанализируй кадр с камеры. Опиши на русском языке ключевые объекты, их удаленность, текст и происходящее в 2-3 емких предложениях.',
          mode: settings.persona,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Deep scan request failed');
      }

      const data = await res.json();
      setSceneObservation(data.text);
      cvEngineRef.current.incorporateGeminiInsight(data.text);
      playUISound('connect', settings.soundEffects);
    } catch (err: any) {
      console.error('[LiveSight] Deep scan failed:', err);
      setLastError(err?.message || 'Snapshot analysis failed');
      playUISound('alert', settings.soundEffects);
    } finally {
      setIsDeepScanning(false);
    }
  };

  // Aggregate diagnostics
  const currentDiagnostics: SystemDiagnostics = {
    cameraReady: cameraManagerRef.current.isReady(),
    cameraResolution: `${cameraManagerRef.current.getResolution().width}×${cameraManagerRef.current.getResolution().height}`,
    cameraFacing: facingMode,
    micReady: audioManagerRef.current.isRecording(),
    micSampleRate: audioManagerRef.current.getSampleRate(),
    wsStatus: status,
    model: settings.model,
    voice: settings.voice,
    videoFpsActual: videoFps,
    uiFpsActual: uiFps,
    audioChunksSent,
    videoFramesSent,
    lastLatencyMs: latencyMs,
    audioInputLevel,
    audioOutputLevel,
    lastError,
    serverHasApiKey,
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none font-['Space_Grotesk']">
      {/* 1. CAMERA-FIRST: FULLSCREEN 100vw x 100vh VIDEO ELEMENT */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover z-0 transition-transform duration-500 ${
          facingMode === 'user' ? 'scale-x-[-1]' : 'scale-x-100'
        }`}
      />

      {/* Cybernetic Subtle CRT / HUD Scanline Texture */}
      <div className="pointer-events-none absolute inset-0 z-5 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px] opacity-25" />

      {/* 2. HUD CANVAS OVERLAY (60 FPS) */}
      <HUDRenderer
        objects={detectedObjects}
        audioInputLevel={audioInputLevel}
        audioOutputLevel={audioOutputLevel}
        isLiveConnected={status === 'connected'}
        theme={settings.theme}
        showHUD={showHUD}
        onFpsUpdate={setUiFps}
      />

      {/* 3. ЭКРАН ЗАПУСКА СЕНСОРОВ */}
      {!hasStartedSensors && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-black/90 backdrop-blur-md">
          <div className="max-w-md w-full p-6 rounded-2xl border border-cyan-500/40 bg-zinc-950/90 text-center space-y-5 shadow-[0_0_50px_rgba(6,182,212,0.25)] font-['JetBrains_Mono']">
            {/* Голографический логотип */}
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-cyan-400 bg-cyan-950/40 shadow-[0_0_25px_rgba(6,182,212,0.4)]">
              <Sparkles className="h-9 w-9 text-cyan-300 animate-pulse" />
              <div className="absolute -inset-2 rounded-full border border-cyan-500/30 animate-spin" />
            </div>

            <div className="space-y-2">
              <h1 className="font-['Chakra_Petch'] text-2xl font-bold uppercase tracking-wider text-white">
                LIVE SIGHT
              </h1>
              <p className="text-xs text-cyan-300/80 tracking-widest uppercase">
                МУЛЬТИМОДАЛЬНЫЙ AI • ЗРЕНИЕ И ГОЛОС
              </p>
              <p className="text-xs text-zinc-400 font-sans leading-relaxed pt-2">
                Синхронная передача видеокадров и голоса через Gemini Live API с непрерывным отслеживанием объектов, скорости и дистанции.
              </p>
            </div>

            {permissionError && (
              <div className="p-3 rounded-lg border border-rose-500/50 bg-rose-950/40 text-rose-300 text-xs flex items-center gap-2 text-left">
                <ShieldAlert className="h-5 w-5 shrink-0 text-rose-400" />
                <span>{permissionError}</span>
              </div>
            )}

            <button
              onClick={startSensors}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-6 rounded-xl font-['Chakra_Petch'] font-bold text-sm tracking-wider uppercase text-white bg-gradient-to-r from-cyan-600 via-cyan-500 to-emerald-500 hover:from-cyan-500 hover:to-emerald-400 shadow-[0_0_25px_rgba(6,182,212,0.4)] transition-all active:scale-95"
            >
              <Play className="h-4 w-4 fill-white" />
              <span>ВКЛЮЧИТЬ КАМЕРУ И ДАТЧИКИ</span>
            </button>

            <div className="text-[10px] text-zinc-500 uppercase tracking-widest">
              ОПТИЧЕСКИЙ ТРЕКИНГ • ДИСТАНЦИЯ • СКОРОСТЬ
            </div>
          </div>
        </div>
      )}

      {/* 4. TOP HUD BAR */}
      <TopBar
        status={status}
        model={settings.model}
        fps={videoFps}
        uiFps={uiFps}
        latencyMs={latencyMs}
        isMicActive={!isMicMuted && hasStartedSensors}
        theme={settings.theme}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenDiagnostics={() => setIsDiagnosticsOpen(true)}
        onDeepScan={handleDeepScan}
        isScanning={isDeepScanning}
      />

      {/* 5. LEFT HUD PANEL: OPTICAL CV & SCENE SENSORS */}
      {showHUD && (
        <LeftPanel
          objects={detectedObjects}
          sceneDescription={sceneObservation}
          cameraFacing={facingMode}
          fps={videoFps}
        />
      )}

      {/* 6. RIGHT HUD PANEL: VOICE DIALOGUE & TRANSCRIPTS */}
      {showHUD && (
        <RightPanel
          messages={messages}
          currentInputTranscript={currentInputTranscript}
          currentOutputTranscript={currentOutputTranscript}
          isAiSpeaking={isAiSpeaking}
          isUserSpeaking={isUserSpeaking}
          onSendTextPrompt={handleSendTextPrompt}
          voiceName={settings.voice}
        />
      )}

      {/* 7. BOTTOM CONTROLS & ACTION BAR */}
      <BottomControls
        status={status}
        isMuted={isMicMuted}
        onToggleMute={handleToggleMute}
        onSwitchCamera={handleSwitchCamera}
        onToggleSession={toggleLiveSession}
        onOpenTextInput={() => setIsTextPromptOpen(true)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        showHUD={showHUD}
        onToggleHUD={() => setShowHUD(!showHUD)}
        audioInputLevel={audioInputLevel}
        audioOutputLevel={audioOutputLevel}
      />

      {/* 8. MODALS & OVERLAYS */}
      <DiagnosticsModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setIsDiagnosticsOpen(false)}
        diagnostics={currentDiagnostics}
        onRefreshHealth={checkBackendHealth}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        isSessionActive={status === 'connected' || status === 'connecting'}
      />

      <TextPromptModal
        isOpen={isTextPromptOpen}
        onClose={() => setIsTextPromptOpen(false)}
        onSubmit={handleSendTextPrompt}
      />
    </div>
  );
}
