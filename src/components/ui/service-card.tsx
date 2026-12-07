import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

import { cn } from "@/lib/utils";

// Tarjeta de servicio vertical. Basada en el ServiceCard de 21st.dev (ilustración que "asoma" de la tarjeta,
// hover con escala/rotación y flecha que late), adaptada a CreAPP: ilustración SVG isométrica propia en vez de
// imagen, tono por frente (desarrollo / seguridad / marketing) y formato vertical para el carrusel anclado.
const cardVariants = cva("lab-sv", {
  variants: {
    tone: {
      violet: "lab-sv--violet",
      magenta: "lab-sv--magenta",
      cyan: "lab-sv--cyan",
    },
  },
  defaultVariants: { tone: "violet" },
});

export interface ServiceCardProps
  extends Omit<React.ComponentPropsWithoutRef<"a">, "title">,
    VariantProps<typeof cardVariants> {
  /** Número de orden, ej. "01". */
  n: string;
  title: string;
  text: string;
  /** Rótulo del frente (Desarrollo, Seguridad, Marketing). */
  group: string;
  /** Ilustración (gráfico SVG isométrico). */
  art: React.ReactNode;
}

const cardAnimation = {
  hover: { y: -6, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as const } },
};
const artAnimation = {
  hover: { y: -4, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const } },
};
const arrowAnimation = {
  hover: { x: 3, y: -3, transition: { duration: 0.6, ease: "easeInOut" as const, repeat: Infinity, repeatType: "reverse" as const } },
};

const ServiceCard = React.forwardRef<HTMLAnchorElement, ServiceCardProps>(
  ({ className, tone, n, title, text, group, art, ...props }, ref) => (
    <motion.a
      ref={ref as React.Ref<HTMLAnchorElement>}
      className={cn(cardVariants({ tone }), className)}
      variants={cardAnimation}
      whileHover="hover"
      {...(props as object)}
    >
      <div className="lab-sv-top">
        <span className="lab-sv-n">( {n} )</span>
        <span className="lab-sv-group">{group}</span>
      </div>
      <h3 className="lab-sv-title">{title}</h3>
      <p className="lab-sv-text">{text}</p>
      <motion.div className="lab-sv-art" variants={artAnimation} aria-hidden="true">
        {art}
      </motion.div>
      <span className="lab-sv-go">
        Ver servicio
        <motion.span variants={arrowAnimation} className="lab-sv-arrow">
          <ArrowUpRight size={16} strokeWidth={1.75} />
        </motion.span>
      </span>
    </motion.a>
  ),
);
ServiceCard.displayName = "ServiceCard";

export { ServiceCard };
