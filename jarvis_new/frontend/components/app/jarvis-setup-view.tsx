'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useJarvisSfx } from '@/hooks/use-jarvis-sfx';
import { cn } from '@/lib/shadcn/utils';

interface JarvisSetupViewProps {
  onSetupComplete: (username: string) => void;
  className?: string;
}

export function JarvisSetupView({
  onSetupComplete,
  className,
  ref,
}: React.ComponentProps<'div'> & JarvisSetupViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const { playSfx } = useJarvisSfx();

  // Password strength computation
  const strength = useMemo(() => {
    if (!password) {
      return { score: 0, label: 'Awaiting Input', color: 'bg-slate-700' };
    }
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) score += 1;

    if (password.length < 8) {
      return { score: 1, label: 'Too Short (Min 8 Chars)', color: 'bg-red-500' };
    }
    if (score <= 2) {
      return { score: 2, label: 'Weak', color: 'bg-amber-500' };
    }
    if (score <= 3) {
      return { score: 3, label: 'Moderate', color: 'bg-cyan-500' };
    }
    return { score: 4, label: 'Cryptographic Grade', color: 'bg-emerald-400' };
  }, [password]);

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const isFormValid =
    username.trim().length >= 3 && password.length >= 8 && passwordsMatch && !isLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) return;

    setErrorMessage('');
    setSuccessMessage('');
    setIsLoading(true);
    playSfx('click');

    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          confirmPassword,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        playSfx('online');
        setSuccessMessage(
          'Master administrator configured successfully. Initializing Command Access...'
        );
        setTimeout(() => {
          onSetupComplete(username.trim());
        }, 1200);
      } else {
        playSfx('error');
        setErrorMessage(data.error || 'Failed to initialize administrator credentials.');
      }
    } catch (err) {
      playSfx('error');
      setErrorMessage('Uplink failed during initialization. Please reattempt.');
      console.error('Setup error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      ref={ref}
      className={cn(
        'relative flex min-h-svh w-full flex-col items-center justify-center p-4 select-none',
        className
      )}
    >
      {/* Background Holographic Atmosphere */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(0,240,255,0.18),transparent)]" />

      {/* Main Setup Card */}
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border border-cyan-500/30 bg-black/85 p-6 shadow-[0_0_60px_rgba(0,240,255,0.18)] backdrop-blur-2xl sm:p-9">
        {/* Futuristic Corner Tech Accents */}
        <span className="pointer-events-none absolute top-3 left-3 size-3.5 border-t-2 border-l-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute top-3 right-3 size-3.5 border-t-2 border-r-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute bottom-3 left-3 size-3.5 border-b-2 border-l-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute right-3 bottom-3 size-3.5 border-r-2 border-b-2 border-cyan-400/80" />

        {/* Header with Glowing Setup Shield Icon */}
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3 flex size-14 items-center justify-center rounded-2xl border border-cyan-400/60 bg-cyan-950/40 shadow-[0_0_24px_rgba(0,240,255,0.35)]">
            <Shield className="size-7 text-cyan-300" />
            <span className="absolute -top-1 -right-1 flex size-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-3 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f0ff]" />
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded border border-cyan-500/30 bg-cyan-950/70 px-2 py-0.5 font-mono text-[10px] tracking-widest text-cyan-300 uppercase">
              First-Time Commissioning
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-light tracking-wide text-slate-100 sm:text-3xl">
            Administrator Setup
          </h1>
          <p className="mt-1 max-w-sm text-xs text-slate-400">
            No administrator account detected. Create master credentials to establish secure JARVIS
            Command Access.
          </p>
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200 shadow-[0_0_15px_rgba(239,68,68,0.2)]">
            <ShieldAlert className="size-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success Banner */}
        {successMessage && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Commissioning Form */}
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          {/* Username Field */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="setup-username"
              className="flex items-center justify-between font-mono text-[11px] tracking-wider text-cyan-300/80 uppercase"
            >
              <span className="flex items-center gap-1.5">
                <User className="size-3 text-cyan-400" />
                <span>Master Operator Identifier</span>
              </span>
              <span className="text-[10px] text-slate-500">Min 3 characters</span>
            </label>
            <div className="group relative flex items-center">
              <input
                id="setup-username"
                type="text"
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isLoading}
                placeholder="Enter master username"
                className={cn(
                  'w-full rounded-xl border px-3.5 py-2.5 font-mono text-sm text-slate-100 transition-all duration-200',
                  'border-cyan-500/25 bg-black/60 placeholder:text-slate-600',
                  'focus:border-cyan-400 focus:bg-cyan-950/20 focus:shadow-[0_0_15px_rgba(0,240,255,0.2)] focus:outline-none',
                  'disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />
            </div>
          </div>

          {/* Master Password Field */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="setup-password"
              className="flex items-center justify-between font-mono text-[11px] tracking-wider text-cyan-300/80 uppercase"
            >
              <span className="flex items-center gap-1.5">
                <Lock className="size-3 text-cyan-400" />
                <span>Master Password</span>
              </span>
              <span className="text-[10px] text-slate-500">Letters + numbers/symbols</span>
            </label>
            <div className="group relative flex items-center">
              <input
                id="setup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                placeholder="Enter master password (min 8 chars)"
                className={cn(
                  'w-full rounded-xl border py-2.5 pr-10 pl-3.5 font-mono text-sm text-slate-100 transition-all duration-200',
                  'border-cyan-500/25 bg-black/60 placeholder:text-slate-600',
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

            {/* Dynamic Password Strength Indicator */}
            {password.length > 0 && (
              <div className="mt-1 flex flex-col gap-1">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Security Strength:</span>
                  <span className="font-semibold text-cyan-300">{strength.label}</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={cn(
                        'h-1 rounded-full transition-all duration-300',
                        step <= strength.score ? strength.color : 'bg-slate-800'
                      )}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Confirm Password Field */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="setup-confirm-password"
              className="flex items-center justify-between font-mono text-[11px] tracking-wider text-cyan-300/80 uppercase"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="size-3 text-cyan-400" />
                <span>Confirm Master Password</span>
              </span>
              {passwordsMatch && (
                <span className="flex items-center gap-1 text-[10px] text-emerald-400">
                  <Check className="size-3" /> Matched
                </span>
              )}
              {passwordsMismatch && (
                <span className="flex items-center gap-1 text-[10px] text-red-400">
                  <X className="size-3" /> Mismatch
                </span>
              )}
            </label>
            <div className="group relative flex items-center">
              <input
                id="setup-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isLoading}
                placeholder="Re-enter master password"
                className={cn(
                  'w-full rounded-xl border py-2.5 pr-10 pl-3.5 font-mono text-sm text-slate-100 transition-all duration-200',
                  'border-cyan-500/25 bg-black/60 placeholder:text-slate-600',
                  'focus:border-cyan-400 focus:bg-cyan-950/20 focus:shadow-[0_0_15px_rgba(0,240,255,0.2)] focus:outline-none',
                  passwordsMismatch && 'border-red-500/50 focus:border-red-400',
                  passwordsMatch && 'border-emerald-500/50 focus:border-emerald-400',
                  'disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3 text-slate-500 transition-colors hover:text-cyan-300"
              >
                {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {/* Submit Commissioning Button */}
          <button
            type="submit"
            disabled={!isFormValid || isLoading}
            className={cn(
              'group relative mt-3 flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl py-3',
              'border font-mono text-xs font-bold tracking-[0.2em] uppercase transition-all duration-300',
              isFormValid && !isLoading
                ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200 shadow-[0_0_25px_rgba(0,240,255,0.3)] hover:scale-[1.02] hover:bg-cyan-500/30 hover:text-white'
                : 'cursor-not-allowed border-white/5 bg-white/5 text-slate-600'
            )}
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin text-cyan-300" />
                <span>PROVISIONING CREDENTIALS...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="size-4 text-cyan-400 transition-transform group-hover:scale-110" />
                <span>COMMISSION ADMINISTRATOR CREDENTIALS</span>
              </>
            )}
          </button>
        </form>

        {/* Security Notice Footer */}
        <div className="mt-6 border-t border-cyan-500/15 pt-4 text-center font-mono text-[10px] text-slate-500">
          <p>ONE-TIME COMMISSIONING • STORED VIA BCRYPT CRYPTOGRAPHIC HASH (SALT 12)</p>
        </div>
      </div>
    </div>
  );
}
