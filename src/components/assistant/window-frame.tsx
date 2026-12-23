"use client";

import { type RefObject, useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "assistant-window";
const MIN_WIDTH = 320;
const MIN_HEIGHT = 400;
/** Space kept between the window and the viewport's edges. */
const MARGIN = 8;
/** Width of the window when made bigger. */
const BIG_WIDTH = 576;

/** Where the window sits and how big it is, in viewport pixels. */
export type Frame = { x: number; y: number; w: number; h: number };

type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Fully on screen, no smaller than the minimum. */
function clamp(frame: Frame): Frame {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(Math.max(frame.w, MIN_WIDTH), vw - MARGIN * 2);
  const h = Math.min(Math.max(frame.h, MIN_HEIGHT), vh - MARGIN * 2);
  return {
    w: Math.round(w),
    h: Math.round(h),
    x: Math.round(Math.min(Math.max(frame.x, MARGIN), vw - w - MARGIN)),
    y: Math.round(Math.min(Math.max(frame.y, MARGIN), vh - h - MARGIN)),
  };
}

function load(): Frame | null {
  try {
    const value = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Frame> | null;
    if (!value) return null;
    const { x, y, w, h } = value;
    return [x, y, w, h].every(Number.isFinite) ? clamp(value as Frame) : null;
  } catch {
    return null;
  }
}

function save(frame: Frame | null) {
  try {
    if (frame) localStorage.setItem(STORAGE_KEY, JSON.stringify(frame));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

/**
 * The floating window's own position and size: dragged by its header,
 * resized from its edges and corners, kept per browser. Null leaves it at
 * its default spot above the launcher.
 */
export function useWindowFrame(ref: RefObject<HTMLElement | null>) {
  const [frame, setFrame] = useState<Frame | null>(null);

  useEffect(() => {
    setFrame(load());
    const onResize = () => setFrame((current) => current && clamp(current));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /** Follows the pointer from a press until release, then keeps the result. */
  const track = useCallback(
    (
      event: React.PointerEvent<HTMLElement>,
      next: (start: Frame, dx: number, dy: number) => Frame,
    ) => {
      const box = ref.current?.getBoundingClientRect();
      if (event.button !== 0 || !box) return;
      event.preventDefault();
      const start = { x: box.left, y: box.top, w: box.width, h: box.height };
      const originX = event.clientX;
      const originY = event.clientY;
      const handle = event.currentTarget;
      let latest = start;
      handle.setPointerCapture(event.pointerId);
      document.body.style.userSelect = "none";

      const onMove = (move: PointerEvent) => {
        latest = clamp(
          next(start, move.clientX - originX, move.clientY - originY),
        );
        setFrame(latest);
      };
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        document.body.style.userSelect = "";
        if (latest !== start) save(latest);
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    },
    [ref],
  );

  const onDragStart = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      // Buttons in the header still click.
      if ((event.target as Element).closest("button, a, input, textarea")) {
        return;
      }
      track(event, (start, dx, dy) => ({
        ...start,
        x: start.x + dx,
        y: start.y + dy,
      }));
    },
    [track],
  );

  const onResizeStart = useCallback(
    (edge: Edge) => (event: React.PointerEvent<HTMLElement>) =>
      track(event, (start, dx, dy) => {
        let { x, y, w, h } = start;
        if (edge.includes("e")) w = start.w + dx;
        if (edge.includes("s")) h = start.h + dy;
        // Dragging the left or top edge keeps the opposite edge in place.
        if (edge.includes("w")) {
          w = Math.max(MIN_WIDTH, start.w - dx);
          x = start.x + start.w - w;
        }
        if (edge.includes("n")) {
          h = Math.max(MIN_HEIGHT, start.h - dy);
          y = start.y + start.h - h;
        }
        return { x, y, w, h };
      }),
    [track],
  );

  /** Bigger at the right edge, or back to the default spot and size. */
  const toggleSize = useCallback(() => {
    setFrame((current) => {
      const next = current
        ? null
        : clamp({
            w: BIG_WIDTH,
            h: window.innerHeight,
            x: window.innerWidth,
            y: 0,
          });
      save(next);
      return next;
    });
  }, []);

  return { frame, onDragStart, onResizeStart, toggleSize };
}

const EDGES: { edge: Edge; className: string }[] = [
  { edge: "n", className: "inset-x-3 top-0 h-1.5 cursor-ns-resize" },
  { edge: "s", className: "inset-x-3 bottom-0 h-1.5 cursor-ns-resize" },
  { edge: "e", className: "inset-y-3 right-0 w-1.5 cursor-ew-resize" },
  { edge: "w", className: "inset-y-3 left-0 w-1.5 cursor-ew-resize" },
  { edge: "nw", className: "top-0 left-0 size-3 cursor-nwse-resize" },
  { edge: "se", className: "right-0 bottom-0 size-3 cursor-nwse-resize" },
  { edge: "ne", className: "top-0 right-0 size-3 cursor-nesw-resize" },
  { edge: "sw", className: "bottom-0 left-0 size-3 cursor-nesw-resize" },
];

/** Invisible grips along the window's edges and corners. */
export function ResizeHandles({
  onResizeStart,
}: {
  onResizeStart: ReturnType<typeof useWindowFrame>["onResizeStart"];
}) {
  return EDGES.map(({ edge, className }) => (
    <div
      key={edge}
      aria-hidden="true"
      onPointerDown={onResizeStart(edge)}
      className={cn("absolute z-10 touch-none", className)}
    />
  ));
}
