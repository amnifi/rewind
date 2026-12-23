"use client";

import { MotionConfig } from "motion/react";

/** The app's spring: quick to settle, with a little give. */
export const spring = { type: "spring", stiffness: 520, damping: 38 } as const;

/**
 * One motion vocabulary for Motion: the app spring by default, and
 * transforms dropped when the system asks for reduced motion (opacity and
 * colour changes still play, so state changes stay readable).
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      {children}
    </MotionConfig>
  );
}
