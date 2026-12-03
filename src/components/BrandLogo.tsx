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
  const sheenId = `su-sheen-${uid}`;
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
        <linearGradient id={borderId} x1="16" y1="8" x2="104" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0C4" />
          <stop offset="46%" stopColor="#F0B23A" />
          <stop offset="100%" stopColor="#48B8FF" />
        </linearGradient>
        <linearGradient id={fillId} x1="60" y1="8" x2="60" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1A2840" />
          <stop offset="52%" stopColor="#0E1626" />
          <stop offset="100%" stopColor="#070C15" />
        </linearGradient>
        <linearGradient id={sheenId} x1="22" y1="14" x2="88" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="28%" stopColor="#FFE08F" />
          <stop offset="64%" stopColor="#F0942E" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#F46838" stopOpacity="0" />
        </radialGradient>
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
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
        strokeWidth="2.6"
      />
      <path
        d="M60 12L99 30V58C82 48 44 46 21 56V30L60 12Z"
        fill={`url(#${sheenId})`}
      />
      <path
        d="M60 15L97 32V62C97 83 81 97 60 105C39 97 23 83 23 62V32L60 15Z"
        stroke="#F4F7FC"
        strokeOpacity="0.2"
        strokeWidth="1"
      />

      <g className="brand-logo-ticks" opacity="0.45">
        <circle
          cx="60"
          cy="60"
          r="35"
          stroke="#F4F7FC"
          strokeWidth="0.9"
          strokeDasharray="2 7"
        />
      </g>

      <g className="brand-logo-orbit-cw">
        <ellipse
          cx="60"
          cy="60"
          rx="31"
          ry="14.5"
          transform="rotate(-28 60 60)"
          stroke="#F0B85C"
          strokeOpacity="0.68"
          strokeWidth="1.35"
        />
        <circle cx="88" cy="46" r="2.9" fill="#F0B23A" filter={`url(#${glowId})`} />
        <circle cx="32" cy="74" r="2.7" fill="#48B8FF" filter={`url(#${glowId})`} />
      </g>

      <g className="brand-logo-orbit-ccw">
        <ellipse
          cx="60"
          cy="60"
          rx="28"
          ry="12.5"
          transform="rotate(34 60 60)"
          stroke="#32D4BE"
          strokeOpacity="0.62"
          strokeWidth="1.25"
        />
        <circle cx="82" cy="75" r="2.6" fill="#F46838" filter={`url(#${glowId})`} />
        <circle cx="38" cy="45" r="2.6" fill="#32D4BE" filter={`url(#${glowId})`} />
        <circle cx="60" cy="31" r="2.5" fill="#7C8EFF" filter={`url(#${glowId})`} />
      </g>

      <g className="brand-logo-core" filter={`url(#${glowId})`}>
        <circle cx="60" cy="60" r="20" fill={`url(#${coreId})`} />
        <circle cx="60" cy="60" r="7.4" fill="#FFF9E8" />
        <path
          d="M60 43L62.1 57.9L77 60L62.1 62.1L60 77L57.9 62.1L43 60L57.9 57.9L60 43Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />
      </g>
    </svg>
  );
}
