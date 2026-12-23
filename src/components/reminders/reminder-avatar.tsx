"use client";

import {
  BellIcon,
  BookIcon,
  BriefcaseIcon,
  CarIcon,
  DumbbellIcon,
  FlagIcon,
  GiftIcon,
  HeartIcon,
  HouseIcon,
  type LucideIcon,
  MailIcon,
  MusicIcon,
  PhoneIcon,
  PillIcon,
  PlaneIcon,
  PlusIcon,
  ShoppingCartIcon,
  SmilePlusIcon,
  StarIcon,
  UtensilsIcon,
  WalletIcon,
} from "lucide-react";
import { useId } from "react";
import {
  ColorPicker,
  ColorPickerContent,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerTrigger,
} from "@/components/reui/color-picker";
import {
  EmojiPicker,
  EmojiPickerCategories,
  EmojiPickerContent,
  EmojiPickerFooter,
  EmojiPickerHeader,
  EmojiPickerList,
  EmojiPickerPreview,
  EmojiPickerSearch,
  EmojiPickerSkinTone,
  EmojiPickerTrigger,
  EmojiPickerValue,
} from "@/components/reui/emoji-picker";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SWATCHES } from "@/lib/category";
import type { AvatarIconName } from "@/lib/reminder-avatar";
import { cn } from "@/lib/utils";

export const AVATAR_ICONS: Record<AvatarIconName, LucideIcon> = {
  bell: BellIcon,
  phone: PhoneIcon,
  mail: MailIcon,
  cart: ShoppingCartIcon,
  briefcase: BriefcaseIcon,
  home: HouseIcon,
  car: CarIcon,
  plane: PlaneIcon,
  heart: HeartIcon,
  pill: PillIcon,
  dumbbell: DumbbellIcon,
  book: BookIcon,
  music: MusicIcon,
  gift: GiftIcon,
  wallet: WalletIcon,
  utensils: UtensilsIcon,
  star: StarIcon,
  flag: FlagIcon,
};

/** Spoken names for the icons; the keys are stored, not for people. */
const AVATAR_LABELS: Record<AvatarIconName, string> = {
  bell: "Bell",
  phone: "Phone",
  mail: "Mail",
  cart: "Shopping cart",
  briefcase: "Briefcase",
  home: "Home",
  car: "Car",
  plane: "Plane",
  heart: "Heart",
  pill: "Pill",
  dumbbell: "Dumbbell",
  book: "Book",
  music: "Music",
  gift: "Gift",
  wallet: "Wallet",
  utensils: "Food",
  star: "Star",
  flag: "Flag",
};

/** An icon's name as people say it. */
export const avatarLabel = (name: AvatarIconName) => AVATAR_LABELS[name];

/** emojibase-data 17.0.0 (en, GitHub shortcodes), served from /public. */
const EMOJI_DATA_URL = "/emojibase/17.0.0";

/** Preset avatar colours; the + opens the full picker for any other. */
const COLORS = [...SWATCHES];

/**
 * A reminder's round avatar: its icon or emoji on a tint of its colour, or
 * `fallback` on the neutral muted tile when it has none.
 */
export function ReminderAvatar({
  avatar,
  color,
  fallback: Fallback = BellIcon,
  className,
}: {
  avatar: string | null;
  color: string | null;
  fallback?: LucideIcon;
  className?: string;
}) {
  const Icon = avatar?.startsWith("icon:")
    ? (AVATAR_ICONS[avatar.slice(5) as AvatarIconName] ?? Fallback)
    : avatar
      ? null
      : Fallback;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-base leading-none",
        !color && "bg-muted text-muted-foreground",
        className,
      )}
      style={
        color
          ? {
              backgroundColor: `color-mix(in oklch, ${color} 16%, transparent)`,
              color,
            }
          : undefined
      }
    >
      {Icon ? <Icon className="size-4" /> : avatar}
    </span>
  );
}

/**
 * The avatar as a button that opens a picker: an icon, an emoji from the
 * emoji picker, and a colour from presets or the full color picker.
 */
