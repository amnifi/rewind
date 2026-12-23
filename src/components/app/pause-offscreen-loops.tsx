"use client";

import { useEffect } from "react";

/** A CSS animation that repeats forever (a float, ping, pulse, spin or sweep). */
function isLoop(animation: Animation): animation is CSSAnimation {
  return (
    animation instanceof CSSAnimation &&
    animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY
  );
}

/**
 * Pauses looping animations while their element is scrolled out of view and
 * plays them again when it comes back. One listener covers every loop in the
 * app, including ones added later.
 */
export function PauseOffscreenLoops() {
  useEffect(() => {
    /** The element's own loops and those of its ::before and ::after. */
    const loopsOf = (element: Element) =>
      element
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            isLoop(animation) &&
            (animation.effect as KeyframeEffect).target === element,
        );

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!target.isConnected) observer.unobserve(target);
        for (const loop of loopsOf(target)) {
          if (isIntersecting) loop.play();
          else loop.pause();
        }
      }
    });

    const watch = (element: EventTarget | null | undefined) => {
      if (!(element instanceof Element) || loopsOf(element).length === 0)
        return;
      // Observing again reports where it is now, so a restarted loop is
      // settled too.
      observer.unobserve(element);
      observer.observe(element);
    };

    const onStart = (event: AnimationEvent) => watch(event.target);
    document.addEventListener("animationstart", onStart);
    // Loops already running before this mounted.
    for (const animation of document.getAnimations()) {
      if (isLoop(animation)) {
        watch((animation.effect as KeyframeEffect).target);
      }
    }
    return () => {
      document.removeEventListener("animationstart", onStart);
      observer.disconnect();
    };
  }, []);

  return null;
}
