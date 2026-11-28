import React from 'react';
import { DeviceType } from '../../engine/types';

/**
 * HCL-style device tile: dark rounded square, glyph turns green when running,
 * light gray when stopped (mirrors H3C Cloud Lab convention).
 */
export const HclDeviceTile: React.FC<{
  type: DeviceType;
  running: boolean;
  booting?: boolean;
  size?: number;
  model?: string;
}> = ({ type, running, booting, size = 44, model }) => {
  const glyph = booting ? '#e6a23c' : running ? '#35c04a' : '#d3d8de';
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <rect x="1" y="1" width="46" height="46" rx="9" fill="#3b4148" stroke="#2b3036" strokeWidth="1.5" />
      {type === 'router' && (
        <g stroke={glyph} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="10.5" strokeWidth="2" />
          <path d="M24 8v7M24 8l-3.2 3.2M24 8l3.2 3.2" />
          <path d="M24 40v-7M24 40l-3.2-3.2M24 40l3.2-3.2" />
          <path d="M8 24h7M8 24l3.2-3.2M8 24l3.2 3.2" />
          <path d="M40 24h-7M40 24l-3.2-3.2M40 24l-3.2 3.2" />
        </g>
      )}
      {(type === 'l2-switch' || type === 'l3-switch') && (
        <g stroke={glyph} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* HCL switch glyph: two crossing double-headed arrows */}
          <path d="M12 16h20M32 16l-4-4M32 16l-4 4" />
          <path d="M36 32H16M16 32l4-4M16 32l4 4" />
          {type === 'l3-switch' && <circle cx="24" cy="24" r="2.6" fill={glyph} stroke="none" />}
        </g>
      )}
      {type === 'pc' && model !== 'Server' && model !== 'Client' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="10" y="11" width="28" height="19" rx="2.5" />
          <path d="M17 18l4 3.5-4 3.5M23 25h7" strokeWidth="2" />
          <path d="M20 30l-2 7h12l-2-7M15 37h18" />
        </g>
      )}
      {type === 'pc' && model === 'Client' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="10" width="30" height="20" rx="2.5" />
          <circle cx="24" cy="18" r="3.2" />
          <path d="M17.5 26c1.2-3 3.6-4.4 6.5-4.4s5.3 1.4 6.5 4.4" />
          <path d="M20 30l-2 7h12l-2-7M15 37h18" />
        </g>
      )}
      {type === 'pc' && model === 'Server' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="13" y="8" width="22" height="32" rx="2.5" />
          <path d="M13 18h22M13 29h22" />
          <path d="M18 13h4M18 23.5h4M18 34.5h4" strokeWidth="2" />
          <circle cx="29.5" cy="13" r="1.4" fill={glyph} stroke="none" />
          <circle cx="29.5" cy="23.5" r="1.4" fill={glyph} stroke="none" />
          <circle cx="29.5" cy="34.5" r="1.4" fill={glyph} stroke="none" />
        </g>
      )}
      {type === 'firewall' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="30" height="30" rx="2.5" />
          <path d="M9 19h30M9 29h30" />
          <path d="M19 9v10M29 19v10M19 29v10" />
        </g>
      )}
      {type === 'ac' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="8" y="26" width="32" height="12" rx="2.5" />
          <path d="M13 32h3M19 32h3M25 32h3M31 32h3" strokeWidth="2.6" />
          <path d="M15 18a12 12 0 0118 0" />
          <path d="M19 22a7 7 0 0110 0" />
          <circle cx="24" cy="25" r="1.6" fill={glyph} stroke="none" />
        </g>
      )}
      {type === 'ap' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="29" r="10" />
          <circle cx="24" cy="29" r="2.4" fill={glyph} stroke="none" />
          <path d="M15 14a13 13 0 0118 0" />
          <path d="M19 19a8 8 0 0110 0" />
        </g>
      )}
      {type === 'sta' && (
        <g stroke={glyph} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="16" y="7" width="16" height="34" rx="3.5" />
          <path d="M20 12h8" strokeWidth="1.8" />
          <circle cx="24" cy="36" r="1.6" fill={glyph} stroke="none" />
          <path d="M35 15a6 6 0 010 9" strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
};

/** Cable tool tile, same visual language as device tiles. */
export const HclCableTile: React.FC<{ size?: number; active?: boolean }> = ({ size = 30, active }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
    <rect x="1" y="1" width="46" height="46" rx="9" fill={active ? '#1e88e5' : '#3b4148'} stroke={active ? '#1876cc' : '#2b3036'} strokeWidth="1.5" />
    <g stroke="#d3d8de" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 30l12-12" />
      <path d="M22 12l3-3a7 7 0 0110 10l-3 3" />
      <path d="M26 36l-3 3a7 7 0 01-10-10l3-3" />
    </g>
  </svg>
);

/** Small category glyphs for the left device rail (white line icons). */
export const RailGlyph: React.FC<{ kind: 'router' | 'switch' | 'firewall' | 'wireless' | 'pc' | 'cable'; className?: string }> = ({
  kind,
  className = 'w-6 h-6',
}) => {
  if (kind === 'router') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="5" />
        <path d="M12 3v4M12 3l-2 2M12 3l2 2M12 21v-4M12 21l-2-2M12 21l2-2M3 12h4M3 12l2-2M3 12l2 2M21 12h-4M21 12l-2-2M21 12l-2 2" />
      </svg>
    );
  }
  if (kind === 'switch') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 8h14M18 8l-3-3M18 8l-3 3" />
        <path d="M20 16H6M6 16l3-3M6 16l3 3" />
      </svg>
    );
  }
  if (kind === 'firewall') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="4" width="16" height="16" rx="1.5" />
        <path d="M4 10h16M4 15h16M10 4v6M15 10v5M10 15v5" />
      </svg>
    );
  }
  if (kind === 'wireless') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 10a10 10 0 0114 0" />
        <path d="M8 13.5a6 6 0 018 0" />
        <circle cx="12" cy="17.5" r="1.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === 'pc') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="12" rx="1.5" />
        <path d="M9 20h6M12 16v4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 15l6-6" />
      <path d="M11 6l1.5-1.5a3.5 3.5 0 015 5L16 11" />
      <path d="M13 18l-1.5 1.5a3.5 3.5 0 01-5-5L8 13" />
    </svg>
  );
};