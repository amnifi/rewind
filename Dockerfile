# syntax=docker/dockerfile:1
#
# One image for every production service in docker-compose.prod.yml: the
# Next.js app and the one-shot migration job.
#
# Dev dependencies stay installed: migrations run through drizzle-kit, and
# drizzle.config.ts loads @next/env, both devDependencies.

FROM node:24-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
# pnpm at the version pinned in "packageManager", installed with npm rather
# than corepack: corepack reads the registry's per-version endpoint
# (/pnpm/<version>), which has served 503s while the package document and
# tarball stayed up.
COPY package.json ./
RUN npm install -g "$(node -p 'require("./package.json").packageManager.split("+")[0]')"

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# NEXT_PUBLIC_* values are inlined into the bundle by `next build`, so they are
# build arguments. Changing one needs a rebuild.
ARG NEXT_PUBLIC_TERMS_URL
ARG NEXT_PUBLIC_PRIVACY_URL
ARG NEXT_PUBLIC_ANALYTICS_SRC
ARG NEXT_PUBLIC_ANALYTICS_SITE
ENV NEXT_PUBLIC_TERMS_URL=${NEXT_PUBLIC_TERMS_URL} \
    NEXT_PUBLIC_PRIVACY_URL=${NEXT_PUBLIC_PRIVACY_URL} \
    NEXT_PUBLIC_ANALYTICS_SRC=${NEXT_PUBLIC_ANALYTICS_SRC} \
    NEXT_PUBLIC_ANALYTICS_SITE=${NEXT_PUBLIC_ANALYTICS_SITE}

# better-auth refuses to initialise in production without a secret. The build
# never serves, so a throwaway value scoped to this RUN is enough; the real one
# comes from .env at runtime.
#
# .next/cache is the compiler cache, and node_modules comes from the deps stage
# instead. Dropping both here keeps what the runner copies below to one small
# layer.
RUN BETTER_AUTH_SECRET="build-only-$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
    pnpm build \
 && rm -rf .next/cache node_modules

FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000

# Some registry proxies (Cloudflare among them) reject request bodies over
# 100MB, and a push sends one request per layer. node_modules is too big for
# one layer, so it arrives in chunks: each RUN below is a layer of its own,
# partitioned by the first character of the pnpm directory name. next and
# @next/swc are the largest single packages and get a layer each. If a chunk
# outgrows the limit, split its range further -- `docker history` prints the
# sizes.
RUN mkdir -p node_modules/.pnpm
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/@[a-m]* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/@n* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/@[o-z]* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/[0-9a-c]* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/[d-h]* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/[i-m]* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/n* node_modules/.pnpm/
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    cp -a /deps/.pnpm/[o-z]* node_modules/.pnpm/
# Everything outside .pnpm: the symlink farm plus .bin and the pnpm metadata.
RUN --mount=from=deps,source=/app/node_modules,target=/deps \
    find /deps -mindepth 1 -maxdepth 1 ! -name .pnpm \
      -exec cp -a {} node_modules/ ';'

COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["./node_modules/.bin/next", "start"]
