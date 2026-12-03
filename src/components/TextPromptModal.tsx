import React, { useState } from 'react';
import { X, Send, Sparkles } from 'lucide-react';

interface TextPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
}

export const TextPromptModal: React.FC<TextPromptModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [input, setInput] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSubmit(input.trim());
    setInput('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-lg rounded-xl border border-cyan-500/30 bg-zinc-950 text-zinc-200 font-['JetBrains_Mono'] shadow-[0_16px_48px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Шапка */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-black/60">
          <div className="flex items-center gap-2 text-cyan-400 font-bold uppercase tracking-wider text-xs">
            <Sparkles className="h-4 w-4" />
            <span>ТЕКСТОВОЕ СООБЩЕНИЕ ДЛЯ GEMINI LIVE</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Форма */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-[11px] text-zinc-400 font-sans">
            Сообщение будет передано в активную сессию параллельно с видеопотоком камеры. AI ответит голосом и текстом.
          </p>

          <textarea
            autoFocus
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Например: Прочитай текст на упаковке или определи модель этого устройства..."
            className="w-full p-3 rounded-lg border border-white/15 bg-black/60 text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-400 font-sans resize-none"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex items-center gap-2 px-5 py-2 rounded text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <span>ОТПРАВИТЬ</span>
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
