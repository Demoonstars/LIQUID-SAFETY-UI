import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import '@/styles/preloader.css';

interface StarDustParticle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  color: string;
}

const ELEMENT_COLORS = ['#f0b23a', '#f46838', '#48b8ff', '#32d4be', '#7c8eff'] as const;

const ACT_LABELS = [
  'I · КОНЦЕНТРАЦИЯ ЭНЕРГИИ',
  'II · ЗАРОЖДЕНИЕ ЯДРА',
  'III · ПЯТЬ НАПРАВЛЕНИЙ БЕЗОПАСНОСТИ',
  'IV · КОД БЕЗОПАСНОСТИ',
  'V · ОТКРЫТИЕ ПЛАТФОРМЫ',
] as const;

const TOTAL_DURATION_MS = 3200;

let reloadIntroConsumed = false;

function detectPageReload(): boolean {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return false;
  }
  const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entries[0]?.type === 'reload';
}

export function PreloaderOverlay() {
  const { ready, snapshot, effective, updatePreferences } = useAppState();
  const location = useLocation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [dismissed, setDismissed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actIndex, setActIndex] = useState(0);

  const isReloadVisit = detectPageReload() && !reloadIntroConsumed;
  const shouldRunIntro =
    ready &&
    location.pathname === '/' &&
    effective.decorativeMotionAllowed &&
    (!snapshot.preferences.introSeen || isReloadVisit);

  useEffect(() => {
    if (!shouldRunIntro || dismissed) return undefined;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      if (canvas) {
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
      }
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    // 320 частиц звёздной пыли, спирально стягивающихся в зарождающуюся звезду
    const maxRadius = Math.hypot(width, height) * 0.56;
    const particles: StarDustParticle[] = [];
    for (let i = 0; i < 320; i += 1) {
      particles.push({
        angle: Math.random() * Math.PI * 2,
        radius: 60 + Math.random() * maxRadius,
        speed: 0.7 + Math.random() * 1.9,
        size: 1 + Math.random() * 2.2,
        color: ELEMENT_COLORS[i % ELEMENT_COLORS.length] ?? '#f0b85c',
      });
    }

    const startTime = performance.now();
    let rafId = 0;
    let closeTimeoutId: number | null = null;
    let finished = false;

    const triggerFinish = () => {
      if (finished) return;
      finished = true;
      reloadIntroConsumed = true;
      if (!snapshot.preferences.introSeen) {
        void updatePreferences({ introSeen: true });
      }
      setClosing(true);
      closeTimeoutId = window.setTimeout(() => {
        setDismissed(true);
      }, 480);
    };

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / TOTAL_DURATION_MS);

      setProgress(Math.round(p * 100));
      const nextAct = Math.min(ACT_LABELS.length - 1, Math.floor(p * ACT_LABELS.length));
      setActIndex(nextAct);

      if (ctx) {
        ctx.fillStyle = 'rgba(6, 9, 16, 0.28)';
        ctx.fillRect(0, 0, width, height);

        const cx = width * 0.5;
        const cy = height * 0.48;

        // Фаза коллапса частиц (0..0.55) и фаза вспышки-раскрытия (0.55..1.0)
        const collapse = Math.min(1, p / 0.55);
        const easeCollapse = 1 - Math.pow(1 - collapse, 3);
        const ignition = Math.max(0, (p - 0.42) / 0.58);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        for (const item of particles) {
          item.angle += 0.018 * item.speed * (1 + easeCollapse * 2.2);
          const currentR = item.radius * (1 - easeCollapse * 0.92) + ignition * item.radius * 0.35;
          const x = cx + Math.cos(item.angle) * currentR;
          const y = cy + Math.sin(item.angle) * currentR * 0.62;

          ctx.fillStyle = item.color;
          ctx.globalAlpha = Math.max(0.15, (1 - ignition * 0.55) * 0.85);
          ctx.beginPath();
          ctx.arc(x, y, item.size * (1 + ignition * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }

        // 5 тонких спектральных орбит направлений вокруг ядра
        if (p > 0.36) {
          const orbitAlpha = Math.min(1, (p - 0.36) / 0.25) * (1 - Math.max(0, (p - 0.86) / 0.14));
          for (let k = 0; k < ELEMENT_COLORS.length; k += 1) {
            const col = ELEMENT_COLORS[k] ?? '#f0b85c';
            const rx = 68 + k * 24 + ignition * 36;
            const ry = rx * 0.38;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(k * 0.62 + elapsed * 0.0005 * (k % 2 === 0 ? 1 : -1));
            ctx.strokeStyle = col;
            ctx.lineWidth = 1.2;
            ctx.globalAlpha = orbitAlpha * 0.48;
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Рождение звезды в центре + мягкая ударная волна
        const coreRadius = 10 + easeCollapse * 34 + ignition * 62;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius * 2.6);
        grad.addColorStop(0, 'rgba(255, 250, 236, 0.95)');
        grad.addColorStop(0.28, 'rgba(240, 184, 92, 0.68)');
        grad.addColorStop(0.62, 'rgba(244, 104, 56, 0.2)');
        grad.addColorStop(1, 'rgba(6, 9, 16, 0)');

        ctx.globalAlpha = 0.92;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreRadius * 2.6, 0, Math.PI * 2);
        ctx.fill();

        if (ignition > 0.05) {
          const waveR = ignition * Math.max(width, height) * 0.58;
          ctx.strokeStyle = 'rgba(255, 224, 166, 0.45)';
          ctx.lineWidth = 2 * (1 - ignition);
          ctx.globalAlpha = (1 - ignition) * 0.7;
          ctx.beginPath();
          ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      if (p >= 1) {
        triggerFinish();
        return;
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (closeTimeoutId !== null) {
        window.clearTimeout(closeTimeoutId);
      }
    };
  }, [shouldRunIntro, dismissed, snapshot.preferences.introSeen, updatePreferences]);

  if ((!shouldRunIntro && !closing) || dismissed) {
    return null;
  }

  const showBranding = progress >= 45;

  return (
    <div
      className={closing ? 'preloader-overlay is-closing no-print' : 'preloader-overlay no-print'}
      role="status"
      aria-live="polite"
      aria-label="Загрузка образовательной платформы SAFETY UNIVERSE"
    >
      <canvas ref={canvasRef} className="preloader-canvas" aria-hidden="true" />

      <div className="preloader-content">
        <span className="preloader-act">{ACT_LABELS[actIndex] ?? ACT_LABELS[0]}</span>
        <h2 className={showBranding ? 'preloader-logo is-visible' : 'preloader-logo'}>
          SAFETY UNIVERSE
        </h2>
        <p className={showBranding ? 'preloader-slogan is-visible' : 'preloader-slogan'}>
          Знания, которые защищают жизнь и здоровье
        </p>
        <div className="preloader-progress-track" aria-hidden="true">
          <div className="preloader-progress-bar" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
}
