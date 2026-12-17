# Deploying the RaftKV demo

One small Linux server runs three RaftKV nodes and Caddy in Docker. Caddy
serves the dashboard over HTTPS and proxies its API calls to the nodes. Only
ports 80 and 443 are open to the internet.

```
Internet ──HTTPS──▶ web (Caddy) ── /                → dashboard
                                ├─ /nodes/8080/api → node1
                                ├─ /nodes/8081/api → node2
                                └─ /nodes/8082/api → node3
                    node1 ◀─Raft─▶ node2 ◀─Raft─▶ node3   (private network)
```

| File | Purpose |
|---|---|
| `compose.yml` | Production stack, pulls published images |
| `compose.local.yml` | Same stack built from this checkout, on `localhost:8088` |
| `compose.cloudflare.yml` | Cloudflare Tunnel mode: no open web ports, Cloudflare serves HTTPS |
| `node1-3.toml` | Node configs; the API listens on `0.0.0.0:8080` inside each container |
| `Caddyfile` | HTTPS, dashboard files, `/nodes/<port>/api` routing |
| `web.Dockerfile` | Builds the dashboard and bakes it into a Caddy image |
| `.env.example` | Settings to copy to `.env` on the server |
| `../../.github/workflows/publish.yml` | Builds and pushes both images to GHCR after CI passes on `main` |

## 1. Rehearse locally (optional)

```bash
cd deploy/prod
RAFTKV_SITE=:80 docker compose -f compose.yml -f compose.local.yml up -d --build
```

Open <http://localhost:8088>. The Rust build is capped at 2 compile jobs
(`BUILD_JOBS`) so a laptop stays cool; the first build takes a while. Stop it
with the same command ending in `down` (add `-v` to delete the data).

## 2. Publish the images

Push to `main`. When **Verify RaftKV** passes, **Publish images** pushes
`ghcr.io/<owner>/raftkv-server` and `ghcr.io/<owner>/raftkv-web`. You can also
run it by hand from the Actions tab.

New GHCR packages are private. Either make both packages public (package page
→ Package settings → Change visibility), or run `docker login ghcr.io` on the
server with a token that has `read:packages`.

Images are built for `linux/amd64`. For an ARM server (e.g. Oracle Ampere),
add `linux/arm64` to `platforms` in the workflow; it builds much slower.

## 3. Prepare the server

Ubuntu 24.04, 1 GB RAM is enough. As root:

```bash
apt update && apt upgrade -y && apt install -y ufw unattended-upgrades
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
curl -fsSL https://get.docker.com | sh
```

Point your domain's DNS `A` record at the server's IP before starting, so
Caddy can obtain the certificate. Without a domain, `<ip>.sslip.io` works.

## 4. Deploy

From your machine, copy this folder's runtime files:

```bash
ssh root@SERVER 'mkdir -p /opt/raftkv'
scp deploy/prod/{compose.yml,node1.toml,node2.toml,node3.toml,.env.example} root@SERVER:/opt/raftkv/
```

On the server:

```bash
cd /opt/raftkv
cp .env.example .env && nano .env          # set RAFTKV_SITE
docker compose pull && docker compose up -d
docker compose ps
curl -s https://YOUR_DOMAIN/nodes/8080/api/status
```

The status should show one leader and the same `leader_id` on all three
nodes (`/nodes/8081/...`, `/nodes/8082/...`).

## 4b. Cloudflare Tunnel mode (how raftkv.app runs)

With the domain on Cloudflare, `cloudflared` connects out from the server
and Cloudflare serves HTTPS, so the server opens no web ports (only SSH).

1. Cloudflare → Zero Trust → Networks → Tunnels: create a tunnel and copy
   its token.
2. Add public hostnames `example.com` and `www.example.com`, both with
   service `http://web:80`. Cloudflare creates the DNS records.
3. On the server, use this `.env` instead of the one above:
   ```bash
   COMPOSE_FILE=compose.yml:compose.cloudflare.yml
   RAFTKV_SITE=:80
   CLOUDFLARE_TUNNEL_TOKEN=<token>
   ```
   and also copy `compose.cloudflare.yml` to `/opt/raftkv`. Keep `.env`
   private (`chmod 600 .env`); the token lets anyone run your tunnel.
4. `docker compose pull && docker compose up -d`. The firewall only needs
   SSH; do not open 80 or 443.

Recommended zone settings: Always Use HTTPS on, minimum TLS 1.2, a redirect
rule from `www` to the bare domain, and a rate-limiting rule on `PUT` and
`DELETE` under `/nodes/` (the free plan allows one).

## 5. Keep it running

- `restart: unless-stopped` and Docker's boot service bring everything back
  after crashes and reboots. Logs are capped at 30 MB per container.
- Add a free uptime monitor (UptimeRobot, Better Stack) on
  `https://YOUR_DOMAIN/nodes/8080/api/status`.
- Update after a new image is published:
  `docker compose pull && docker compose up -d`.
- Reset demo data (stops the cluster, deletes all keys):
  `docker compose down && docker volume rm raftkv_node1-data raftkv_node2-data raftkv_node3-data && docker compose up -d`.

## Gotchas

- **Never add `ports:` to a node.** Docker-published ports bypass `ufw`, and
  an open RESP port (6379) is found by scanners within hours.
- **The API has no authentication.** Anyone can write and delete keys, which
  suits a demo. If it is abused, add Caddy `basic_auth` for `PUT` and `DELETE`.
- **The node configs are the cluster's identity.** Changing peers or node
  count on existing volumes is not supported; reset the data first.
- **All three replicas share one machine.** This shows leader election,
  replication and failover, not tolerance of a host failure. Say so when you
  present it.
