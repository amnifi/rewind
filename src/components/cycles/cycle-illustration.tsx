import { cn } from "@/lib/utils";

/**
 * Spot illustration for Cycle empty states, drawn from the app's `.illo`
 * classes in `globals.css` with `hue-cycle` so it matches `Illustration`.
 * Decorative (`aria-hidden`); nearby text carries the meaning.
 */
export function CycleIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 120"
      aria-hidden="true"
      className={cn("illo hue-cycle h-28 w-auto", className)}
    >
      <ellipse className="wash" cx="80" cy="64" rx="70" ry="50" />
      <g className="float">
        <circle className="paper" cx="80" cy="60" r="34" />
        <circle className="hue-soft-fill" cx="80" cy="60" r="24" />
        <path
          className="hue"
          d="M80 43c-5.6 8.2-11 13.7-11 19.6a11 11 0 0 0 22 0C91 56.7 85.6 51.2 80 43Z"
        />
        <circle className="paper-flat" cx="76" cy="61" r="2.2" opacity=".7" />
      </g>
      <rect className="paper" x="20" y="84" width="44" height="14" rx="7" />
      <circle className="hue" cx="29" cy="91" r="3" />
      <rect className="ink" x="36" y="89" width="20" height="4" rx="2" />
      <rect className="paper" x="102" y="22" width="40" height="14" rx="7" />
      <circle className="ink-solid" cx="111" cy="29" r="3" />
      <rect className="ink" x="118" y="27" width="16" height="4" rx="2" />
      <g transform="translate(128 86) scale(0.9)">
        <path
          className="spark float-slow"
          d="M0-7C.6-2.4 2.4-.6 7 0 2.4.6.6 2.4 0 7-.6 2.4-2.4.6-7 0-2.4-.6-.6-2.4 0-7Z"
        />
      </g>
    </svg>
  );
}
