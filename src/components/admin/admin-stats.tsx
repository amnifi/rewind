import { count, gt, sql } from "drizzle-orm";
import {
  BanIcon,
  BuildingIcon,
  CalendarCheckIcon,
  MonitorSmartphoneIcon,
  RadioIcon,
  ShieldCheckIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";
import { IconTile } from "@/components/brand/primitives";
import type { Tone } from "@/components/brand/tone";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { organization, session, user } from "@/db/schema";
import { presenceCounts } from "@/lib/presence";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

async function loadStats() {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - WEEK_MS);
  const [[users], [sessions], [orgs], presence] = await Promise.all([
    db
      .select({
        total: count(),
        admins:
          sql<number>`count(*) filter (where ${user.role} ~ '(^|,)\s*admin\s*(,|$)')`.mapWith(
            Number,
          ),
        banned: sql<number>`count(*) filter (where ${user.banned})`.mapWith(
          Number,
        ),
        recent:
          sql<number>`count(*) filter (where ${user.createdAt} > ${weekAgo})`.mapWith(
            Number,
          ),
      })
      .from(user),
    db
      .select({ total: count() })
      .from(session)
      .where(gt(session.expiresAt, now)),
    db.select({ total: count() }).from(organization),
    presenceCounts(now.getTime()),
  ]);
  return {
    total: users.total,
    admins: users.admins,
    banned: users.banned,
    recent: users.recent,
    sessions: sessions.total,
    online: presence.online,
    activeWeek: presence.week,
    organizations: orgs.total,
  };
}

/** Headline numbers for the admin dashboard. Request-bound: render in Suspense. */
export async function AdminStats() {
  const stats = await loadStats();
  const items: {
    label: string;
    value: number;
    icon: typeof UsersIcon;
    tone: Tone;
  }[] = [
    { label: "Users", value: stats.total, icon: UsersIcon, tone: "brand" },
    {
      label: "New this week",
      value: stats.recent,
      icon: UserPlusIcon,
      tone: "success",
    },
    {
      label: "Online now",
      value: stats.online,
      icon: RadioIcon,
      tone: "success",
    },
    {
      label: "Active this week",
      value: stats.activeWeek,
      icon: CalendarCheckIcon,
      tone: "info",
    },
    {
      label: "Active sessions",
      value: stats.sessions,
      icon: MonitorSmartphoneIcon,
      tone: "info",
    },
    {
      label: "Organizations",
      value: stats.organizations,
      icon: BuildingIcon,
      tone: "violet",
    },
    {
      label: "Admins",
      value: stats.admins,
      icon: ShieldCheckIcon,
      tone: "warning",
    },
    {
      label: "Banned",
      value: stats.banned,
      icon: BanIcon,
      tone: "destructive",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex min-w-0 flex-col gap-3 rounded-3xl bg-muted p-4"
        >
          <IconTile
            icon={item.icon}
            tone={item.tone}
            size="xs"
            className="size-7.5 rounded-[0.625rem] [&_svg]:size-4"
          />
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="truncate text-xs font-semibold text-muted-foreground">
              {item.label}
            </dt>
            <dd className="num text-2xl font-extrabold tracking-tight">
              {item.value.toLocaleString("en")}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

export function AdminStatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {["a", "b", "c", "d", "e", "f", "g", "h"].map((key) => (
        <Skeleton key={key} className="h-28 rounded-3xl" />
      ))}
    </div>
  );
}
