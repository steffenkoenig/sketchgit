# ─────────────────────────────────────────────────────────────────────────────
# Dockerfile – multi-stage build for SketchGit
#
# Stage 1 (deps):    Install all Node.js dependencies including devDependencies
#                    needed for the build step.
# Stage 2 (builder): Generate Prisma client and build the Next.js app.
#                    Prune devDependencies (tsx stays – it is in dependencies).
# Stage 3 (prisma):  The Prisma CLI, for `prisma migrate deploy` on startup.
# Stage 4 (runner):  Minimal production image – only built artefacts and
#                    the pruned runtime node_modules.
#
# Build:  docker build -t sketchgit .
# Run:    docker compose up
#
# P045 – All FROM lines are pinned to a SHA256 digest for reproducible
# builds and supply-chain security.  To update the digest:
#   docker pull node:22-alpine
#   docker inspect node:22-alpine --format '{{index .RepoDigests 0}}'
# Then replace the digest on all FROM lines below and commit.
# ─────────────────────────────────────────────────────────────────────────────

# ─── Stage 1: Install all dependencies ───────────────────────────────────────
FROM node:22-alpine@sha256:8094c002d08262dba12645a3b4a15cd6cd627d30bc782f53229a2ec13ee22a00 AS deps
WORKDIR /app

COPY package.json package-lock.json ./
# Install all dependencies (dev + prod) needed for Prisma generate and next build.
# --ignore-scripts skips the postinstall `prisma generate` here; stage 2 runs it
# explicitly after copying the full source tree (including prisma/schema.prisma).
RUN npm ci --ignore-scripts --legacy-peer-deps

# ─── Stage 2: Build ───────────────────────────────────────────────────────────
FROM node:22-alpine@sha256:8094c002d08262dba12645a3b4a15cd6cd627d30bc782f53229a2ec13ee22a00 AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate the Prisma client against the schema
RUN npx prisma generate

# Build the Next.js application (outputs to .next/standalone/ with standalone mode)
RUN npm run build

# Prune devDependencies to reduce the runtime image size.
# tsx is listed in `dependencies` (not devDependencies), so it is kept here.
RUN npm prune --omit=dev

# ─── Stage 3: Prisma CLI ──────────────────────────────────────────────────────
# The CLI is a devDependency, so the prune above removes it. Without it,
# `npx prisma` would download the latest major version when the container starts.
# It gets a directory of its own, to keep its packages apart from the server's.
FROM node:22-alpine@sha256:8094c002d08262dba12645a3b4a15cd6cd627d30bc782f53229a2ec13ee22a00 AS prisma
WORKDIR /opt/prisma

COPY package.json package-lock.json ./
# Reduce the manifest to the CLI. The versions still come from package-lock.json.
# The rebuild runs the one install script needed: it downloads the schema engine.
RUN version="$(node -p "require('./package-lock.json').packages['node_modules/prisma'].version")" \
 && npm pkg delete scripts dependencies devDependencies \
 && npm install --ignore-scripts --legacy-peer-deps --save-exact "prisma@$version" \
 && npm rebuild @prisma/engines

# ─── Stage 4: Production runtime ─────────────────────────────────────────────
FROM node:22-alpine@sha256:8094c002d08262dba12645a3b4a15cd6cd627d30bc782f53229a2ec13ee22a00 AS runner
WORKDIR /app

ENV NODE_ENV=production

# Create a non-root user for security
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 sketchgit

# ── Copy Next.js build artefacts (standalone output) ─────────────────────────
# `output: 'standalone'` in next.config.mjs produces a self-contained directory
# that includes a trimmed node_modules for the Next.js runtime.
COPY --from=builder --chown=sketchgit:nodejs /app/.next/standalone ./
COPY --from=builder --chown=sketchgit:nodejs /app/.next/static     ./.next/static
COPY --from=builder --chown=sketchgit:nodejs /app/public           ./public

# ── Custom WebSocket server and TypeScript source ─────────────────────────────
# server.ts is the combined Next.js + WebSocket entrypoint (P013).
COPY --from=builder --chown=sketchgit:nodejs /app/server.ts             ./
COPY --from=builder --chown=sketchgit:nodejs /app/lib                   ./lib
COPY --from=builder --chown=sketchgit:nodejs /app/tsconfig.json         ./
COPY --from=builder --chown=sketchgit:nodejs /app/tsconfig.server.json  ./
COPY --from=builder --chown=sketchgit:nodejs /app/package.json          ./

# ── Prisma CLI, config and migrations (needed for `prisma migrate deploy` on startup) ─────────────
COPY --from=builder --chown=sketchgit:nodejs /app/prisma           ./prisma
COPY --from=builder --chown=sketchgit:nodejs /app/prisma.config.ts ./
COPY --from=prisma  --chown=sketchgit:nodejs /opt/prisma           /opt/prisma

# ── Pruned production node_modules (includes tsx + all runtime deps) ─────────
# These are the full production deps from the builder stage after `npm prune`.
# The standalone node_modules covers Next.js internals; we overlay the full set
# so that server.ts can import ws, pino, next-auth, prisma, tsx, etc.
COPY --from=builder --chown=sketchgit:nodejs /app/node_modules ./node_modules
# Lets `npx prisma` find the CLI.
RUN ln -s /opt/prisma/node_modules/.bin/prisma node_modules/.bin/prisma

USER sketchgit
EXPOSE 3000
ENV PORT=3000
# P061 – must load before tsx's own loader so OpenTelemetry auto-instrumentation
# can patch node:http/pg/ioredis; no-ops when OTEL_EXPORTER_OTLP_ENDPOINT is unset.
ENV NODE_OPTIONS=--import=./lib/otelRegister.mjs

# Health check – polls the /api/health endpoint added in P023.
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["node_modules/.bin/tsx", "server.ts"]
