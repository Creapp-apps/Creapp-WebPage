// Cliente de avisos push del portal (navegador). Web Push estándar (VAPID).
import { getSupabase } from './supabaseClient';

export type PushState =
  | 'unsupported'   // el navegador no soporta push
  | 'ios-install'   // iPhone/iPad fuera de la app instalada: push solo anda instalada
  | 'denied'        // el usuario bloqueó los permisos
  | 'off'           // se puede activar
  | 'on';           // activo en este dispositivo

const SW_URL = '/portal-sw.js';
const SW_SCOPE = '/portal';

const isIOS = () => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

const b64ToU8 = (b64: string): Uint8Array => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function bearer(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error('Sin sesión activa');
  return t;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  return (await navigator.serviceWorker.getRegistration(SW_SCOPE)) ?? navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
}

export async function getPushState(): Promise<PushState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIOS() && !isStandalone()) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

async function postSubscription(sub: PushSubscription): Promise<boolean> {
  const res = await fetch('/api/portal/push-subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await bearer()}` },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  return res.ok;
}

async function getPublicKey(): Promise<string> {
  const keyRes = await fetch('/api/portal/push-subscribe');
  const { publicKey, enabled } = (await keyRes.json().catch(() => ({}))) as { publicKey?: string; enabled?: boolean };
  if (!publicKey || !enabled) throw new Error('Los avisos todavía no están disponibles. Probá más tarde.');
  return publicKey;
}

async function subscribeAndRegister(unsubOnFail = true): Promise<void> {
  const publicKey = await getPublicKey();
  const reg = await getRegistration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(publicKey) }));
  if (!(await postSubscription(sub))) {
    if (unsubOnFail) await sub.unsubscribe().catch(() => undefined);
    throw new Error('No pudimos activar los avisos. Probá de nuevo en un momento.');
  }
}

/** Pide permiso, suscribe y registra la suscripción en el servidor. Lanza Error con mensaje legible. */
export async function enablePush(): Promise<void> {
  await getPublicKey();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('No diste permiso para las notificaciones.');
  await subscribeAndRegister();
}

/**
 * Al abrir el portal: si el permiso ya está concedido, vuelve a registrar la suscripción
 * (idempotente) y, si el navegador la perdió, la recrea en silencio (sin pedir permiso de nuevo).
 */
export async function syncPush(): Promise<PushState> {
  const st = await getPushState();
  if (st === 'unsupported' || st === 'ios-install' || st === 'denied') return st;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return st;
  try {
    await subscribeAndRegister(false); // sync silencioso: nunca borra una suscripción válida
    return 'on';
  } catch {
    return st;
  }
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await fetch('/api/portal/push-subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await bearer()}` },
    body: JSON.stringify({ action: 'unsubscribe', endpoint: sub.endpoint }),
  }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}
