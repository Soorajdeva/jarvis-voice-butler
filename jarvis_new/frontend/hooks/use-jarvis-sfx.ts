'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type SfxType =
  | 'online'
  | 'success'
  | 'click'
  | 'directive'
  | 'error'
  | 'toggle'
  | 'keypress'
  | 'scan'
  | 'reminder_chime';

const STORAGE_KEY = 'jarvis_sfx_enabled';
const REMINDER_SFX_KEY = 'jarvis_reminder_sfx_enabled';
const REMINDER_VOLUME_KEY = 'jarvis_reminder_volume';

export function useJarvisSfx() {
  const [isSfxEnabled, setIsSfxEnabled] = useState<boolean>(true);
  const [isReminderSoundEnabled, setIsReminderSoundEnabled] = useState<boolean>(true);
  const [reminderVolume, setReminderVolumeState] = useState<number>(0.7);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Load persistence preferences from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored !== null) {
        setIsSfxEnabled(stored === 'true');
      }

      const storedReminderSfx = localStorage.getItem(REMINDER_SFX_KEY);
      if (storedReminderSfx !== null) {
        setIsReminderSoundEnabled(storedReminderSfx === 'true');
      }

      const storedVol = localStorage.getItem(REMINDER_VOLUME_KEY);
      if (storedVol !== null) {
        const parsed = parseFloat(storedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          setReminderVolumeState(parsed);
        }
      }
    } catch {
      // Ignore localStorage read errors in restricted contexts
    }
  }, []);

  const toggleSfx = useCallback(() => {
    setIsSfxEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore localStorage write errors
      }
      return next;
    });
  }, []);

  const setReminderSoundEnabled = useCallback((enabled: boolean) => {
    setIsReminderSoundEnabled(enabled);
    try {
      localStorage.setItem(REMINDER_SFX_KEY, String(enabled));
    } catch {
      // Ignore localStorage write errors
    }
  }, []);

  const toggleReminderSound = useCallback(() => {
    setIsReminderSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(REMINDER_SFX_KEY, String(next));
      } catch {
        // Ignore localStorage write errors
      }
      return next;
    });
  }, []);

  const setReminderVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    setReminderVolumeState(clamped);
    try {
      localStorage.setItem(REMINDER_VOLUME_KEY, String(clamped));
    } catch {
      // Ignore localStorage write errors
    }
  }, []);

  // Initialize or resume Web Audio Context lazily
  const getAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;

    if (!audioCtxRef.current) {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxClass) return null;
      audioCtxRef.current = new AudioCtxClass();
    }

    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }

    return audioCtxRef.current;
  }, []);

  // Pre-unlock AudioContext on first user interaction
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const unlockAudio = () => {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
    };

    window.addEventListener('click', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });

    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, [getAudioContext]);

  const playSfx = useCallback(
    (type: SfxType) => {
      if (!isSfxEnabled) return;

      const ctx = getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);

      switch (type) {
        case 'online': {
          // Ascending cybernetic chime: C5 (523Hz) -> E5 (659Hz) -> G5 (784Hz) -> C6 (1046Hz)
          const freqs = [523.25, 659.25, 783.99, 1046.5];
          masterGain.gain.setValueAtTime(0.08, now);

          freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const noteGain = ctx.createGain();
            const noteStart = now + idx * 0.07;
            const noteDuration = 0.22;

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, noteStart);

            noteGain.gain.setValueAtTime(0, noteStart);
            noteGain.gain.linearRampToValueAtTime(0.3, noteStart + 0.015);
            noteGain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDuration);

            osc.connect(noteGain);
            noteGain.connect(masterGain);

            osc.start(noteStart);
            osc.stop(noteStart + noteDuration);
          });
          break;
        }

        case 'success': {
          // Pristine harmonic chord ping: 880Hz + 1320Hz with soft exponential decay
          masterGain.gain.setValueAtTime(0.07, now);
          const freqs = [880, 1320];

          freqs.forEach((freq) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const duration = 0.28;

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 1.05, now + 0.08);

            gain.gain.setValueAtTime(0.25, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

            osc.connect(gain);
            gain.connect(masterGain);

            osc.start(now);
            osc.stop(now + duration);
          });
          break;
        }

        case 'directive': {
          // Fast futuristic cybernetic pulse sweep: 600Hz -> 1250Hz
          masterGain.gain.setValueAtTime(0.09, now);
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          const duration = 0.12;

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(600, now);
          osc.frequency.exponentialRampToValueAtTime(1250, now + duration);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(950, now);
          filter.Q.setValueAtTime(2.5, now);

          gain.gain.setValueAtTime(0.3, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(masterGain);

          osc.start(now);
          osc.stop(now + duration);
          break;
        }

        case 'click': {
          // Tactile cyber click: 1600Hz -> 800Hz in 20ms
          masterGain.gain.setValueAtTime(0.06, now);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const duration = 0.025;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(1600, now);
          osc.frequency.exponentialRampToValueAtTime(800, now + duration);

          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(now);
          osc.stop(now + duration);
          break;
        }

        case 'toggle': {
          // Subtle mode switch pip: 750Hz -> 920Hz in 40ms
          masterGain.gain.setValueAtTime(0.06, now);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const duration = 0.045;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(750, now);
          osc.frequency.exponentialRampToValueAtTime(920, now + duration);

          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(now);
          osc.stop(now + duration);
          break;
        }

        case 'keypress': {
          // High-frequency subtle cyber tick for typing
          masterGain.gain.setValueAtTime(0.025, now);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const duration = 0.015;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(2200 + Math.random() * 400, now);
          osc.frequency.exponentialRampToValueAtTime(900, now + duration);

          gain.gain.setValueAtTime(0.18, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(now);
          osc.stop(now + duration);
          break;
        }

        case 'scan': {
          // Futuristic radar ping / decrypting telemetry pip
          masterGain.gain.setValueAtTime(0.05, now);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const duration = 0.06;

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1400, now);
          osc.frequency.exponentialRampToValueAtTime(2100, now + duration);

          gain.gain.setValueAtTime(0.22, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(now);
          osc.stop(now + duration);
          break;
        }

        case 'reminder_chime': {
          // Soft digital resonance: Ascending Triad (E5 -> G#5 -> B5) with crystalline shimmer
          const effectiveVol = isReminderSoundEnabled ? reminderVolume : 0;
          if (effectiveVol <= 0) break;

          masterGain.gain.setValueAtTime(0.08 * effectiveVol, now);

          // Warm lowpass filter to remove harshness
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(2500, now);
          filter.Q.setValueAtTime(1.2, now);
          filter.connect(masterGain);

          const notes = [
            { freq: 659.25, offset: 0.0, duration: 0.32, gainVal: 0.22, shimmer: 1318.5 },
            { freq: 830.61, offset: 0.065, duration: 0.3, gainVal: 0.24, shimmer: 1661.2 },
            { freq: 987.77, offset: 0.13, duration: 0.28, gainVal: 0.26, shimmer: 1975.5 },
          ];

          notes.forEach(({ freq, offset, duration, gainVal, shimmer }) => {
            const noteStart = now + offset;

            // Fundamental warm tone
            const osc = ctx.createOscillator();
            const noteGain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, noteStart);
            osc.frequency.exponentialRampToValueAtTime(freq * 1.015, noteStart + duration * 0.4);

            noteGain.gain.setValueAtTime(0, noteStart);
            noteGain.gain.linearRampToValueAtTime(gainVal, noteStart + 0.015);
            noteGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);

            osc.connect(noteGain);
            noteGain.connect(filter);

            osc.start(noteStart);
            osc.stop(noteStart + duration);

            // Crystalline overtone shimmer
            const overtoneOsc = ctx.createOscillator();
            const overtoneGain = ctx.createGain();

            overtoneOsc.type = 'sine';
            overtoneOsc.frequency.setValueAtTime(shimmer, noteStart);

            overtoneGain.gain.setValueAtTime(0, noteStart);
            overtoneGain.gain.linearRampToValueAtTime(gainVal * 0.16, noteStart + 0.01);
            overtoneGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration * 0.75);

            overtoneOsc.connect(overtoneGain);
            overtoneGain.connect(filter);

            overtoneOsc.start(noteStart);
            overtoneOsc.stop(noteStart + duration * 0.75);
          });
          break;
        }

        case 'error': {
          // Subtle low warning alert: 220Hz downward drop
          masterGain.gain.setValueAtTime(0.08, now);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const duration = 0.22;

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.linearRampToValueAtTime(180, now + duration);

          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(450, now);

          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(masterGain);

          osc.start(now);
          osc.stop(now + duration);
          break;
        }
      }
    },
    [isSfxEnabled, isReminderSoundEnabled, reminderVolume, getAudioContext]
  );

  // Dedicated helper to trigger the cinematic reminder chime
  const playReminderChime = useCallback(
    (forcedVolume?: number) => {
      if (!isSfxEnabled) return;
      if (forcedVolume === undefined && !isReminderSoundEnabled) return;

      const ctx = getAudioContext();
      if (!ctx) return;

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const effectiveVol = forcedVolume !== undefined ? forcedVolume : reminderVolume;
      if (effectiveVol <= 0) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.08 * effectiveVol, now);
      masterGain.connect(ctx.destination);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2500, now);
      filter.Q.setValueAtTime(1.2, now);
      filter.connect(masterGain);

      const notes = [
        { freq: 659.25, offset: 0.0, duration: 0.32, gainVal: 0.22, shimmer: 1318.5 },
        { freq: 830.61, offset: 0.065, duration: 0.3, gainVal: 0.24, shimmer: 1661.2 },
        { freq: 987.77, offset: 0.13, duration: 0.28, gainVal: 0.26, shimmer: 1975.5 },
      ];

      notes.forEach(({ freq, offset, duration, gainVal, shimmer }) => {
        const noteStart = now + offset;

        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, noteStart);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.015, noteStart + duration * 0.4);

        noteGain.gain.setValueAtTime(0, noteStart);
        noteGain.gain.linearRampToValueAtTime(gainVal, noteStart + 0.015);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);

        osc.connect(noteGain);
        noteGain.connect(filter);

        osc.start(noteStart);
        osc.stop(noteStart + duration);

        const overtoneOsc = ctx.createOscillator();
        const overtoneGain = ctx.createGain();

        overtoneOsc.type = 'sine';
        overtoneOsc.frequency.setValueAtTime(shimmer, noteStart);

        overtoneGain.gain.setValueAtTime(0, noteStart);
        overtoneGain.gain.linearRampToValueAtTime(gainVal * 0.16, noteStart + 0.01);
        overtoneGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration * 0.75);

        overtoneOsc.connect(overtoneGain);
        overtoneGain.connect(filter);

        overtoneOsc.start(noteStart);
        overtoneOsc.stop(noteStart + duration * 0.75);
      });
    },
    [isSfxEnabled, isReminderSoundEnabled, reminderVolume, getAudioContext]
  );

  return {
    isSfxEnabled,
    toggleSfx,
    isReminderSoundEnabled,
    toggleReminderSound,
    setReminderSoundEnabled,
    reminderVolume,
    setReminderVolume,
    playReminderChime,
    playSfx,
  };
}
