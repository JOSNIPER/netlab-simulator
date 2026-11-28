import React, { useState } from 'react';

/**
 * Instant tooltip wrapper: shows the label the moment the pointer enters,
 * without the ~1s delay of the native title attribute. Fixed positioning so
 * toolbar overflow containers never clip it.
 */
export const TipWrap: React.FC<{
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ label, disabled, children }) => {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={(e) => {
        if (disabled) return;
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setPos({ x: r.left + r.width / 2, y: r.bottom + 5 });
      }}
      onMouseLeave={() => setPos(null)}
    >
      {children}
      {pos && (
        <span
          className="fixed z-[999] -translate-x-1/2 whitespace-nowrap rounded bg-[#3c4043] px-1.5 py-[2px] text-[11px] leading-[1.4] text-white pointer-events-none shadow"
          style={{ left: pos.x, top: pos.y }}
        >
          {label}
        </span>
      )}
    </span>
  );
};