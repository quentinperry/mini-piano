import React from "react";

export function Logo({ size = 36 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="solfege-logo-case" x1="256" y1="0" x2="256" y2="512" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2A241E" />
          <stop offset="1" stopColor="#1C1814" />
        </linearGradient>
        <linearGradient id="solfege-logo-white" x1="256" y1="140" x2="256" y2="394" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBF8F1" />
          <stop offset="1" stopColor="#E9E2D3" />
        </linearGradient>
        <linearGradient id="solfege-logo-accent" x1="256" y1="140" x2="256" y2="394" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E5583C" />
          <stop offset="1" stopColor="#C13B22" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#solfege-logo-case)" />
      <rect x="96" y="118" width="320" height="14" rx="4" fill="#D4452B" />
      <rect x="96" y="140" width="100" height="254" rx="16" fill="url(#solfege-logo-white)" />
      <rect x="206" y="140" width="100" height="254" rx="16" fill="url(#solfege-logo-accent)" />
      <rect x="316" y="140" width="100" height="254" rx="16" fill="url(#solfege-logo-white)" />
      <rect x="172" y="140" width="58" height="150" rx="10" fill="#1C1814" />
      <rect x="282" y="140" width="58" height="150" rx="10" fill="#1C1814" />
    </svg>
  );
}
