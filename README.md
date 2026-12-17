<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/raftkv-logo-dark.png" />
    <img src="docs/brand/raftkv-logo-light.png" alt="RaftKV" width="380" />
  </picture>
</p>

<p align="center">
  <strong>A distributed key-value store in Rust, replicated with Raft consensus.</strong><br />
  Three nodes, one log, a RESP2 endpoint, a JSON HTTP API, Prometheus metrics and a web console.
</p>

<p align="center">
  <a href="https://raftkv.app"><img alt="Live demo: raftkv.app" src="https://img.shields.io/badge/live%20demo-raftkv.app-0f6e7d" /></a>
  <a href="https://github.com/jeevanu345/raftkv/actions/workflows/ci.yml"><img alt="Verify RaftKV" src="https://github.com/jeevanu345/raftkv/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <img alt="Rust 1.75+" src="https://img.shields.io/badge/rust-1.75%2B-b7410e?logo=rust&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/console-React%2019%20%C2%B7%20Vite%208-2a7f8f?logo=react&logoColor=white" />
  <img alt="License Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-536a7b" />
</p>

<p align="center">
  <a href="https://raftkv.app"><strong>Open the live cluster</strong></a> ·
  <a href="#features">Features</a> ·
  <a href="#run-it-yourself">Run it yourself</a> ·
  <a href="#the-operator-console">Console</a> ·
  <a href="#protocol-and-api">Protocol</a> ·
  <a href="#validation">Validation</a>
</p>

<p align="center">
  <a href="https://raftkv.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/homepage-dark.png" />
      <img src="docs/screenshots/homepage.png" alt="The raftkv.app homepage: the headline 'Three nodes. One log.' around a live panel showing node 2 as leader in term 4, commit index 9 and all three nodes applied to index 9" width="100%" />
    </picture>
  </a>
</p>

