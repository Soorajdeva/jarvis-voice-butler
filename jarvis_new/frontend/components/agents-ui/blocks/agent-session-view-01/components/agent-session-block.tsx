'use client';

import React from 'react';
import { JarvisCommandCenter } from '@/components/app/jarvis-command-center';
import { cn } from '@/lib/shadcn/utils';

interface FadeProps {
  top?: boolean;
  bottom?: boolean;
  className?: string;
}

export function Fade({ top = false, bottom = false, className }: FadeProps) {
  return (
    <div
      className={cn(
        'from-background pointer-events-none h-4 bg-linear-to-b to-transparent',
        top && 'bg-linear-to-b',
        bottom && 'bg-linear-to-t',
        className
      )}
    />
  );
}

export interface AgentSessionView_01Props {
  /**
   * Theme mode forwarded to the aura visualizer.
   */
  themeMode?: 'dark' | 'light';
  /**
   * Message shown above the controls before the first chat message is sent.
   */
  preConnectMessage?: string;
  /**
   * Enables or disables the chat toggle and transcript input controls.
   */
  supportsChatInput?: boolean;
  /**
   * Enables or disables camera controls in the bottom control bar.
   */
  supportsVideoInput?: boolean;
  /**
   * Enables or disables screen sharing controls in the bottom control bar.
   */
  supportsScreenShare?: boolean;
  /**
   * Shows a pre-connect buffer state with a shimmer message before messages appear.
   */
  isPreConnectBufferEnabled?: boolean;

  /** Selects the visualizer style rendered in the main tile area. */
  audioVisualizerType?: 'bar' | 'wave' | 'grid' | 'radial' | 'aura';
  /** Primary hex color used by supported audio visualizer variants. */
  audioVisualizerColor?: `#${string}`;
  /** Hue shift intensity used by certain visualizers. */
  audioVisualizerColorShift?: number;
  /** Number of bars to render when `audioVisualizerType` is `bar`. */
  audioVisualizerBarCount?: number;
  /** Number of rows in the visualizer when `audioVisualizerType` is `grid`. */
  audioVisualizerGridRowCount?: number;
  /** Number of columns in the visualizer when `audioVisualizerType` is `grid`. */
  audioVisualizerGridColumnCount?: number;
  /** Number of radial bars when `audioVisualizerType` is `radial`. */
  audioVisualizerRadialBarCount?: number;
  /** Base radius of the radial visualizer when `audioVisualizerType` is `radial`. */
  audioVisualizerRadialRadius?: number;
  /** Stroke width of the wave path when `audioVisualizerType` is `wave`. */
  audioVisualizerWaveLineWidth?: number;
  /** Callback invoked when the user clicks 'Lock Terminal' to log out. */
  onLogout?: () => void;
  /** Callback invoked when the user clicks 'KEY' to change credentials. */
  onChangePassword?: () => void;
  /** Optional class name merged onto the outer `<section>` container. */
  className?: string;
}

const CUSTOM_PROP_KEYS = new Set<string>([
  'themeMode',
  'preConnectMessage',
  'supportsChatInput',
  'supportsVideoInput',
  'supportsScreenShare',
  'isPreConnectBufferEnabled',
  'audioVisualizerType',
  'audioVisualizerColor',
  'audioVisualizerColorShift',
  'audioVisualizerBarCount',
  'audioVisualizerGridRowCount',
  'audioVisualizerGridColumnCount',
  'audioVisualizerRadialBarCount',
  'audioVisualizerRadialRadius',
  'audioVisualizerWaveLineWidth',
  'onLogout',
  'onChangePassword',
]);

export function AgentSessionView_01({
  audioVisualizerType,
  audioVisualizerColor,
  audioVisualizerColorShift,
  supportsVideoInput,
  supportsScreenShare,
  onLogout,
  onChangePassword,
  className,
  ref,
  ...restProps
}: React.ComponentProps<'section'> & AgentSessionView_01Props) {
  // Filter out non-DOM props before spreading onto the <section> element
  const domProps = Object.fromEntries(
    Object.entries(restProps).filter(([key]) => !CUSTOM_PROP_KEYS.has(key))
  );

  return (
    <section
      ref={ref}
      className={cn('relative z-10 flex min-h-svh w-full flex-col', className)}
      {...domProps}
    >
      <JarvisCommandCenter
        audioVisualizerType={audioVisualizerType}
        audioVisualizerColor={audioVisualizerColor}
        audioVisualizerColorShift={audioVisualizerColorShift}
        supportsVideoInput={supportsVideoInput}
        supportsScreenShare={supportsScreenShare}
        onLogout={onLogout}
        onChangePassword={onChangePassword}
      />
    </section>
  );
}
