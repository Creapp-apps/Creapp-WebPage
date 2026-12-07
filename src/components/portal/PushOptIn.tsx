import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Share } from 'lucide-react';
import { disablePush, enablePush, getPushState, syncPush, type PushState } from '@/lib/portalPushClient';

/** Tarjeta para activar los avisos de "tu pieza ya salió" en este dispositivo. */
export const PushOptIn: React.FC = () => {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = useCallback(() => { getPushState().then(setState).catch(() => setState('unsupported')); }, []);
  useEffect(() => {
    let alive = true;
    refresh();
    // Permiso ya concedido: re-registra/recrea la suscripción en silencio.
    syncPush().then((st) => { if (alive) setState(st); }).catch(() => undefined);
    return () => { alive = false; };
  }, [refresh]);

  if (state === null || state === 'unsupported') return null;

  const toggle = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (state === 'on') await disablePush(); else await enablePush();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      refresh();
    }
  };

  return (
    <div className={`pp-card${state === 'on' ? ' on' : ''}`}>
      <div className="pp-ico">{state === 'on' ? <BellRing size={20} /> : state === 'denied' ? <BellOff size={20} /> : <Bell size={20} />}</div>
      <div className="pp-txt">
        {state === 'on' && <><b>Avisos activados</b><span>Te avisamos en este dispositivo apenas se publique cada pieza.</span></>}
        {state === 'off' && <><b>Enterate apenas se publique</b><span>Activá los avisos y te notificamos cuando cada pieza salga al aire.</span></>}
        {state === 'denied' && <><b>Avisos bloqueados</b><span>Los bloqueaste en el navegador. Habilitalos desde los ajustes del sitio para recibirlos.</span></>}
        {state === 'ios-install' && <><b>Para recibir avisos en iPhone</b><span>Tocá <Share size={13} style={{ verticalAlign: '-2px' }} /> y elegí «Agregar a inicio». Después abrí el portal desde ese ícono y activá los avisos.</span></>}
        {err && <em className="pp-err">{err}</em>}
      </div>
      {(state === 'off' || state === 'on') && (
        <button type="button" className="pp-btn" onClick={toggle} disabled={busy}>
          {busy ? <span className="mp-spin" /> : state === 'on' ? 'Desactivar' : 'Activar avisos'}
        </button>
      )}
    </div>
  );
};
