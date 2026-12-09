import { clipboard, contextBridge, ipcRenderer, webUtils } from 'electron';

// Versión de la API del preload. SUBIR este número cada vez que cambie la superficie de
// `creappTerm`/`creapp` (p. ej. se sumó drag&drop, clipboard, etc.). El renderer lo compara
// contra EXPECTED_PRELOAD_API: si el preload en memoria quedó viejo (el background mode NO lo
// recarga al reabrir la ventana, solo al quit total), EmbeddedTerminal muestra un aviso y
// ofrece reiniciar en 1 clic, en vez de romperse en silencio (drag&drop/paste muertos).
const PRELOAD_API_VERSION = 3;

contextBridge.exposeInMainWorld('creapp', {
  runPreflight: () => ipcRenderer.invoke('preflight:run'),
  proceed: () => ipcRenderer.send('app:proceed'),
  apiVersion: PRELOAD_API_VERSION,
  // Reinicio limpio: recarga main + preload + renderer (única forma de refrescar el preload).
  restartApp: () => ipcRenderer.invoke('app:restart'),
});

// Bridge de toast + conectividad (overlay autocontenido del desktop).
const subscribe = (channel) => (cb) => {
  const h = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};
contextBridge.exposeInMainWorld('creappDesktop', {
  onToast: subscribe('desktop:toast'),
  onConnectivity: subscribe('desktop:connectivity'),
  onMotorStatus: subscribe('desktop:motor-status'),
  retry: (id) => ipcRenderer.send('desktop:retry', id),
  gitPush: () => ipcRenderer.invoke('desktop:git-push'),
  gitPull: () => ipcRenderer.invoke('desktop:git-pull'),
  observeUpload: (jobId) => ipcRenderer.invoke('desktop:observe-upload', jobId),
  dismiss: (id) => ipcRenderer.send('desktop:dismiss', id),
  openMotorTerminal: (command) => ipcRenderer.invoke('desktop:open-motor-terminal', command),
  // Puente campanita → notificación nativa del SO + badge del dock.
  notify: (payload) => ipcRenderer.send('desktop:notify', payload),
  // Token de aprobación del workflow de Trabajos (en memoria del main).
  woToken: () => ipcRenderer.invoke('desktop:wo-token'),
  setBadge: (n) => ipcRenderer.send('desktop:badge', n),
  // Confirmación de salida: el main pide el modal (onConfirmQuit) y el renderer responde.
  onConfirmQuit: subscribe('desktop:confirm-quit'),
  confirmQuit: () => ipcRenderer.send('desktop:quit-confirmed'),
  cancelQuit: () => ipcRenderer.send('desktop:quit-cancelled'),
});

// Terminal embebido: el renderer (xterm) habla con el PTY del main.
contextBridge.exposeInMainWorld('creappTerm', {
  start: (size) => ipcRenderer.invoke('term:start', size),
  onData: subscribe('term:data'),
  onExit: subscribe('term:exit'),
  write: (data) => ipcRenderer.send('term:write', data),
  resize: (cols, rows) => ipcRenderer.send('term:resize', { cols, rows }),
  dispose: () => ipcRenderer.send('term:dispose'),
  // Arrastrar y soltar un directorio/archivo del Finder sobre la terminal.
  // La ruta real SOLO se puede resolver acá: el preload comparte el DOM pero vive
  // en su propio world, así que ve el File nativo (no el clon que cruza contextBridge,
  // sobre el que webUtils.getPathForFile tira excepción). El listener corre en captura
  // a nivel window para ganarle a los handlers del textarea/canvas de xterm; sólo
  // actúa si el drop cae dentro del contenedor marcado con [data-creapp-terminal].
  // Al renderer sólo cruzan strings (las rutas), que sí sobreviven el bridge.
  onDropPaths: (cb) => {
    dropSubscribers.add(cb);
    return () => dropSubscribers.delete(cb);
  },
  // Clipboard nativo para pegar/copiar en la terminal. Con el Kitty keyboard protocol activo,
  // Cmd/Ctrl+V se reporta como evento de tecla (super+v) y NO dispara el paste del navegador,
  // así que el componente lo intercepta y escribe esto al PTY. readText/writeText de Electron
  // son fiables en el preload (no dependen de permisos de navigator.clipboard).
  readClipboard: () => clipboard.readText(),
  writeClipboard: (text) => clipboard.writeText(typeof text === 'string' ? text : ''),
  // Versión de la API (ver PRELOAD_API_VERSION). El componente la lee para detectar preload viejo.
  apiVersion: PRELOAD_API_VERSION,
});

const dropSubscribers = new Set();
const insideTerminal = (target) =>
  target && typeof target.closest === 'function' && target.closest('[data-creapp-terminal]');

window.addEventListener('dragover', (e) => {
  if (!insideTerminal(e.target)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
}, true);

window.addEventListener('drop', (e) => {
  if (!insideTerminal(e.target)) return;
  e.preventDefault();
  const files = e.dataTransfer && e.dataTransfer.files;
  if (!files || files.length === 0) return;
  const paths = [];
  for (const f of Array.from(files)) {
    try {
      const p = webUtils.getPathForFile(f);
      if (p) paths.push(p);
    } catch { /* File sin ruta (ej. arrastrado del navegador); se ignora */ }
  }
  if (paths.length === 0) return;
  for (const cb of dropSubscribers) {
    try { cb(paths); } catch { /* ignore */ }
  }
}, true);
