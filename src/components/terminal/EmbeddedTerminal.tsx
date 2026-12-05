import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

// Debe coincidir con PRELOAD_API_VERSION en desktop/preload.mjs. Si el preload cargado en
// memoria es más viejo que esto, drag&drop y paste están muertos hasta reiniciar la app
// (el background mode no recarga el preload al reabrir la ventana, solo al quit total).
const EXPECTED_PRELOAD_API = 3;

// Puente que expone el preload del desktop (window.creappTerm). En la web no existe.
type CreappTerm = {
  start: (size?: { cols: number; rows: number }) => Promise<{ ok: boolean; error?: string }>;
  onData: (cb: (d: string) => void) => () => void;
  onExit: (cb: (e: unknown) => void) => () => void;
  write: (d: string) => void;
  resize: (cols: number, rows: number) => void;
  dispose: () => void;
  // El preload resuelve las rutas del drop (ve el File nativo) y nos pasa sólo strings.
  onDropPaths: (cb: (paths: string[]) => void) => () => void;
  // Clipboard nativo (Electron) para pegar/copiar; opcionales por si el preload es viejo.
  readClipboard?: () => string;
  writeClipboard?: (text: string) => void;
  // Versión de la API del preload (ver EXPECTED_PRELOAD_API). Ausente = preload viejo.
  apiVersion?: number;
};

