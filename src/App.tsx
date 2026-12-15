/**
 * LIVE SIGHT — Full Real-Time Multimodal AI Vision & Voice System
 * Spatial Cybernetic HUD Edition
 * Colors: Tactical Orange, Gray, White, Deep Black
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
import { AlertTriangle, Power } from 'lucide-react';

const DEFAULT_SETTINGS: AppSettings = {
  model: 'gemini-3.8-live',
  voice: 'Zephyr',
  persona: 'copilot',
  fps: 1.0,
  jpegQuality: 0.75,
  facingMode: 'environment',
  soundEffects: true,
  theme: 'orange',
  showHUD: true,
  enableLocalCV: true,
  arFilterMode: 'all',
  handsFreeEnabled: true,
};

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('livesight_settings');
      const parsed = saved ? JSON.parse(saved) : {};
      return { ...DEFAULT_SETTINGS, ...parsed, theme: 'orange', enableLocalCV: true };
    } catch {
      return { ...DEFAULT_SETTINGS, theme: 'orange', enableLocalCV: true };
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

  // Audio Levels & VAD for UI Reactive Animations
  const [audioInputLevel, setAudioInputLevel] = useState<number>(0);
  const [audioOutputLevel, setAudioOutputLevel] = useState<number>(0);
  const [noiseFloor, setNoiseFloor] = useState<number>(0.02);
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState<boolean>(false);

  // Video & Stream Telemetry
  const [videoFps, setVideoFps] = useState<number>(0);
  const [uiFps, setUiFps] = useState<number>(60);
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [detectedObjects, setDetectedObjects] = useState<DetectedObject[]>([]);
  const [lockedTargetId, setLockedTargetId] = useState<string | null>(null);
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

  // Persistent managers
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
    if (updates.handsFreeEnabled !== undefined) {
      audioManagerRef.current.setHandsFree(updates.handsFreeEnabled);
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
    }, 110);

    return () => clearInterval(intervalId);
  }, [settings.enableLocalCV, hasStartedSensors]);

  // Audio Playback level listener for voice indicator
  useEffect(() => {
    playbackManagerRef.current.setOnLevel((lvl) => {
      setAudioOutputLevel(lvl);
      const speaking = lvl > 0.08;
      setIsAiSpeaking(speaking);
      audioManagerRef.current.notifyPlaybackActive(speaking);
    });
  }, []);

  // Initialize Sensors (Camera + Mic) on explicit user gesture
  const startSensors = async () => {
    setPermissionError(null);
    try {
      playUISound('connect', settings.soundEffects);
      playbackManagerRef.current.init();
      await playbackManagerRef.current.resumeIfNeeded();

      // Запуск камеры с изолированной обработкой ошибки
      if (videoRef.current) {
        cameraManagerRef.current.setVideoElement(videoRef.current);
        try {
          await cameraManagerRef.current.startCamera(facingMode);
        } catch (camErr: any) {
          console.warn('[LiveSight] Camera init error:', camErr);
          setPermissionError(camErr?.message || 'Камера ожидает разрешения. Звук и диалог активны.');
        }
      }

      // Настройка Hands-Free адаптивного VAD
      audioManagerRef.current.setHandsFree(settings.handsFreeEnabled ?? true);
      audioManagerRef.current.setOnSpeechActivity((speaking, level, floor) => {
        setIsUserSpeaking(speaking);
        setAudioInputLevel(level);
        setNoiseFloor(floor);
      });

      // Мгновенный Barge-in перехват
      audioManagerRef.current.setOnBargeIn(() => {
        playbackManagerRef.current.handleInterruption();
        setIsAiSpeaking(false);
      });

      // Запуск захвата аудио с микрофона
      await audioManagerRef.current.start(
        (base64Pcm) => {
          if (liveClientRef.current && liveClientRef.current.getStatus() === 'connected') {
            liveClientRef.current.sendAudio(base64Pcm);
            setAudioChunksSent((c) => c + 1);
          }
        },
        (lvl) => {
          setAudioInputLevel(lvl);
        }
      );

      setHasStartedSensors(true);
    } catch (err: any) {
      console.error('[LiveSight] Sensor init error:', err);
      setPermissionError(err?.message || 'Доступ к микрофону заблокирован.');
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

    if (status === 'connected' || status === 'connecting' || status === 'reconnecting') {
      playUISound('beep', settings.soundEffects);
      frameProcessorRef.current.stop();
      if (liveClientRef.current) {
        liveClientRef.current.disconnect();
      }
      playbackManagerRef.current.handleInterruption();
      setStatus('disconnected');
    } else {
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
          }
        },
        onSetupComplete: (modelName, voiceName) => {
          console.log('[LiveSight] Connected with model:', modelName, 'voice:', voiceName);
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
          playbackManagerRef.current.queueAudioChunk(base64Pcm);
        },
        onInterrupted: () => {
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

  // Tap-to-inspect: нажатие на область экрана для фиксации фокуса и чтения текста
  const handleScreenTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, [role="dialog"], input, textarea')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;

    const result = cvEngineRef.current.toggleLockAtCoords(normX, normY);
    setLockedTargetId(result.lockedId);

    if (result.lockedId && result.target) {
      playUISound('beep', settings.soundEffects);
      if (liveClientRef.current && status === 'connected') {
        if (result.target.isTextCandidate || result.target.category === 'text' || result.target.category === 'document') {
          liveClientRef.current.sendText('Прочитай и кратко назови текст или надпись, выделенную в фокусе перед камерой.');
        } else {
          liveClientRef.current.sendText(
            `Обрати внимание на выделенный объект "${result.target.label}" перед камерой на расстоянии ${result.target.distanceMeters.toFixed(2)} м. Кратко опиши его суть в одном предложении.`
          );
        }
      }
    } else if (!result.lockedId) {
      playUISound('click', settings.soundEffects);
    }
  };

  // Переключение режима фильтрации AR
  const handleCycleARFilter = () => {
    const modes: Array<'all' | 'text' | 'objects'> = ['all', 'text', 'objects'];
    const currentMode = settings.arFilterMode || 'all';
    const nextIdx = (modes.indexOf(currentMode) + 1) % modes.length;
    handleUpdateSettings({ arFilterMode: modes[nextIdx] });
    playUISound('click', settings.soundEffects);
  };

  // Выбор цели из боковой панели
  const handleSelectTargetFromPanel = (id: string) => {
    const nextLocked = lockedTargetId === id ? null : id;
    cvEngineRef.current.lockTarget(nextLocked);
    setLockedTargetId(nextLocked);
    playUISound(nextLocked ? 'beep' : 'click', settings.soundEffects);

    if (nextLocked && status === 'connected' && liveClientRef.current) {
      const target = detectedObjects.find((o) => o.id === nextLocked);
      if (target) {
        liveClientRef.current.sendText(`Посмотри на выбранный объект "${target.label}" (${target.distanceLabel}). Кратко назови его.`);
      }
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
      initiateLiveConnection();
      setTimeout(() => {
        liveClientRef.current?.sendText(text);
      }, 1200);
    }
  };

  // Deep Snapshot Scan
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
          prompt: 'Внимательно проанализируй кадр с камеры. Опиши на русском языке ключевые объекты, их удаленность, текст и происходящее в 2 емких предложениях.',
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
    noiseFloor,
    lastError,
    serverHasApiKey,
  };

  return (
    <div
      onClick={handleScreenTap}
      className="relative h-screen w-screen overflow-hidden bg-black select-none font-['JetBrains_Mono'] cursor-crosshair"
    >
      {/* 1. CAMERA-FIRST: FULLSCREEN 100vw x 100vh VIDEO ELEMENT */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover z-0 transition-transform duration-500 pointer-events-none ${
          facingMode === 'user' ? 'scale-x-[-1]' : 'scale-x-100'
        }`}
      />

      {/* Cybernetic Subtle CRT / HUD Scanline Texture в оранжево-серой гамме */}
      <div className="pointer-events-none absolute inset-0 z-5 bg-[linear-gradient(rgba(249,115,22,0.03)_50%,rgba(0,0,0,0.35)_50%)] bg-[length:100%_4px] opacity-40" />

      {/* 2. HUD CANVAS OVERLAY (60 FPS) */}
      <HUDRenderer
        objects={detectedObjects}
        audioInputLevel={audioInputLevel}
        audioOutputLevel={audioOutputLevel}
        isLiveConnected={status === 'connected'}
        theme={settings.theme || 'orange'}
        showHUD={showHUD}
        arFilterMode={settings.arFilterMode || 'all'}
        isUserSpeaking={isUserSpeaking}
        lockedTargetId={lockedTargetId}
        onFpsUpdate={setUiFps}
      />

      {/* 3. ПРОСТРАНСТВЕННЫЙ ЭКРАН АКТИВАЦИИ СИСТЕМЫ ПРИ ПЕРВОМ КЛИКЕ */}
      {!hasStartedSensors && (
        <div
          onClick={() => {
            startSensors().then(() => initiateLiveConnection());
          }}
          className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/92 backdrop-blur-md cursor-pointer select-none px-4"
        >
          <div className="relative flex flex-col items-center max-w-md w-full p-6 sm:p-8 border-2 border-orange-500/80 bg-black rounded-md shadow-[0_0_40px_rgba(249,115,22,0.35)] text-center space-y-4">
            <div className="flex items-center gap-2 text-orange-400 font-['Silkscreen'] text-xs font-bold tracking-widest uppercase">
              <span className="h-2 w-2 rounded-sm bg-orange-500 animate-ping" />
              <span>LIVE SIGHT // SPATIAL HUD SYSTEM</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-['Silkscreen'] text-white font-bold tracking-wider uppercase drop-shadow-md">
              АКТИВАЦИЯ СИСТЕМЫ
            </h1>

            <p className="text-xs font-['JetBrains_Mono'] text-zinc-300 leading-relaxed">
              Пространственный HUD реального времени: оптическое распознавание текста OCR, фиксация целей и непрерывный голосовой диалог Gemini Live без касания экрана.
            </p>

            <button
              onClick={() => {
                startSensors().then(() => initiateLiveConnection());
              }}
              className="w-full py-3.5 px-6 rounded-sm bg-orange-500 hover:bg-orange-400 text-black font-['Silkscreen'] font-bold text-xs tracking-widest uppercase transition-all shadow-[0_0_24px_rgba(249,115,22,0.6)] active:scale-95 flex items-center justify-center gap-2"
            >
              <Power className="h-4 w-4" />
              <span>[ НАЖМИТЕ ДЛЯ СТАРТА ]</span>
            </button>

            <div className="text-[10px] font-['Silkscreen'] text-zinc-500 pt-1">
              ЦВЕТА: ОРАНЖЕВЫЙ • СЕРЫЙ • БЕЛЫЙ • ЧЕРНЫЙ
            </div>
          </div>
        </div>
      )}

      {/* 4. ОПОВЕЩЕНИЕ О ДОСТУПЕ К КАМЕРЕ (ТОСТ) */}
      {permissionError && (
        <div className="pointer-events-auto absolute top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-sm bg-black/95 border border-orange-500/80 text-orange-300 text-[10px] font-['Silkscreen'] shadow-xl flex items-center gap-2 max-w-[90vw]">
          <AlertTriangle className="h-4 w-4 text-orange-400 shrink-0" />
          <span className="truncate">{permissionError}</span>
          <button
            onClick={() => {
              setPermissionError(null);
              startSensors().then(() => initiateLiveConnection());
            }}
            className="underline text-white font-bold ml-2 hover:text-orange-400 shrink-0"
          >
            [ПОВТОРИТЬ]
          </button>
        </div>
      )}

      {/* 5. TOP HUD BAR */}
      <TopBar
        status={status}
        model={settings.model}
        fps={videoFps}
        uiFps={uiFps}
        latencyMs={latencyMs}
        isMicActive={!isMicMuted && hasStartedSensors}
        theme={settings.theme || 'orange'}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenDiagnostics={() => setIsDiagnosticsOpen(true)}
        onDeepScan={handleDeepScan}
        isScanning={isDeepScanning}
      />

      {/* 6. LEFT HUD PANEL: OPTICAL CV & SCENE SENSORS */}
      {showHUD && (
        <LeftPanel
          objects={detectedObjects}
          sceneDescription={sceneObservation}
          cameraFacing={facingMode}
          fps={videoFps}
          onSelectTarget={handleSelectTargetFromPanel}
        />
      )}

      {/* 7. RIGHT HUD PANEL: VOICE DIALOGUE & TRANSCRIPTS */}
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

      {/* 8. BOTTOM CONTROLS & ACTION BAR */}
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
        arFilterMode={settings.arFilterMode || 'all'}
        onCycleFilterMode={handleCycleARFilter}
        isUserSpeaking={isUserSpeaking}
      />

      {/* 9. MODALS & OVERLAYS */}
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
        isSessionActive={status === 'connected' || status === 'connecting' || status === 'reconnecting'}
      />

      <TextPromptModal
        isOpen={isTextPromptOpen}
        onClose={() => setIsTextPromptOpen(false)}
        onSubmit={handleSendTextPrompt}
      />
    </div>
  );
}
