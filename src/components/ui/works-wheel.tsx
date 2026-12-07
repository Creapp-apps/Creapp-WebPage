"use client";

// A portfolio index built as a wheel you turn.
//
// At rest the work sits in a ring around a title, each card tangent to the
// circle. The first notch of scroll blows the ring open into a vertical drum:
// the card at the front lies flat and full size, the ones above and below
// rotate away into hard perspective and run off the top and bottom of the
// frame. Keep turning and the drum carries the next piece round to the front.
//
// The whole thing is one number - `turn` - read by a single rAF pass that writes
// transforms straight to the DOM. 0 is the ring, 1 is the drum with item 0 at
// the front, and every whole number after that is one more item turned past.
//
// CreAPP: (1) `cover`: cubierta de marca que se retira solo en la tarjeta del frente. (2) La perspectiva vive en el
// contenedor de la rueda con transform-style:flat, así las tarjetas se componen por z-index y NO se atraviesan
// entre sí mientras el anillo se abre; el retroceso (translateZ) va dentro del transform de cada tarjeta.
// (3) Se agregó `onItemOpen` (click en una tarjeta). Un click "limpio" sobre la tarjeta del frente
// la abre; sobre otra, la trae al frente. El puntero está capturado por el stage, así que el click se
// resuelve en pointerup con elementsFromPoint.
import * as React from "react";

import { cn } from "@/lib/utils";

export interface WorksWheelItem {
  /** Project name. Shown beside the front card and in the index. */
  title: string;
  /** Cover art. Any src an <img> takes. */
  image: string;
  /** Where the card links to. Omit for a wheel that only browses. */
  href?: string;
  /** Cubierta de marca sobre la captura: se ve mientras la tarjeta no está al frente. */
  cover?: React.ReactNode;
}

export interface WorksWheelProps extends Omit<
  React.ComponentPropsWithoutRef<"section">,
  "children"
> {
  items: WorksWheelItem[];
  /** Sits in the middle of the ring. @default undefined */
  label?: string;
  /** Label on the card's hover affordance. Omit to drop it. @default undefined */
  action?: string;
  /** Called when the card at the front is clicked (or chosen with Enter). */
  onItemOpen?: (item: WorksWheelItem, index: number) => void;
  /** CreAPP · modo scroll (celular): el giro lo manda el scroll de la página (0..1) y no se captura ningún gesto, así la página nunca queda trabada. */
  progressRef?: { current: number };
  /** En modo scroll: pedido de traer al frente la tarjeta `index` (el padre scrollea la página hasta ahí). */
  onJump?: (index: number) => void;
}

const CARD_H = 0.35; // front card height, of the stage
const CARD_MAX_W = 0.34; // ... but never wider than this much of the stage
const CARD_RATIO = 1.45; // card width / height
const STEP = 40; // degrees between cards on the drum
const DRUM = 2.22; // drum radius, in card heights - and everything below likewise
const LENS = 2.7; // perspective distance
const RING_R = 1.14; // ring radius
const BOW = 1.82;
const TITLE = 0.124; // ring label and front-card title
const INDEX = 0.04; // the index down the right-hand side
const CULL = 1.6;

