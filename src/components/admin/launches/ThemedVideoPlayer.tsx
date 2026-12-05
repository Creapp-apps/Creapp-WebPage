import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';

const fmt = (s: number): string => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

interface Props {
  src: string;
  poster?: string;
  className?: string;
}

/** Reproductor con la estética de la plataforma (grafito + violeta), sin controles nativos del navegador. */
export const ThemedVideoPlayer: React.FC<Props> = ({ src, poster, className = '' }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);

  const toggle = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) void v.play(); else v.pause();
  }, []);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const on = () => setPlaying(true);
    const off = () => setPlaying(false);
    const time = () => setCur(v.currentTime);
    const meta = () => setDur(v.duration);
    v.addEventListener('play', on);
    v.addEventListener('pause', off);
    v.addEventListener('ended', off);
    v.addEventListener('timeupdate', time);
    v.addEventListener('loadedmetadata', meta);
    return () => {
      v.removeEventListener('play', on);
      v.removeEventListener('pause', off);
      v.removeEventListener('ended', off);
      v.removeEventListener('timeupdate', time);
      v.removeEventListener('loadedmetadata', meta);
    };
  }, [src]);

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = ref.current;
    if (!v || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    v.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * dur;
  };

  const pct = dur ? (cur / dur) * 100 : 0;
  const btn = 'p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition-colors';

  return (
    <div ref={wrap} className={`relative group w-full h-full bg-black ${className}`}>
      <video
        ref={ref}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        onClick={toggle}
        className="w-full h-full object-contain cursor-pointer"
      />
      {!playing && (
        <button
          type="button" aria-label="Reproducir" onClick={toggle}
          className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shadow-[0_0_28px_rgba(124,58,237,0.55)] transition-colors"
        >
          <Play size={22} className="ml-0.5" fill="currentColor" />
        </button>
      )}
      <div className={`absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-8 bg-gradient-to-t from-black/85 to-transparent transition-opacity ${playing ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'}`}>
        <div className="h-4 flex items-center cursor-pointer" onClick={seek} role="slider" aria-label="Progreso"
          aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(cur)}>
          <div className="relative w-full h-1 rounded-full bg-white/15 group-hover:h-1.5 transition-all">
            <div className="absolute inset-y-0 left-0 rounded-full bg-violet-500" style={{ width: `${pct}%` }} />
            <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow" style={{ left: `calc(${pct}% - 6px)` }} />
          </div>
        </div>
        <div className="flex items-center gap-1 mt-0.5">
          <button type="button" className={btn} onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproducir'}>
            {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>
          <span className="text-[11px] tabular-nums text-zinc-300">{fmt(cur)} / {fmt(dur)}</span>
          <span className="flex-1" />
          <button type="button" className={btn} aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            onClick={() => { const v = ref.current; if (v) { v.muted = !v.muted; setMuted(v.muted); } }}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button type="button" className={btn} aria-label="Pantalla completa"
            onClick={() => { void (wrap.current?.requestFullscreen?.()); }}>
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ThemedVideoPlayer;
