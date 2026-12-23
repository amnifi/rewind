/**
 * A reminder's avatar: one of a fixed set of icons (`icon:<name>`) or a
 * single emoji, plus a colour the user picks. Shared by the server (to
 * validate) and the browser (to draw and pick).
 */
import { AVATAR_ICON_NAMES } from "@/lib/category";

export { AVATAR_ICON_NAMES };

export type AvatarIconName = (typeof AVATAR_ICON_NAMES)[number];

// Pictographs (with any tone or joiner after), flags and keycaps.
const EMOJI =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3)/u;
const HEX = /^#[0-9a-f]{6}$/i;

/** True for `icon:<known name>` or a short string that starts with an emoji. */
export function isAvatar(value: string) {
  if (value.startsWith("icon:")) {
    return (AVATAR_ICON_NAMES as readonly string[]).includes(value.slice(5));
  }
  return value.length <= 32 && EMOJI.test(value);
}

export function isAvatarColor(value: string) {
  return HEX.test(value);
}
