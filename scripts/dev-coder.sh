#!/usr/bin/env bash
# Starts the dev stack where Docker is not available, such as a Coder
# workspace: the app and the backup worker in one terminal. The counterpart of
# `pnpm dev:all`, which first brings the services up with docker compose.
#
#   pnpm dev:coder            # app on 3000
#   pnpm dev:coder -p 3001    # app on 3001, to run beside another project
#
# Postgres and Dragonfly must already be running at DATABASE_URL and REDIS_URL
# in .env.local. In Coder the workspace template starts them. Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ ! -f .env.local ]; then
  echo "dev:coder: .env.local is missing; copy .env.example and fill it in" >&2
  exit 1
fi
if [ ! -f node_modules/tsx/dist/cli.mjs ]; then
  echo "dev:coder: run pnpm install first" >&2
  exit 1
fi

# Fail here with the service's name rather than later with a stack trace.
node --env-file=.env.local -e '
  const net = require("node:net");
  const check = (name, fallbackPort) =>
    new Promise((resolve) => {
      const value = process.env[name];
      if (!value || !URL.canParse(value)) return resolve(`${name} is not set`);
      const { hostname, port } = new URL(value);
      const socket = net.connect(Number(port) || fallbackPort, hostname);
      const done = (problem) => {
        socket.destroy();
        resolve(problem);
      };
      const unreachable = `nothing answers at ${name} (${hostname}:${port || fallbackPort})`;
      socket.setTimeout(5000, () => done(unreachable));
      socket.on("connect", () => done());
      socket.on("error", () => done(unreachable));
    });
  Promise.all([check("DATABASE_URL", 5432), check("REDIS_URL", 6379)]).then((r) => {
    const problems = r.filter(Boolean);
    for (const p of problems) console.error(`dev:coder: ${p}`);
    process.exit(problems.length ? 1 : 0);
  });
'

node --import tsx scripts/prepare-coder-db.ts

pids=()
cleanup() {
  trap - EXIT
  trap '' HUP INT TERM
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# Job control gives each process its own group, so Ctrl+C reaches only this
# script and cleanup sends each one a single SIGTERM. With a SIGINT from the
# terminal as well, tsx force-kills the worker mid-shutdown. Background groups
# cannot read the terminal, so stdin is closed to them.
set -m
node node_modules/tsx/dist/cli.mjs watch --clear-screen=false --env-file-if-exists=.env.local src/worker.ts </dev/null &
pids+=("$!")
node node_modules/next/dist/bin/next dev "$@" </dev/null &
pids+=("$!")

# Ends when the app does; cleanup then stops the worker.
wait "${pids[1]}"
