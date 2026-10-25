# Build from the monorepo root:  docker build -f apps/collab/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/collab/package.json apps/collab/
RUN pnpm install --frozen-lockfile --filter collab...
COPY apps/collab apps/collab
RUN pnpm --filter collab build && pnpm --filter collab deploy --prod /out

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out ./
EXPOSE 1234
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:${PORT:-1234}/health || exit 1
CMD ["node", "dist/index.js"]