export function ReminderAvatarPicker({
  avatar,
  color,
  onChange,
}: {
  avatar: string | null;
  color: string | null;
  onChange: (next: { avatar: string | null; color: string | null }) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="Change avatar"
            className="pressable hue-reminders rounded-full outline-none hover:ring-2 hover:ring-ring/30 focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        }
      >
        <ReminderAvatar avatar={avatar} color={color} className="size-10" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-4 rounded-2xl p-3">
        <ReminderLookFields avatar={avatar} color={color} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Choosing a reminder's look: its icon, an emoji and a colour. In the
 * avatar's popover, and open in the reminder panel's editor.
 */
export function ReminderLookFields({
  avatar,
  color,
  roomy = false,
  onChange,
}: {
  avatar: string | null;
  color: string | null;
  /** Bigger icon tiles, on a form instead of in a popover. */
  roomy?: boolean;
  onChange: (next: { avatar: string | null; color: string | null }) => void;
}) {
  const emoji = avatar && !avatar.startsWith("icon:") ? avatar : null;
  const custom = !!color && !COLORS.some((c) => c.value === color);
  const colorHeading = useId();
  return (
    <>
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
          Icon
        </h3>
        <div className={cn("grid grid-cols-6", roomy ? "gap-2" : "gap-1")}>
          {(Object.keys(AVATAR_ICONS) as AvatarIconName[]).map((name) => {
            const Icon = AVATAR_ICONS[name];
            const value = `icon:${name}`;
            return (
              <button
                key={name}
                type="button"
                aria-label={avatarLabel(name)}
                aria-pressed={avatar === value}
                onClick={() => onChange({ avatar: value, color })}
                className={cn(
                  "flex items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-hue-soft aria-pressed:text-hue aria-pressed:ring-1 aria-pressed:ring-hue md:size-9",
                  roomy
                    ? "aspect-square min-h-11 w-full rounded-xl border"
                    : "size-10",
                )}
              >
                <Icon className="size-4" />
              </button>
            );
          })}
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
          Emoji
        </h3>
        <EmojiPicker
          value={emoji}
          onValueChange={(next) => onChange({ avatar: next, color })}
          dataUrl={EMOJI_DATA_URL}
          emojiVersion="auto"
          aria-label="Emoji"
        >
          <EmojiPickerTrigger
            variant="outline"
            size="default"
            className={cn(
              "justify-start gap-2 self-start",
              roomy ? "h-11" : "h-10 md:h-8",
            )}
          >
            {emoji ? (
              <span className="text-base leading-none">
                <EmojiPickerValue />
              </span>
            ) : (
              <SmilePlusIcon data-icon="inline-start" aria-hidden="true" />
            )}
            {emoji ? "Change emoji" : "Pick an emoji"}
          </EmojiPickerTrigger>
          <EmojiPickerContent align="start">
            <EmojiPickerHeader>
              <EmojiPickerSearch />
            </EmojiPickerHeader>
            <EmojiPickerCategories />
            <EmojiPickerList />
            <EmojiPickerFooter>
              <EmojiPickerPreview />
              <EmojiPickerSkinTone />
            </EmojiPickerFooter>
          </EmojiPickerContent>
        </EmojiPicker>
      </section>
      <section className="flex flex-col gap-2">
        <h3
          id={colorHeading}
          className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
        >
          Colour
        </h3>
        <ColorPicker
          value={color}
          onValueChange={(next) => onChange({ avatar, color: next })}
        >
          <div className="flex items-center gap-2">
            <ColorPickerSwatches
              colors={COLORS}
              shape="circle"
              aria-labelledby={colorHeading}
              className="flex-1"
            />
            {/* The plus opens the full picker; once a custom colour is set
              it shows that colour instead. */}
            <ColorPickerTrigger
              size="icon-sm"
              aria-label="Custom colour"
              className="size-10 md:size-8"
            >
              {custom ? (
                <ColorPickerSwatch shape="circle" />
              ) : (
                <PlusIcon aria-hidden="true" />
              )}
            </ColorPickerTrigger>
            <ColorPickerContent align="end" />
          </div>
        </ColorPicker>
      </section>
      <Button
        type="button"
        variant="ghost"
        className="h-10 self-start md:h-8"
        disabled={!avatar && !color}
        onClick={() => onChange({ avatar: null, color: null })}
      >
        Reset
      </Button>
    </>
  );
}
