import { hueClass, type NavHue } from "@/components/app/nav-config";
import { cn } from "@/lib/utils";

/**
 * Small spot illustrations for empty, error and onboarding states. Drawn
 * from tokens only (`.illo` classes in globals.css): white "paper" cards on a
 * soft wash of the section hue, one accent in the hue, and a single slow
 * float so the state feels alive without pulling focus. Decorative: hidden
 * from screen readers, the copy beside them carries the meaning.
 */
export type IllustrationKind =
  | "reminders"
  | "search"
  | "trash"
  | "assistant"
  | "team"
  | "error"
  | "lost"
  | "done";

const HUES: Record<IllustrationKind, NavHue> = {
  reminders: "reminders",
  search: "primary",
  trash: "muted",
  assistant: "assistant",
  team: "primary",
  error: "reminders",
  lost: "primary",
  done: "reminders",
};

function Lines({ x, y, widths }: { x: number; y: number; widths: number[] }) {
  return (
    <>
      {widths.map((w, i) => (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
          key={i}
          className="ink"
          x={x}
          y={y + i * 8}
          width={w}
          height={3.5}
          rx={1.75}
        />
      ))}
    </>
  );
}

function Sparkle({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  // The float animates `transform`, which would replace an SVG transform
  // attribute on the same element, so placement sits on a wrapper.
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        className="spark float-slow"
        d="M0-7C.6-2.4 2.4-.6 7 0 2.4.6.6 2.4 0 7-.6 2.4-2.4.6-7 0-2.4-.6-.6-2.4 0-7Z"
      />
    </g>
  );
}

const SCENES: Record<IllustrationKind, React.ReactNode> = {
  reminders: (
    <>
      <g className="float">
        <circle className="paper" cx="80" cy="60" r="34" />
        <circle className="hue-soft-fill" cx="80" cy="60" r="24" />
        <path className="stroke-hue draw" d="m68 61 8 8 17-18" />
      </g>
      <rect className="paper" x="22" y="86" width="44" height="14" rx="7" />
      <circle className="hue" cx="31" cy="93" r="3" />
      <rect className="ink" x="38" y="91" width="20" height="4" rx="2" />
      <rect className="paper" x="100" y="22" width="40" height="14" rx="7" />
      <circle className="ink-solid" cx="109" cy="29" r="3" />
      <rect className="ink" x="116" y="27" width="16" height="4" rx="2" />
      <Sparkle x={128} y={88} s={0.9} />
    </>
  ),
  search: (
    <>
      <rect className="paper" x="28" y="30" width="72" height="62" rx="10" />
      <Lines x={40} y={44} widths={[48, 36, 44, 30, 40]} />
      <g className="float">
        <circle className="paper" cx="104" cy="62" r="20" strokeWidth="3" />
        <circle className="hue-soft-fill" cx="104" cy="62" r="14" />
        <path className="stroke-hue" d="m118 77 14 14" strokeWidth="6" />
      </g>
      <Sparkle x={36} y={24} s={0.8} />
    </>
  ),
  trash: (
    <>
      <path
        className="paper"
        d="M50 50h60l-5 46a8 8 0 0 1-8 7H63a8 8 0 0 1-8-7Z"
      />
      <rect className="ink" x="66" y="60" width="4" height="32" rx="2" />
      <rect className="ink" x="78" y="60" width="4" height="32" rx="2" />
      <rect className="ink" x="90" y="60" width="4" height="32" rx="2" />
      <g className="float">
        <rect
          className="paper"
          x="44"
          y="34"
          width="72"
          height="10"
          rx="5"
          transform="rotate(-6 80 39)"
        />
        <rect
          className="ink-solid"
          x="72"
          y="26"
          width="16"
          height="7"
          rx="3"
          transform="rotate(-6 80 39)"
        />
      </g>
      <Sparkle x={124} y={30} s={0.7} />
    </>
  ),
  assistant: (
    <>
      <rect className="paper" x="24" y="34" width="70" height="30" rx="15" />
      <Lines x={38} y={44} widths={[42, 28]} />
      <g className="float">
        <rect className="paper" x="58" y="70" width="78" height="30" rx="15" />
        <rect
          className="hue"
          x="58"
          y="70"
          width="78"
          height="30"
          rx="15"
          opacity=".14"
        />
        <Lines x={72} y={80} widths={[48, 34]} />
      </g>
      <Sparkle x={118} y={38} s={1.4} />
      <Sparkle x={134} y={56} s={0.7} />
    </>
  ),
  team: (
    <>
      <rect className="paper" x="40" y="44" width="80" height="54" rx="10" />
      <g className="float">
        <circle className="paper" cx="62" cy="40" r="14" />
        <circle className="hue" cx="62" cy="36" r="5" />
        <path className="hue" d="M53 48a9 9 0 0 1 18 0Z" />
        <circle className="paper" cx="98" cy="40" r="14" />
        <circle className="ink-solid" cx="98" cy="36" r="5" />
        <path className="ink-solid" d="M89 48a9 9 0 0 1 18 0Z" />
      </g>
      <Lines x={54} y={66} widths={[52, 40, 46]} />
      <Sparkle x={80} y={22} s={0.8} />
    </>
  ),
  error: (
    <>
      <g className="float">
        <path
          className="paper"
          d="M50 86a20 20 0 0 1 2-40 26 26 0 0 1 50-4 22 22 0 0 1 6 44Z"
        />
        <path className="stroke-hue" d="m70 58 6 8-6 8 6 8" />
        <path className="stroke-hue" d="m92 58-6 8 6 8-6 8" />
      </g>
      <Sparkle x={128} y={30} s={0.8} />
    </>
  ),
  lost: (
    <>
      <g className="float">
        <circle className="paper" cx="80" cy="60" r="36" />
        <circle className="hue-soft-fill" cx="80" cy="60" r="26" />
        <path className="hue" d="m80 38 8 22h-16Z" />
        <path className="ink-solid" d="m80 82-8-22h16Z" />
        <circle className="paper-flat" cx="80" cy="60" r="3" />
      </g>
      <Sparkle x={128} y={28} s={0.9} />
      <Sparkle x={30} y={92} s={0.7} />
    </>
  ),
  done: (
    <>
      <g className="float">
        <circle className="hue" cx="80" cy="60" r="30" opacity=".16" />
        <circle className="hue" cx="80" cy="60" r="22" />
        <path className="stroke-paper draw" d="m69 60 8 8 15-16" />
      </g>
      <Sparkle x={42} y={34} />
      <Sparkle x={122} y={30} s={0.8} />
      <Sparkle x={118} y={92} s={0.6} />
    </>
  ),
};

export function Illustration({
  kind,
  className,
}: {
  kind: IllustrationKind;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 160 120"
      aria-hidden="true"
      className={cn("illo h-28 w-auto", hueClass[HUES[kind]], className)}
    >
      <ellipse className="wash" cx="80" cy="64" rx="70" ry="50" />
      {SCENES[kind]}
    </svg>
  );
}
