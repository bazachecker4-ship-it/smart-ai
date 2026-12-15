import React from 'react';
import { AppSettings, VoiceName, AssistantPersona, HUDTheme } from '../types';
import { X, Sliders, Volume2, Cpu, Eye, Palette, Check } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  isSessionActive: boolean;
}

const VOICES: Array<{ id: VoiceName; desc: string }> = [
  { id: 'Zephyr', desc: 'Спокойный, сбалансированный' },
  { id: 'Puck', desc: 'Энергичный, живой' },
  { id: 'Charon', desc: 'Глубокий, размеренный' },
  { id: 'Kore', desc: 'Тёплый, выразительный' },
  { id: 'Fenrir', desc: 'Чёткий, тактический' },
];

const PERSONAS: Array<{ id: AssistantPersona; name: string; desc: string }> = [
  {
    id: 'copilot',
    name: 'Мультимодальный помощник',
    desc: 'Естественный диалог. Анализирует всё перед камерой и отвечает кратко (1-2 предложения).',
  },
  {
    id: 'tactical',
    name: 'Тактический наблюдатель',
    desc: 'Лаконичные отчёты: дистанция, перемещения, объекты, скорость и пространственные изменения.',
  },
  {
    id: 'analyst',
    name: 'Технический аналитик',
    desc: 'Подробный разбор экранов, текста, оборудования, микросхем, документов и деталей.',
  },
];

