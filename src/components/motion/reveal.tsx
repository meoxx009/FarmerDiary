"use client";

import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";
import { SPRING_GENTLE } from "./springs";

export interface RevealProps extends HTMLMotionProps<"div"> {
  delay?: number;
  staggerIndex?: number;
  staggerStep?: number;
  yOffset?: number;
  children: React.ReactNode;
}

export function Reveal({
  delay = 0,
  staggerIndex = 0,
  staggerStep = 0.06,
  yOffset: _yOffset = 18,
  className,
  children,
  ...props
}: RevealProps) {
  void _yOffset;
  const prefersReduced = useReducedMotion();
  const totalDelay = delay + staggerIndex * staggerStep;

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        ...SPRING_GENTLE,
        delay: totalDelay,
      }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}
