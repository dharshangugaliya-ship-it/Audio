import type { ThemeMode } from '../types/audio';

interface DesktopBackdropProps {
  theme: ThemeMode;
  isDesktop?: boolean;
}

const WARM_BACKDROP_SRC = '/src/assets/images/audio_desktop_warm_1797746704422.jpg';
const DARK_BACKDROP_SRC = '/src/assets/images/audio_desktop_dark_1797746702492.jpg';

export function DesktopBackdrop({ theme, isDesktop = false }: DesktopBackdropProps) {
  if (isDesktop) {
    return null;
  }
  const src = theme === 'dark' ? DARK_BACKDROP_SRC : WARM_BACKDROP_SRC;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden bg-[var(--audio-canvas)] select-none pointer-events-none"
    >
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover opacity-90 transition-opacity duration-300"
      />
      <div className="absolute inset-0 bg-[var(--audio-scrim)]" />
    </div>
  );
}
