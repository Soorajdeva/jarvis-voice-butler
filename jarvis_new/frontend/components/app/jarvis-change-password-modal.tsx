'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useJarvisSfx } from '@/hooks/use-jarvis-sfx';
import { cn } from '@/lib/shadcn/utils';

interface JarvisChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function JarvisChangePasswordModal({ isOpen, onClose }: JarvisChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const { playSfx } = useJarvisSfx();

  // Reset form when modal opens or closes
  useEffect(() => {
    if (!isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage('');
      setSuccessMessage('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    }
  }, [isOpen]);

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  // Strength check for new password
  const strength = useMemo(() => {
    if (!newPassword) {
      return { score: 0, label: 'Awaiting Input', color: 'bg-slate-700' };
    }
    let score = 0;
    if (newPassword.length >= 8) score += 1;
    if (newPassword.length >= 12) score += 1;
    if (/[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword)) score += 1;
    if (/[0-9]/.test(newPassword)) score += 1;
    if (/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword)) score += 1;

    if (newPassword.length < 8) {
      return { score: 1, label: 'Too Short (Min 8 Chars)', color: 'bg-red-500' };
    }
    if (score <= 2) {
      return { score: 2, label: 'Weak', color: 'bg-amber-500' };
    }
    if (score <= 3) {
      return { score: 3, label: 'Moderate', color: 'bg-cyan-500' };
    }
    return { score: 4, label: 'Cryptographic Grade', color: 'bg-emerald-400' };
  }, [newPassword]);

  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const isFormValid =
    currentPassword.length > 0 && newPassword.length >= 8 && passwordsMatch && !isLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) return;

    setErrorMessage('');
    setSuccessMessage('');
    setIsLoading(true);
    playSfx('click');

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        playSfx('online');
        setSuccessMessage('Master password updated successfully.');
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        playSfx('error');
        setErrorMessage(data.error || 'Failed to update password.');
      }
    } catch (err) {
      playSfx('error');
      setErrorMessage('Network connection lost while updating credentials.');
      console.error('Password change error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={() => !isLoading && onClose()}
      />

      {/* Modal Dialog */}
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-cyan-500/30 bg-black/90 p-6 shadow-[0_0_50px_rgba(0,240,255,0.2)] backdrop-blur-2xl sm:p-7">
        {/* Corner Accents */}
        <span className="pointer-events-none absolute top-3 left-3 size-3 border-t-2 border-l-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute top-3 right-3 size-3 border-t-2 border-r-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute bottom-3 left-3 size-3 border-b-2 border-l-2 border-cyan-400/80" />
        <span className="pointer-events-none absolute right-3 bottom-3 size-3 border-r-2 border-b-2 border-cyan-400/80" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyan-500/15 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-950/40 text-cyan-300">
              <KeyRound className="size-4" />
            </div>
            <div>
              <h2 className="font-mono text-xs tracking-wider text-cyan-400 uppercase">
                Security Credentials
              </h2>
              <p className="text-sm font-light text-slate-100">Update Master Access Code</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-950/40 p-2.5 text-xs text-red-200">
            <ShieldAlert className="size-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success Banner */}
        {successMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
          {/* Current Password */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="current-password"
              className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-cyan-300/80 uppercase"
            >
              <Lock className="size-3 text-cyan-400" />
              <span>Current Master Password</span>
            </label>
            <div className="relative flex items-center">
              <input
                id="current-password"
                type={showCurrentPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={isLoading}
                placeholder="Enter current password"
                className="w-full rounded-xl border border-cyan-500/20 bg-black/60 px-3 py-2 pr-9 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 text-slate-500 hover:text-cyan-300"
              >
                {showCurrentPassword ? (
                  <EyeOff className="size-3.5" />
                ) : (
                  <Eye className="size-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="new-password"
              className="flex items-center justify-between font-mono text-[10px] tracking-wider text-cyan-300/80 uppercase"
            >
              <span className="flex items-center gap-1.5">
                <Lock className="size-3 text-cyan-400" />
                <span>New Master Password</span>
              </span>
              <span className="text-[9px] text-slate-500">Min 8 chars</span>
            </label>
            <div className="relative flex items-center">
              <input
                id="new-password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={isLoading}
                placeholder="Enter new master password"
                className="w-full rounded-xl border border-cyan-500/20 bg-black/60 px-3 py-2 pr-9 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 text-slate-500 hover:text-cyan-300"
              >
                {showNewPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </button>
            </div>

            {/* Strength meter */}
            {newPassword.length > 0 && (
              <div className="mt-1 flex flex-col gap-1">
                <div className="flex items-center justify-between font-mono text-[9px]">
                  <span className="text-slate-400">Strength:</span>
                  <span className="font-semibold text-cyan-300">{strength.label}</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={cn(
                        'h-0.5 rounded-full transition-all duration-300',
                        step <= strength.score ? strength.color : 'bg-slate-800'
                      )}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Confirm New Password */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="confirm-new-password"
              className="flex items-center justify-between font-mono text-[10px] tracking-wider text-cyan-300/80 uppercase"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="size-3 text-cyan-400" />
                <span>Confirm New Password</span>
              </span>
              {passwordsMatch && (
                <span className="flex items-center gap-1 text-[9px] text-emerald-400">
                  <Check className="size-2.5" /> Matched
                </span>
              )}
              {passwordsMismatch && <span className="text-[9px] text-red-400">Mismatch</span>}
            </label>
            <div className="relative flex items-center">
              <input
                id="confirm-new-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isLoading}
                placeholder="Confirm new password"
                className={cn(
                  'w-full rounded-xl border px-3 py-2 pr-9 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none',
                  passwordsMismatch
                    ? 'border-red-500/50 bg-black/60 focus:border-red-400'
                    : 'border-cyan-500/20 bg-black/60 focus:border-cyan-400'
                )}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 text-slate-500 hover:text-cyan-300"
              >
                {showConfirmPassword ? (
                  <EyeOff className="size-3.5" />
                ) : (
                  <Eye className="size-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Modal Buttons */}
          <div className="mt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="rounded-xl border border-white/10 px-3.5 py-2 font-mono text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFormValid || isLoading}
              className={cn(
                'flex items-center gap-1.5 rounded-xl border px-4 py-2 font-mono text-xs font-bold uppercase transition-all',
                isFormValid && !isLoading
                  ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)] hover:bg-cyan-500/30 hover:text-white'
                  : 'cursor-not-allowed border-white/5 bg-white/5 text-slate-600'
              )}
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin text-cyan-300" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
