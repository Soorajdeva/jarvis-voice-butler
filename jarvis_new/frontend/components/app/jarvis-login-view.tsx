'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useJarvisSfx } from '@/hooks/use-jarvis-sfx';
import { cn } from '@/lib/shadcn/utils';

interface JarvisLoginViewProps {
  onLoginSuccess: (user: { username: string }) => void;
  initialUsername?: string;
  initialSuccessBanner?: string;
  className?: string;
}

export function JarvisLoginView({
  onLoginSuccess,
  initialUsername = '',
  initialSuccessBanner = '',
  className,
  ref,
}: React.ComponentProps<'div'> & JarvisLoginViewProps) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successBanner, setSuccessBanner] = useState(initialSuccessBanner);
  const [lockoutRemaining, setLockoutRemaining] = useState<number | null>(null);

  const { playSfx } = useJarvisSfx();

  // If initialUsername changes, update state
  useEffect(() => {
    if (initialUsername) {
      setUsername(initialUsername);
    }
  }, [initialUsername]);

  useEffect(() => {
    if (initialSuccessBanner) {
      setSuccessBanner(initialSuccessBanner);
    }
  }, [initialSuccessBanner]);

  // Handle countdown timer if locked out
  useEffect(() => {
    if (lockoutRemaining === null || lockoutRemaining <= 0) return;

    const timer = setInterval(() => {
      setLockoutRemaining((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          setErrorMessage('');
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [lockoutRemaining]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || lockoutRemaining !== null) return;

    setErrorMessage('');
    setSuccessBanner('');
    setIsLoading(true);
    playSfx('click');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          rememberMe,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        playSfx('online');
        onLoginSuccess(data.user);
      } else {
        playSfx('error');
        setErrorMessage(data.error || 'Authentication denied. Verify credentials.');
        if (data.locked && typeof data.remainingSeconds === 'number') {
          setLockoutRemaining(data.remainingSeconds);
        }
      }
    } catch (err) {
      playSfx('error');
      setErrorMessage('Network uplink failed. Please reattempt.');
      console.error('Login error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const isFormValid =
    username.trim().length > 0 && password.length > 0 && lockoutRemaining === null;

  return (
    <div
      ref={ref}
      className={cn(
        'relative flex min-h-svh w-full flex-col items-center justify-center p-4 select-none',
        className
      )}
    >
      {/* Background Scanning Grid Effect */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(0,240,255,0.15),transparent)]" />

      {/* Main Authentication Terminal Card */}
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-cyan-500/30 bg-black/80 p-6 shadow-[0_0_50px_rgba(0,240,255,0.15)] backdrop-blur-2xl sm:p-8">
        {/* Futuristic Corner Tech Accents */}
        <span className="pointer-events-none absolute top-3 left-3 size-3 border-t-2 border-l-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute top-3 right-3 size-3 border-t-2 border-r-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute bottom-3 left-3 size-3 border-b-2 border-l-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute right-3 bottom-3 size-3 border-r-2 border-b-2 border-cyan-400/80" />

        {/* Header with Glowing Shield Icon */}
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3 flex size-14 items-center justify-center rounded-2xl border border-cyan-400/50 bg-cyan-950/40 shadow-[0_0_20px_rgba(0,240,255,0.3)]">
            <ShieldCheck className="size-7 text-cyan-300" />
            <span className="absolute -top-1 -right-1 flex size-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-3 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f0ff]" />
            </span>
          </div>

          <h1 className="font-mono text-sm tracking-[0.25em] text-cyan-400 uppercase">
            Security Clearance Level 10
          </h1>
          <h2 className="mt-1 text-2xl font-light tracking-wide text-slate-100">
            JARVIS Command Access
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Enter administrative credentials to unlock voice protocol
          </p>
        </div>

        {/* Success Banner (e.g. from setup transition) */}
        {successBanner && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
            <span>{successBanner}</span>
          </div>
        )}

        {/* Lockout Warning Banner */}
        {lockoutRemaining !== null && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
            <ShieldAlert className="size-4 shrink-0 animate-pulse text-red-400" />
            <span>
              Terminal locked. Security lockout active for{' '}
              <strong className="font-mono text-red-300">{lockoutRemaining}s</strong>.
            </span>
          </div>
        )}

        {/* General Error Banner */}
        {errorMessage && lockoutRemaining === null && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-300">
            <KeyRound className="size-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          {/* Username Field */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="jarvis-username"
              className="flex items-center gap-1.5 font-mono text-[11px] tracking-wider text-cyan-300/80 uppercase"
            >
              <User className="size-3 text-cyan-400" />
              <span>Operator Identifier</span>
            </label>
            <div className="group relative flex items-center">
              <input
                id="jarvis-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isLoading || lockoutRemaining !== null}
                placeholder="Enter administrator username"
                className={cn(
                  'w-full rounded-xl border px-3.5 py-2.5 font-mono text-sm text-slate-100 transition-all duration-200',
                  'border-cyan-500/20 bg-black/60 placeholder:text-slate-600',
                  'focus:border-cyan-400 focus:bg-cyan-950/20 focus:shadow-[0_0_15px_rgba(0,240,255,0.2)] focus:outline-none',
                  'disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />
            </div>
          </div>

          {/* Password Field */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="jarvis-password"
              className="flex items-center gap-1.5 font-mono text-[11px] tracking-wider text-cyan-300/80 uppercase"
            >
              <Lock className="size-3 text-cyan-400" />
              <span>Access Code / Password</span>
            </label>
            <div className="group relative flex items-center">
              <input
                id="jarvis-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading || lockoutRemaining !== null}
                placeholder="••••••••••••"
                className={cn(
                  'w-full rounded-xl border py-2.5 pr-10 pl-3.5 font-mono text-sm text-slate-100 transition-all duration-200',
                  'border-cyan-500/20 bg-black/60 placeholder:text-slate-600',
                  'focus:border-cyan-400 focus:bg-cyan-950/20 focus:shadow-[0_0_15px_rgba(0,240,255,0.2)] focus:outline-none',
                  'disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 text-slate-500 transition-colors hover:text-cyan-300"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {/* Remember Me Option */}
          <div className="flex items-center justify-between pt-1">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="size-4 rounded border-cyan-500/30 bg-black/50 text-cyan-500 focus:ring-cyan-400/50"
              />
              <span className="font-mono text-xs text-slate-400">
                Persistent Authorization (30 Days)
              </span>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!isFormValid || isLoading}
            className={cn(
              'group relative mt-2 flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl py-3',
              'border font-mono text-xs font-bold tracking-[0.2em] uppercase transition-all duration-300',
              isFormValid && !isLoading
                ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200 shadow-[0_0_20px_rgba(0,240,255,0.3)] hover:scale-[1.02] hover:bg-cyan-500/30 hover:text-white'
                : 'cursor-not-allowed border-white/5 bg-white/5 text-slate-600'
            )}
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin text-cyan-300" />
                <span>AUTHENTICATING CLEARANCE...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="size-4 text-cyan-400 transition-transform group-hover:scale-110" />
                <span>VERIFY SECURITY CLEARANCE</span>
              </>
            )}
          </button>
        </form>

        {/* Bottom Protocol Telemetry */}
        <div className="mt-6 flex items-center justify-between border-t border-cyan-500/15 pt-4 font-mono text-[10px] text-slate-500">
          <span>PROTOCOL: AES-256 GCM</span>
          <span className="text-cyan-400/60">CLEARANCE: REQUIRED</span>
        </div>
      </div>
    </div>
  );
}
