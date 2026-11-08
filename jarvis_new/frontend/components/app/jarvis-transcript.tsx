'use client';

import React, { useEffect, useRef } from 'react';
import { Bot, MessageSquare, Terminal, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AgentState, ReceivedMessage } from '@livekit/components-react';
import { cn } from '@/lib/shadcn/utils';

interface JarvisTranscriptProps {
  messages: ReceivedMessage[];
  agentState?: AgentState;
  isOpen: boolean;
  onClose: () => void;
  className?: string;
}

export function JarvisTranscript({
  messages,
  agentState,
  isOpen,
  onClose,
  className,
}: JarvisTranscriptProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll when new messages arrive
  useEffect(() => {
    if (scrollRef.current && isOpen) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isOpen, agentState]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          initial={{ opacity: 0, x: 20, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 20, scale: 0.98 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className={cn(
            'fixed top-20 right-4 bottom-32 z-40 w-full max-w-sm sm:max-w-md',
            'flex flex-col rounded-2xl border border-cyan-500/25 bg-black/85 shadow-[0_0_30px_rgba(0,0,0,0.8)] backdrop-blur-2xl',
            className
          )}
        >
          {/* Panel Header */}
          <div className="flex items-center justify-between border-b border-cyan-500/15 px-4 py-3">
            <div className="flex items-center gap-2">
              <Terminal className="size-4 text-cyan-400" />
              <span className="font-mono text-xs font-bold tracking-widest text-cyan-300">
                TRANSCRIPT LOG
              </span>
              <span className="rounded-full border border-cyan-500/20 bg-cyan-950/60 px-2 py-0.5 font-mono text-[10px] text-cyan-400">
                {messages.length} msg{messages.length === 1 ? '' : 's'}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close transcript"
              className="flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-cyan-950/40 hover:text-cyan-300"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Transcript Message List */}
          <div ref={scrollRef} className="hud-scrollbar flex-1 space-y-3.5 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-500">
                <MessageSquare className="mb-2 size-8 text-cyan-500/30" />
                <p className="font-mono text-xs text-slate-400">No transmissions recorded yet.</p>
                <p className="mt-1 font-mono text-[10px] text-slate-600">
                  Speak into the microphone or submit a command below.
                </p>
              </div>
            ) : (
              messages.map((item) => {
                const isUser = item.from?.isLocal;
                const time = new Date(item.timestamp).toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'rounded-xl border p-3 transition-colors',
                      isUser
                        ? 'border-cyan-500/20 bg-cyan-950/20 text-slate-100'
                        : 'border-blue-500/20 bg-blue-950/15 text-cyan-50'
                    )}
                  >
                    {/* Header Label: YOU vs JARVIS */}
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] tracking-wider">
                      <div className="flex items-center gap-1.5">
                        {isUser ? (
                          <>
                            <User className="size-3 text-cyan-400" />
                            <span className="font-bold text-cyan-400">YOU</span>
                          </>
                        ) : (
                          <>
                            <Bot className="size-3 text-blue-400" />
                            <span className="font-bold text-blue-400">JARVIS</span>
                          </>
                        )}
                      </div>
                      <span className="text-slate-500">{time}</span>
                    </div>

                    {/* Message Body (Compact, clean typography) */}
                    <div className="font-sans text-xs leading-relaxed break-words">
                      {item.message}
                    </div>
                  </div>
                );
              })
            )}

            {/* Agent thinking / processing indicator */}
            {agentState === 'thinking' && (
              <div className="flex items-center gap-2 rounded-xl border border-blue-500/20 bg-blue-950/20 p-3 font-mono text-xs text-blue-300">
                <Bot className="size-3.5 animate-pulse text-blue-400" />
                <span className="text-[10px] font-bold">JARVIS</span>
                <span className="animate-pulse text-[11px] text-slate-400">
                  Synthesizing response...
                </span>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
