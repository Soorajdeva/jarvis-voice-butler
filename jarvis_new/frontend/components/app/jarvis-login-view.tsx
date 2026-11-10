'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Terminal,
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

// Subtle ambient particle positions for the background
const PARTICLES = [
  { left: '10%', top: '20%', delay: '0s', duration: '5s' },
  { left: '18%', top: '75%', delay: '1.5s', duration: '6.5s' },
  { left: '25%', top: '15%', delay: '0.8s', duration: '4.8s' },
  { left: '32%', top: '85%', delay: '2.2s', duration: '5.2s' },
  { left: '68%', top: '18%', delay: '1.2s', duration: '6s' },
  { left: '78%', top: '30%', delay: '0.3s', duration: '5.5s' },
  { left: '88%', top: '65%', delay: '2s', duration: '7s' },
  { left: '82%', top: '82%', delay: '1.7s', duration: '5.8s' },
  { left: '42%', top: '92%', delay: '0.5s', duration: '6.2s' },
  { left: '55%', top: '8%', delay: '2.5s', duration: '6.8s' },
];

export function JarvisLoginView({
  onLoginSuccess,
  initialUsername = '',
  initialSuccessBanner = '',
  className,
  ref,
  ...props
}: React.ComponentProps<'div'> & JarvisLoginViewProps) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authStep, setAuthStep] = useState<'idle' | 'authenticating' | 'granted' | 'denied'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [successBanner, setSuccessBanner] = useState(initialSuccessBanner);
  const [lockoutRemaining, setLockoutRemaining] = useState<number | null>(null);
  const [focusedField, setFocusedField] = useState<'username' | 'password' | null>(null);
  const [telemetryPhase, setTelemetryPhase] = useState<string>('READING RSA CIPHER [■■□□□□]');

  const { playSfx } = useJarvisSfx();

  // Multi-phase tactical decryption telemetry during authentication
  useEffect(() => {
    if (!isLoading) {
      setTelemetryPhase('READING RSA CIPHER [■■□□□□]');
      return;
    }

    const phases = [
      'READING RSA CIPHER [■■□□□□]',
      'DECRYPTING 512-BIT SHA VECTORS [■■■■□□]',
      'QUANTUM HANDSHAKE ESTABLISHED [■■■■■■]',
      'BIOMETRIC PROTOCOL MATCHED [VERIFIED]',
    ];
    let idx = 0;
    const interval = setInterval(() => {
      idx++;
      if (idx < phases.length) {
        setTelemetryPhase(phases[idx]);
        playSfx('scan');
      }
    }, 450);

    return () => clearInterval(interval);
  }, [isLoading, playSfx]);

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
          setAuthStep('idle');
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [lockoutRemaining]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || lockoutRemaining !== null || !username.trim() || !password) return;

    setErrorMessage('');
    setSuccessBanner('');
    setIsLoading(true);
    setAuthStep('authenticating');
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
        setAuthStep('granted');
        setTelemetryPhase('ACCESS GRANTED // INITIALIZING NEURAL HUD');
        playSfx('online');

        // Smooth cinematic transition after granting clearance
        setTimeout(() => {
          onLoginSuccess(data.user);
        }, 650);
      } else {
        playSfx('error');
        setAuthStep('denied');
        setErrorMessage(data.error || 'Authentication denied. Verify credentials.');
        if (data.locked && typeof data.remainingSeconds === 'number') {
          setLockoutRemaining(data.remainingSeconds);
        }
      }
    } catch (err) {
      playSfx('error');
      setAuthStep('denied');
      setErrorMessage('Security uplink connection failed. Please reattempt.');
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
        'relative flex min-h-svh w-full flex-col items-center justify-center p-4 overflow-hidden select-none',
        className
      )}
      {...props}
    >
      {/* 1. LAYERED FUTURISTIC BACKGROUND EFFECTS */}
      {/* Ambient Lighting & Core Glows */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_-10%,rgba(0,240,255,0.18),transparent)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_650px_at_50%_50%,rgba(6,182,212,0.1),transparent_70%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_bottom,rgba(2,6,23,0.8),transparent_60%)]"
        aria-hidden="true"
      />

      {/* Floating Animated Cyan Particles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className="absolute size-1 rounded-full bg-cyan-400 opacity-60 shadow-[0_0_8px_#00f0ff]"
            style={{
              left: p.left,
              top: p.top,
              animation: `jarvis-float ${p.duration} ease-in-out infinite`,
              animationDelay: p.delay,
            }}
          />
        ))}
      </div>

      {/* Slow-Rotating Concentric Holographic Reticles Behind Card */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-[680px] opacity-25"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 680 680"
          className="size-full animate-jarvis-radar text-cyan-500"
          fill="none"
        >
          <circle
            cx="340"
            cy="340"
            r="320"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="4 8"
            className="opacity-40"
          />
          <circle
            cx="340"
            cy="340"
            r="260"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="16 12 4 12"
            className="opacity-60"
          />
          <circle
            cx="340"
            cy="340"
            r="190"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="30 40"
            className="opacity-50"
          />
          <path
            d="M340 10 V40 M340 640 V670 M10 340 H40 M640 340 H670"
            stroke="currentColor"
            strokeWidth="1.5"
            className="opacity-70"
          />
        </svg>
      </div>

      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-[520px] opacity-20"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 520 520"
          className="size-full text-cyan-400"
          style={{ animation: 'jarvis-rotate-reverse 35s linear infinite' }}
          fill="none"
        >
          <circle
            cx="260"
            cy="260"
            r="240"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="2 10"
            className="opacity-40"
          />
          <circle
            cx="260"
            cy="260"
            r="170"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="8 8"
            className="opacity-50"
          />
        </svg>
      </div>

      {/* Holographic Ambient Telemetry Corner Accents */}
      <div
        className="pointer-events-none fixed top-6 left-6 hidden sm:flex items-center gap-2.5 font-mono text-[10px] tracking-widest text-cyan-400/60 uppercase"
        aria-hidden="true"
      >
        <span className="size-1.5 rounded-full bg-cyan-400 animate-ping" />
        <span>GATEWAY: LIVEKIT-NODE-01</span>
        <span className="text-slate-600">//</span>
        <span>PORT: 443 SECURE</span>
      </div>

      <div
        className="pointer-events-none fixed top-6 right-6 hidden sm:flex items-center gap-2.5 font-mono text-[10px] tracking-widest text-cyan-400/60 uppercase"
        aria-hidden="true"
      >
        <Radio className="size-3 text-cyan-400/80 animate-pulse" />
        <span>CIPHER: AES-256 GCM</span>
        <span className="text-slate-600">//</span>
        <span>LEVEL: 10 READY</span>
      </div>

      <div
        className="pointer-events-none fixed bottom-6 left-6 hidden sm:flex items-center gap-2 font-mono text-[10px] tracking-widest text-slate-500 uppercase"
        aria-hidden="true"
      >
        <Terminal className="size-3 text-cyan-500/70" />
        <span>JARVIS DEFENSE PROTOCOL ACTIVE</span>
      </div>

      <div
        className="pointer-events-none fixed bottom-6 right-6 hidden sm:flex items-center gap-2 font-mono text-[10px] tracking-widest text-slate-500 uppercase"
        aria-hidden="true"
      >
        <Cpu className="size-3 text-cyan-500/70" />
        <span>SYSTEM KERNEL v2.4</span>
      </div>

      {/* 2. CENTRAL AUTHENTICATION CARD */}
      <div
        className={cn(
          'relative z-10 w-full max-w-[430px] overflow-hidden rounded-3xl',
          'border border-cyan-500/35 bg-slate-950/80 p-6 sm:p-8',
          'backdrop-blur-3xl transition-all duration-500',
          'animate-jarvis-card-glow',
          authStep === 'granted'
            ? 'border-emerald-400/70 shadow-[0_0_80px_rgba(16,185,129,0.35)]'
            : authStep === 'denied'
              ? 'border-red-500/60 shadow-[0_0_70px_rgba(239,68,68,0.25)]'
              : 'shadow-[0_0_60px_-10px_rgba(0,240,255,0.22),0_25px_60px_-15px_rgba(0,0,0,0.9)]'
        )}
      >
        {/* Card Specular Top Rim Glow */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent"
          aria-hidden="true"
        />

        {/* Subtle Background Circuit Mesh */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.035] bg-[radial-gradient(#00f0ff_1px,transparent_1px)] [background-size:16px_16px]"
          aria-hidden="true"
        />

        {/* Laser Scanning Line during Authentication */}
        {isLoading && (
          <div
            className="pointer-events-none absolute inset-x-0 h-[2.5px] bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_20px_#00f0ff] animate-jarvis-laser-wipe z-30"
            aria-hidden="true"
          />
        )}

        {/* Futuristic Corner Tech Brackets with Glowing Nodes */}
        <span
          className="pointer-events-none absolute top-3 left-3 size-3.5 border-t-2 border-l-2 border-cyan-400/90 drop-shadow-[0_0_6px_rgba(0,240,255,0.8)]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute top-3 right-3 size-3.5 border-t-2 border-r-2 border-cyan-400/90 drop-shadow-[0_0_6px_rgba(0,240,255,0.8)]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute bottom-3 left-3 size-3.5 border-b-2 border-l-2 border-cyan-400/90 drop-shadow-[0_0_6px_rgba(0,240,255,0.8)]"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute right-3 bottom-3 size-3.5 border-r-2 border-b-2 border-cyan-400/90 drop-shadow-[0_0_6px_rgba(0,240,255,0.8)]"
          aria-hidden="true"
        />

        {/* Card Top Micro Header */}
        <div className="mb-4 flex items-center justify-between font-mono text-[9px] tracking-widest text-cyan-400/60 uppercase">
          <span className="flex items-center gap-1.5">
            <span className="size-1 rounded-full bg-cyan-400" />
            <span>TERMINAL // ACCESS GATEWAY</span>
          </span>
          <span className="text-slate-500">ID: SEC-10</span>
        </div>

        {/* Header with Glowing Shield & Clearance Reticle */}
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3.5 flex size-16 items-center justify-center">
            {/* Outer Rotating Dashed Ring */}
            <div
              className={cn(
                'absolute inset-0 rounded-2xl border border-dashed transition-all duration-300',
                isLoading
                  ? 'border-cyan-300 animate-spin'
                  : authStep === 'granted'
                    ? 'border-emerald-400/80'
                    : 'border-cyan-400/50 animate-jarvis-radar'
              )}
            />

            {/* Inner Shield Badge */}
            <div
              className={cn(
                'relative flex size-13 items-center justify-center rounded-2xl border transition-all duration-300',
                authStep === 'granted'
                  ? 'border-emerald-400/80 bg-emerald-950/50 shadow-[0_0_25px_rgba(16,185,129,0.5)]'
                  : authStep === 'denied'
                    ? 'border-red-500/80 bg-red-950/50 shadow-[0_0_25px_rgba(239,68,68,0.4)]'
                    : 'border-cyan-400/60 bg-gradient-to-b from-cyan-950/60 to-slate-950/80 shadow-[0_0_25px_rgba(0,240,255,0.3)]'
              )}
            >
              {authStep === 'granted' ? (
                <CheckCircle2 className="size-7 text-emerald-300 animate-in zoom-in-75 duration-300" />
              ) : isLoading ? (
                <Fingerprint className="size-7 text-cyan-300 animate-pulse" />
              ) : (
                <ShieldCheck className="size-7 text-cyan-300" />
              )}

              {/* Status Ping Beacon */}
              <span className="absolute -top-1 -right-1 flex size-3">
                <span
                  className={cn(
                    'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
                    authStep === 'granted'
                      ? 'bg-emerald-400'
                      : authStep === 'denied'
                        ? 'bg-red-400'
                        : 'bg-cyan-400'
                  )}
                />
                <span
                  className={cn(
                    'relative inline-flex size-3 rounded-full',
                    authStep === 'granted'
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : authStep === 'denied'
                        ? 'bg-red-400 shadow-[0_0_8px_#f87171]'
                        : 'bg-cyan-400 shadow-[0_0_8px_#00f0ff]'
                  )}
                />
              </span>
            </div>
          </div>

          {/* Clearance Level Label */}
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-950/40 px-3 py-0.5">
            <span className="size-1 rounded-full bg-cyan-400 shadow-[0_0_5px_#00f0ff]" />
            <h1 className="font-mono text-[11px] font-semibold tracking-[0.25em] text-cyan-300 uppercase">
              Security Clearance Level 10
            </h1>
          </div>

          {/* Main Title */}
          <h2 className="mt-2 text-2xl font-light tracking-wide text-slate-100 sm:text-[26px]">
            JARVIS Command Access
          </h2>
          <p className="mt-1 text-xs text-slate-400 max-w-xs">
            Enter administrative credentials to unlock voice protocol
          </p>
        </div>

        {/* Success Banner (e.g. from setup transition or auth granted) */}
        {authStep === 'granted' ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/50 bg-emerald-950/50 p-3 text-xs text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.25)] animate-in fade-in zoom-in-95 duration-200">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
            <span className="font-mono tracking-wide">
              CLEARANCE VERIFIED // ACCESS GRANTED
            </span>
          </div>
        ) : successBanner ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
            <span>{successBanner}</span>
          </div>
        ) : null}

        {/* Lockout Warning Banner */}
        {lockoutRemaining !== null && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-500/50 bg-red-950/50 p-3 text-xs text-red-200 shadow-[0_0_20px_rgba(239,68,68,0.3)] animate-pulse">
            <ShieldAlert className="size-4 shrink-0 text-red-400" />
            <span>
              Terminal locked. Security lockout active for{' '}
              <strong className="font-mono text-red-300">{lockoutRemaining}s</strong>.
            </span>
          </div>
        )}

        {/* General Error Banner */}
        {errorMessage && lockoutRemaining === null && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200 shadow-[0_0_15px_rgba(239,68,68,0.25)] animate-in fade-in slide-in-from-top-1 duration-200">
            <KeyRound className="size-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          {/* Operator Identifier Field */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="jarvis-username"
                className="flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-cyan-300/90 uppercase"
              >
                <User
                  className={cn(
                    'size-3.5 transition-colors duration-200',
                    focusedField === 'username' || username ? 'text-cyan-400' : 'text-slate-500'
                  )}
                />
                <span>Operator Identifier</span>
              </label>
              {username.trim().length > 0 && (
                <span className="font-mono text-[10px] text-cyan-400/70">READY</span>
              )}
            </div>

            <div
              className={cn(
                'group relative flex items-center rounded-xl border transition-all duration-300',
                focusedField === 'username'
                  ? 'border-cyan-400 bg-cyan-950/20 shadow-[0_0_20px_rgba(0,240,255,0.22)]'
                  : 'border-cyan-500/25 bg-black/60 hover:border-cyan-500/40'
              )}
            >
              {/* Left Active Glow Indicator */}
              <span
                className={cn(
                  'absolute left-0 top-2 bottom-2 w-0.5 rounded-r transition-all duration-300',
                  focusedField === 'username'
                    ? 'bg-cyan-400 shadow-[0_0_8px_#00f0ff]'
                    : 'bg-transparent'
                )}
              />

              <input
                id="jarvis-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  playSfx('keypress');
                  setUsername(e.target.value);
                }}
                onFocus={() => setFocusedField('username')}
                onBlur={() => setFocusedField(null)}
                disabled={isLoading || lockoutRemaining !== null}
                placeholder="Enter administrator username"
                className={cn(
                  'w-full bg-transparent px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-600',
                  'focus:outline-none disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />

              {username.trim().length > 0 && (
                <div className="pr-3 text-cyan-400/80">
                  <CheckCircle2 className="size-3.5" />
                </div>
              )}
            </div>
          </div>

          {/* Access Code / Password Field */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="jarvis-password"
                className="flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-cyan-300/90 uppercase"
              >
                <Lock
                  className={cn(
                    'size-3.5 transition-colors duration-200',
                    focusedField === 'password' || password ? 'text-cyan-400' : 'text-slate-500'
                  )}
                />
                <span>Access Code / Password</span>
              </label>
              {password.length > 0 && (
                <span className="font-mono text-[10px] text-cyan-400/70">ENCRYPTED</span>
              )}
            </div>

            <div
              className={cn(
                'group relative flex items-center rounded-xl border transition-all duration-300',
                focusedField === 'password'
                  ? 'border-cyan-400 bg-cyan-950/20 shadow-[0_0_20px_rgba(0,240,255,0.22)]'
                  : 'border-cyan-500/25 bg-black/60 hover:border-cyan-500/40'
              )}
            >
              {/* Left Active Glow Indicator */}
              <span
                className={cn(
                  'absolute left-0 top-2 bottom-2 w-0.5 rounded-r transition-all duration-300',
                  focusedField === 'password'
                    ? 'bg-cyan-400 shadow-[0_0_8px_#00f0ff]'
                    : 'bg-transparent'
                )}
              />

              <input
                id="jarvis-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  playSfx('keypress');
                  setPassword(e.target.value);
                }}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                disabled={isLoading || lockoutRemaining !== null}
                placeholder="••••••••••••"
                className={cn(
                  'w-full bg-transparent py-2.5 pr-10 pl-3.5 font-mono text-sm text-slate-100 placeholder:text-slate-600',
                  'focus:outline-none disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />

              <button
                type="button"
                onClick={() => {
                  playSfx('toggle');
                  setShowPassword((prev) => !prev);
                }}
                tabIndex={0}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 p-1 text-slate-500 transition-colors hover:text-cyan-300 focus-visible:text-cyan-300 focus-visible:outline-none"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {/* Persistent Authorization Option */}
          <div className="flex items-center justify-between pt-1">
            <label className="group flex cursor-pointer items-center gap-2.5 select-none">
              <div className="relative flex items-center justify-center">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => {
                    playSfx('toggle');
                    setRememberMe(e.target.checked);
                  }}
                  className="peer sr-only"
                />
                <div
                  className={cn(
                    'size-4 rounded border transition-all duration-200',
                    'border-cyan-500/40 bg-black/60',
                    'peer-checked:border-cyan-400 peer-checked:bg-cyan-500/30 peer-checked:shadow-[0_0_8px_#00f0ff]',
                    'peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-400/50'
                  )}
                >
                  {rememberMe && (
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      className="size-full p-0.5 text-cyan-300"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="3 8 6 11 13 4" />
                    </svg>
                  )}
                </div>
              </div>
              <div className="flex flex-col">
                <span className="font-mono text-xs text-slate-300 group-hover:text-cyan-200 transition-colors">
                  Persistent Authorization (30 Days)
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  Secure 256-bit encrypted token
                </span>
              </div>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!isFormValid || isLoading}
            className={cn(
              'group relative mt-2 flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl py-3.5 px-6',
              'border font-mono text-xs font-bold tracking-[0.22em] uppercase transition-all duration-300',
              authStep === 'granted'
                ? 'border-emerald-400 bg-emerald-500/30 text-emerald-200 shadow-[0_0_30px_rgba(16,185,129,0.5)]'
                : isFormValid && !isLoading
                  ? 'border-cyan-400/80 bg-gradient-to-r from-cyan-500/20 via-cyan-400/25 to-teal-500/20 text-cyan-100 shadow-[0_0_25px_rgba(0,240,255,0.3)] hover:scale-[1.015] hover:border-cyan-300 hover:bg-cyan-500/30 hover:text-white hover:shadow-[0_0_35px_rgba(0,240,255,0.5)] active:scale-[0.985]'
                  : 'cursor-not-allowed border-white/5 bg-white/5 text-slate-600'
            )}
          >
            {/* Shimmer sweep effect */}
            {isFormValid && !isLoading && (
              <span
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-cyan-400/25 to-transparent transition-transform duration-1000 group-hover:translate-x-full"
                aria-hidden="true"
              />
            )}

            {authStep === 'granted' ? (
              <>
                <CheckCircle2 className="size-4.5 text-emerald-300" />
                <span>ACCESS AUTHORIZED</span>
              </>
            ) : isLoading ? (
              <>
                <Loader2 className="size-4.5 animate-spin text-cyan-300" />
                <span className="font-mono text-[11px] tracking-widest text-cyan-200">
                  {telemetryPhase}
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="size-4.5 text-cyan-400 transition-transform duration-300 group-hover:scale-110" />
                <span>VERIFY SECURITY CLEARANCE</span>
              </>
            )}
          </button>
        </form>

        {/* Bottom Security Protocol Footer */}
        <div className="mt-6 flex items-center justify-between border-t border-cyan-500/20 pt-4 font-mono text-[10px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="size-1 rounded-full bg-cyan-400" />
            <span>PROTOCOL: AES-256 GCM</span>
          </span>
          <span className="text-cyan-400/80 tracking-wider">CLEARANCE: REQUIRED</span>
        </div>
      </div>
    </div>
  );
}
