'use client';

import React from 'react';
import { Activity, AlertCircle, Check, Circle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/shadcn/utils';

export type ActivityStepStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface ActivityStep {
  id: string;
  label: string;
  status: ActivityStepStatus;
  detail?: string;
  timestamp?: number;
}

interface JarvisActivityPanelProps {
  steps: ActivityStep[];
  isOpen: boolean;
  onClose: () => void;
  className?: string;
}

export function JarvisActivityPanel({
  steps,
  isOpen,
  onClose,
  className,
}: JarvisActivityPanelProps) {
  const hasSteps = steps.length > 0;
  const activeCount = steps.filter((s) => s.status === 'in_progress').length;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          initial={{ opacity: 0, x: -20, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -20, scale: 0.98 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className={cn(
            'fixed top-20 bottom-32 left-4 z-40 w-full max-w-sm sm:max-w-md',
            'flex flex-col rounded-2xl border border-cyan-500/25 bg-black/85 shadow-[0_0_30px_rgba(0,0,0,0.8)] backdrop-blur-2xl',
            className
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-cyan-500/15 px-4 py-3">
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-cyan-400" />
              <span className="font-mono text-xs font-bold tracking-widest text-cyan-300">
                JARVIS ACTIVITY
              </span>
              {activeCount > 0 && (
                <span className="flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-950/60 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                  <span className="size-1.5 animate-ping rounded-full bg-cyan-400" />
                  <span>ACTIVE</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close activity panel"
              className="flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-cyan-950/40 hover:text-cyan-300"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Activity Pipeline Steps */}
          <div className="hud-scrollbar flex-1 space-y-2.5 overflow-y-auto p-4">
            {!hasSteps ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-500">
                <Activity className="mb-2 size-8 text-cyan-500/30" />
                <p className="font-mono text-xs text-slate-400">Pipeline Idle</p>
                <p className="mt-1 font-mono text-[10px] text-slate-600">
                  Active browser automation or tool execution steps will be monitored here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {steps.map((step) => {
                  const isCompleted = step.status === 'completed';
                  const isInProgress = step.status === 'in_progress';
                  const isFailed = step.status === 'failed';
                  const isPending = step.status === 'pending';

                  return (
                    <div
                      key={step.id}
                      className={cn(
                        'flex items-start gap-3 rounded-xl border p-2.5 transition-all duration-300',
                        isInProgress &&
                          'border-cyan-400/50 bg-cyan-950/40 shadow-[0_0_15px_rgba(0,240,255,0.15)]',
                        isCompleted && 'border-emerald-500/20 bg-emerald-950/15',
                        isFailed && 'border-red-500/30 bg-red-950/20',
                        isPending && 'border-slate-800/40 bg-black/30 opacity-60'
                      )}
                    >
                      {/* Step Status Icon */}
                      <div className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                        {isCompleted && (
                          <Check className="size-4 text-emerald-400 drop-shadow-[0_0_6px_#10b981]" />
                        )}
                        {isInProgress && (
                          <span className="relative flex size-2.5">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-80" />
                            <span className="relative inline-flex size-2.5 rounded-full bg-cyan-300 shadow-[0_0_6px_#00f0ff]" />
                          </span>
                        )}
                        {isFailed && <AlertCircle className="size-4 text-red-400" />}
                        {isPending && <Circle className="size-3 text-slate-600" />}
                      </div>

                      {/* Step Details */}
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            'font-mono text-xs tracking-wide',
                            isInProgress && 'font-semibold text-cyan-200',
                            isCompleted && 'text-slate-200',
                            isFailed && 'text-red-300',
                            isPending && 'text-slate-500'
                          )}
                        >
                          {step.label}
                        </p>
                        {step.detail && (
                          <p className="mt-0.5 font-sans text-[10px] text-slate-400">
                            {step.detail}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel Footer Telemetry */}
          <div className="flex items-center justify-between border-t border-cyan-500/10 px-4 py-2 font-mono text-[10px] text-slate-500">
            <span>TOOL DISPATCH ENGINE</span>
            <span>READY</span>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
