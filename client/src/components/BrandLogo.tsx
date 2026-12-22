import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'h-9 w-9' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    fill="none"
    className={className}
    aria-label="GridArena Logo"
  >
    <defs>
      <linearGradient id="ga-logo-bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#122b24" />
        <stop offset="100%" stopColor="#091512" />
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="124" fill="url(#ga-logo-bg)" />
    {/* Balanced 3x3 grid lines */}
    <rect x="176" y="60" width="22" height="392" rx="11" fill="#edf4fb" />
    <rect x="314" y="60" width="22" height="392" rx="11" fill="#edf4fb" />
    <rect x="60" y="176" width="392" height="22" rx="11" fill="#edf4fb" />
    <rect x="60" y="314" width="392" height="22" rx="11" fill="#edf4fb" />
    {/* Top-Left Emerald X */}
    <path
      d="M86 86L150 150M150 86L86 150"
      stroke="#10c482"
      strokeWidth="22"
      strokeLinecap="round"
    />
    {/* Center Gold Crown + Emerald Circle */}
    <path
      d="M229 242L224 214L243 226L256 206L269 226L288 214L283 242C266 237 246 237 229 242Z"
      fill="#fbbf24"
    />
    <circle cx="256" cy="276" r="28" fill="#10c482" />
    {/* Bottom-Right Sky Blue O */}
    <circle cx="394" cy="394" r="32" stroke="#38bdf8" strokeWidth="20" />
  </svg>
);
