// DeviceFrame — reproduce una escena 21st.dev (Remotion) como pieza del sitio y se maneja con seek(segundos), sin reloj propio.
// Las escenas son función pura del frame: con fps alto (120) el scrub de scroll/tiempo se ve continuo, no a saltos.
// Textos y marca ya están localizados (español, marca genérica) en src/video/*/_sources/.../scenes/devices.ts.

import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { Component as PhoneFeed } from '../../../video/mg-dev-phone-feed/mg-dev-phone-feed';
import { defaults as phoneDefaults } from '../../../video/mg-dev-phone-feed/mg-dev-phone-feed.schema';
import { Component as Laptop } from '../../../video/mg-dev-laptop/mg-dev-laptop';
import { defaults as laptopDefaults } from '../../../video/mg-dev-laptop/mg-dev-laptop.schema';
import './devices.css';

export const FPS = 120;
const DUR = 720;                              // settle = min(settleSeg·FPS, 80% de DUR) → 3,4 s y 3,6 s caben enteros
export type DeviceKind = 'phone' | 'laptop';
export interface DeviceHandle { seek: (sec: number) => void }
export interface DeviceCopy { kicker: string; headline: string; caption: string }

const SPEC = {
    phone: { C: PhoneFeed, d: phoneDefaults, settle: 3.4, colors: { ink: '#FFFFFF', accent: '#00F0FF', secondary: '#FF2D78', paper: '#FF2D78' } },
    laptop: { C: Laptop, d: laptopDefaults, settle: 3.6, colors: { ink: '#FFFFFF', accent: '#00F0FF', secondary: '#FF2D78', paper: '#05070F' } },
} as const;
export const settleOf = (k: DeviceKind) => SPEC[k].settle;

interface Props { kind: DeviceKind; copy?: DeviceCopy; className?: string }

export const DeviceFrame = forwardRef<DeviceHandle, Props>(({ kind, copy, className }, ref) => {
    const pl = useRef<PlayerRef>(null);
    const last = useRef(-1);
    const sp = SPEC[kind];
    const settleFrames = Math.min(Math.round(sp.settle * FPS), Math.round(DUR * 0.8));
    useImperativeHandle(ref, () => ({
        seek: (sec: number) => {
            // Cada seek recalcula el estilo de toda la escena 3D (cientos de nodos con unidades cqw): se limita a 24 pasos por segundo.
            const step = FPS / 24;
            const f = Math.max(0, Math.min(settleFrames, Math.round(Math.round((sec * FPS) / step) * step)));
            if (f === last.current) return;
            last.current = f;
            try { pl.current?.seekTo(f); } catch { /* aún no montó */ }
        },
    }), [settleFrames]);
    const inputProps = useMemo(() => ({ ...(sp.d as Record<string, unknown>), ...sp.colors, paintBackground: false, ...(copy ?? {}) }), [sp, copy]);
    return (
        <div className={`dv-frame dv-${kind}${copy ? '' : ' dv-nocopy'} ${className ?? ''}`}>
            <div className="dv-float">
                <Player
                    ref={pl}
                    component={sp.C as unknown as React.ComponentType<Record<string, unknown>>}
                    inputProps={inputProps}
                    durationInFrames={DUR} fps={FPS} compositionWidth={1920} compositionHeight={1080}
                    style={{ width: '100%', height: '100%' }}
                    controls={false} autoPlay={false} loop={false} clickToPlay={false} spaceKeyToPlayOrPause={false} doubleClickToFullscreen={false}
                />
            </div>
        </div>
    );
});
DeviceFrame.displayName = 'DeviceFrame';
export default DeviceFrame;
