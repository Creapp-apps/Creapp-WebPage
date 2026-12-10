import React, { useCallback, useEffect, useRef, useState } from 'react';
import { markSplash } from '@/lib/splashGate';
import type { LaunchScene } from './splashLaunch';

interface PwaSplashScreenProps {
  onComplete?: () => void;
  // En rutas portal/preview no se muestra el cohete, pero el splash estático del
  // index.html DEBE descartarse igual (si no, queda cargando eterno en pestaña nueva).
  skipOnRoute?: boolean;
}

// Splash de bienvenida (una vez por sesión del navegador; siempre en la PWA instalada):
//   'boot'   → loader: cohete 3D en reposo sobre la plataforma + marca + barra. Primero lo muestra el index.html con un
//              still del mismo render (public/splash-rocket.webp, sin esperar JS); cuando la escena 3D está lista la
//              reemplaza en vivo en el mismo encuadre exacto (el texto y la barra del estático siguen arriba, sin saltos).
//   'launch' → despegue 3D del MISMO cohete del hero (splashLaunch.ts): ignición, humo, ascenso, sale por arriba.
//   'logo'   → mientras el cohete se va, aparece el wordmark "creapp · Software Lab" sobre el humo.
//   'reveal' → el overlay se desvanece y el sitio arranca su coreografía de entrada (splashGate 'done').
// Sin WebGL / reduced-motion / el chunk tarda demasiado → se salta el 3D y va directo al logo.
type Stage = 'boot' | 'launch' | 'logo' | 'reveal' | 'done';

const BOOT_MIN_MS = 1800;   // la barra del splash estático llega a 100% en ~1.65s
const BOOT_MAX_MS = 4200;   // si el 3D no está listo para entonces, no se espera más
const PRE_MIN_MS = 1400;    // el pre-lanzamiento en vivo (ignición + humo) se ve al menos esto antes del despegue
const LOGO_ONLY_MS = 1500;  // duración del logo cuando no hay despegue 3D
const REVEAL_MS = 850;

