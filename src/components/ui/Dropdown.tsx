import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption<T extends string | number> { value: T; label: string }

interface Props<T extends string | number> {
  value: T;
  options: DropdownOption<T>[];
  onChange: (v: T) => void;
  className?: string;
  'aria-label'?: string;
}

/** Selector propio de la plataforma: panel que baja suave y opciones que entran en cascada. */
export function Dropdown<T extends string | number>({ value, options, onChange, className = '', ...rest }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const pick = (v: T) => { onChange(v); setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return setOpen(false);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); setActive(Math.max(0, options.findIndex((o) => o.value === value))); return; }
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + d + options.length) % options.length);
    } else if ((e.key === 'Enter' || e.key === ' ') && open && active >= 0) {
      e.preventDefault();
      pick(options[active].value);
    } else if ((e.key === 'Enter' || e.key === ' ') && !open) {
      e.preventDefault();
      setOpen(true);
    }
  };

  return (
    <div ref={ref} className={`relative ${className}`} onKeyDown={onKey}>
      <button
        type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={rest['aria-label']}
        onClick={() => { setOpen((o) => !o); setActive(options.findIndex((o) => o.value === value)); }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs text-zinc-200 transition-colors duration-200 ${open ? 'border-purple-500/50 bg-[#14101c]' : 'border-white/10 bg-[#0e0e12] hover:border-white/20'}`}
      >
        <span className="truncate">{current?.label ?? ''}</span>
        <ChevronDown size={14} className={`shrink-0 text-zinc-500 transition-transform duration-300 ${open ? 'rotate-180 text-purple-400' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            variants={{
              hidden: { opacity: 0, y: -8, scaleY: 0.92 },
              show: { opacity: 1, y: 0, scaleY: 1, transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1], staggerChildren: 0.035, delayChildren: 0.04 } },
            }}
            initial="hidden" animate="show"
            exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: 'easeIn' } }}
            style={{ transformOrigin: 'top' }}
            className="absolute left-0 top-full z-40 mt-1.5 max-h-64 min-w-full overflow-auto rounded-xl border border-white/10 bg-[#14101c] p-1"
          >
            {options.map((o, i) => {
              const sel = o.value === value;
              return (
                <motion.li
                  key={String(o.value)} role="option" aria-selected={sel}
                  variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0, transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] } } }}
                  onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}
                  className={`flex cursor-pointer items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs transition-colors duration-150 ${i === active ? 'bg-purple-500/15 text-white' : 'text-zinc-300'} ${sel ? 'font-semibold' : ''}`}
                >
                  {o.label}
                  {sel && <Check size={13} className="text-purple-400" />}
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Dropdown;
