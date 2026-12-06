"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

const BLOB_PATHS = [
  "M44.5,-54.8C57.6,-45.2,68.1,-31.4,71.7,-15.7C75.2,0,71.8,17.6,62.3,31.3C52.8,45,37.2,54.8,20.2,61.6C3.2,68.4,-15.2,72.2,-31.5,66.2C-47.8,60.3,-62,44.6,-68.5,26.4C-75,8.2,-73.8,-12.5,-64.6,-29.2C-55.5,-45.9,-38.4,-58.6,-21,-64.5C-3.7,-70.4,13.9,-69.5,29.5,-63.2C34.9,-61,40.1,-58.1,44.5,-54.8Z",
  "M49.2,-58.1C62.1,-48.3,69.8,-31.7,72.4,-14.6C75,2.4,72.5,19.9,63.3,34C54.1,48.1,38.2,58.8,21,64.8C3.8,70.7,-14.7,71.9,-31.2,65.5C-47.7,59.1,-62.2,45.1,-68.9,28.1C-75.6,11.1,-74.5,-8.9,-65.8,-25.6C-57.1,-42.2,-40.8,-55.5,-24.1,-63.4C-7.4,-71.3,9.7,-73.8,25.6,-68.9C34.4,-66.2,42.5,-62.4,49.2,-58.1Z",
  "M41.7,-49.6C55.1,-39.5,67.8,-27.4,72.1,-12.6C76.4,2.2,72.3,19.8,62.3,33.6C52.3,47.4,36.4,57.5,19.2,63.3C2.1,69,-16.3,70.5,-32.2,63.7C-48.1,56.9,-61.6,41.8,-68.1,24.4C-74.6,7,-74.1,-12.7,-65.3,-28.9C-56.5,-45,-39.4,-57.5,-22,-62.9C-4.6,-68.3,13.1,-66.6,27.8,-59.8C33.1,-57.4,37.8,-53.6,41.7,-49.6Z",
];

export interface LiquidBlobProps {
  className?: string;
  tone?: "blue" | "blue-soft";
}

export function LiquidBlob({ className, tone = "blue" }: LiquidBlobProps) {
  const prefersReduced = useReducedMotion();
  const fill =
    tone === "blue" ? "rgba(168, 201, 200, 0.42)" : "rgba(217, 232, 231, 0.72)";

  return (
    <svg
      viewBox="-90 -90 180 180"
      aria-hidden="true"
      className={cn("pointer-events-none select-none", className)}
    >
      {prefersReduced ? (
        <path d={BLOB_PATHS[0]} fill={fill} />
      ) : (
        <motion.path
          d={BLOB_PATHS[0]}
          fill={fill}
          animate={{ d: [BLOB_PATHS[0], BLOB_PATHS[1], BLOB_PATHS[2], BLOB_PATHS[0]] }}
          transition={{
            duration: 14,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      )}
    </svg>
  );
}