const THEMES: Array<{ id: HUDTheme; name: string; bg: string }> = [
  { id: 'orange', name: 'Оранжевый', bg: 'bg-orange-500' },
  { id: 'amber', name: 'Янтарный', bg: 'bg-amber-500' },
  { id: 'mono', name: 'Монохром', bg: 'bg-zinc-200' },
  { id: 'cyber', name: 'Кибер Оранж', bg: 'bg-orange-600' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  isSessionActive,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-md border border-orange-500/40 bg-black text-zinc-200 font-['JetBrains_Mono'] shadow-[0_16px_48px_rgba(0,0,0,0.9)] overflow-hidden">
        {/* Шапка */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-orange-500/20 bg-black/80">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-orange-500" />
            <h2 className="font-['Silkscreen'] font-bold text-xs tracking-wider uppercase text-white">
              НАСТРОЙКИ СИСТЕМЫ // CONFIG
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Содержимое */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs scrollbar-thin scrollbar-thumb-zinc-700">
          {isSessionActive && (
            <div className="p-2.5 rounded bg-amber-950/30 border border-amber-500/30 text-amber-300 text-[11px]">
              Новые параметры модели и голоса применятся при следующем подключении сессии.
            </div>
          )}

          {/* Выбор модели */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-semibold uppercase text-[11px]">
              <Cpu className="h-3.5 w-3.5 text-cyan-400" />
              <span>Модель Gemini Live</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ model: 'gemini-3.8-live' })}
                className={`p-3 text-left rounded-lg border transition-all ${
                  settings.model === 'gemini-3.8-live'
                    ? 'border-cyan-400 bg-cyan-950/40 text-white shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                    : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[11px] mb-1">
                  <span>Gemini 3.8 Live</span>
                  {settings.model === 'gemini-3.8-live' && <Check className="h-3.5 w-3.5 text-cyan-400" />}
                </div>
                <div className="text-[10px] text-zinc-400 font-sans">
                  Минимальная задержка аудио и видео в реальном времени.
                </div>
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ model: 'gemini-3.8-live-extended-thinking' })}
                className={`p-3 text-left rounded-lg border transition-all ${
                  settings.model === 'gemini-3.8-live-extended-thinking'
                    ? 'border-cyan-400 bg-cyan-950/40 text-white shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                    : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[11px] mb-1">
                  <span>Extended Thinking</span>
                  {settings.model === 'gemini-3.8-live-extended-thinking' && <Check className="h-3.5 w-3.5 text-cyan-400" />}
                </div>
                <div className="text-[10px] text-zinc-400 font-sans">
                  Углублённое логическое рассуждение по сложным запросам.
                </div>
              </button>
            </div>
          </div>

          {/* Голос AI */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-semibold uppercase text-[11px]">
              <Volume2 className="h-3.5 w-3.5 text-pink-400" />
              <span>Голос синтеза речи</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onUpdateSettings({ voice: v.id })}
                  className={`p-2.5 text-left rounded-lg border transition-all ${
                    settings.voice === v.id
                      ? 'border-pink-400 bg-pink-950/30 text-white shadow-[0_0_12px_rgba(236,72,153,0.15)]'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                  }`}
                >
                  <div className="font-bold text-[11px] text-pink-300">{v.id}</div>
                  <div className="text-[9px] text-zinc-400 font-sans truncate">{v.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Ролевой режим */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-semibold uppercase text-[11px]">
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
              <span>Поведение ассистента</span>
            </div>
            <div className="space-y-2">
              {PERSONAS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdateSettings({ persona: p.id })}
                  className={`w-full p-2.5 text-left rounded-lg border transition-all ${
                    settings.persona === p.id
                      ? 'border-emerald-400 bg-emerald-950/30 text-white shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-[11px] text-emerald-300 mb-0.5">
                    <span>{p.name}</span>
                    {settings.persona === p.id && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[10px] text-zinc-300 font-sans">{p.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Частота передачи кадров */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-white font-semibold uppercase text-[11px]">
              <span>Частота видеокадров (FPS)</span>
              <span className="text-cyan-400 font-bold">{settings.fps} к/с</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[0.5, 1.0, 1.5, 2.0].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onUpdateSettings({ fps: rate })}
                  className={`py-2 text-center rounded border transition-all ${
                    settings.fps === rate
                      ? 'border-cyan-400 bg-cyan-950/50 text-white font-bold'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                  }`}
                >
                  {rate} к/с
                </button>
              ))}
            </div>
          </div>

          {/* Режим фильтрации AR */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-semibold uppercase text-[11px]">
              <Eye className="h-3.5 w-3.5 text-amber-400" />
              <span>Режим наложения AR</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'all', label: 'Все слои' },
                { id: 'text', label: 'Текст / OCR' },
                { id: 'objects', label: 'Объекты' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ arFilterMode: m.id as any })}
                  className={`py-2 px-1 text-center rounded border transition-all truncate text-[10px] ${
                    settings.arFilterMode === m.id
                      ? 'border-amber-400 bg-amber-950/40 text-amber-200 font-bold'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Цветовая схема HUD */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-semibold uppercase text-[11px]">
              <Palette className="h-3.5 w-3.5 text-cyan-400" />
              <span>Цветовая схема HUD</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: t.id })}
                  className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                    settings.theme === t.id
                      ? 'border-white/60 bg-white/10 text-white'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:border-white/20'
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full ${t.bg}`} />
                  <span className="text-[10px] font-medium truncate">{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Голосовая активация диалога (Hands-Free VAD) */}
          <div className="pt-2 border-t border-white/10 space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="font-semibold text-zinc-200">Голосовая активация диалога (Hands-Free)</div>
                <div className="text-[10px] text-zinc-400">Автоматический диалог голосом без нажатия кнопок</div>
              </div>
              <input
                type="checkbox"
                checked={settings.handsFreeEnabled ?? true}
                onChange={(e) => onUpdateSettings({ handsFreeEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-cyan-500 focus:ring-0"
              />
            </label>
          </div>

          {/* Звуковые эффекты */}
          <div className="pt-2 border-t border-white/10">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-semibold text-zinc-200">Звуковые сигналы интерфейса</span>
              <input
                type="checkbox"
                checked={settings.soundEffects}
                onChange={(e) => onUpdateSettings({ soundEffects: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-cyan-500 focus:ring-0"
              />
            </label>
          </div>
        </div>

        {/* Подвал */}
        <div className="flex items-center justify-end px-5 py-3 border-t border-white/10 bg-black/60">
          <button
            onClick={onClose}
            className="px-5 py-1.5 rounded text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 transition-colors"
          >
            СОХРАНИТЬ
          </button>
        </div>
      </div>
    </div>
  );
};
