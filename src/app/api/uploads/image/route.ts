import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { FILES_PATH, sniffImage } from "@/lib/avatars";
import { putObject } from "@/lib/storage";
import { bodyTooLarge, uploadRefused } from "@/lib/upload-guard";
import { IMAGE_MAX_BYTES, imageKey } from "@/lib/uploads";

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

/** Store an image pasted, dropped or picked in the editor (multipart `file`). */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return error("Not signed in", 401);

  if (bodyTooLarge(request, IMAGE_MAX_BYTES))
    return error("Images must be 8 MB or smaller", 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("No file uploaded", 400);
  if (file.size > IMAGE_MAX_BYTES) {
    return error("Images must be 8 MB or smaller", 413);
  }
  const refused = await uploadRefused(session.user.id, file.size);
  if (refused) return error(refused.message, refused.status);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = sniffImage(bytes);
  if (!image) return error("Use a PNG, JPEG, WebP or GIF image", 415);

  const key = imageKey(session.user.id, image.ext);
  try {
    await putObject(key, bytes, image.type);
  } catch (cause) {
    console.error("[uploads] image upload failed", cause);
    return error("Could not store the image. Try again later.", 502);
  }

  return NextResponse.json({ url: `${FILES_PATH}${key}` });
}
