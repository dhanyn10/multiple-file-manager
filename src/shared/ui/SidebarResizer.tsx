import type { KeyboardEvent, MouseEvent } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes } from '@fortawesome/free-solid-svg-icons';

interface SidebarResizerProps {
  readonly ariaLabel: string;
  readonly showResizeButtons: boolean;
  readonly onMouseDown: (event: MouseEvent) => void;
  readonly onResizeByKeyboard: (delta: number) => void;
  readonly onCloseResizeButtons: () => void;
  readonly onResizeCloseHover: (isHovered: boolean) => void;
}

export default function SidebarResizer({
  ariaLabel,
  showResizeButtons,
  onMouseDown,
  onResizeByKeyboard,
  onCloseResizeButtons,
  onResizeCloseHover,
}: SidebarResizerProps) {
  const handleResizerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    onResizeByKeyboard(event.key === 'ArrowLeft' ? 10 : -10);
  };

  return (
    <div className="absolute top-0 left-0 -ml-2 w-4 h-full z-30 flex items-center justify-center">
      <button
        type="button"
        onMouseDown={onMouseDown}
        onKeyDown={handleResizerKeyDown}
        aria-label={ariaLabel}
        title="Resize sidebar"
        className="absolute inset-0 w-full h-full cursor-col-resize"
      />
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onCloseResizeButtons(); }}
        onMouseEnter={() => onResizeCloseHover(true)}
        onMouseLeave={() => onResizeCloseHover(false)}
        className={`relative z-10 bg-red-500 text-white hover:bg-red-600 rounded-full w-4 h-4 flex items-center justify-center transition-opacity duration-200 ${showResizeButtons ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        aria-label="Close resize controls"
        title="Close resize controls"
      >
        <FontAwesomeIcon icon={faTimes} className="w-2 h-2" />
      </button>
    </div>
  );
}
