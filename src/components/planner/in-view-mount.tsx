"use client";

import * as React from "react";
import { Shimmer } from "@/components/motion";

export interface InViewMountProps {
  children: React.ReactNode;
  placeholderClassName?: string;
  rootMargin?: string;
}

/**
 * Defers rendering heavy client chart bundles until the placeholder
 * approaches the viewport, cutting initial mobile TBT with zero layout shift.
 */
export function InViewMount({
  children,
  placeholderClassName = "h-[240px] w-full",
  rootMargin = "160px",
}: InViewMountProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin]);

  return (
    <div ref={containerRef}>
      {visible ? children : <Shimmer rounded="card" className={placeholderClassName} />}
    </div>
  );
}
