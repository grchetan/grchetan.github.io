import React from "react";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";

interface ShinyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
  variant?: "solid" | "outline" | "cyan" | "purple";
  as?: React.ElementType;
  to?: string;
  params?: Record<string, string>;
  href?: string;
  target?: string;
  rel?: string;
  download?: boolean;
}

export const ShinyButton = React.forwardRef<any, ShinyButtonProps>(
  ({ children, className, variant = "solid", as: Component = "button", ...props }, ref) => {
    const isOutline = variant === "outline";
    const isCyan = variant === "cyan";

    const MotionComponent = React.useMemo(() => motion.create(Component), [Component]);

    return (
      <MotionComponent
        ref={ref}
        initial={{ "--x": "100%" } as any}
        animate={{ "--x": "-100%" } as any}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        transition={{
          "--x": {
            repeat: Infinity,
            repeatType: "loop",
            repeatDelay: 1,
            duration: 2.2,
            ease: "linear",
          },
          scale: {
            type: "spring",
            stiffness: 300,
            damping: 18,
          },
        }}
        className={cn(
          "group/shiny relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full border px-6 py-2.5 font-sans text-[0.76rem] font-semibold uppercase tracking-[0.12em] transition-all duration-300 select-none cursor-pointer no-underline",
          isOutline
            ? "border-neutral-900/75 bg-white text-neutral-950 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.12)] hover:bg-neutral-100 dark:border-white/65 dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
            : isCyan
            ? "border-neutral-900 bg-white text-neutral-950 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.2)] hover:bg-neutral-950 hover:text-white dark:border-white/85 dark:bg-neutral-950 dark:text-white dark:hover:bg-white dark:hover:text-neutral-950"
            : "border-neutral-900 bg-white text-neutral-950 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.22)] hover:bg-neutral-950 hover:text-white dark:border-white/85 dark:bg-neutral-900 dark:text-white dark:hover:bg-white dark:hover:text-neutral-950",
          className
        )}
        {...props}
      >
        {/* Text kept fully crisp & legible at every frame of the shimmer */}
        <span
          className="relative z-10 inline-flex items-center gap-2"
          style={{
            maskImage:
              "linear-gradient(-75deg, rgba(255,255,255,1) calc(var(--x) + 18%), rgba(255,255,255,0.72) calc(var(--x) + 32%), rgba(255,255,255,1) calc(var(--x) + 95%))",
            WebkitMaskImage:
              "linear-gradient(-75deg, rgba(255,255,255,1) calc(var(--x) + 18%), rgba(255,255,255,0.72) calc(var(--x) + 32%), rgba(255,255,255,1) calc(var(--x) + 95%))",
          }}
        >
          {children}
        </span>

        {/* Smooth travelling sheen across the surface */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] bg-[linear-gradient(-75deg,transparent_calc(var(--x)+10%),rgba(0,0,0,0.08)_calc(var(--x)+28%),transparent_calc(var(--x)+46%))] dark:bg-[linear-gradient(-75deg,transparent_calc(var(--x)+10%),rgba(255,255,255,0.18)_calc(var(--x)+28%),transparent_calc(var(--x)+46%))]"
        />

        {/* Crisp animated border glint */}
        <span
          aria-hidden="true"
          style={{
            mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            maskComposite: "exclude",
            WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            WebkitMaskComposite: "xor",
          }}
          className="pointer-events-none absolute inset-0 z-20 block rounded-[inherit] bg-[linear-gradient(-75deg,transparent_calc(var(--x)+15%),rgba(0,0,0,0.55)_calc(var(--x)+25%),transparent_calc(var(--x)+100%))] p-px dark:bg-[linear-gradient(-75deg,transparent_calc(var(--x)+15%),rgba(255,255,255,0.9)_calc(var(--x)+25%),transparent_calc(var(--x)+100%))]"
        />
      </MotionComponent>
    );
  }
);

ShinyButton.displayName = "ShinyButton";

export default ShinyButton;
