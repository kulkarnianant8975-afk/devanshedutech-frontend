import React, { useCallback, useRef, useState } from 'react';

/**
 * Two panes with a divider that can be dragged, or moved with the arrow keys once focused.
 * On a narrow screen the panes simply stack, because a divider there would leave neither usable.
 */
const Split: React.FC<{ left: React.ReactNode; right: React.ReactNode; initial?: number; label: string; height?: string }> = ({ left, right, initial = 42, label, height = 'calc(100vh - 11rem)' }) => {
  const [percent, setPercent] = useState(initial);
  const box = useRef<HTMLDivElement>(null);
  const clamp = (n: number) => Math.max(20, Math.min(75, n));

  const drag = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (r) setPercent(clamp(((ev.clientX - r.left) / r.width) * 100));
    };
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  }, []);

  return (
    <div ref={box} className="flex flex-col gap-3 lg:flex-row lg:gap-0" style={{ minHeight: 480 }}>
      <div className="min-w-0 overflow-auto lg:h-[var(--split-h)]" style={{ ['--split-h' as string]: height, flexBasis: `${percent}%`, flexGrow: 0, flexShrink: 0 }}>{left}</div>
      <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuemin={20} aria-valuemax={75} aria-valuenow={Math.round(percent)} tabIndex={0}
        onPointerDown={drag}
        onKeyDown={e => { if (e.key === 'ArrowLeft') setPercent(p => clamp(p - 4)); if (e.key === 'ArrowRight') setPercent(p => clamp(p + 4)); }}
        className="hidden w-3 shrink-0 cursor-col-resize items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:flex">
        <span className="h-12 w-1 rounded-full bg-gray-300" />
      </div>
      <div className="min-w-0 flex-1 overflow-hidden lg:h-[var(--split-h)]" style={{ ['--split-h' as string]: height }}>{right}</div>
    </div>
  );
};

export default Split;
