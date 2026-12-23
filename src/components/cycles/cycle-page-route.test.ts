import assert from "node:assert/strict";
import { test } from "node:test";
import { decideCycleHome } from "@/lib/cycle-shares";
import type { CycleHome, SharedCycle } from "@/lib/cycle-types";
import { routeCyclePage } from "./cycle-page-route";

const ME = "me";

function shared(ownerId: string): SharedCycle {
  return {
    id: `share-${ownerId}`,
    owner: {
      id: ownerId,
      name: ownerId,
      email: `${ownerId}@x.test`,
      image: null,
    },
    access: "view",
    notify: false,
    muted: false,
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

/** The real rule: only male accounts don't track their own cycle. */
function home(ownTracking: boolean, owners: string[] = []): CycleHome {
  return decideCycleHome(ownTracking ? "female" : "male", owners.map(shared));
}

test("own tracker opens their own cycle, or the owner they picked", () => {
  assert.deepEqual(routeCyclePage("/app/cycle", home(true), ME, {}), {
    ownerParam: null,
  });
  assert.deepEqual(
    routeCyclePage("/app/cycle", home(true, ["ana"]), ME, { owner: "ana" }),
    { ownerParam: "ana" },
  );
  // Their own id passes through; resolveCycleViewer treats it as their own.
  assert.deepEqual(
    routeCyclePage("/app/cycle", home(true), ME, { owner: ME }),
    { ownerParam: ME },
  );
});

test("insights follows the same rules as the other Cycle pages", () => {
  const h = home(false, ["ana", "bea"]);
  assert.deepEqual(routeCyclePage("/app/cycle/insights", h, ME, {}), {
    redirect: "/app/cycle/insights?owner=ana",
  });
  assert.deepEqual(
    routeCyclePage("/app/cycle/insights", h, ME, { owner: "bea" }),
    { ownerParam: "bea" },
  );
});

test("non-tracker with no shares goes back to /app", () => {
  for (const params of [{}, { owner: ME }, { owner: "ana" }]) {
    assert.deepEqual(routeCyclePage("/app/cycle", home(false), ME, params), {
      redirect: "/app",
    });
  }
});

test("non-tracker opens the oldest shared cycle by default", () => {
  const h = home(false, ["ana", "bea"]);
  assert.deepEqual(routeCyclePage("/app/cycle", h, ME, {}), {
    redirect: "/app/cycle?owner=ana",
  });
  // Naming themselves (e.g. an old own-cycle link) goes to the default too.
  assert.deepEqual(routeCyclePage("/app/cycle/history", h, ME, { owner: ME }), {
    redirect: "/app/cycle/history?owner=ana",
  });
  // A blank owner counts as none.
  assert.deepEqual(routeCyclePage("/app/cycle", h, ME, { owner: "  " }), {
    redirect: "/app/cycle?owner=ana",
  });
});

test("non-tracker who picked a shared owner stays on it", () => {
  const h = home(false, ["ana", "bea"]);
  assert.deepEqual(routeCyclePage("/app/cycle", h, ME, { owner: "bea" }), {
    ownerParam: "bea",
  });
});

test("calendar keeps a valid month on the default redirect only", () => {
  const h = home(false, ["ana"]);
  assert.deepEqual(
    routeCyclePage(
      "/app/cycle/calendar",
      h,
      ME,
      { month: "2026-11" },
      { preserveMonth: true },
    ),
    { redirect: "/app/cycle/calendar?owner=ana&month=2026-11" },
  );
  for (const month of ["2026-13", "2026-00", "nope", ["2026-11"]]) {
    assert.deepEqual(
      routeCyclePage(
        "/app/cycle/calendar",
        h,
        ME,
        { month },
        { preserveMonth: true },
      ),
      { redirect: "/app/cycle/calendar?owner=ana" },
    );
  }
  // Pages that don't ask for it drop the month.
  assert.deepEqual(routeCyclePage("/app/cycle", h, ME, { month: "2026-11" }), {
    redirect: "/app/cycle?owner=ana",
  });
});