const WHEEL_UNITS = 900;
const DRAG_UNITS = 420;
const SETTLE = 140;
const EASE = 0.12;
const CLICK_SLOP = 6;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Stage = { w: number; h: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

const bowAt = (drumDeg: number, bow: number) =>
  -bow * (1 - Math.cos(rad(drumDeg)));

function place(
  ringDeg: number,
  drumDeg: number,
  ringR: number,
  drumR: number,
  bow: number,
  m: number,
) {
  return (
    `translateX(${m * bowAt(drumDeg, bow)}px)` +
    ` rotateZ(${(1 - m) * ringDeg}deg) translateY(${-(1 - m) * ringR}px)` +
    ` rotateX(${m * drumDeg}deg) translateZ(${m * drumR}px)`
  );
}

export function WorksWheel({
  items,
  label = "Works '26",
  action = "View",
  onItemOpen,
  progressRef,
  onJump,
  className,
  ...props
}: WorksWheelProps) {
  const stageRef = React.useRef<HTMLDivElement>(null);
  const wheelRef = React.useRef<HTMLDivElement>(null);
  const cardRefs = React.useRef<(HTMLElement | null)[]>([]);
  const labelRef = React.useRef<HTMLDivElement>(null);
  const titleRef = React.useRef<HTMLDivElement>(null);

  const turn = React.useRef(0);
  const target = React.useRef(0);
  const [active, setActive] = React.useState(0);
  const [stage, setStage] = React.useState<Stage>({ w: 0, h: 0 });

  const count = items.length;
  const last = Math.max(count - 1, 0);

  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const read = () => setStage({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const metrics = React.useMemo(() => {
    const { w, h } = stage;
    const narrow = w > 0 && w < 700;
    const cardW = Math.min(h * CARD_H * CARD_RATIO, w * (narrow ? 0.8 : CARD_MAX_W));   // en celular la tarjeta ocupa casi todo el ancho
    const cardH = cardW / CARD_RATIO;
    const drumR = cardH * DRUM;
    const ringR = narrow ? Math.min(cardH * RING_R, w * 0.3) : cardH * RING_R;   // en celular el anillo tiene que entrar en el ancho
    const ringScale = count
      ? clamp((((2 * Math.PI * ringR) / count) * 0.82) / (cardW || 1), 0.16, 1)
      : 1;
    return {
      cardW,
      cardH,
      ringR,
      ringScale,
      drumR,
      bow: cardH * BOW,
      depth: cardH * LENS,
      narrow,
      title: Math.max(cardH * TITLE, narrow ? 22 : 0),
      index: Math.max(cardH * INDEX, 11),
    };
  }, [stage, count]);

  React.useEffect(() => {
    if (!stage.h) return;
    let frame = 0;
    const { ringR, ringScale, drumR, bow } = metrics;

    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (progressRef) target.current = clamp(progressRef.current * (last + 1), 0, last + 1);
      const gap = target.current - turn.current;
      if (Math.abs(gap) < 0.0005) turn.current = target.current;
      else turn.current += gap * (reduced ? 1 : EASE);

      const t = turn.current;
      const m = clamp(t, 0, 1);
      const pos = Math.max(0, t - 1);

      for (let i = 0; i < count; i++) {
        const d = i - pos;
        const drumDeg = d * STEP;
        const card = cardRefs.current[i];
        if (card) {
          card.style.transform = `translateZ(${-m * drumR}px) ` + place(
            d * (360 / count),
            drumDeg,
            ringR,
            drumR,
            bow,
            m,
          );
          card.style.opacity = m > 0.5 && Math.abs(d) > CULL ? "0" : "1";
          card.style.zIndex = String(Math.round(100 - Math.abs(d) * 2));
        }
        const face = card?.firstElementChild as HTMLElement | null;
        if (face) face.style.transform = `scale(${lerp(ringScale, 1, m)})`;
        const cov = face?.querySelector("[data-cover]") as HTMLElement | null;
        if (cov) cov.style.opacity = String(1 - m * clamp(1 - Math.abs(d) * 1.8, 0, 1));
      }

      if (labelRef.current) labelRef.current.style.opacity = String(1 - m);
      if (titleRef.current) titleRef.current.style.opacity = String(m);
      const near = clamp(Math.round(pos), 0, last);
      setActive((prev) => (prev === near ? prev : near));
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [metrics, stage.h, count, last, reduced, progressRef]);

  const to = React.useCallback(
    (next: number) => {
      target.current = clamp(next, 0, last + 1);
    },
    [last],
  );

  const settling = React.useRef(0);

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el || progressRef) return;      // en modo scroll la rueda mueve la página, no la tarjeta
    const onWheel = (event: WheelEvent) => {
      const next = target.current + event.deltaY / WHEEL_UNITS;
      if (next > 0 && next < last + 1) event.preventDefault();
      to(next);
      window.clearTimeout(settling.current);
      settling.current = window.setTimeout(
        () => to(Math.round(target.current)),
        SETTLE,
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.clearTimeout(settling.current);
    };
  }, [to, last, progressRef]);

  const drag = React.useRef<number | null>(null);
  const downAt = React.useRef<{ x: number; y: number } | null>(null);
  const moved = React.useRef(false);

  /** Click resuelto a mano: el stage tiene capturado el puntero, así que el click no llega a la tarjeta. */
  const choose = (index: number) => {
    const inDrum = turn.current > 0.5;
    if (inDrum && index === Math.round(Math.max(0, turn.current - 1))) {
      if (onItemOpen) onItemOpen(items[index], index);
    } else if (progressRef) {
      onJump?.(index);
    } else {
      to(index + 1);
    }
  };

  return (
    <section
      aria-label={label}
      className={cn(
        "bg-background text-foreground relative h-full min-h-[24rem] w-full overflow-hidden select-none",
        className,
      )}
      {...props}
    >
      <div
        ref={stageRef}
        tabIndex={0}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`works-wheel-${active}`}
        style={{ touchAction: progressRef ? "pan-y" : "pan-x" }}
        className="focus-visible:outline-foreground absolute inset-0 cursor-grab outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 active:cursor-grabbing"
        onPointerDown={(event) => {
          downAt.current = { x: event.clientX, y: event.clientY };
          moved.current = false;
          if (progressRef) return;      // modo scroll: nada de captura, el navegador scrollea
          drag.current = event.clientY;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const o = downAt.current;
          if (progressRef) { if (o && Math.hypot(event.clientX - o.x, event.clientY - o.y) > CLICK_SLOP) moved.current = true; return; }
          if (drag.current === null) return;
          if (o && Math.hypot(event.clientX - o.x, event.clientY - o.y) > CLICK_SLOP) moved.current = true;
          to(target.current + (drag.current - event.clientY) / DRAG_UNITS);
          drag.current = event.clientY;
        }}
        onPointerUp={(event) => {
          drag.current = null;
          if (progressRef && !downAt.current) return;
          if (!moved.current) {
            const hit = document
              .elementsFromPoint(event.clientX, event.clientY)
              .find((n) => (n as HTMLElement).dataset?.wheelIndex !== undefined) as HTMLElement | undefined;
            if (hit) choose(Number(hit.dataset.wheelIndex));
            return;
          }
          if (!progressRef && target.current > 1) to(Math.round(target.current));
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") to(Math.round(target.current) + 1);
          else if (event.key === "ArrowUp") to(Math.round(target.current) - 1);
          else if (event.key === "Enter" && onItemOpen) {
            const i = clamp(Math.round(Math.max(0, turn.current - 1)), 0, last);
            onItemOpen(items[i], i);
          } else return;
          event.preventDefault();
        }}
      >
        <div
          ref={wheelRef}
          className="absolute top-1/2 left-1/2"
          style={{ perspective: `${metrics.depth}px`, transformStyle: "flat" }}
        >
          {items.map((item, i) => {
            const Tag = (item.href ? "a" : "div") as "a";
            return (
              <React.Fragment key={item.title}>
                <Tag
                  id={`works-wheel-${i}`}
                  role="option"
                  aria-selected={i === active}
                  href={item.href}
                  data-wheel-index={i}
                  ref={(node: HTMLElement | null) => {
                    cardRefs.current[i] = node;
                  }}
                  className="group absolute [backface-visibility:hidden]"
                  style={{
                    width: metrics.cardW,
                    height: metrics.cardH,
                    marginLeft: -metrics.cardW / 2,
                    marginTop: -metrics.cardH / 2,
                  }}
                >
                  <span className="bg-muted shadow-foreground/12 relative block size-full overflow-hidden rounded-lg shadow-[0_18px_40px_-18px_var(--tw-shadow-color)]">
                    <img
                      src={item.image}
                      alt={item.title}
                      draggable={false}
                      className="size-full object-cover object-top"
                    />
                    {item.cover ? (
                      <span
                        data-cover
                        className="pointer-events-none absolute inset-0 block"
                        style={{ containerType: "inline-size" }}
                      >
                        {item.cover}
                      </span>
                    ) : null}
                    {action && (item.href || onItemOpen) ? (
                      <span className="bg-background/80 text-foreground pointer-events-none absolute right-3 bottom-3 flex translate-y-1 items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] opacity-0 backdrop-blur-sm transition group-hover:translate-y-0 group-hover:opacity-100">
                        <svg
                          viewBox="0 0 12 12"
                          className="size-2.5"
                          aria-hidden="true"
                        >
                          <path
                            d="M3 9 9 3M4 3h5v5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        {action}
                      </span>
                    ) : null}
                  </span>
                </Tag>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      <div
        ref={labelRef}
        className="pointer-events-none absolute inset-0 grid place-items-center tracking-tight"
        style={{ fontSize: metrics.title }}
      >
        {label}
      </div>
      <div
        ref={titleRef}
        className="pointer-events-none absolute top-1/2 left-[8%] -translate-y-1/2 tracking-tight opacity-0"
        style={metrics.narrow ? { display: "none" } : { fontSize: metrics.title }}
      >
        {items[active]?.title}
      </div>

      <ol
        className="text-muted-foreground absolute top-[7.5%] right-[2.5%] text-right leading-[1.75]"
        style={{ fontSize: metrics.index, display: metrics.narrow ? "none" : undefined }}
      >
        {items.map((item, i) => (
          <li key={item.title}>
            <button
              type="button"
              onClick={() => to(i + 1)}
              className={cn(
                "focus-visible:outline-foreground cursor-pointer transition-colors outline-none focus-visible:outline-1",
                i === active && "text-foreground font-medium",
              )}
            >
              {item.title}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default WorksWheel;
