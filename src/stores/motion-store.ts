"use client";

import { create } from "zustand";

interface MotionState {
  reducedMotionPreview: boolean;
  setReducedMotionPreview: (value: boolean) => void;
  toggleReducedMotionPreview: () => void;
}

export const useMotionStore = create<MotionState>((set) => ({
  reducedMotionPreview: false,
  setReducedMotionPreview: (value) => set({ reducedMotionPreview: value }),
  toggleReducedMotionPreview: () =>
    set((state) => ({ reducedMotionPreview: !state.reducedMotionPreview })),
}));
