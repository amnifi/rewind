import type { ComponentProps, ReactNode } from "react";
import type { DiagramPlugin } from "streamdown";
import { diagramLoadsOutside, isAppFile } from "@/lib/outside-content";

/**
 * Images in what the assistant writes: the app's own files are shown,
 * anything else becomes a link, so nothing is fetched until it's clicked
 * (see `lib/outside-content.ts`).
 */
function SafeImage({ src, alt }: ComponentProps<"img">) {
  if (isAppFile(src)) {
    return (
      // biome-ignore lint/performance/noImgElement: a private upload, served as is
      <img src={src} alt={alt ?? ""} className="max-w-full rounded-lg" />
    );
  }
  if (typeof src !== "string" || !/^https?:\/\//i.test(src)) {
    return alt ? <span>{alt}</span> : null;
  }
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="wrap-anywhere font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
    >
      {alt ? `Image: ${alt}` : "Open image"}
    </a>
  );
}

export const safeMedia = {
  img: SafeImage,
  picture: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  source: () => null,
};

/** Mermaid that refuses a diagram which would load something from outside. */
export function safeDiagrams(plugin: DiagramPlugin): DiagramPlugin {
  return {
    ...plugin,
    getMermaid: (config) => {
      const mermaid = plugin.getMermaid(config);
      return {
        initialize: (next) => mermaid.initialize(next),
        render: async (id, source) => {
          if (diagramLoadsOutside(source)) {
            throw new Error(
              "it uses images or styles that aren't allowed here.",
            );
          }
          return mermaid.render(id, source);
        },
      };
    },
  };
}
