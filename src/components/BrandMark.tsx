import React from 'react';

interface XFundEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Concept #13D: Sonic Vortex Swoosh Outline X
 * Forward-leaning kinetic hollow wireframe 'X' in Pure Crisp White (#FFFFFF)
 * with fluid sweeping curved edges where the lower-right descending wing sweeps
 * outward alongside an elongated orbital-silver (#94A3B8) slipstream swoosh
 * trail tapering to a razor-thin pinpoint at the bottom-right.
 */
export const XFundEmblem: React.FC<XFundEmblemProps> = ({ size = 44, className = '' }) => (
  <div
    style={{ width: size, height: size }}
    className={`shrink-0 rounded-xl bg-[#0A0A0A] border border-[#222222] flex items-center justify-center ${className}`}
  >
    <svg
      width={Math.round(size * 0.84)}
      height={Math.round(size * 0.84)}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        {/* Mask swooshes cleanly outside the ascending bottom-left leg */}
        <clipPath id="xfund-13d-swoosh-clip">
          <rect x="0" y="0" width="64" height="64" />
        </clipPath>
        <mask id="xfund-13d-asc-cutout">
          <rect x="0" y="0" width="64" height="64" fill="#FFFFFF" />
          <path
            d="M10.0 44.2 C17.2 35.8, 26.2 20.6, 50.2 14.8 C37.4 19.6, 28.6 29.6, 19.8 44.2 Z"
            fill="#000000"
          />
        </mask>
      </defs>

      {/* Orbital-silver slipstream swoosh trails tucked cleanly behind the ascending blade */}
      <g mask="url(#xfund-13d-asc-cutout)" clipPath="url(#xfund-13d-swoosh-clip)">
        <path
          d="M21.6 39.2 C25.6 41.6, 30.6 43.8, 36.2 45.6 C29.6 44.2, 24.8 42.2, 20.6 40.6 Z"
          fill="#94A3B8"
          fillOpacity="0.72"
        />
        <path
          d="M23.8 35.6 C30.2 40.6, 40.8 45.2, 57.2 47.2 C39.2 46.5, 29.0 42.6, 22.8 38.2 Z"
          fill="#94A3B8"
        />
      </g>

      {/* Ascending kinetic blade outline (bottom-left flat base -> upper-right needle tip) */}
      <path
        d="M10.0 44.2 C17.2 35.8, 26.2 20.6, 50.2 14.8 C37.4 19.6, 28.6 29.6, 19.8 44.2 Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />

      {/* Descending kinetic blade outline (upper-left flat cap -> sweeping lower-right wing)
          Solid #0A0A0A fill masks the ascending blade behind it cleanly. */}
      <path
        d="M10.0 18.2 L19.6 18.2 C24.2 27.6, 33.0 38.4, 50.6 44.8 C31.6 41.2, 20.4 31.6, 10.0 18.2 Z"
        fill="#0A0A0A"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
    </svg>
  </div>
);

/**
 * Circular NX emblem for the Nova X Inc. ecosystem hub.
 */
export const NovaXEmblem: React.FC<{ size?: number; className?: string }> = ({
  size = 44,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-label="Nova X Inc. Emblem"
  >
    <circle cx="32" cy="32" r="30" fill="#0A0A0A" stroke="#222222" strokeWidth="1.75" />
    <circle cx="32" cy="32" r="25" stroke="#E2E8F0" strokeOpacity="0.28" strokeWidth="1.2" />
    <path
      d="M18 42V22L31 42V22"
      stroke="#E2E8F0"
      strokeWidth="3.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M36 22L48 42" stroke="#94A3B8" strokeWidth="3.6" strokeLinecap="round" />
    <path d="M36 42L48 22" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
  </svg>
);
