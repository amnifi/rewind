import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const script = path.resolve("scripts/next-version.sh");

/** What the script prints in a repository that has these tags. */
function next(tags: string[], ...args: string[]) {
  return nextAfter(tags, [], ...args);
}

/** The same, with these commit messages after the tags. */
function nextAfter(tags: string[], commits: string[], ...args: string[]) {
  const dir = mkdtempSync(path.join(tmpdir(), "next-version-"));
  const git = (...command: string[]) =>
    execFileSync("git", command, { cwd: dir, stdio: "pipe" });
  try {
    git("init", "-q");
    const commit = (message: string) =>
      git(
        ...["-c", "user.name=t", "-c", "user.email=t@example.com"],
        ...["commit", "-q", "--allow-empty", "-m", message],
      );
    commit("feat: first");
    for (const tag of tags) git("tag", tag);
    for (const message of commits) commit(message);
    return execFileSync("sh", [script, ...args], {
      cwd: dir,
      stdio: "pipe",
    })
      .toString()
      .trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a full release raises the newest version", () => {
  assert.equal(next(["v1.9.0", "v1.10.0"], "patch"), "1.10.1");
  assert.equal(next(["v1.10.0"], "minor"), "1.11.0");
  assert.equal(next(["v1.10.0"], "major"), "2.0.0");
});

test("a beta counts up within its version", () => {
  assert.equal(next(["v1.2.0"], "minor", "beta"), "1.3.0-beta.1");
  assert.equal(
    next(["v1.2.0", "v1.3.0-beta.9", "v1.3.0-beta.10"], "minor", "beta"),
    "1.3.0-beta.11",
  );
});

test("a version that has betas is not undercut", () => {
  assert.equal(
    next(["v1.2.0", "v1.3.0-beta.2"], "patch", "beta"),
    "1.3.0-beta.3",
  );
  assert.equal(next(["v1.2.0", "v1.3.0-beta.2"], "patch"), "1.3.0");
  assert.equal(next(["v1.2.0", "v1.3.0-beta.2"], "major"), "2.0.0");
});

test("betas of a released version don't count", () => {
  assert.equal(next(["v1.3.0-beta.2", "v1.3.0"], "patch"), "1.3.1");
  assert.equal(
    next(["v1.3.0-beta.2", "v1.3.0"], "patch", "beta"),
    "1.3.1-beta.1",
  );
});

test("other tags are ignored", () => {
  assert.equal(
    next(["v1.2.0", "v9", "vnext", "v3.0.0-rc.1"], "patch"),
    "1.2.1",
  );
});

test("anything else is refused", () => {
  assert.throws(() => next(["v1.0.0"], "huge"));
  assert.throws(() => next(["v1.0.0"], "patch", "alpha"));
});

test("auto reads the commits since the last release", () => {
  assert.equal(
    nextAfter(["v1.2.0"], ["fix: a", "docs: feat: b"], "auto"),
    "1.2.1",
  );
  assert.equal(
    nextAfter(["v1.2.0"], ["fix: a", "feat(ui): b"], "auto"),
    "1.3.0",
  );
  assert.equal(nextAfter(["v1.2.0"], ["fix!: a"], "auto"), "1.3.0");
  assert.equal(
    nextAfter(["v1.2.0"], ["fix: a\n\nBREAKING CHANGE: b"], "auto"),
    "1.3.0",
  );
  assert.equal(
    nextAfter(["v1.2.0"], ["feat: a"], "auto", "beta"),
    "1.3.0-beta.1",
  );
  assert.equal(
    nextAfter(["v1.2.0", "v2.0.0-beta.1"], ["fix: a"], "auto", "beta"),
    "2.0.0-beta.2",
  );
});