export const PwaSplashScreen: React.FC<PwaSplashScreenProps> = ({ onComplete, skipOnRoute }) => {
  const [stage, setStage] = useState<Stage>('boot');
  const [canvasOut, setCanvasOut] = useState(false);
  const [live, setLive] = useState(false);
  const sceneRef = useRef<HTMLDivElement>(null);
  const launchRef = useRef<LaunchScene | null>(null);
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  const dismissStaticSplash = (instant = false) => {
    const staticSplash = document.getElementById('pwa-static-splash');
    if (!staticSplash) return;
    if (instant) { staticSplash.remove(); return; }
    staticSplash.style.opacity = '0';
    window.setTimeout(() => staticSplash.remove(), 450);
  };

  // Fin: el overlay se desvanece y el sitio entra. Idempotente (skip por click + timers).
  const reveal = useCallback((fast = false) => {
    if (finished.current) return;
    finished.current = true;
    launchRef.current?.dispose();
    launchRef.current = null;
    dismissStaticSplash(true);
    document.documentElement.classList.remove('splash-active');
    try { sessionStorage.setItem('creapp_pwa_splash_seen', 'true'); } catch { /* storage no disponible */ }
    setStage('reveal');
    markSplash('done');
    onCompleteRef.current?.();
    later(() => setStage('done'), fast ? 400 : REVEAL_MS + 50);
  }, []);

  useEffect(() => {
    // Rutas portal/preview: sin cohete, pero descartar el splash estático YA.
    if (skipOnRoute) {
      dismissStaticSplash(true);
      document.documentElement.classList.remove('splash-active');
      markSplash('done');
      setStage('done');
      onCompleteRef.current?.();
      return;
    }

    // Ya vista en esta sesión (y no es la PWA instalada) → directo al sitio.
    try {
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      if (sessionStorage.getItem('creapp_pwa_splash_seen') && !isStandalone) {
        dismissStaticSplash(true);
        document.documentElement.classList.remove('splash-active');
        markSplash('done');
        setStage('done');
        onCompleteRef.current?.();
        return;
      }
    } catch { /* storage bloqueado: se muestra */ }

    const t0 = performance.now();
    let cancelled = false;
    let started = false;

    // Camino sin 3D: logo solo, después reveal.
    const logoOnly = () => {
      if (started || cancelled) return;
      started = true;
      launchRef.current?.dispose();
      launchRef.current = null;
      dismissStaticSplash(false);
      markSplash('quiet');
      setStage('logo');
      later(() => reveal(), LOGO_ONLY_MS);
    };

    const startLaunch = () => {
      if (started || cancelled || !launchRef.current) return;
      started = true;
      dismissStaticSplash(false);
      setStage('launch');
      launchRef.current.play();
    };

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      later(logoOnly, 900);
    } else {
      import('./splashLaunch')
        .then(({ createLaunch }) => {
          if (cancelled || started || !sceneRef.current) return;
          const scene = createLaunch(sceneRef.current, {
            onLogo: () => setStage((s) => (s === 'launch' ? 'logo' : s)),
            onFadeOut: () => setCanvasOut(true),
            onQuiet: () => {
              launchRef.current = null;   // la escena ya se liberó sola
              markSplash('quiet');
              later(() => reveal(), 420);
            },
          });
          if (!scene) { logoOnly(); return; }
          launchRef.current = scene;
          if (import.meta.env.DEV) (window as unknown as { __createLaunch?: unknown }).__createLaunch = createLaunch;
          // El 3D en vivo reemplaza al still del index.html: el estático se vuelve transparente salvo marca + barra.
          scene.show();
          setLive(true);
          document.getElementById('pwa-static-splash')?.classList.add('is-live');
          const el = performance.now() - t0;
          later(startLaunch, Math.max(BOOT_MIN_MS - el, PRE_MIN_MS));
        })
        .catch(() => later(logoOnly, Math.max(0, BOOT_MIN_MS - (performance.now() - t0))));
      // red lenta / GPU lenta: si el 3D no llegó a mostrarse, no retener al visitante
      later(() => { if (!launchRef.current) logoOnly(); }, BOOT_MAX_MS);
    }

    return () => {
      cancelled = true;
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
      launchRef.current?.dispose();
      launchRef.current = null;
      // Ojo: acá NO se marca 'done' — en StrictMode (dev) el efecto se monta dos veces y el gate se abriría antes de tiempo.
    };
  }, [skipOnRoute, reveal]);

  if (stage === 'done') return null;

  const showCanvas = (stage === 'launch' || stage === 'logo' || (stage === 'boot' && live)) && !canvasOut;
  const showLogo = stage === 'logo' || stage === 'reveal';
  const isReveal = stage === 'reveal';

  return (
    <div
      onClick={() => reveal(true)}
      aria-hidden="true"
      className={`cs-splash ${isReveal ? 'is-reveal' : ''}`}
    >
      <div className="cs-nebula" />
      <div ref={sceneRef} className={`cs-scene ${showCanvas ? 'is-on' : ''} ${stage === 'boot' ? 'is-instant' : ''}`} />

      <div className={`cs-brand ${showLogo ? 'is-on' : ''}`}>
        <div className="cs-glow" />
        <div className="cs-word font-display">
          <span>cre</span>
          <span className="cs-app">app</span>
        </div>
        <p className="cs-tag">Software Lab</p>
        <div className="cs-line" />
      </div>

      <style>{`
        .cs-splash {
          position: fixed; inset: 0; z-index: 99998; height: 100dvh; min-height: -webkit-fill-available;
          background: #070709; overflow: hidden; user-select: none; -webkit-user-select: none; cursor: default;
          transition: opacity ${REVEAL_MS}ms cubic-bezier(0.65, 0, 0.35, 1);
        }
        .cs-splash.is-reveal { opacity: 0; pointer-events: none; }
        .cs-nebula {
          position: absolute; inset: 0; pointer-events: none;
          background:
            radial-gradient(42% 46% at 50% 44%, rgba(139, 92, 246, 0.22), rgba(255, 45, 120, 0.07) 55%, transparent 78%),
            linear-gradient(180deg, #04050c 0%, #0b0720 100%);
        }
        .cs-scene { position: absolute; inset: 0; opacity: 0; transition: opacity 0.55s ease-out; }
        .cs-scene.is-on { opacity: 1; }
        /* loader: el 3D aparece de una DEBAJO del still idéntico, que se funde encima (sin hueco ni salto) */
        .cs-scene.is-instant { transition: none; }
        .cs-brand {
          position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
          text-align: center; pointer-events: none; padding: 0 24px;
        }
        .cs-splash.is-reveal .cs-brand { transform: scale(1.04); filter: blur(6px); transition: transform ${REVEAL_MS}ms cubic-bezier(0.65, 0, 0.35, 1), filter ${REVEAL_MS}ms ease-in; }
        .cs-glow {
          position: absolute; width: 340px; height: 340px; border-radius: 50%; filter: blur(60px);
          background: radial-gradient(circle, rgba(255, 45, 120, 0.28), rgba(155, 48, 255, 0.2) 50%, transparent 72%);
          opacity: 0; transform: scale(0.6);
          transition: opacity 1.1s ease-out, transform 1.4s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .cs-brand.is-on .cs-glow { opacity: 1; transform: scale(1); }
        .cs-word {
          position: relative; font-weight: 900; font-size: clamp(48px, 9vw, 76px); line-height: 1; color: #fff;
          letter-spacing: 0.22em; opacity: 0; filter: blur(14px); transform: translateY(10px);
          text-shadow: 0 4px 30px rgba(0, 0, 0, 0.9);
          transition: opacity 0.9s ease-out, filter 1s cubic-bezier(0.16, 1, 0.3, 1), letter-spacing 1.2s cubic-bezier(0.16, 1, 0.3, 1), transform 1.1s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .cs-brand.is-on .cs-word { opacity: 1; filter: blur(0); letter-spacing: -0.02em; transform: none; }
        .cs-app {
          background: linear-gradient(90deg, #FF2D78, #9B30FF 55%, #22d3ee);
          -webkit-background-clip: text; background-clip: text; color: transparent;
          filter: drop-shadow(0 0 24px rgba(255, 45, 120, 0.55));
        }
        .cs-tag {
          position: relative; margin-top: 14px; font: 600 clamp(12px, 1.4vw, 15px) ui-monospace, SFMono-Regular, Menlo, monospace;
          text-transform: uppercase; color: rgba(228, 228, 231, 0.85); letter-spacing: 0.75em; padding-left: 0.75em;
          opacity: 0; transform: translateY(8px);
          transition: opacity 0.8s ease-out 0.3s, letter-spacing 1.2s cubic-bezier(0.16, 1, 0.3, 1) 0.25s, transform 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.3s;
        }
        .cs-brand.is-on .cs-tag { opacity: 1; letter-spacing: 0.45em; padding-left: 0.45em; transform: none; }
        .cs-line {
          position: relative; margin-top: 26px; width: 128px; height: 2px;
          background: linear-gradient(90deg, transparent, #FF2D78, #9B30FF, transparent);
          box-shadow: 0 0 14px rgba(255, 45, 120, 0.8);
          transform: scaleX(0); opacity: 0;
          transition: transform 1s cubic-bezier(0.16, 1, 0.3, 1) 0.45s, opacity 0.6s ease-out 0.45s;
        }
        .cs-brand.is-on .cs-line { transform: scaleX(1); opacity: 1; }
        @media (prefers-reduced-motion: reduce) {
          .cs-word, .cs-tag, .cs-line, .cs-glow { transition-duration: 0.01ms !important; transition-delay: 0s !important; }
        }
      `}</style>
    </div>
  );
};

export default PwaSplashScreen;
