'use client';

import '../styles/base.css';
import '../styles/buttons.css';
import { selectFullscreen, usePlayer } from '@videojs/react';
import { FaRegWindowMaximize, FaRegWindowRestore } from 'react-icons/fa';

import { Button } from '@/components/videojs/ui/button';
import { ButtonTooltip } from '@/components/videojs/ui/button-tooltip';
import { cn } from '@/lib/resolve-class-name';

export interface TheatreButtonProps {
  active: boolean;
  onToggle: () => void;
}

// App-specific: widens the player and hides the course sidebar (desktop only, not in fullscreen)
export function TheatreButton({ active, onToggle }: TheatreButtonProps) {
  const fullscreen = usePlayer(selectFullscreen);
  if (fullscreen?.isFullscreen) return null;
  const label = active ? 'Exit theatre mode' : 'Theatre mode';

  return (
    <ButtonTooltip side="top" label={label}>
      <Button type="button" onClick={onToggle} aria-label={label} aria-pressed={active} className={cn('media-theatre-button', 'max-lg:hidden')}>
        {active ? <FaRegWindowRestore className="media-button-icon" /> : <FaRegWindowMaximize className="media-button-icon" />}
      </Button>
    </ButtonTooltip>
  );
}
