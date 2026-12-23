"use client";

import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

/** A button revealed by swiping a row sideways on a touch screen. */
export type SwipeAction = {
  label: string;
  icon: ReactNode;
  run: () => void;
  tone: "primary" | "destructive" | "success" | "warning" | "info";
};

const toneClass: Record<SwipeAction["tone"], string> = {
  primary: "bg-primary text-primary-foreground",
  destructive: "bg-destructive text-primary-foreground dark:text-background",
  success: "bg-success text-primary-foreground dark:text-background",
  warning: "bg-warning text-primary-foreground dark:text-background",
  info: "bg-info text-primary-foreground dark:text-background",
};

/** Width of one revealed button. */
const ACTION_WIDTH = 72;
/** Movement before a touch counts as a swipe or a scroll. */
const SLOP = 8;
/** Past this share of the row, letting go runs the outermost action. */
const FULL_SWIPE = 0.6;

/** Closes whichever row is open, so only one shows its buttons at a time. */
let closeOpenRow: (() => void) | null = null;

/**
 * iOS-style swipe actions for a list row, touch only. Swipe right for
 * `leading`, left for `trailing`; the first of each sits at the edge and
 * runs on a long swipe. A tap closes an open row instead of following it.
 * Render inside a `relative overflow-hidden` row; `className` lays out the
 * row's content, which slides over the buttons.
 */
export function SwipeLayer({
  leading = [],
  trailing = [],
  className,
  children,
}: {
  leading?: SwipeAction[];
  trailing?: SwipeAction[];
  className?: string;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  /** The row's width, measured when a swipe starts. */
  const [rowWidth, setRowWidth] = useState(0);
  // Stable, so it can be compared with `closeOpenRow`.
  const [closeSelf] = useState(() => () => setOffset(0));
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    base: number;
    axis: "x" | "y" | null;
  } | null>(null);
  /** Swallows the click that ends a swipe or closes an open row. */
  const swallowClick = useRef(false);
  const armed = rowWidth > 0 && Math.abs(offset) > rowWidth * FULL_SWIPE;

  function close() {
    setOffset(0);
    if (closeOpenRow === closeSelf) closeOpenRow = null;
  }

  function openTo(next: number) {
    if (closeOpenRow && closeOpenRow !== closeSelf) closeOpenRow();
    closeOpenRow = closeSelf;
    setOffset(next);
  }

  // An open row closes on a touch anywhere else.
  useEffect(() => {
    if (offset === 0 || dragging) return;
    function onPointerDown(event: PointerEvent) {
      const row = content.current?.parentElement;
      if (row && !row.contains(event.target as Node)) setOffset(0);
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [offset, dragging]);

  if (!leading.length && !trailing.length) {
    return <div className={className}>{children}</div>;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch") return;
    swallowClick.current = false;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      base: offset,
      axis: null,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (g.axis === null) {
      if (Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy)) {
        g.axis = "x";
        setDragging(true);
        setRowWidth(event.currentTarget.offsetWidth);
        event.currentTarget.setPointerCapture(event.pointerId);
      } else if (Math.abs(dy) > SLOP) {
        g.axis = "y";
      }
    }
    if (g.axis !== "x") return;
    let next = g.base + dx;
    if (!leading.length) next = Math.min(0, next);
    if (!trailing.length) next = Math.max(0, next);
    const max = event.currentTarget.offsetWidth;
    setOffset(Math.max(-max, Math.min(max, next)));
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    gesture.current = null;
    if (g.axis !== "x") {
      // A tap on an open row closes it rather than opening the item.
      if (g.base !== 0 && g.axis === null) {
        swallowClick.current = true;
        close();
      }
      return;
    }
    setDragging(false);
    swallowClick.current = true;
    const current = offset;
    const actions = current > 0 ? leading : trailing;
    const revealed = actions.length * ACTION_WIDTH;
    if (event.type === "pointerup" && armed) {
      close();
      actions[0]?.run();
    } else if (Math.abs(current) > revealed / 2) {
      openTo(Math.sign(current) * revealed);
    } else {
      close();
    }
  }

  function panel(side: "leading" | "trailing") {
    const actions = side === "leading" ? leading : trailing;
    const shown =
      side === "leading" ? Math.max(0, offset) : Math.max(0, -offset);
    if (!actions.length || shown === 0) return null;
    // The first action sits at the outer edge.
    const ordered = side === "leading" ? actions : [...actions].reverse();
    return (
      <div
        className={cn(
          "absolute inset-y-0 flex overflow-hidden",
          side === "leading" ? "left-0" : "right-0",
        )}
        style={{ width: shown }}
      >
        {ordered.map((action) => {
          const outer = action === actions[0];
          return (
            <button
              key={action.label}
              type="button"
              tabIndex={-1}
              onClick={() => {
                close();
                action.run();
              }}
              className={cn(
                "flex min-w-0 flex-col items-center justify-center gap-1 overflow-hidden text-xs font-medium [&_svg]:size-5 [&_svg]:shrink-0",
                toneClass[action.tone],
                armed && !outer ? "grow-0 basis-0" : "grow basis-0",
              )}
            >
              {action.icon}
              <span className="truncate">{action.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <>
      {panel("leading")}
      {panel("trailing")}
      <div
        ref={content}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(event) => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        className={cn(
          "relative touch-pan-y",
          !dragging && "transition-transform duration-200",
          className,
        )}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
      >
        {children}
      </div>
    </>
  );
}
