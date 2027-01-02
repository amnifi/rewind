"use client";

import {
  adminItems,
  type NavGroup,
  navGroups,
  railItems,
  settingsItems,
} from "@/components/app/nav-config";
import {
  useCycleVisible,
  useOwnCycleTracking,
} from "@/components/app/nav-visibility";
import { useSession } from "@/lib/auth-client";

function isAdmin(role: string | null | undefined) {
  return (role ?? "").split(",").some((part) => part.trim() === "admin");
}

export function useIsAdmin() {
  const { data } = useSession();
  return isAdmin(data?.user.role);
}

export function useRailItems() {
  const cycleVisible = useCycleVisible();
  return cycleVisible ? railItems : railItems.filter((item) => !item.cycleOnly);
}

export function useNavGroups(): NavGroup[] {
  const cycleVisible = useCycleVisible();
  if (cycleVisible) return navGroups;
  return navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.cycleOnly),
  }));
}

export function useSettingsItems() {
  const ownTracking = useOwnCycleTracking();
  return ownTracking
    ? settingsItems
    : settingsItems.filter((item) => !item.ownCycleOnly);
}

/** Every page the signed-in user may jump to. Admin and Cycle pages appear
 * only when the user has access; the pages enforce access server-side. */
export function useNavItems() {
  const admin = useIsAdmin();
  const groups = useNavGroups();
  return [
    ...groups.flatMap((group) => group.items),
    ...useSettingsItems(),
    ...(admin ? adminItems : []),
  ];
}
