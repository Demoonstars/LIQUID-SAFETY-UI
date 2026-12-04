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
  const glassSheenId = `su-sheen-${uid}`;
  const shieldClipId = `su-clip-${uid}`;
  const orbitCwId = `su-ocw-${uid}`;
  const orbitCcwId = `su-occw-${uid}`;
  const coronaId = `su-corona-${uid}`;
  const coreId = `su-core-${uid}`;
  const flareId = `su-flare-${uid}`;
  const haloOtId = `su-h-ot-${uid}`;
  const haloFireId = `su-h-fire-${uid}`;
  const haloElecId = `su-h-elec-${uid}`;
  const haloAidId = `su-h-aid-${uid}`;
  const haloCivilId = `su-h-civil-${uid}`;
  const haloProcId = `su-h-proc-${uid}`;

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
        <radialGradient id={shieldBgId} cx="50%" cy="44%" r="68%">
          <stop offset="0%" stopColor="#1b2a47" />
          <stop offset="48%" stopColor="#0d1629" />
          <stop offset="100%" stopColor="#050912" />
        </radialGradient>

        <linearGradient id={shieldRimId} x1="14" y1="8" x2="106" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe7a3" />
          <stop offset="28%" stopColor="#f0b23a" />
          <stop offset="54%" stopColor="#fff3cf" />
          <stop offset="78%" stopColor="#48b8ff" />
          <stop offset="100%" stopColor="#32d4be" />
        </linearGradient>

        <linearGradient id={innerRimId} x1="22" y1="18" x2="98" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe7a3" stopOpacity="0.62" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#48b8ff" stopOpacity="0.54" />
        </linearGradient>

        <linearGradient id={glassSheenId} x1="20" y1="10" x2="72" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="45%" stopColor="#cfe5ff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={orbitCwId} x1="30" y1="54" x2="90" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f0b23a" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#fff0c4" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#48b8ff" stopOpacity="0.92" />
        </linearGradient>

        <linearGradient id={orbitCcwId} x1="30" y1="66" x2="90" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#32d4be" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#e05a9e" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#f46838" stopOpacity="0.95" />
        </linearGradient>

        <radialGradient id={coronaId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7dc" stopOpacity="0.98" />
          <stop offset="28%" stopColor="#ffcb66" stopOpacity="0.78" />
          <stop offset="58%" stopColor="#f08224" stopOpacity="0.34" />
          <stop offset="82%" stopColor="#e05a9e" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#f08224" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={coreId} cx="46%" cy="44%" r="54%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="58%" stopColor="#fff0c4" />
          <stop offset="100%" stopColor="#f5b342" />
        </radialGradient>

        <linearGradient id={flareId} x1="60" y1="40" x2="60" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff4d2" stopOpacity="0.4" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff4d2" stopOpacity="0.4" />
        </linearGradient>

        <radialGradient id={haloOtId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f0b23a" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#f0b23a" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#f0b23a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloFireId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f46838" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#f46838" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#f46838" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloElecId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#48b8ff" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#48b8ff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#48b8ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloAidId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#32d4be" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#32d4be" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#32d4be" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloCivilId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#7c8eff" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#7c8eff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#7c8eff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={haloProcId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e05a9e" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#e05a9e" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#e05a9e" stopOpacity="0" />
        </radialGradient>

        <clipPath id={shieldClipId}>
          <path d="M60 11.5L99 26C99 62 86.2 89.2 60 108C33.8 89.2 21 62 21 26L60 11.5Z" />
        </clipPath>
      </defs>

      <path
        d="M60 7.5L102.5 23.5C102.5 63.5 88.5 92.5 60 112.5C31.5 92.5 17.5 63.5 17.5 23.5L60 7.5Z"
        fill={`url(#${shieldBgId})`}
        stroke={`url(#${shieldRimId})`}
        strokeWidth="3"
        strokeLinejoin="round"
      />

      <g clipPath={`url(#${shieldClipId})`}>
        <path
          d="M18 10H102V46C80 34 46 38 18 58V10Z"
          fill={`url(#${glassSheenId})`}
        />

        <path
          d="M60 14.5L95.5 28C95.5 60.5 83.8 85.8 60 103.5C36.2 85.8 24.5 60.5 24.5 28L60 14.5Z"
          fill="none"
          stroke={`url(#${innerRimId})`}
          strokeWidth="1"
          strokeLinejoin="round"
        />

        <path
          d="M54 19.5L60 16.5L66 19.5"
          stroke="#ffe7a3"
          strokeOpacity="0.65"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <g className="brand-logo-ticks">
          <circle
            cx="60"
            cy="60"
            r="30.5"
            stroke="#cfe4ff"
            strokeOpacity="0.2"
            strokeWidth="0.9"
            strokeDasharray="1.8 6.2"
          />
          <g stroke="#f6cf7a" strokeOpacity="0.46" strokeWidth="1.1" strokeLinecap="round">
            <line x1="60" y1="27.5" x2="60" y2="30.5" />
            <line x1="60" y1="89.5" x2="60" y2="92.5" />
            <line x1="27.5" y1="60" x2="30.5" y2="60" />
            <line x1="89.5" y1="60" x2="92.5" y2="60" />
          </g>
          <g stroke="#7cc8ff" strokeOpacity="0.34" strokeWidth="0.9" strokeLinecap="round">
            <line x1="37.4" y1="37.4" x2="39.3" y2="39.3" />
            <line x1="80.7" y1="80.7" x2="82.6" y2="82.6" />
            <line x1="82.6" y1="37.4" x2="80.7" y2="39.3" />
            <line x1="39.3" y1="80.7" x2="37.4" y2="82.6" />
          </g>
        </g>

        <circle cx="60" cy="60" r="24" fill={`url(#${coronaId})`} />

        <g className="brand-logo-orbit-cw">
          <g transform="rotate(-28 60 60)">
            <ellipse
              cx="60"
              cy="60"
              rx="27"
              ry="11.5"
              stroke={`url(#${orbitCwId})`}
              strokeWidth="1.65"
            />
            <circle cx="87" cy="60" r="6.2" fill={`url(#${haloOtId})`} />
            <circle cx="87" cy="60" r="2.75" fill="#f0b23a" />
            <circle cx="86.2" cy="59.2" r="0.9" fill="#fff8e0" />

            <circle cx="44.5" cy="69.4" r="6.2" fill={`url(#${haloElecId})`} />
            <circle cx="44.5" cy="69.4" r="2.75" fill="#48b8ff" />
            <circle cx="43.7" cy="68.6" r="0.9" fill="#eaf8ff" />

            <circle cx="44.5" cy="50.6" r="6.2" fill={`url(#${haloProcId})`} />
            <circle cx="44.5" cy="50.6" r="2.75" fill="#e05a9e" />
            <circle cx="43.7" cy="49.8" r="0.9" fill="#ffe6f3" />
          </g>
        </g>

        <g className="brand-logo-orbit-ccw">
          <g transform="rotate(34 60 60)">
            <ellipse
              cx="60"
              cy="60"
              rx="27"
              ry="11.5"
              stroke={`url(#${orbitCcwId})`}
              strokeWidth="1.65"
            />
            <circle cx="33" cy="60" r="6.2" fill={`url(#${haloAidId})`} />
            <circle cx="33" cy="60" r="2.75" fill="#32d4be" />
            <circle cx="32.2" cy="59.2" r="0.9" fill="#e6fffa" />

            <circle cx="75.5" cy="69.4" r="6.2" fill={`url(#${haloFireId})`} />
            <circle cx="75.5" cy="69.4" r="2.75" fill="#f46838" />
            <circle cx="74.7" cy="68.6" r="0.9" fill="#ffece4" />

            <circle cx="75.5" cy="50.6" r="6.2" fill={`url(#${haloCivilId})`} />
            <circle cx="75.5" cy="50.6" r="2.75" fill="#7c8eff" />
            <circle cx="74.7" cy="49.8" r="0.9" fill="#eef1ff" />
          </g>
        </g>

        <g className="brand-logo-core">
          <path
            d="M60 46L61.8 58.2L74 60L61.8 61.8L60 74L58.2 61.8L46 60L58.2 58.2Z"
            transform="rotate(45 60 60)"
            fill="#ffe5a3"
            fillOpacity="0.52"
          />
          <path
            d="M60 39.5L62.9 57.1L80.5 60L62.9 62.9L60 80.5L57.1 62.9L39.5 60L57.1 57.1Z"
            fill={`url(#${flareId})`}
          />
          <circle cx="60" cy="60" r="7.4" fill={`url(#${coreId})`} />
          <circle cx="60" cy="60" r="3.8" fill="#ffffff" />
        </g>
      </g>
    </svg>
  );
}
