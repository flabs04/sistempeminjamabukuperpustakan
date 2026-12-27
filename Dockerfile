FROM node:24-alpine AS base
WORKDIR /app
RUN npm install -g pnpm@10.33.2

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

# One-off commands: migrations, seed data, creating accounts.
FROM deps AS tools
COPY . .
ENV NODE_ENV=production
USER node
CMD ["sh", "-c", "pnpm -s db:migrate && pnpm -s db:seed"]

FROM node:24-alpine AS web
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Uploaded covers live here; compose mounts a volume over it.
RUN mkdir -p storage/uploads && chown -R node:node storage
ENV UPLOAD_DIR=/app/storage/uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
