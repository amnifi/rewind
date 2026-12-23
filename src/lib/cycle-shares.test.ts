import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canEditRole,
  checkCycleNeed,
  decideCycleHome,
  toCyclePerson,
} from "./cycle-shares";
import type { SharedCycle } from "./cycle-types";

test("only the owner and edit access may edit", () => {
  assert.equal(canEditRole("owner"), true);
  assert.equal(canEditRole("edit"), true);
  assert.equal(canEditRole("view"), false);
});

test("view access is refused a write but may read", () => {
  assert.deepEqual(checkCycleNeed("view", "write"), {
    error: "You can only view this cycle",
  });
  assert.equal(checkCycleNeed("view", "read"), null);
  assert.equal(checkCycleNeed("edit", "write"), null);
  assert.equal(checkCycleNeed("owner", "write"), null);
});

test("a person without an avatar has a null image", () => {
  const person = toCyclePerson({
    id: "u1",
    name: "Asha",
    email: "a@example.com",
    image: null,
  });
  assert.deepEqual(person, {
    id: "u1",
    name: "Asha",
    email: "a@example.com",
    image: null,
  });
});

const shared = (n: number): SharedCycle[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    owner: {
      id: `o${i}`,
      name: `Owner ${i}`,
      email: `o${i}@x.test`,
      image: null,
    },
    access: "view",
    notify: false,
    muted: false,
    createdAt: `2026-12-0${i + 1}T00:00:00.000Z`,
  }));

test("decideCycleHome: everyone but male tracks their own", () => {
  for (const gender of ["female", "non_binary", null, "other"]) {
    for (const n of [0, 1, 2]) {
      const list = shared(n);
      const home = decideCycleHome(gender, list);
      assert.equal(home.ownTracking, true);
      assert.equal(home.visible, true);
      assert.equal(home.defaultOwnerId, null);
      assert.deepEqual(home.sharedWithMe, list);
    }
  }
});

test("decideCycleHome: male sees Cycle only through shares, oldest first", () => {
  const none = decideCycleHome("male", shared(0));
  assert.deepEqual(
    [none.ownTracking, none.visible, none.defaultOwnerId],
    [false, false, null],
  );
  const one = decideCycleHome("male", shared(1));
  assert.deepEqual(
    [one.ownTracking, one.visible, one.defaultOwnerId],
    [false, true, "o0"],
  );
  const two = decideCycleHome("male", shared(2));
  assert.equal(two.visible, true);
  assert.equal(two.defaultOwnerId, "o0");
  assert.deepEqual(
    two.sharedWithMe.map((s) => s.owner.id),
    ["o0", "o1"],
  );
});
