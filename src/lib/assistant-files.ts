import type { UIMessage } from "ai";
import { FILES_PATH } from "@/lib/avatars";
import { getObject } from "@/lib/storage";
import { IMAGE_TYPES } from "@/lib/uploads";

/** The storage key of one of the user's own uploaded images, else null. */
function ownImageKey(userId: string, url: string) {
  if (!url.startsWith(FILES_PATH)) return null;
  const key = url.slice(FILES_PATH.length);
  return key.startsWith(`images/${userId}/`) && !key.includes("..")
    ? key
    : null;
}

async function imageData(key: string) {
  const object = await getObject(key);
  if (!object || !IMAGE_TYPES.includes(object.contentType)) return null;
  const bytes = Buffer.from(await new Response(object.body).arrayBuffer());
  return `data:${object.contentType};base64,${bytes.toString("base64")}`;
}

/**
 * Server-only: images the user pasted or picked, handed to the model as
 * their bytes. The chat keeps the stored image's private URL, which the
 * model's provider can't reach; anything but the user's own uploads is
 * left out.
 */
export async function withImages(
  userId: string,
  messages: UIMessage[],
): Promise<UIMessage[]> {
  const cache = new Map<string, Promise<string | null>>();
  return Promise.all(
    messages.map(async (message) => {
      if (!message.parts.some((part) => part.type === "file")) return message;
      const parts = await Promise.all(
        message.parts.map(async (part) => {
          if (part.type !== "file") return part;
          const key = ownImageKey(userId, part.url);
          let data = key ? cache.get(key) : undefined;
          if (key && !data) {
            data = imageData(key).catch(() => null);
            cache.set(key, data);
          }
          const url = await data;
          return url
            ? { ...part, url }
            : {
                type: "text" as const,
                text: "(The user attached an image that is no longer available.)",
              };
        }),
      );
      return { ...message, parts };
    }),
  );
}
