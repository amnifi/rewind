"use client";

import { createContext, useContext, useEffect, useState } from "react";

const CycleVisibleContext = createContext(false);
const SetCycleVisibleContext = createContext<
  ((visible: boolean) => void) | null
>(null);

/**
 * Holds server-computed nav visibility flags for the app shell. Starts with
 * Cycle hidden so accounts that don't use Cycle never see the item flash in
 * before the Suspense-streamed check resolves.
 */
export function NavVisibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [cycleVisible, setCycleVisible] = useState(false);

  return (
    <SetCycleVisibleContext value={setCycleVisible}>
      <CycleVisibleContext value={cycleVisible}>{children}</CycleVisibleContext>
    </SetCycleVisibleContext>
  );
}

/** Syncs the server-computed Cycle visibility into the app shell context. */
export function SyncCycleVisibility({ visible }: { visible: boolean }) {
  const setCycleVisible = useContext(SetCycleVisibleContext);

  useEffect(() => {
    setCycleVisible?.(visible);
  }, [setCycleVisible, visible]);

  return null;
}

/** Whether the Cycle section should be shown in navigation. */
export function useCycleVisible() {
  return useContext(CycleVisibleContext);
}
