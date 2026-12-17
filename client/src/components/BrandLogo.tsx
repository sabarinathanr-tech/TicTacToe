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
    <rect width="512" height="512" rx="108" fill="#0a1512" />
    <rect x="172" y="44" width="24" height="424" rx="2" fill="#e3ecf6" />
    <rect x="316" y="44" width="24" height="424" rx="2" fill="#e3ecf6" />
    <rect x="44" y="172" width="424" height="24" rx="2" fill="#e3ecf6" />
    <rect x="44" y="316" width="424" height="24" rx="2" fill="#e3ecf6" />
    <path d="M74 74L142 142M142 74L74 142" stroke="#10b77a" strokeWidth="24" strokeLinecap="butt" />
    <path
      d="M226 244L220 212L242 226L256 202L270 226L292 212L286 244C268 238 244 238 226 244Z"
      fill="#f7b519"
    />
    <circle cx="256" cy="274" r="32" fill="#10b77a" />
    <circle cx="404" cy="404" r="36" stroke="#28aaf5" strokeWidth="22" />
  </svg>
);