// Cita una ruta para el shell: comillas simples y escape de la comilla simple
// interna como '\''. Seguro ante espacios, paréntesis y acentos del Finder.
function shellQuote(p: string): string {
  return `'${p.replace(/'/g, `'\\''`)}'`;
}

export default function EmbeddedTerminal() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Preload viejo en memoria → drag&drop/paste muertos. Se avisa con un banner (no un no-op mudo).
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const creappTerm: CreappTerm | undefined = (window as unknown as { creappTerm?: CreappTerm }).creappTerm;
    const el = containerRef.current;
    if (!el) return;

    if (!creappTerm) {
      el.innerHTML =
        '<div style="padding:16px;color:#A1A1AA;font-size:13px">La terminal está disponible en la app de escritorio (CreAPP Suite).</div>';
      return;
    }

    // Detectar preload viejo: versión de API por debajo de lo esperado, o sin `onDropPaths`.
    // La terminal igual funciona; solo drag&drop y paste nativo necesitan un preload fresco.
    if ((creappTerm.apiVersion ?? 0) < EXPECTED_PRELOAD_API || typeof creappTerm.onDropPaths !== 'function') {
      setStale(true);
    }

    const term = new Terminal({
      fontSize: 13,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      cursorBlink: true,
      // NO activar el Kitty keyboard protocol (vtExtensions.kittyKeyboard). Al anunciarlo,
      // Claude Code pone su parser en modo Kitty y espera las teclas como `CSI u`, pero xterm
      // 6.1.0-beta se las sigue mandando en PLANO → Claude descarta el input y sale con error.
      // Confirmado por el log del PTY (handshake `\x1b[?0u` + teclas planas ignoradas). El
      // reporte mejorado de `/voice` (key-release) se reintroduce aparte cuando el handshake
      // beta↔Claude sea consistente.
      // Estética CreAPP: negro #070709 + violeta #A855F7 (tokens de @theme en src/index.css).
      theme: {
        background: '#070709',
        foreground: '#ECECEF',
        cursor: '#A855F7',
        cursorAccent: '#070709',
        selectionBackground: 'rgba(168,85,247,0.30)',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    fit.fit();

    let disposed = false;
    const offData = creappTerm.onData((d) => { if (!disposed) term.write(d); });
    const onInput = term.onData((d) => creappTerm.write(d));

    // Pegar/copiar: con el Kitty keyboard protocol activo (vtExtensions.kittyKeyboard), Cmd/Ctrl+V se
    // reporta como evento de tecla (super/ctrl+v) y NO dispara el paste del navegador. Interceptamos el
    // atajo ANTES de que xterm lo mande al PTY: Cmd+V (mac) o Ctrl+Shift+V (Linux/Win) pega el clipboard
    // nativo de Electron; Cmd+C / Ctrl+Shift+C copia la selección. Ctrl+C a secas sigue yendo como SIGINT.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      // Shift+Enter = salto de línea, no envío. Sin Kitty, xterm manda `\r` pelado (= Enter),
      // que Claude Code lee como "enviar". Lo mapeamos a meta-enter (`\x1b\r`, lo mismo que
      // Option+Enter en Mac), que Claude interpreta como newline. return false corta el default.
      if (e.key === 'Enter' && e.shiftKey) { if (!disposed) creappTerm.write('\x1b\r'); return false; }
      const mod = e.metaKey || (e.ctrlKey && e.shiftKey);
      if (mod && (e.key === 'v' || e.key === 'V')) {
        try { const text = creappTerm.readClipboard?.(); if (text) creappTerm.write(text); } catch { /* preload viejo */ }
        return false;
      }
      if (mod && (e.key === 'c' || e.key === 'C') && term.hasSelection()) {
        try { creappTerm.writeClipboard?.(term.getSelection()); } catch { /* preload viejo */ }
        return false;
      }
      return true;
    });

    // Shift+Enter lo resuelve el handler de `attachCustomKeyEventHandler` de arriba
    // (meta-enter `\x1b\r`), sin depender del Kitty keyboard protocol.

    // Arrastrar un directorio/archivo del Finder: insertar su ruta citada en el
    // prompt, como hace Terminal.app. El preload resuelve las rutas (ve el File nativo;
    // en el renderer File.path no existe y getPathForFile sobre el clon del bridge tira
    // excepción) y nos pasa sólo strings. Acá las citamos y escribimos al PTY. Varios a
    // la vez: separados por espacio.
    // Guard: si el preload en memoria es viejo (background mode no lo recarga al
    // reabrir la ventana, solo al quit total) onDropPaths no existe. No crashear.
    const offDrop = typeof creappTerm.onDropPaths === 'function'
      ? creappTerm.onDropPaths((paths) => {
          if (disposed || paths.length === 0) return;
          creappTerm.write(paths.map(shellQuote).join(' ') + ' ');
          term.focus();
        })
      : () => { /* preload viejo: drag&drop no disponible hasta reiniciar la app */ };

    Promise.resolve(creappTerm.start({ cols: term.cols, rows: term.rows }))
      .then(() => { if (!disposed) window.dispatchEvent(new Event('creapp:terminal-ready')); })
      .catch(() => { /* sin PTY: el que espera usa su timeout */ });

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
        creappTerm.resize(term.cols, term.rows);
      } catch { /* ignore */ }
    });
    ro.observe(el);

    return () => {
      disposed = true;
      try { offDrop(); } catch { /* ignore */ }
      try { offData(); } catch { /* ignore */ }
      try { onInput.dispose(); } catch { /* ignore */ }
      try { ro.disconnect(); } catch { /* ignore */ }
      try { term.dispose(); } catch { /* ignore */ }
      // No se llama creappTerm.dispose() acá: el cajón se mantiene montado (keep-mounted),
      // así que este cleanup solo corre al desmontar de verdad (cerrar la app), donde el
      // main ya mata el PTY en before-quit.
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#070709' }}>
      {stale && <StalePreloadBanner onDismiss={() => setStale(false)} />}
      <div
        ref={containerRef}
        data-creapp-terminal
        style={{ flex: '1 1 auto', minHeight: 0, width: '100%', padding: '8px 10px', background: '#070709', boxSizing: 'border-box' }}
      />
    </div>
  );
}

// Aviso de preload viejo: arrastrar carpetas y pegar están muertos hasta recargar el preload.
// Ofrece reinicio en 1 clic (creapp.restartApp); si el preload es tan viejo que no lo tiene,
// cae al instructivo ⌘Q. El × oculta el banner para recuperar el alto de la terminal.
function StalePreloadBanner({ onDismiss }: { onDismiss: () => void }) {
  const creapp = (window as unknown as { creapp?: { restartApp?: () => void } }).creapp;
  const canRestart = typeof creapp?.restartApp === 'function';
  const btn: CSSProperties = {
    border: '1px solid #A855F7', background: 'rgba(168,85,247,0.18)', color: '#ECECEF',
    borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
  };
  return (
    <div style={{
      flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
      background: '#1C1024', borderBottom: '1px solid #A855F7', color: '#ECECEF',
      fontSize: 12, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    }}>
      <span style={{ flex: 1, lineHeight: 1.35 }}>
        ⚠️ Arrastrar carpetas/archivos y pegar están desactivados: el preload quedó viejo. Reiniciá CreAPP Suite para activarlos.
      </span>
      {canRestart
        ? <button type="button" onClick={() => creapp!.restartApp!()} style={btn}>Reiniciar ahora</button>
        : <span style={{ opacity: 0.85, whiteSpace: 'nowrap' }}>Salí con ⌘Q y volvé a abrir.</span>}
      <button type="button" onClick={onDismiss} aria-label="Ocultar" title="Ocultar"
        style={{ border: 'none', background: 'transparent', color: '#A1A1AA', fontSize: 16, lineHeight: 1, cursor: 'pointer', padding: '0 2px' }}>×</button>
    </div>
  );
}
