# Public web image: the built dashboard served by Caddy, which also proxies
# the dashboard's /nodes/<port>/api calls to the Raft nodes.
# Build from the repository root:
#   docker build -f deploy/prod/web.Dockerfile -t raftkv-web .
FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY ui/package.json ui/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ui/ ./
RUN npm run build

FROM caddy:2-alpine
COPY deploy/prod/Caddyfile /etc/caddy/Caddyfile
COPY --from=ui /ui/dist /srv/ui
