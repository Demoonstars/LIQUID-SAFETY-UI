import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { audioManager } from '@/audio/audioManager';
import { BrandLogo } from '@/components/BrandLogo';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import '@/styles/preloader.css';

interface StarStreak {
  angle: number;
  radius: number;
  prevX: number;
  prevY: number;
  speed: number;
  size: number;
  color: string;
}

const ELEMENT_COLORS = [
  '#f0b23a',
  '#f46838',
  '#48b8ff',
  '#32d4be',
  '#7c8eff',
  '#e05a9e',
] as const;

const ACT_LABELS = [
  'I · СБОРКА ЗВЁЗДНОЙ ПЫЛИ',
  'II · ЗАРОЖДЕНИЕ СОЛНЦА ЗНАНИЙ',
  'III · ШЕСТЬ НАПРАВЛЕНИЙ БЕЗОПАСНОСТИ',
  'IV · КОД БЕЗОПАСНОСТИ',
  'V · ПРОСТРАНСТВО ГОТОВО',
] as const;

const MIN_CINEMATIC_MS = 2600;
const MAX_WAIT_FOR_3D_MS = 4000;
const AUTO_ENTER_MS = 2200;
const CLOSE_ANIMATION_MS = 480;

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
  const sceneReadyRef = useRef<boolean>(!effective.webglEnabled);
  const introSeenRef = useRef<boolean>(snapshot.preferences.introSeen);
  const soundEnabledRef = useRef<boolean>(snapshot.preferences.soundEnabled);
  const focusModeRef = useRef<boolean>(snapshot.preferences.focusMode);
  const updatePreferencesRef = useRef(updatePreferences);
  const finishedRef = useRef(false);

  introSeenRef.current = snapshot.preferences.introSeen;
  soundEnabledRef.current = snapshot.preferences.soundEnabled;
  focusModeRef.current = snapshot.preferences.focusMode;
  updatePreferencesRef.current = updatePreferences;

  const [dismissed, setDismissed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [readyToEnter, setReadyToEnter] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actIndex, setActIndex] = useState(0);

  const isReloadVisit = detectPageReload() && !reloadIntroConsumed;
  const shouldRunIntro =
    ready &&
    location.pathname === '/' &&
    effective.decorativeMotionAllowed &&
    (!snapshot.preferences.introSeen || isReloadVisit);

  const finishPreloader = useCallback((mode: 'auto' | 'sound' | 'mute') => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    reloadIntroConsumed = true;

    if (mode === 'sound' && !focusModeRef.current) {
      audioManager.setEnabled(true);
      audioManager.unlockFromUserGesture();
      audioManager.playUiTone('click');
      if (!introSeenRef.current || !soundEnabledRef.current) {
        void updatePreferencesRef.current({ introSeen: true, soundEnabled: true });
      }
    } else if (mode === 'mute') {
      audioManager.setEnabled(false);
      if (!introSeenRef.current || soundEnabledRef.current) {
        void updatePreferencesRef.current({ introSeen: true, soundEnabled: false });
      }
    } else if (!introSeenRef.current) {
      void updatePreferencesRef.current({ introSeen: true });
    }

    setProgress(100);
    setClosing(true);
  }, []);

  useEffect(() => {
    if (!effective.webglEnabled) {
      sceneReadyRef.current = true;
      return undefined;
    }
    return experienceBus.on('sceneReady', () => {
      sceneReadyRef.current = true;
    });
  }, [effective.webglEnabled]);

  useEffect(() => {
    if (!closing) return undefined;
    const closeTimerId = window.setTimeout(() => {
      setDismissed(true);
    }, CLOSE_ANIMATION_MS);
    return () => window.clearTimeout(closeTimerId);
  }, [closing]);

  useEffect(() => {
    if (!readyToEnter || closing || dismissed) return undefined;

    const autoTimerId = window.setTimeout(() => {
      finishPreloader('auto');
    }, AUTO_ENTER_MS);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        finishPreloader('sound');
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finishPreloader('auto');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(autoTimerId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [readyToEnter, closing, dismissed, finishPreloader]);

  useEffect(() => {
    if (!shouldRunIntro || dismissed || closing) return undefined;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const isCompact = width < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2);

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

    const cxInit = width * 0.5;
    const cyInit = height * 0.34;
    const maxRadius = Math.hypot(width, height) * 0.56;
    const streakCount = isCompact ? 168 : 312;

    const streaks: StarStreak[] = [];
    for (let i = 0; i < streakCount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 55 + Math.random() * maxRadius;
      const x = cxInit + Math.cos(angle) * radius;
      const y = cyInit + Math.sin(angle) * radius * 0.64;
      streaks.push({
        angle,
        radius,
        prevX: x,
        prevY: y,
        speed: 0.75 + Math.random() * 1.85,
        size: 1.1 + Math.random() * 2.0,
        color: ELEMENT_COLORS[i % ELEMENT_COLORS.length] ?? '#f0b85c',
      });
    }

    const startTime = performance.now();
    let rafId = 0;
    let enteredReady = false;
    let lastProgressInt = -1;
    let lastActIdx = -1;

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const timeP = Math.min(1, elapsed / MIN_CINEMATIC_MS);
      const isEngineReady = sceneReadyRef.current || elapsed >= MAX_WAIT_FOR_3D_MS;

      const displayP = isEngineReady ? timeP : Math.min(0.92, timeP * 0.92);
      const progressInt = Math.round(displayP * 100);
      const nextActIdx = Math.min(ACT_LABELS.length - 1, Math.floor(displayP * ACT_LABELS.length));

      if (progressInt !== lastProgressInt) {
        lastProgressInt = progressInt;
        setProgress(progressInt);
      }
      if (nextActIdx !== lastActIdx) {
        lastActIdx = nextActIdx;
        setActIndex(nextActIdx);
      }

      if (ctx) {
        ctx.fillStyle = 'rgba(5, 8, 15, 0.24)';
        ctx.fillRect(0, 0, width, height);

        const cx = width * 0.5;
        const cy = height * 0.34;

        const collapse = Math.min(1, timeP / 0.58);
        const easeCollapse = 1 - Math.pow(1 - collapse, 3);
        const ignition = Math.max(0, (timeP - 0.46) / 0.54);
        const idlePulse = enteredReady ? Math.sin(elapsed * 0.004) * 4 : 0;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        for (const item of streaks) {
          item.angle += 0.018 * item.speed * (1 + easeCollapse * (enteredReady ? 1.2 : 2.3));
          const currentR = item.radius * (1 - easeCollapse * 0.9) + ignition * item.radius * 0.28;
          const x = cx + Math.cos(item.angle) * currentR;
          const y = cy + Math.sin(item.angle) * currentR * 0.62;

          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.size;
          ctx.globalAlpha = Math.max(0.16, (1 - ignition * 0.45) * 0.78);
          ctx.beginPath();
          ctx.moveTo(item.prevX, item.prevY);
          ctx.lineTo(x, y);
          ctx.stroke();

          item.prevX = x;
          item.prevY = y;
        }

        if (timeP > 0.32) {
          const orbitAlpha = Math.min(1, (timeP - 0.32) / 0.25);
          for (let k = 0; k < ELEMENT_COLORS.length; k += 1) {
            const col = ELEMENT_COLORS[k] ?? '#f0b85c';
            const rx = 54 + k * 19 + ignition * 24;
            const ry = rx * 0.36;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(k * 0.54 + elapsed * 0.00055 * (k % 2 === 0 ? 1 : -1));
            ctx.strokeStyle = col;
            ctx.lineWidth = 1.25;
            ctx.globalAlpha = orbitAlpha * 0.52;
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        const coreR = 12 + easeCollapse * 28 + ignition * 36 + idlePulse;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.7);
        grad.addColorStop(0, 'rgba(255, 252, 240, 0.96)');
        grad.addColorStop(0.24, 'rgba(246, 188, 92, 0.72)');
        grad.addColorStop(0.58, 'rgba(244, 104, 56, 0.22)');
        grad.addColorStop(1, 'rgba(5, 8, 15, 0)');

        ctx.globalAlpha = 0.94;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 2.7, 0, Math.PI * 2);
        ctx.fill();

        if (ignition > 0.05 && !enteredReady) {
          const waveR = ignition * Math.max(width, height) * 0.48;
          ctx.strokeStyle = 'rgba(255, 224, 166, 0.42)';
          ctx.lineWidth = Math.max(0.5, 2.2 * (1 - ignition));
          ctx.globalAlpha = (1 - ignition) * 0.72;
          ctx.beginPath();
          ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      if (!enteredReady && timeP >= 1 && isEngineReady) {
        enteredReady = true;
        setReadyToEnter(true);
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [shouldRunIntro, dismissed, closing]);

  if ((!shouldRunIntro && !closing) || dismissed) {
    return null;
  }

  const showBranding = progress >= 35;

  return (
    <div
      className={closing ? 'preloader-overlay is-closing no-print' : 'preloader-overlay no-print'}
      role="status"
      aria-live="polite"
      aria-label="Загрузка образовательной платформы SAFETY UNIVERSE"
    >
      <canvas ref={canvasRef} className="preloader-canvas" aria-hidden="true" />

      <div className="preloader-content">
        <div
          className={
            showBranding ? 'preloader-logo-emblem is-visible' : 'preloader-logo-emblem'
          }
        >
          <BrandLogo size={64} />
        </div>
        <span className="preloader-act">{ACT_LABELS[actIndex] ?? ACT_LABELS[0]}</span>
        <h2 className={showBranding ? 'preloader-logo is-visible' : 'preloader-logo'}>
          SAFETY UNIVERSE
        </h2>
        <p className={showBranding ? 'preloader-slogan is-visible' : 'preloader-slogan'}>
          Знания, которые защищают жизнь и здоровье
        </p>

        {!readyToEnter ? (
          <div className="preloader-progress-track" aria-hidden="true">
            <div className="preloader-progress-bar" style={{ width: `${progress}%` }} />
          </div>
        ) : (
          <div className="preloader-actions">
            <button
              type="button"
              className="preloader-enter-btn"
              onClick={() => finishPreloader('sound')}
            >
              <span className="preloader-enter-ring" aria-hidden="true">
                <svg viewBox="0 0 36 36" width="28" height="28">
                  <circle className="preloader-ring-track" cx="18" cy="18" r="15" />
                  <circle className="preloader-ring-fill" cx="18" cy="18" r="15" />
                </svg>
                <span className="preloader-enter-icon">▶</span>
              </span>
              <span className="preloader-enter-label">Войти со звуком</span>
            </button>

            <button
              type="button"
              className="preloader-mute-btn"
              onClick={() => finishPreloader('mute')}
            >
              Войти без звука
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
