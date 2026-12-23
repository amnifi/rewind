import { FILES_PATH } from "@/lib/avatars";
import { deleteObject } from "@/lib/storage";

/** The storage key behind one of this user's uploaded avatar URLs. */
function ownAvatarKey(image: string | null | undefined, userId: string) {
  if (!image?.startsWith(FILES_PATH)) return null;
  const key = image.slice(FILES_PATH.length);
  return key.startsWith(`avatars/${userId}/`) ? key : null;
}

/** Remove a replaced avatar. Best effort: a leftover file is harmless. */
export async function deleteOwnAvatar(
  image: string | null | undefined,
  userId: string,
) {
  const key = ownAvatarKey(image, userId);
  if (!key) return;
  await deleteObject(key).catch((error) => {
    console.error(`[avatars] could not delete ${key}`, error);
  });
}
