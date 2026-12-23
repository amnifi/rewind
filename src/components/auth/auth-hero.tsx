import { cn } from "@/lib/utils";

/** Four-point spark, the brand's lime accent. */
function Spark({
  x,
  y,
  s = 1,
  className = "spark",
}: {
  x: number;
  y: number;
  s?: number;
  className?: string;
}) {
  return (
    <path
      className={className}
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0-16C2-6 6-2 16 0 6 2 2 6 0 16-2 6-6 2-16 0-6-2-2-6 0-16Z"
    />
  );
}

const floatClass = "animate-float [transform-box:fill-box]";

/**
 * Hero composition for the sign-in screens: a violet sun with lime sparks
 * and a coral squiggle, and reminders as paper cards in their section
 * colours (a list of revisions, a done one, a snoozed one and an assistant
 * reply).
 * Pure SVG from tokens, so it follows light and dark. Decorative only.
 */
export function AuthHero({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 560 480"
      aria-hidden="true"
      className={cn("illo hue-primary h-auto w-full", className)}
    >
      {/* Shapes */}
      <circle cx="318" cy="236" r="172" className="fill-primary" />
      <circle
        cx="318"
        cy="236"
        r="208"
        className="fill-none stroke-primary/25"
        strokeWidth="1.5"
        strokeDasharray="2 10"
        strokeLinecap="round"
      />
      <circle cx="486" cy="78" r="30" className="fill-lime" />
      <rect
        x="40"
        y="380"
        width="120"
        height="44"
        rx="22"
        transform="rotate(-18 100 402)"
        className="fill-coral"
      />
      <path
        d="M402 430c14-18 28-18 42 0s28 18 42 0 28-18 42 0"
        className="fill-none stroke-coral"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Revision list */}
      <g className={floatClass} style={{ animationDelay: "-2s" }}>
        <rect
          x="186"
          y="92"
          width="232"
          height="296"
          rx="24"
          className="paper"
        />
        <rect
          x="210"
          y="118"
          width="40"
          height="40"
          rx="13"
          className="fill-reminders/15"
        />
        <path
          d="M223 144v-6a7 7 0 0 1 14 0v6l2 3h-18Zm4.5 5a2.5 2.5 0 0 0 5 0"
          className="fill-none stroke-reminders"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="262"
          y="126"
          width="110"
          height="14"
          rx="7"
          className="ink-solid"
        />
        <rect x="262" y="148" width="72" height="9" rx="4.5" className="ink" />
        {[190, 244, 298].map((y, index) => (
          <g key={y}>
            <circle
              cx="222"
              cy={y + 14}
              r="11"
              className={index === 0 ? "fill-primary" : "paper"}
            />
            {index === 0 ? (
              <path
                d={`m216.5 ${y + 14} 4 4 7-7`}
                className="fill-none stroke-primary-foreground"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <circle
                cx="222"
                cy={y + 14}
                r="10"
                className="fill-none stroke-reminders/50"
                strokeWidth="2"
              />
            )}
            <rect
              x="246"
              y={y}
              width={[104, 128, 112][index]}
              height="12"
              rx="6"
              className={index === 0 ? "ink" : "ink-solid"}
            />
            <rect
              x="246"
              y={y + 20}
              width="56"
              height="16"
              rx="8"
              className="fill-reminders/15"
            />
            <rect
              x="310"
              y={y + 23}
              width={[44, 60, 36][index]}
              height="9"
              rx="4.5"
              className="ink"
            />
          </g>
        ))}
        <rect
          x="210"
          y="350"
          width="184"
          height="14"
          rx="7"
          className="fill-lime/60"
        />
      </g>

      {/* Snoozed revision */}
      <g className={floatClass}>
        <g transform="rotate(-7 130 110)">
          <rect
            x="42"
            y="50"
            width="176"
            height="122"
            rx="20"
            className="paper"
          />
          <rect
            x="60"
            y="68"
            width="92"
            height="22"
            rx="11"
            className="fill-reminders/15"
          />
          <text
            x="106"
            y="83"
            textAnchor="middle"
            className="fill-reminders text-[10px] font-extrabold tracking-wide"
          >
            SNOOZED 1H
          </text>
          <rect
            x="60"
            y="104"
            width="140"
            height="9"
            rx="4.5"
            className="ink"
          />
          <rect
            x="60"
            y="122"
            width="112"
            height="9"
            rx="4.5"
            className="ink"
          />
          <rect x="60" y="140" width="72" height="9" rx="4.5" className="ink" />
        </g>
      </g>

      {/* Assistant reply */}
      <g className={floatClass} style={{ animationDelay: "-1s" }}>
        <path
          d="M392 150h120a22 22 0 0 1 22 22v34a22 22 0 0 1-22 22h-92l-18 16v-16h-10a22 22 0 0 1-22-22v-34a22 22 0 0 1 22-22Z"
          className="paper"
        />
        <circle cx="398" cy="189" r="16" className="fill-assistant" />
        <Spark x={398} y={189} s={0.55} className="fill-primary-foreground" />
        <rect x="424" y="176" width="88" height="9" rx="4.5" className="ink" />
        <rect x="424" y="194" width="62" height="9" rx="4.5" className="ink" />
      </g>

      {/* Reminder */}
      <g className={floatClass} style={{ animationDelay: "-4s" }}>
        <rect
          x="318"
          y="330"
          width="214"
          height="68"
          rx="34"
          className="paper"
        />
        <circle cx="352" cy="364" r="20" className="fill-reminders" />
        <path
          d="M345 368v-6a7 7 0 0 1 14 0v6l2 3h-18Zm4.5 5a2.5 2.5 0 0 0 5 0"
          className="fill-none stroke-primary-foreground"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="384"
          y="350"
          width="118"
          height="10"
          rx="5"
          className="ink-solid"
        />
        <rect
          x="384"
          y="368"
          width="64"
          height="9"
          rx="4.5"
          className="fill-reminders/40"
        />
      </g>

      {/* Sparks */}
      <Spark x={150} y={242} s={1.1} />
      <Spark x={462} y={290} s={0.7} />
      <Spark x={262} y={52} s={0.8} />
      <circle cx="108" cy="306" r="6" className="fill-coral" />
      <circle cx="540" cy="138" r="5" className="fill-primary" />
    </svg>
  );
}
