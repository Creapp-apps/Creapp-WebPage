import React from 'react';
import { motion } from 'framer-motion';

interface Props {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  tone?: 'purple' | 'amber';
  'aria-label'?: string;
}

/** Casilla propia: caja redondeada con tilde que se dibuja al marcar. Sin marco ni sombras. */
export const Checkbox: React.FC<Props> = ({ checked, onChange, disabled, tone = 'purple', ...rest }) => {
  const on = tone === 'amber' ? 'bg-amber-500 border-amber-500' : 'bg-purple-600 border-purple-500';
  return (
    <button
      type="button" role="checkbox" aria-checked={checked} aria-label={rest['aria-label']} disabled={disabled}
      onClick={onChange}
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-200 ${disabled ? 'cursor-not-allowed border-white/5 bg-white/[0.02] opacity-40' : checked ? on : 'border-white/20 bg-[#0e0e12] hover:border-purple-400/60'}`}
    >
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="white" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <motion.path d="M3.5 8.5l3 3 6-6.5" initial={false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
    </button>
  );
};

export default Checkbox;
