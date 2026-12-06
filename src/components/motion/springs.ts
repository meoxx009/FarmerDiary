import type { Transition } from "motion/react";

export const SPRING_GENTLE = {
  type: "spring",
  stiffness: 220,
  damping: 26,
  mass: 0.9,
} as const;

export const SPRING_SNAPPY = {
  type: "spring",
  stiffness: 380,
  damping: 28,
  mass: 0.7,
} as const;

export const INSTANT_TRANSITION = {
  duration: 0,
} as const;

export type SpringPreset = "gentle" | "snappy";

/**
 * Returns the requested shared spring preset, collapsing to instant under reduced motion.
 */
export function springTransition(
  prefersReduced: boolean | null | undefined,
  preset: SpringPreset = "gentle"
): Transition {
  if (prefersReduced) return INSTANT_TRANSITION;
  return preset === "snappy" ? SPRING_SNAPPY : SPRING_GENTLE;
}
