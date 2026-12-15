import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage } from '../types';
import { ChevronLeft, ChevronRight, Mic, Volume2, Sparkles, MessageSquare, Bot } from 'lucide-react';

interface RightPanelProps {
  messages: ChatMessage[];
  currentInputTranscript: string;
  currentOutputTranscript: string;
  isAiSpeaking: boolean;
  isUserSpeaking: boolean;
  onSendTextPrompt: (text: string) => void;
  voiceName: string;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  messages,
  currentInputTranscript,
  currentOutputTranscript,
  isAiSpeaking,
  isUserSpeaking,
  onSendTextPrompt,
  voiceName,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, currentInputTranscript, currentOutputTranscript]);

  return (
    <div
      className={`pointer-events-auto absolute right-3 top-14 sm:top-16 bottom-20 z-20 flex flex-col transition-all duration-300 ease-in-out ${
        isCollapsed ? 'translate-x-[calc(100%-28px)]' : 'translate-x-0'
      }`}
      style={{ perspective: '800px' }}
    >
      <div className="relative flex flex-col w-72 sm:w-80 max-h-full rounded-md border border-orange-500/30 bg-black/90 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.85)] text-xs font-['JetBrains_Mono'] overflow-hidden">
        {/* Заголовок */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-orange-500/25 bg-orange-950/20">
          <div className="flex items-center gap-2 text-orange-400 font-bold uppercase tracking-wider text-[10px] font-['Silkscreen']">
            <Bot className="h-3.5 w-3.5 text-orange-500" />
            <span>AI ДИАЛОГ // {voiceName.toUpperCase()}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-sm ${
                isAiSpeaking
                  ? 'bg-white animate-ping'
                  : isUserSpeaking
                  ? 'bg-orange-500 animate-pulse'
                  : 'bg-zinc-600'
              }`}
            />
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 rounded-sm text-orange-400 hover:text-white hover:bg-orange-500/20 transition-colors"
              title={isCollapsed ? 'Развернуть' : 'Свернуть'}
            >
              {isCollapsed ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Индикатор текущей активности */}
        <div className="px-3 py-1.5 bg-black/70 border-b border-zinc-800 flex items-center justify-between text-[10px] font-['Silkscreen']">
          <div className="flex items-center gap-1.5 text-zinc-300">
            {isAiSpeaking ? (
              <>
                <Volume2 className="h-3 w-3 text-white animate-bounce" />
                <span className="text-white font-bold">ОТВЕТ AI ГОЛОСОМ</span>
              </>
            ) : isUserSpeaking ? (
              <>
                <Mic className="h-3 w-3 text-orange-400 animate-pulse" />
                <span className="text-orange-400 font-bold">СЛУШАЮ РЕЧЬ (VAD)</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3 text-zinc-500" />
                <span className="text-zinc-400">ОЖИДАНИЕ ГОЛОСА</span>
              </>
            )}
          </div>
          <span className="text-[9px] text-zinc-500">24kHz PCM</span>
        </div>

        {/* Поток сообщений и транскрипций */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-3 space-y-2.5 scrollbar-thin scrollbar-thumb-orange-500/30"
        >
          {messages.length === 0 && !currentInputTranscript && !currentOutputTranscript ? (
            <div className="py-6 text-center text-zinc-500 space-y-2">
              <MessageSquare className="h-6 w-6 mx-auto opacity-30 text-orange-400" />
              <p className="text-[11px] font-['Silkscreen'] leading-relaxed text-zinc-400">
                ГОВОРИТЕ БЕЗ НАЖАТИЯ КНОПОК: <br />
                <span className="text-orange-400">«ЧТО ПЕРЕД КАМЕРОЙ?»</span>
              </p>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-2.5 rounded-sm border text-[11px] leading-relaxed space-y-1 ${
                    msg.sender === 'user'
                      ? 'bg-black/80 border-zinc-700 text-zinc-200 ml-3'
                      : msg.sender === 'model'
                      ? 'bg-black/90 border-orange-500/50 text-white mr-2 shadow-[0_0_12px_rgba(249,115,22,0.15)]'
                      : 'bg-black border-zinc-800 text-zinc-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-[9px] font-['Silkscreen'] text-zinc-400 uppercase">
                    <span className={msg.sender === 'model' ? 'font-bold text-orange-400' : 'font-semibold text-zinc-300'}>
                      {msg.sender === 'user' ? 'ВЫ' : 'LIVE SIGHT'}
                    </span>
                    <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                  </div>
                  <p className="font-sans whitespace-pre-wrap">{msg.text}</p>
                </div>
              ))}
            </>
          )}

          {/* Текущая речь пользователя (в реальном времени) */}
          {currentInputTranscript && (
            <div className="p-2.5 rounded-sm bg-black/80 border border-orange-400/60 text-orange-200 ml-2 animate-pulse">
              <div className="flex items-center gap-1.5 text-[9px] font-['Silkscreen'] font-bold uppercase text-orange-400 mb-1">
                <Mic className="h-3 w-3 animate-spin" />
                <span>РАСПОЗНАВАНИЕ РЕЧИ...</span>
              </div>
              <p className="font-sans text-[11px]">{currentInputTranscript}</p>
            </div>
          )}

          {/* Текущая генерация ответа AI */}
          {currentOutputTranscript && (
            <div className="p-2.5 rounded-sm bg-black border border-white text-white mr-2 shadow-[0_0_15px_rgba(255,255,255,0.2)]">
              <div className="flex items-center gap-1.5 text-[9px] font-['Silkscreen'] font-bold uppercase text-white mb-1">
                <Volume2 className="h-3 w-3 animate-bounce text-orange-400" />
                <span>ОТВЕТ AI В РЕАЛЬНОМ ВРЕМЕНИ...</span>
              </div>
              <p className="font-sans text-[11px]">{currentOutputTranscript}</p>
            </div>
          )}
        </div>

        {/* Быстрые запросы по камере */}
        <div className="p-2 border-t border-zinc-800 bg-black/60 space-y-1.5">
          <div className="text-[9px] font-['Silkscreen'] text-zinc-400 uppercase font-bold tracking-wider px-1">
            БЫСТРЫЙ ЗАПРОС
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-['JetBrains_Mono']">
            <button
              onClick={() => onSendTextPrompt('Кратко опиши, что ты видишь через камеру прямо сейчас.')}
              className="px-2 py-1 text-[10px] text-left text-zinc-300 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-orange-500/50 rounded-sm transition-colors truncate"
            >
              «Опиши сцену»
            </button>
            <button
              onClick={() => onSendTextPrompt('Прочитай весь текст, надписи или код, видимые в кадре.')}
              className="px-2 py-1 text-[10px] text-left text-orange-300 hover:text-orange-200 bg-orange-950/40 hover:bg-orange-900/50 border border-orange-500/40 rounded-sm transition-colors truncate"
            >
              «Прочитай текст»
            </button>
            <button
              onClick={() => onSendTextPrompt('Перечисли главные предметы и устройства перед камерой.')}
              className="px-2 py-1 text-[10px] text-left text-zinc-300 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-orange-500/50 rounded-sm transition-colors truncate"
            >
              «Список предметов»
            </button>
            <button
              onClick={() => onSendTextPrompt('Замечены ли какие-либо опасности, препятствия или быстрые движения?')}
              className="px-2 py-1 text-[10px] text-left text-zinc-300 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-orange-500/50 rounded-sm transition-colors truncate"
            >
              «Опасности»
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
