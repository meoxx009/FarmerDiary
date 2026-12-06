"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-full text-base font-semibold transition-colors min-h-[44px] px-6 py-2.5 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-lime text-ink border border-ink shadow-[0_6px_20px_-8px_rgba(8,9,11,0.22)] hover:brightness-[0.97]",
        secondary:
          "glass-clear text-ink border border-ink/20 hover:bg-white/75",
        ghost:
          "text-ink hover:bg-ink/5 border border-transparent",
      },
      size: {
        default: "min-h-[44px] px-6 py-2.5 text-base",
        sm: "min-h-[44px] px-4 py-2 text-sm",
        lg: "min-h-[50px] px-7 py-3 text-base",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Show subtle lime dot on secondary glass outline pills */
  showDot?: boolean;
  /** Show loading spinner and disable interaction */
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "primary",
      size,
      asChild = false,
      showDot,
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref
  ) {
    const prefersReduced = useReducedMotion();
    const shouldShowDot = (showDot ?? variant === "secondary") && !loading && size !== "icon";
    const isDisabled = Boolean(disabled || loading);

    const content = (
      <>
        {loading && (
          <Loader2
            aria-hidden="true"
            strokeWidth={1.5}
            className={cn("h-4 w-4 shrink-0", !prefersReduced && "animate-spin")}
          />
        )}
        {children !== undefined && children !== null && (
          <span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
            {children}
          </span>
        )}
        {shouldShowDot && (
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 shrink-0 rounded-full bg-lime ring-1 ring-ink/35"
          />
        )}
      </>
    );

    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={cn(buttonVariants({ variant, size, className }))}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    if (prefersReduced || isDisabled) {
      return (
        <button
          ref={ref}
          type={type}
          disabled={isDisabled}
          aria-busy={loading || undefined}
          className={cn(buttonVariants({ variant, size, className }))}
          {...props}
        >
          {content}
        </button>
      );
    }

    const {
      onAnimationStart: _onAnimStart,
      onDragStart: _onDragStart,
      onDragEnd: _onDragEnd,
      onDrag: _onDrag,
      ...restProps
    } = props;
    void _onAnimStart;
    void _onDragStart;
    void _onDragEnd;
    void _onDrag;

    return (
      <motion.button
        ref={ref}
        type={type}
        whileTap={{ scale: 0.96, y: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 24, mass: 0.6 }}
        className={cn(buttonVariants({ variant, size, className }))}
        {...restProps}
      >
        {content}
      </motion.button>
    );
  }
);

export { buttonVariants };
