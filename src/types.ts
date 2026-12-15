export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export type AssistantPersona = 'copilot' | 'tactical' | 'analyst';

export type VoiceName = 'Zephyr' | 'Puck' | 'Charon' | 'Kore' | 'Fenrir';

export type HUDTheme = 'orange' | 'amber' | 'mono' | 'cyber' | 'cyan';

export type DepthZone = 'ближняя' | 'средняя' | 'дальняя';

export type ARFilterMode = 'all' | 'text' | 'objects';

export interface AppSettings {
  model: string;
  voice: VoiceName;
  persona: AssistantPersona;
  fps: number; // 0.5, 1, or 2
  jpegQuality: number; // 0.5 to 0.9
  facingMode: 'environment' | 'user';
  soundEffects: boolean;
  theme: HUDTheme;
  showHUD: boolean;
  enableLocalCV: boolean;
  arFilterMode?: ARFilterMode;
  handsFreeEnabled?: boolean;
}

export interface DetectedObject {
  id: string;
  label: string;
  confidence: number;
  bbox: [number, number, number, number]; // [x, y, width, height] normalized (0 to 1)
  category: 'human' | 'device' | 'document' | 'item' | 'motion' | 'text';
  timestamp: number;
  trackingId: number;
  // OCR & Detail tracking
  isTextCandidate?: boolean;
  isLockedFocus?: boolean;
  detailNote?: string;
  // Distance / Depth telemetry
  distanceMeters: number; // e.g. 0.75, 1.40, 2.80
  distanceLabel: string; // e.g. "0.8 м (Ближняя)"
  depthZone: DepthZone;
  depthFraction: number; // 0 (near, 0.3m) to 1 (far, 4.0m) for visual depth gauge
  // Velocity and Fast Object tracking
  isFastMoving: boolean;
  speedMagnitude: number;
  speedLabel: string; // e.g. "⚡ 1.8 м/с"
  motionVector: [number, number]; // [dx, dy] normalized direction
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'model' | 'system';
  text: string;
  timestamp: number;
  isInterim?: boolean;
}

export interface SystemDiagnostics {
  cameraReady: boolean;
  cameraResolution: string;
  cameraFacing: string;
  micReady: boolean;
  micSampleRate: number;
  wsStatus: ConnectionStatus;
  model: string;
  voice: string;
  videoFpsActual: number;
  uiFpsActual: number; // Main thread render FPS (60 FPS)
  audioChunksSent: number;
  videoFramesSent: number;
  lastLatencyMs: number;
  audioInputLevel: number;
  audioOutputLevel: number;
  noiseFloor?: number;
  lastError: string | null;
  serverHasApiKey: boolean;
}
