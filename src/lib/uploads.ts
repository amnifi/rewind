// Shared by the browser and the server; nothing here touches storage.

/** Proxy requests are capped at 10 MB, so stay under it with the form overhead. */
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export const IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

export function imageKey(userId: string, ext: string) {
  return `images/${userId}/${crypto.randomUUID()}.${ext}`;
}

/**
 * Browser only: stores an image and resolves to its URL. XHR rather than
 * fetch: only XHR reports upload progress.
 */
export function uploadImage(
  file: File,
  onProgress?: (fraction: number) => void,
) {
  return new Promise<string>((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads/image");
    xhr.responseType = "json";
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    });
    xhr.addEventListener("load", () => {
      const data = xhr.response as { url?: string; message?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && data?.url) {
        resolve(data.url);
      } else {
        reject(new Error(data?.message ?? "Could not upload the image."));
      }
    });
    xhr.addEventListener("error", () =>
      reject(new Error("Check your connection and try again.")),
    );
    xhr.send(body);
  });
}