RaftKV separates a deterministic consensus core from disk, networking, timers and client handling. Nodes replicate commands over gRPC, persist a CRC32C-framed log and hard state, and apply committed operations to a sled-backed key-value store. A public three-node cluster runs at **[raftkv.app](https://raftkv.app)**: the homepage shows its live state, accepts a write and reports when each node has applied it, and the operator console opens after you create a username.

> [!NOTE]
> **Status: 0.1.0.** Snapshot state transfer, transactional crash recovery, online membership administration and authentication are not finished. [PROJECT_REPORT.md](PROJECT_REPORT.md) records feature maturity, validation evidence and the engineering roadmap.

## Features

| | |
| --- | --- |
| **Pre-vote elections** | A node checks that it could win before starting an election, and voters refuse while a leader lease is active, so a node returning from a partition does not unseat a healthy leader. |
| **Automatic log repair** | Consistency checks on every append find divergent follower entries; the leader backs up and overwrites them. |
| **Linearizable reads** | RESP reads use the read-index protocol with a quorum round and an apply barrier. HTTP reads are local and report their applied index. |
| **Durable storage** | Segmented log files with `u32 length · u32 crc32c · payload` records, synced on append; torn tails are detected and truncated on restart. Term and vote are flushed before replying. |
| **Redis-compatible protocol** | A RESP2 endpoint accepts `GET`, `SET`, `DEL`, `MGET`, `MSET`, `EXISTS`, `INCR`, `DECR`, `DBSIZE`, `FLUSHDB`, `PING`, `INFO`, `CLUSTER` and more; followers answer writes with `-MOVED`. |
| **Built-in observability** | Prometheus counters and gauges per node (`raftkv_is_leader`, elections, proposals, storage health), a JSON status API and a web console. |
| **Verified on every commit** | `cargo test`, Clippy with warnings as errors, rustfmt, deterministic simulations, a linearizability checker, live 4- and 5-node clusters and Playwright browser tests. |

| Setting | Value |
| --- | ---: |
| Voting nodes in the demo | 3 |
| Election timeout | 300 ms (randomised) |
| Heartbeat interval | 50 ms |
| Interfaces per node | gRPC · RESP · HTTP · metrics |
| Rust crates in the workspace | 9 |

---

## Run it yourself

**Prerequisites:** Rust stable (workspace minimum 1.75), Python 3 for launcher checks, Node.js 22.12 or newer for the console, and macOS, Linux or WSL. The build vendors `protoc`.

```bash
git clone https://github.com/jeevanu345/raftkv.git && cd raftkv
cargo build --workspace --release
./scripts/run_cluster.sh --no-build      # starts three voters and waits for a leader
npm --prefix ui ci
npm --prefix ui run dev                  # site and console at http://127.0.0.1:5173
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173), create a username and open the console. Default node ports:

| Node | Raft gRPC | RESP | Metrics | JSON API |
| --- | ---: | ---: | ---: | ---: |
| 1 | 7001 | 6379 | 9101 | 8080 |
| 2 | 7002 | 6380 | 9102 | 8081 |
| 3 | 7003 | 6381 | 9103 | 8082 |

Find the leader, then use its RESP port:

```bash
./target/release/raftkv-cli --addr 127.0.0.1:6379 status
./target/release/raftkv-cli --addr 127.0.0.1:6379 members
./target/release/raftkv-cli --addr 127.0.0.1:6380 set greeting "hello raft"
./target/release/raftkv-cli --addr 127.0.0.1:6380 get greeting
redis-cli -p 6380 GET greeting           # any Redis client works for basic commands
```

The CLI does not follow leader redirects; a follower answers writes with `-MOVED`. Stop the cluster with:

```bash
./scripts/stop_cluster.sh
```

Logs, configs, PID files and data stay under `.run/` for restart. The shutdown helper only stops processes it can identify as belonging to its run directory.

---

## The operator console

Every number in the console is an independent HTTP sample from a node, and the console never presents API reachability as proof of quorum. Screenshots below are from the live [raftkv.app](https://raftkv.app) cluster, in light mode at 2× (desktop) and 3× (phone).

### Accounts

An account is a username only. Creating one writes the key `account:<username>` through the current leader, so it is replicated like any other write; signing in reads it back. Accounts personalise the console and are **not API authentication**: node APIs stay unauthenticated, and the public demo rate-limits writes instead.

<p align="center">
  <img src="docs/screenshots/signup.png" alt="Create your account: a single username field beside the live cluster panel" width="100%" />
</p>

### Home and cluster overview

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home.png" alt="Home: live cluster card with 3 of 3 nodes reachable, node 2 leading in term 4, per-node roles and next steps" /></td>
    <td width="50%"><img src="docs/screenshots/overview.png" alt="Cluster overview: leadership, voting majority, commit and applied indices, topology cards with a log strip per node" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Home</sub></td>
    <td align="center"><sub>Cluster overview</sub></td>
  </tr>
</table>

The overview shows leadership, voting majority, commit and applied indices, the topology and a state-integrity check. Each topology card carries a strip of that node's last 16 log indices, marked applied, committed, not yet committed or absent.

### Nodes, keyspace and telemetry

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/nodes.png" alt="Nodes and replication: observation matrix with roles, log and commit indices, applied lag, leader match and API round trip" /></td>
    <td width="50%"><img src="docs/screenshots/keyspace.png" alt="Keyspace explorer: keys read from one node's applied state, a write form routed to the leader and a value inspector" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Nodes & replication</sub></td>
    <td align="center"><sub>Keyspace explorer</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/telemetry.png" alt="Telemetry: proposal and Raft send rates, status round trip, commit and applied progression charts" /></td>
    <td width="50%"><img src="docs/screenshots/connections.png" alt="Connections and runbook: the live deployment's node gateways, observation settings and steps to run a cluster locally" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Telemetry & events</sub></td>
    <td align="center"><sub>Connections & runbook</sub></td>
  </tr>
</table>

The replicated log inspector lists retained entries (index, term, kind and payload size) without exposing values. Keyspace writes always go to the observed leader. Telemetry derives rates from runtime counter deltas; the Prometheus endpoint and the bundled Grafana dashboard cover persistent monitoring.

### Architecture report, keyboard and appearance

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/architecture.png" alt="Architecture report: the request pipeline and architecture layers" /></td>
    <td width="50%"><img src="docs/screenshots/command-menu.png" alt="Command menu filtered by 'rep'" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Architecture report</sub></td>
    <td align="center"><sub>Tool search (⌘K)</sub></td>
  </tr>
</table>

<kbd>⌘</kbd> <kbd>K</kbd> / <kbd>Ctrl</kbd> <kbd>K</kbd> opens tool search. The sidebar collapses to an icon rail with <kbd>⌘</kbd> <kbd>B</kbd> / <kbd>Ctrl</kbd> <kbd>B</kbd> or its panel button, and resizes by dragging its edge (arrow keys on the focused edge, double-click to reset); the choice is remembered. Every pane has a bookmarkable URL fragment.

The homepage, account pages and console share one light/dark switch. The new appearance sweeps in band by band from the point you clicked, and reduced-motion preferences turn the sweep off. The layout adapts down to 320px with no horizontal overflow.

<p align="center">
  <img src="docs/screenshots/sidebar-collapsed.png" alt="Cluster overview with the sidebar collapsed to an icon rail, leaving the full width for the topology and node log strips" width="100%" />
  <br /><sub>Collapsed sidebar</sub>
</p>

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/mobile-homepage.png" alt="Homepage on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-home.png" alt="Console home on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-overview.png" alt="Cluster overview on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-keyspace.png" alt="Keyspace explorer on a phone" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Homepage</sub></td>
    <td align="center"><sub>Home</sub></td>
    <td align="center"><sub>Overview</sub></td>
    <td align="center"><sub>Keyspace</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/overview-dark.png" alt="Cluster overview in the graphite dark appearance" width="100%" />
  <br /><sub>Dark appearance</sub>
</p>

---

## What is implemented

- Pure Raft elections, pre-vote, log matching/conflict repair, current-term commit, stable/joint quorum calculations and core leadership-transfer primitives.
- Request-correlated quorum read-index for RESP reads, with application barriers and stale-leader rejection.
- Serialized core transitions and side effects, bounded request channels, proposal/read timeouts and operation counters.
- Segmented log with CRC32C tail recovery, contiguous-batch validation and sync of touched segments; explicitly flushed sled hard state.
- Sled KV commands and an operation-history hash; a RESP2 command subset and tonic peer RPCs.
- Configurable local bootstrap of 1–31 voters with separate ports, readiness checks and PID-scoped shutdown.
- A live operator console, JSON diagnostics, Prometheus text endpoint, browser event history, log inspection and technical documentation.
- Seeded consensus simulation, a short-history exhaustive checker, regression tests and real four/five-node integration scenarios.

Core membership and snapshot types do not imply complete operational add/remove or dataset snapshot recovery. Dashboard reads inspect **local applied state** and may be stale; use the leader's RESP endpoint for quorum-confirmed KV reads.

```text
client ──RESP──▶ leader ──▶ raft-core (pure) ──▶ actions
                              │                    ├─ persist log + hard state (raft-storage)
                              │                    ├─ AppendEntries to peers   (raft-net, gRPC)
                              ◀── quorum ack ──────┘
                      commit ─▶ apply to sled KV (kv-state-machine) ─▶ reply to client
```

## More nodes

Bootstrap five voters in a fresh directory:

```bash
./scripts/run_cluster.sh --nodes 5 --run-dir .run-five --no-build
# After inspection:
./scripts/stop_cluster.sh --run-dir .run-five
```

Stop the previous cluster first, because these launchers use the same localhost port allocation. Five voters require three acknowledgments and tolerate two unavailable voters; seven require four and tolerate three. More voters replicate the full dataset and do not shard writes.

Use the console's connection controls to inspect additional node API ports. Adding a browser connection records an endpoint; **it does not add a Raft voter**. The launcher rejects changing a persisted cluster's voter count. Safe online membership requires additional runtime/admin integration.

## Protocol and API

The RESP command surface includes `PING`, `ECHO`, `QUIT`, `INFO`, `CLUSTER NODES`, `CLUSTER INFO`, `DBSIZE`, `GET`, `MGET`, `EXISTS`, `SET`, `DEL`, `INCR`, `DECR`, `MSET`, `EXPIRE`, `PERSIST` and `FLUSHDB`. `SELECT`, `COMMAND` and `CLIENT` have limited compatibility behavior. The codec supports RESP2 values and inline commands; full RESP3/`HELLO`, Redis transactions, pub/sub and Redis Cluster semantics are absent.

Expiry representation exists, but `TTL` returns `-1`, periodic replicated expiration ticks are not scheduled, and expiry replacement semantics need further work. Do not rely on Redis-equivalent TTL behavior.

The HTTP API serves status and data inspection; mutations require a leader. It validates JSON/percent-encoded UTF-8 keys and bounds HTTP request sizes. See [ARCHITECTURE.md](ARCHITECTURE.md) for consistency boundaries.

```bash
curl -s http://127.0.0.1:8080/api/status                       # role, term, indices, peers
curl -s -X PUT http://127.0.0.1:8081/api/keys/greeting \
     -H 'content-type: application/json' -d '{"value":"hello"}'   # on the leader
curl -s http://127.0.0.1:8082/api/keys/greeting                # local applied read
```

## Workspace and reading guide

| Path | Responsibility |
| --- | --- |
| `crates/raft-core` | Pure consensus transitions, log and peer progress |
| `crates/raft-storage` | Durable log, hard state and snapshot file primitives |
| `crates/raft-net` | gRPC peer clients/server and protobuf conversion |
| `crates/kv-state-machine` | Sled KV commands, applied cursor and operation hash |
| `crates/resp-server` | RESP2 codec, command parsing and dispatch |
| `crates/raftkv-server` | Runtime, HTTP/RESP/gRPC/metrics listeners |
| `crates/raftkv-cli` | Operator smoke-test client |
| `crates/sim-tests`, `crates/linearizability-checker` | Simulation and short-history model checking |
| `ui` | React/Vite operator console and local node gateway |
| `proto`, `deploy`, `helm`, `grafana` | Protocol contracts and deployment/observability examples |

| Document | What it answers |
| --- | --- |
| [deploy/prod/README.md](deploy/prod/README.md) | The public deployment: Compose, Caddy, Cloudflare Tunnel |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Components, request flow, persistence and efficiency |
| [RAFT_NOTES.md](RAFT_NOTES.md) | Consensus concepts mapped to source and invariants |
| [PROJECT_REPORT.md](PROJECT_REPORT.md) | Feature maturity, confirmed validation and prioritized technical roadmap |
| [CHANGELOG.md](CHANGELOG.md) | Delivered changes and remaining integration work |
| [ui/README.md](ui/README.md) | Homepage, accounts, console usage and browser tests |

## Validation

```bash
cargo fmt --check
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
python3 scripts/tests/test_launcher.py
python3 scripts/tests/live_cluster.py --nodes 4
python3 scripts/tests/live_cluster.py --nodes 5
npm --prefix ui test
npm --prefix ui run build
npm --prefix ui run test:e2e     # Playwright: homepage, accounts, navigation, themes, writes, 320–1440px layouts
```

The live integration suite uses real processes and covers election, replication, quorum reads, failover, isolated-leader read rejection, clean restarts, deletion and hash agreement. It is not a power-loss/partial-apply crash harness. The simulator exercises in-memory consensus schedules; `scripts/jepsen_run.sh` skips unless an external `JEPSEN_DIR` is provided.

## Deployment and limitations

The public demo at [raftkv.app](https://raftkv.app) runs three voters as containers on one small VM behind Caddy and a Cloudflare Tunnel, with no open inbound web ports and writes rate-limited per visitor; [deploy/prod/README.md](deploy/prod/README.md) has the full setup. Docker Compose and Helm examples are also available. Helm derives unique node IDs from StatefulSet ordinals and permits parallel peer bootstrap; render/live Kubernetes validation is still required. Client services distribute connections across followers as well as leaders, so client routing must handle leadership explicitly. Keep unauthenticated operator APIs on loopback or an authenticated restricted network.

Remaining priorities are transactional KV application and recovery, complete snapshots, robust online membership, full expiry semantics, security, and reproducible benchmarks/soak testing. Client timeout outcomes are ambiguous and retries are not exactly once. See the report before relying on the project for durable application data.

## Brand

The mark is an **R** built from the replicated log: three stacked entries form the stem (newest brightest), the committed state forms the teal bowl, and the leg carries replication to followers. Sources: [`ui/public/mark.svg`](ui/public/mark.svg), with PNG renders in [`docs/brand/`](docs/brand/).

## Contributing and license

For consensus changes, identify the invariant and add a regression covering the failure schedule. Run relevant checks and report limitations accurately. Workspace metadata declares Apache-2.0; see repository history for licensing details.
