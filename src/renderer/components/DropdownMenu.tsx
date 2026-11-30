import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { IconComponent } from '../icons';

type MenuItemProps = {
  /** A Lucide icon, or an image URL for a brand icon (e.g. the Google Workspace ones). */
  icon: IconComponent | string;
  label: string;
  disabled?: boolean;
  danger?: boolean;
  trailing?: ReactNode;
  /** For a row that opens a side panel: whether that panel is showing. */
  expanded?: boolean;
  onClick?: () => void;
};

export function MenuItem({ icon: Icon, label, disabled = false, danger = false, trailing, expanded, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-haspopup={expanded === undefined ? undefined : 'menu'}
      aria-expanded={expanded}
      onClick={onClick}
      className={`smooth flex h-9 w-full cursor-pointer items-center gap-2 rounded-[16px] px-3.5 text-left text-[15px] font-[460] tracking-tight transition-colors duration-200 ease-out disabled:cursor-default disabled:text-zinc-400 disabled:[&_img]:opacity-40 disabled:[&_svg]:text-zinc-400 ${
        danger ? 'enabled:hover:bg-[#E81123] enabled:hover:text-white' : 'enabled:hover:bg-zinc-100'
      } ${expanded ? 'bg-zinc-100' : ''}`}
    >
      {typeof Icon === 'string' ? (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden="true">
          <img src={Icon} alt="" className="theme-invert max-h-4 max-w-4" />
        </span>
      ) : (
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
    </button>
  );
}

export const MenuDivider = () => <div className="mx-2 h-px shrink-0 bg-zinc-200" />;

/** Rows that belong together sit tighter than the panel's gap between sections. */
export const MenuGroup = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">{children}</div>
);

type DropdownMenuProps = {
  /** The button that opens the menu. Gets the open state (for aria-expanded) and the toggle. */
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  /** The panel's contents. `close` plays the blur-out, then unmounts it. */
  children: (close: () => void) => ReactNode;
  /** Panel width, e.g. w-80. */
  widthClassName?: string;
  /** Called while the menu is mounted, including the blur-out, so a browser overlay can stay up. */
  onOpenChange?: (open: boolean) => void;
  /** CSS selector for a chrome card. The panel is portaled there, inset evenly from its top-right corner. */
  panelTarget?: string;
  /** Which edge of the trigger the panel lines up with (when not portaled). */
  align?: 'left' | 'right';
  /** Classes for the wrapper around the trigger, which the panel is positioned from. */
  className?: string;
  /** A panel holding a small form (the bookmark editor) is a dialog to screen readers, not a menu. */
  role?: 'menu' | 'dialog';
  /** What screen readers call the panel. */
  label?: string;
  /** tip: the small black card the (i) tooltips use, sized to its contents (widthClassName is ignored). */
  variant?: 'menu' | 'tip';
};

const PANEL_STYLES = {
  menu: 'gap-1.5 rounded-[34px] border border-zinc-200 bg-white p-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)]',
  tip: 'w-max items-start gap-2.5 rounded-[20px] bg-black p-3.5 text-left text-xs font-normal leading-snug tracking-tight text-white shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)]',
};

// Lines the panel up with its trigger. A menu hangs past it by its own padding; a tip sits flush.
const PANEL_ALIGN = {
  menu: { left: '-left-2', right: '-right-3' },
  tip: { left: 'left-0', right: 'right-0' },
};

/** The white, smoothed-corner popover behind the profile, utility and site info menus. */
function DropdownMenu({
  trigger,
  children,
  widthClassName = 'w-80',
  onOpenChange,
  panelTarget,
  align = 'right',
  className = 'relative',
  role = 'menu',
  label,
  variant = 'menu',
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  // Still mounted while the blur-out plays; unmounted when that animation ends.
  const [closing, setClosing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => setClosing(true);

  const toggle = () => {
    if (open && !closing) {
      close();
      return;
    }

    setOpen(true);
    setClosing(false);
  };

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  // While open, any click outside the trigger + menu, or Escape, closes it.
  useEffect(() => {
    if (!open || closing) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;

      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }

      close();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closing]);

  const mountPanel = (panel: ReactNode) => {
    if (!panelTarget) {
      return panel;
    }

    const host = document.querySelector(panelTarget);

    return host ? createPortal(panel, host) : panel;
  };

  return (
    <div ref={containerRef} className={className}>
      {trigger({ open: open && !closing, toggle })}

      {open &&
        mountPanel(
          <div
            ref={panelRef}
            role={role}
            aria-label={label}
            onAnimationEnd={(event) => {
              if (closing && event.target === event.currentTarget) {
                setOpen(false);
                setClosing(false);
              }
            }}
            className={`${closing ? 'exit-blur-fast pointer-events-none' : 'enter-blur-fast'} smooth app-region-no-drag absolute z-40 flex flex-col ${variant === 'menu' ? widthClassName : ''} ${PANEL_STYLES[variant]} ${
              panelTarget ? 'top-3 right-3' : `${PANEL_ALIGN[variant][align]} top-full mt-3`
            }`}
          >
            {children(close)}
          </div>,
        )}
    </div>
  );
}

export default DropdownMenu;
