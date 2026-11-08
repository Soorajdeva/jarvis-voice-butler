'use client';

import React, { useRef, useState } from 'react';
import { Loader2, SendHorizontal, Terminal } from 'lucide-react';
import { cn } from '@/lib/shadcn/utils';

interface JarvisCommandInputProps {
  onSend: (message: string) => Promise<void> | void;
  disabled?: boolean;
  className?: string;
}

export function JarvisCommandInput({
  onSend,
  disabled = false,
  className,
}: JarvisCommandInputProps) {
  const [value, setValue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = value.trim();
  const canSubmit = trimmed.length > 0 && !isSubmitting && !disabled;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;

    const toSend = trimmed;
    setValue('');

    try {
      setIsSubmitting(true);
      await onSend(toSend);
    } catch (err) {
      console.error('Failed to dispatch command:', err);
      setValue(toSend);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className={cn('relative w-full max-w-2xl px-4', className)}>
      <form
        onSubmit={handleSubmit}
        className={cn(
          'group relative flex items-center gap-3 rounded-2xl border px-4 py-2.5 transition-all duration-300',
          'bg-black/60 shadow-[0_0_20px_rgba(0,0,0,0.5)] backdrop-blur-xl',
          'border-cyan-500/25 focus-within:border-cyan-400 focus-within:shadow-[0_0_25px_rgba(0,240,255,0.18)] hover:border-cyan-500/40'
        )}
      >
        {/* Terminal Indicator */}
        <div className="flex items-center text-cyan-400/80 group-focus-within:text-cyan-300">
          <Terminal className="size-4" />
        </div>

        {/* Text Input */}
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || isSubmitting}
          placeholder="Type a command (e.g. 'Open Claude and type hi')..."
          className="flex-1 bg-transparent font-sans text-sm text-slate-100 select-text placeholder:text-slate-500 focus:outline-none disabled:opacity-50"
        />

        {/* Keyboard shortcut hint */}
        <div className="hidden items-center gap-1 font-mono text-[10px] text-slate-500 sm:flex">
          <span>Press</span>
          <kbd className="rounded border border-cyan-500/20 bg-cyan-950/40 px-1.5 py-0.5 text-cyan-300/80 shadow-xs">
            Enter ↵
          </kbd>
        </div>

        {/* Send Button */}
        <button
          type="submit"
          disabled={!canSubmit}
          aria-label="Send command"
          title="Send command"
          className={cn(
            'flex size-8 items-center justify-center rounded-xl border transition-all duration-200',
            canSubmit
              ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-300 shadow-[0_0_12px_rgba(0,240,255,0.3)] hover:scale-105 hover:bg-cyan-500/30 hover:text-cyan-100'
              : 'cursor-not-allowed border-white/5 bg-white/5 text-slate-600'
          )}
        >
          {isSubmitting ? (
            <Loader2 className="size-4 animate-spin text-cyan-300" />
          ) : (
            <SendHorizontal className="size-4" />
          )}
        </button>
      </form>
    </div>
  );
}
