import { useId } from 'react';

export interface BrandLogoProps {
  readonly size?: number;
  readonly className?: string;
}

export function BrandLogo({ size = 40, className }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const shieldBgId = `su-bg-${uid}`;
  const shieldRimId = `su-rim-${uid}`;
  const innerRimId = `su-inrim-${uid}`;
  const shieldClipId = `su-clip-${uid}`;
  const orbitGoldId = `su-og-${uid}`;
  const orbitTealId = `su-ot-${uid}`;
  const coronaId = `su-cor-${uid}`;
  const coreId = `su-core-${uid}`;
  const flareId = `su-flr-${uid}`;
  const haloOtId = `su-hot-${uid}`;
  const haloFireId = `su-hfr-${uid}`;
  const haloElecId = `su-hel-${uid}`;
  const haloAidId = `su-had-${uid}`;
  const haloCivilId = `su-hcv-${uid}`;
  const haloProcId = `su-hpr-${uid}`;

  const mergedClass = className ? `brand-logo-svg ${className}` : 'brand-logo-svg';

  return (
    <svg
      className={mergedClass}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={shieldBgId} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#162238" />
          <stop offset="52%" stopColor="#0c1424" />
          <stop offset="100%" stopColor="#070c17" />
        </radialGradient>

        <linearGradient id={shieldRimId} x1="18" y1="8" x2="104" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe599" />
          <stop offset="32%" stopColor="#f0b23a" />
          <stop offset="62%" stopColor="#d9c68a" />
          <stop offset="84%" stopColor="#72c7c8" />
          <stop offset="100%" stopColor="#5cc4c0" />
        </linearGradient>

        <linearGradient id={innerRimId} x1="20" y1="16" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe7a8" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#64d2cc" stopOpacity="0.28" />
        </linearGradient>

        <linearGradient id={orbitGoldId} x1="27" y1="60" x2="93" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#48b8ff" stopOpacity="0.92" />
          <stop offset="48%" stopColor="#f0b23a" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffd77a" stopOpacity="0.98" />
        </linearGradient>

        <linearGradient id={orbitTealId} x1="27" y1="60" x2="93" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#32d4be" stopOpacity="0.98" />
          <stop offset="52%" stopColor="#4cc9c0" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#f46838" stopOpacity="0.95" />
        </linearGradient>

        <radialGradient id={coronaId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffaf0" stopOpacity="1" />
          <stop offset="28%" stopColor="#ffd370" stopOpacity="0.92" />
          <stop offset="56%" stopColor="#f08a24" stopOpacity="0.54" />
          <stop offset="78%" stopColor="#d95c14" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#d95c14" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={coreId} cx="45%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="62%" stopColor="#fff4d6" />
          <stop offset="100%" stopColor="#ffcb66" />
        </radialGradient>

        <radialGradient id={flareId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="58%" stopColor="#fff6de" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffd478" stopOpacity="0.45" />
        </radialGradient>

        <radialGradient id={haloOtId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f0b23a" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#f0b23a" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#f0b23a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloFireId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f46838" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#f46838" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#f46838" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloElecId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#48b8ff" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#48b8ff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#48b8ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloAidId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#32d4be" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#32d4be" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#32d4be" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloCivilId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#7c8eff" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#7c8eff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#7c8eff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloProcId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e05a9e" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#e05a9e" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#e05a9e" stopOpacity="0" />
        </radialGradient>

        <clipPath id={shieldClipId}>
          <path d="M60 8.5L104.5 25.5C104.5 67 92 94 60 111.5C28 94 15.5 67 15.5 25.5L60 8.5Z" />
        </clipPath>
      </defs>

      <path
        d="M60 6L107 24C107 68 94 96 60 114C26 96 13 68 13 24L60 6Z"
        fill={`url(#${shieldBgId})`}
        stroke={`url(#${shieldRimId})`}
        strokeWidth="4"
        strokeLinejoin="round"
      />

      <g clipPath={`url(#${shieldClipId})`}>
        <path
          d="M60 12.5L100.5 28C100.5 65.5 89 90.5 60 107C31 90.5 19.5 65.5 19.5 28L60 12.5Z"
          fill="none"
          stroke={`url(#${innerRimId})`}
          strokeWidth="1.15"
          strokeLinejoin="round"
        />

        <circle cx="60" cy="60" r="29" fill={`url(#${coronaId})`} />

        <g className="brand-logo-ticks">
          <circle
            cx="60"
            cy="60"
            r="32"
            stroke="#c8ddff"
            strokeOpacity="0.14"
            strokeWidth="1"
          />
          <circle cx="60" cy="28" r="9.5" fill={`url(#${haloCivilId})`} />
          <circle cx="60" cy="28" r="3.9" fill="#7c8eff" />
          <circle cx="58.9" cy="26.9" r="1.2" fill="#eef1ff" />

          <circle cx="60" cy="92" r="9.5" fill={`url(#${haloProcId})`} />
          <circle cx="60" cy="92" r="3.9" fill="#e05a9e" />
          <circle cx="58.9" cy="90.9" r="1.2" fill="#ffe6f3" />
        </g>

        <g className="brand-logo-orbit-cw">
          <g transform="rotate(-26 60 60)">
            <ellipse
              cx="60"
              cy="60"
              rx="33"
              ry="15.5"
              stroke={`url(#${orbitGoldId})`}
              strokeWidth="2"
            />
            <circle cx="93" cy="60" r="10" fill={`url(#${haloOtId})`} />
            <circle cx="93" cy="60" r="4.1" fill="#f0b23a" />
            <circle cx="91.8" cy="58.8" r="1.25" fill="#fff8e0" />

            <circle cx="27" cy="60" r="10" fill={`url(#${haloElecId})`} />
            <circle cx="27" cy="60" r="4.1" fill="#48b8ff" />
            <circle cx="25.8" cy="58.8" r="1.25" fill="#eaf8ff" />
          </g>
        </g>

        <g className="brand-logo-orbit-ccw">
          <g transform="rotate(28 60 60)">
            <ellipse
              cx="60"
              cy="60"
              rx="33"
              ry="15.5"
              stroke={`url(#${orbitTealId})`}
              strokeWidth="2"
            />
            <circle cx="27" cy="60" r="10" fill={`url(#${haloAidId})`} />
            <circle cx="27" cy="60" r="4.1" fill="#32d4be" />
            <circle cx="25.8" cy="58.8" r="1.25" fill="#e6fffa" />

            <circle cx="93" cy="60" r="10" fill={`url(#${haloFireId})`} />
            <circle cx="93" cy="60" r="4.1" fill="#f46838" />
            <circle cx="91.8" cy="58.8" r="1.25" fill="#ffece4" />
          </g>
        </g>

        <g className="brand-logo-core">
          <path
            d="M60 36L63.4 56.6L84 60L63.4 63.4L60 84L56.6 63.4L36 60L56.6 56.6Z"
            fill={`url(#${flareId})`}
          />
          <circle cx="60" cy="60" r="10.2" fill={`url(#${coreId})`} />
          <circle cx="60" cy="60" r="5.6" fill="#ffffff" />
        </g>
      </g>
    </svg>
  );
}
