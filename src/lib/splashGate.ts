// Gate de la splash de bienvenida: el sitio espera a que la splash termine para animar su entrada
// (si no, todo se anima detrás del overlay y al revelarse aparece "ya spawneado").
//   'quiet' → la splash terminó su trabajo pesado de GPU (el despegue 3D): ya se puede inicializar
//             otra escena WebGL sin competir por frames (se muestra el logo, que es solo DOM).
//   'done'  → el overlay empieza a desvanecerse: arranca la coreografía de entrada del sitio.
// Si la splash no corre (ya vista en la sesión, portal, etc.) ambas fases se marcan al instante.

export type SplashPhase = 'quiet' | 'done';

const reached: Record<SplashPhase, boolean> = { quiet: false, done: false };
const subs: Record<SplashPhase, Set<() => void>> = { quiet: new Set(), done: new Set() };

export function markSplash(phase: SplashPhase): void {
  const order: SplashPhase[] = phase === 'done' ? ['quiet', 'done'] : ['quiet'];
  for (const p of order) {
    if (reached[p]) continue;
    reached[p] = true;
    const list = Array.from(subs[p]);
    subs[p].clear();
    list.forEach((cb) => {
      try { cb(); } catch { /* un suscriptor roto no frena a los demás */ }
    });
  }
}

export function isSplash(phase: SplashPhase): boolean {
  return reached[phase];
}

/** Corre `cb` cuando se alcanza la fase (en el acto si ya pasó). Devuelve un unsubscribe. */
export function onSplash(phase: SplashPhase, cb: () => void): () => void {
  if (reached[phase]) { cb(); return () => {}; }
  subs[phase].add(cb);
  return () => { subs[phase].delete(cb); };
}
