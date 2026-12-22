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
    <rect x="8" y="8" width="496" height="496" rx="116" fill="#ffffff" stroke="#5eead4" strokeWidth="16" />
    {/* Balanced 3x3 grid lines */}
    <rect x="176" y="64" width="22" height="384" rx="11" fill="#14b8a6" />
    <rect x="314" y="64" width="22" height="384" rx="11" fill="#14b8a6" />
    <rect x="64" y="176" width="384" height="22" rx="11" fill="#14b8a6" />
    <rect x="64" y="314" width="384" height="22" rx="11" fill="#14b8a6" />
    {/* Top-Left Teal X */}
    <path
      d="M88 88L150 150M150 88L88 150"
      stroke="#0d9488"
      strokeWidth="22"
      strokeLinecap="round"
    />
    {/* Center Gold Crown + Emerald-Teal Circle */}
    <path
      d="M229 242L224 214L243 226L256 206L269 226L288 214L283 242C266 237 246 237 229 242Z"
      fill="#f59e0b"
    />
    <circle cx="256" cy="276" r="28" fill="#0d9488" />
    {/* Bottom-Right Coral Orange O */}
    <circle cx="394" cy="394" r="32" stroke="#f97316" strokeWidth="20" />
  </svg>
);
