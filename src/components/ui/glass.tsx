"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type GlassVariant = "clear" | "frost" | "solid-frost" | "blue" | "ink";

export interface GlassProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  /** Apply SVG refraction edge ONLY for nav bar and floating chat button in Chromium */
  refractionEdge?: boolean;
  /** Enable subtle cursor-following specular sheen on fine pointers */
  sheen?: boolean;
  /** Add subtle Kisan ka khata horizontal ruling lines */
  diaryLines?: boolean;
  /** Render as rounded pill (999px) instead of card (24px) */
  pill?: boolean;
}

const variantClassMap: Record<GlassVariant, string> = {
  clear: "glass-clear",
  frost: "glass-frost",
  "solid-frost": "glass-solid-frost",
  blue: "glass-blue",
  ink: "glass-ink",
};

export const Glass = React.forwardRef<HTMLDivElement, GlassProps>(
  function Glass(
    {
      variant = "frost",
      refractionEdge = false,
      sheen = true,
      diaryLines = false,
      pill = false,
      className,
      onPointerMove,
      onPointerLeave,
      children,
      ...props
    },
    forwardedRef
  ) {
    const innerRef = React.useRef<HTMLDivElement | null>(null);
    const [chromiumChecked, setChromiumChecked] = React.useState(false);

    React.useEffect(() => {
      if (!refractionEdge || chromiumChecked) return;
      const ua = navigator.userAgent;
      const isChromium =
        (/Chrome|Chromium|Edg/.test(ua) && !/Firefox/.test(ua)) ||
        "chrome" in window;
      if (isChromium) {
        document.documentElement.setAttribute("data-chromium", "true");
      }
      setChromiumChecked(true);
    }, [refractionEdge, chromiumChecked]);

    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const handlePointerMove = React.useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onPointerMove?.(e);
        if (!sheen || variant === "ink" || e.pointerType === "touch") return;
        const el = innerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        el.style.setProperty("--my", `${e.clientY - rect.top}px`);
        el.style.setProperty("--sheen-opacity", "1");
      },
      [sheen, variant, onPointerMove]
    );

    const handlePointerLeave = React.useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onPointerLeave?.(e);
        const el = innerRef.current;
        if (!el) return;
        el.style.setProperty("--sheen-opacity", "0");
      },
      [onPointerLeave]
    );

    return (
      <div
        ref={setRefs}
        data-sheen={sheen && variant !== "ink" ? "true" : "false"}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={cn(
          "glass-surface",
          variantClassMap[variant],
          refractionEdge && "glass-refraction",
          diaryLines && variant !== "ink" && "glass-diary-lines",
          pill && "rounded-full",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
