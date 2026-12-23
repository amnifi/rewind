import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { deleteOwnAvatar } from "@/lib/avatar-storage";
import {
  AVATAR_MAX_BYTES,
  avatarKey,
  FILES_PATH,
  sniffImage,
} from "@/lib/avatars";
import { putObject } from "@/lib/storage";
import { bodyTooLarge } from "@/lib/upload-guard";
import { overUsageLimit } from "@/lib/usage-limit";

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

/** Upload a new avatar (multipart field `file`) and make it the user's image. */
export async function POST(request: Request) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return error("Not signed in", 401);

  if (bodyTooLarge(request, AVATAR_MAX_BYTES)) {
    return error("Images must be 2 MB or smaller", 413);
  }
  const over = await overUsageLimit(session.user.id, "upload");
  if (over) return error(over, 429);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("No file uploaded", 400);
  if (file.size > AVATAR_MAX_BYTES) {
    return error("Images must be 2 MB or smaller", 413);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = sniffImage(bytes);
  if (!image) return error("Use a PNG, JPEG, WebP or GIF image", 415);

  const key = avatarKey(session.user.id, image.ext);
  try {
    await putObject(key, bytes, image.type);
  } catch (cause) {
    console.error("[avatars] upload failed", cause);
    return error("Could not store the image. Try again later.", 502);
  }

  const url = `${FILES_PATH}${key}`;
  await auth.api.updateUser({ body: { image: url }, headers: requestHeaders });
  await deleteOwnAvatar(session.user.image, session.user.id);
  return NextResponse.json({ image: url });
}

/** Remove the avatar, falling back to initials. */
export async function DELETE() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return error("Not signed in", 401);

  await auth.api.updateUser({ body: { image: null }, headers: requestHeaders });
  await deleteOwnAvatar(session.user.image, session.user.id);
  return NextResponse.json({ image: null });
}
