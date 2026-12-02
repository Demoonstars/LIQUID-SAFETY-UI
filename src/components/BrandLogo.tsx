import { useId } from 'react';

interface BrandLogoProps {
  readonly size?: number;
  readonly className?: string;
}

export function BrandLogo({ size = 38, className }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const borderId = `su-border-${uid}`;
  const fillId = `su-fill-${uid}`;
  const coreId = `su-core-${uid}`;
  const glowId = `su-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className={className ? `brand-logo-svg ${className}` : 'brand-logo-svg'}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={borderId} x1="18" y1="10" x2="102" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE6A8" />
          <stop offset="48%" stopColor="#F0B23A" />
          <stop offset="100%" stopColor="#48B8FF" />
        </linearGradient>
        <linearGradient id={fillId} x1="60" y1="10" x2="60" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#182438" />
          <stop offset="100%" stopColor="#090E17" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFDF5" />
          <stop offset="32%" stopColor="#FFD87A" />
          <stop offset="68%" stopColor="#F0942E" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#F46838" stopOpacity="0" />
        </radialGradient>
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <path
        d="M60 8L104 28V63C104 88 85 104 60 113C35 104 16 88 16 63V28L60 8Z"
        fill={`url(#${fillId})`}
        stroke={`url(#${borderId})`}
        strokeWidth="2.8"
      />
      <path
        d="M60 15L97 32V62C97 83 81 97 60 105C39 97 23 83 23 62V32L60 15Z"
        stroke="#F2F5FA"
        strokeOpacity="0.18"
        strokeWidth="1"
      />

      <g className="brand-logo-orbit-cw">
        <ellipse
          cx="60"
          cy="60"
          rx="31"
          ry="15"
          transform="rotate(-28 60 60)"
          stroke="#F0B85C"
          strokeOpacity="0.62"
          strokeWidth="1.4"
        />
        <circle cx="88" cy="46" r="2.9" fill="#F0B23A" filter={`url(#${glowId})`} />
        <circle cx="32" cy="74" r="2.7" fill="#48B8FF" filter={`url(#${glowId})`} />
      </g>

      <g className="brand-logo-orbit-ccw">
        <ellipse
          cx="60"
          cy="60"
          rx="28"
          ry="13"
          transform="rotate(34 60 60)"
          stroke="#32D4BE"
          strokeOpacity="0.56"
          strokeWidth="1.3"
        />
        <circle cx="82" cy="75" r="2.6" fill="#F46838" filter={`url(#${glowId})`} />
        <circle cx="38" cy="45" r="2.6" fill="#32D4BE" filter={`url(#${glowId})`} />
        <circle cx="60" cy="31" r="2.4" fill="#7C8EFF" filter={`url(#${glowId})`} />
      </g>

      <g className="brand-logo-core" filter={`url(#${glowId})`}>
        <circle cx="60" cy="60" r="19" fill={`url(#${coreId})`} />
        <circle cx="60" cy="60" r="7.5" fill="#FFF8E3" />
        <path
          d="M60 44L62.2 57.8L76 60L62.2 62.2L60 76L57.8 62.2L44 60L57.8 57.8L60 44Z"
          fill="#FFFDF6"
          fillOpacity="0.95"
        />
      </g>
    </svg>
  );
}
