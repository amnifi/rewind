"use client";

import type { FileUIPart } from "ai";
import { CircleAlertIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { InlineError } from "@/components/app/inline-error";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentMedia,
} from "@/components/ui/attachment";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, uploadImage } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import type { DraftImage } from "./assistant-provider";

/** Images one message can carry. */
export const MAX_IMAGES = 4;

/** The image files in a paste, drop or file pick. */
export function imagesIn(files: FileList | File[] | null | undefined) {
  return Array.from(files ?? []).filter((file) =>
    file.type.startsWith("image/"),
  );
}

/** The uploaded images as message parts. */
export function imageParts(images: DraftImage[]): FileUIPart[] {
  return images.flatMap((image) =>
    image.state === "done" && image.url
      ? [
          {
            type: "file" as const,
            mediaType: image.mediaType,
            filename: image.name,
            url: image.url,
          },
        ]
      : [],
  );
}

/**
 * Adds and removes the composer's images: each uploads as soon as it's
 * added, and its local preview is let go once it leaves the draft.
 */
export function useDraftImages(
  images: DraftImage[],
  setImages: React.Dispatch<React.SetStateAction<DraftImage[]>>,
) {
  const shown = useRef(new Set<string>());
  useEffect(() => {
    const now = new Set(images.map((image) => image.preview));
    for (const preview of shown.current) {
      if (!now.has(preview)) URL.revokeObjectURL(preview);
    }
    shown.current = now;
  }, [images]);

  const add = useCallback(
    (files: File[]) => {
      const room = MAX_IMAGES - images.length;
      if (files.length > room) {
        toast.warning(`Up to ${MAX_IMAGES} images per message`);
      }
      for (const file of files.slice(0, Math.max(room, 0))) {
        if (!IMAGE_TYPES.includes(file.type)) {
          toast.warning("Can't add that image", {
            description: "Use a PNG, JPEG, WebP or GIF image.",
          });
          continue;
        }
        if (file.size > IMAGE_MAX_BYTES) {
          toast.warning("Image too large", {
            description: "Images must be 8 MB or smaller.",
          });
          continue;
        }
        const id = crypto.randomUUID();
        const update = (patch: Partial<DraftImage>) =>
          setImages((list) =>
            list.map((image) =>
              image.id === id ? { ...image, ...patch } : image,
            ),
          );
        setImages((list) => [
          ...list,
          {
            id,
            name: file.name || "Pasted image",
            mediaType: file.type,
            preview: URL.createObjectURL(file),
            state: "uploading",
          },
        ]);
        uploadImage(file).then(
          (url) => update({ url, state: "done" }),
          (cause: unknown) => {
            const error =
              cause instanceof Error ? cause.message : "Couldn't upload it.";
            update({ state: "error", error });
          },
        );
      }
    },
    [images.length, setImages],
  );

  const remove = useCallback(
    (id: string) =>
      setImages((list) => list.filter((image) => image.id !== id)),
    [setImages],
  );

  return { add, remove };
}

/** The composer's images, each with its upload state and a remove button. */
export function ImageStrip({
  images,
  onRemove,
  className,
}: {
  images: DraftImage[];
  onRemove: (id: string) => void;
  className?: string;
}) {
  if (images.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {images.map((image) => (
        <Attachment
          key={image.id}
          size="xs"
          state={image.state}
          title={image.error ?? image.name}
          className="relative min-w-0 cursor-default bg-background"
        >
          <AttachmentMedia variant="image" className="size-14! rounded-xl">
            {/* biome-ignore lint/performance/noImgElement: a local object URL */}
            <img
              src={image.preview}
              alt={image.name}
              width={56}
              height={56}
              decoding="async"
            />
            {image.state === "uploading" ? (
              <span className="absolute inset-0 grid place-items-center bg-background/50">
                <Spinner className="size-4" />
              </span>
            ) : image.state === "error" ? (
              <span className="absolute inset-0 grid place-items-center bg-destructive/20 text-destructive">
                <CircleAlertIcon className="size-5" aria-hidden="true" />
              </span>
            ) : null}
          </AttachmentMedia>
          <AttachmentActions className="absolute -top-1.5 -right-1.5">
            <AttachmentAction
              variant="secondary"
              onClick={() => onRemove(image.id)}
              aria-label={`Remove ${image.name}`}
              // A 40px hit area on phones around the small glyph.
              className="relative size-5 rounded-full shadow-xs ring-1 ring-border after:absolute after:-inset-2.5 md:after:-inset-1"
            >
              <XIcon className="size-3" />
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>
      ))}
      {images.map((image) =>
        image.state === "error" ? (
          <InlineError
            key={image.id}
            className="basis-full text-xs"
            message={`${image.name}: ${image.error ?? "Couldn't upload it."} Remove it and try again.`}
          />
        ) : null,
      )}
    </div>
  );
}
