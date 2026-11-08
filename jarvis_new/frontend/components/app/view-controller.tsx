'use client';

import { useCallback, useState } from 'react';
import { useTheme } from 'next-themes';
import { AnimatePresence, type MotionProps, motion } from 'motion/react';
import { useSessionContext } from '@livekit/components-react';
import type { AppConfig } from '@/app-config';
import { AgentSessionView_01 } from '@/components/agents-ui/blocks/agent-session-view-01';
import { JarvisChangePasswordModal } from '@/components/app/jarvis-change-password-modal';
import { JarvisLoginView } from '@/components/app/jarvis-login-view';
import { JarvisSetupView } from '@/components/app/jarvis-setup-view';
import { WelcomeView } from '@/components/app/welcome-view';

const MotionSetupView = motion.create(JarvisSetupView);
const MotionLoginView = motion.create(JarvisLoginView);
const MotionWelcomeView = motion.create(WelcomeView);
const MotionSessionView = motion.create(AgentSessionView_01);

const VIEW_MOTION_PROPS: MotionProps = {
  variants: {
    visible: {
      opacity: 1,
    },
    hidden: {
      opacity: 0,
    },
  },
  initial: 'hidden',
  animate: 'visible',
  exit: 'hidden',
  transition: {
    duration: 0.5,
    ease: 'linear' as const,
  },
};

interface ViewControllerProps {
  appConfig: AppConfig;
  initialAuthenticated?: boolean;
  initialSetupRequired?: boolean;
  initialUser?: { username: string } | null;
}

export function ViewController({
  appConfig,
  initialAuthenticated = false,
  initialSetupRequired = false,
}: ViewControllerProps) {
  const [isSetupRequired, setIsSetupRequired] = useState<boolean>(initialSetupRequired);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(initialAuthenticated);
  const [registeredUsername, setRegisteredUsername] = useState<string>('');
  const [loginSuccessBanner, setLoginSuccessBanner] = useState<string>('');
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);

  const { isConnected, start, end } = useSessionContext();
  const { resolvedTheme } = useTheme();

  // Handle first-time setup completion
  const handleSetupComplete = useCallback((username: string) => {
    setRegisteredUsername(username);
    setLoginSuccessBanner(
      'Master administrator configured. Enter access code to unlock command terminal.'
    );
    setIsSetupRequired(false);
    setIsAuthenticated(false);
  }, []);

  // Handle login completion
  const handleLoginSuccess = useCallback(() => {
    setIsAuthenticated(true);
    setLoginSuccessBanner('');
  }, []);

  // Handle terminal lock / logout
  const handleLogout = useCallback(async () => {
    try {
      if (isConnected) {
        end();
      }
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setIsAuthenticated(false);
    }
  }, [isConnected, end]);

  return (
    <>
      <AnimatePresence mode="wait">
        {/* State 1: First-Time Administrator Commissioning */}
        {isSetupRequired && (
          <MotionSetupView
            key="setup-view"
            {...VIEW_MOTION_PROPS}
            onSetupComplete={handleSetupComplete}
          />
        )}

        {/* State 2: Secure Command Access Login Gateway */}
        {!isSetupRequired && !isAuthenticated && (
          <MotionLoginView
            key="login-view"
            {...VIEW_MOTION_PROPS}
            initialUsername={registeredUsername}
            initialSuccessBanner={loginSuccessBanner}
            onLoginSuccess={handleLoginSuccess}
          />
        )}

        {/* State 3: Welcome View (Authenticated, Standby) */}
        {!isSetupRequired && isAuthenticated && !isConnected && (
          <MotionWelcomeView
            key="welcome"
            {...VIEW_MOTION_PROPS}
            startButtonText={appConfig.startButtonText}
            onStartCall={start}
            onLogout={handleLogout}
            onChangePassword={() => setIsChangePasswordOpen(true)}
          />
        )}

        {/* State 4: Session View (Authenticated, Connected Voice HUD) */}
        {!isSetupRequired && isAuthenticated && isConnected && (
          <MotionSessionView
            key="session-view"
            {...VIEW_MOTION_PROPS}
            supportsChatInput={appConfig.supportsChatInput}
            supportsVideoInput={appConfig.supportsVideoInput}
            supportsScreenShare={appConfig.supportsScreenShare}
            isPreConnectBufferEnabled={appConfig.isPreConnectBufferEnabled}
            audioVisualizerType={appConfig.audioVisualizerType}
            audioVisualizerColor={
              resolvedTheme === 'dark'
                ? appConfig.audioVisualizerColorDark
                : appConfig.audioVisualizerColor
            }
            audioVisualizerColorShift={appConfig.audioVisualizerColorShift}
            audioVisualizerBarCount={appConfig.audioVisualizerBarCount}
            audioVisualizerGridRowCount={appConfig.audioVisualizerGridRowCount}
            audioVisualizerGridColumnCount={appConfig.audioVisualizerGridColumnCount}
            audioVisualizerRadialBarCount={appConfig.audioVisualizerRadialBarCount}
            audioVisualizerRadialRadius={appConfig.audioVisualizerRadialRadius}
            audioVisualizerWaveLineWidth={appConfig.audioVisualizerWaveLineWidth}
            onLogout={handleLogout}
            onChangePassword={() => setIsChangePasswordOpen(true)}
            className="relative flex min-h-svh w-full flex-col"
          />
        )}
      </AnimatePresence>

      {/* Password Change Dialog */}
      <JarvisChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </>
  );
}
