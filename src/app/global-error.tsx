"use client"; // Error boundaries must be Client Components

import "./globals.css";
import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { Geist, Geist_Mono } from "next/font/google";
import { useEffect } from "react";
import {
  ErrorScreen,
  ErrorState,
  errorActionClass,
  errorDigest,
} from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { themeScript } from "@/lib/theme";
import { cn } from "@/lib/utils";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Replaces the root layout when it fails, so it brings its own document,
// fonts and theme script.
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased font-sans",
        geist.variable,
        geistMono.variable,
      )}
    >
      <head>
        <title>Something went wrong · Rewind</title>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static inline theme script
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ErrorScreen>
          <ErrorState
            icon={TriangleAlertIcon}
            tone="destructive"
            code="Error"
            title="Something went wrong"
            description="Rewind hit an unexpected problem and couldn't load. Try again in a moment."
            digest={errorDigest(error)}
            actions={
              <Button className={errorActionClass} onClick={() => retry()}>
                <RotateCwIcon />
                Try again
              </Button>
            }
          />
        </ErrorScreen>
      </body>
    </html>
  );
}
