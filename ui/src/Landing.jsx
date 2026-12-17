import { useEffect, useId, useState } from "react";
import { ArrowRight, Crown } from "lucide-react";
import { Link, navigate } from "./router.jsx";
import { useLiveCluster } from "./live.js";
import { request } from "./useCluster.js";
import { createAccount, USERNAME_HINT } from "./accounts.js";
import { REPOSITORY_URL } from "./env.js";
import "./landing.css";
import { Brand } from "./brand.jsx";
import { ThemeToggle } from "./theme.jsx";

const repo = (path) => `${REPOSITORY_URL}/blob/main/${path}`;
const fmt = (value) => (value == null ? "—" : Number(value).toLocaleString("en-US"));
const PORTS = [8080, 8081, 8082];

function useReveal() {
	useEffect(() => {
		const items = document.querySelectorAll(".lp [data-reveal]");
		if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
			items.forEach(item => item.classList.add("is-in"));
			return;
		}
		const observer = new IntersectionObserver(entries => entries.forEach(entry => {
			if (!entry.isIntersecting) return;
			entry.target.classList.add("is-in");
			observer.unobserve(entry.target);
		}), { rootMargin: "0px 0px -8% 0px" });
		items.forEach(item => observer.observe(item));
		return () => observer.disconnect();
	}, []);
}

function ago(timestamp, now) {
	if (!timestamp) return "connecting…";
	const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
	return seconds < 2 ? "updated just now" : `updated ${seconds} s ago`;
}

/* The live cluster, sampled from each node's own status API. */
export function ClusterFragment({ live }) {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);
	const { nodes, leader, online, updated } = live;
	const term = leader?.status.term ?? online[0]?.status.term;
	return <div className="frag cluster-frag" data-ui aria-label="Live status of the three RaftKV nodes">
		<div className="frag-head">
			<span className={`dot ${online.length ? "good" : updated ? "bad" : ""}`} />
			<strong>raftkv.app</strong>
			<span>{online.length} of 3 nodes online</span>
			<span className="frag-time">{ago(updated, now)}</span>
		</div>
		<div className="frag-facts">
			<div><span>Leader</span><strong>{leader ? `Node ${leader.id}` : "electing…"}</strong></div>
			<div><span>Term</span><strong>{fmt(term)}</strong></div>
			<div><span>Commit index</span><strong>{fmt(leader?.status.commit_index)}</strong></div>
			<div><span>Keys</span><strong>{fmt(leader?.status.keys)}</strong></div>
		</div>
		<ul className="frag-nodes">
			{nodes.map(node => {
				const role = node.online ? node.status.role : node.online === false ? "unreachable" : "checking";
				return <li key={node.port} className={role}>
					<span className="node-badge">{node.id}</span>
					<span className="node-role">{role === "leader" && <Crown size={13} aria-hidden="true" />}{role}</span>
					<span className="node-num">applied {fmt(node.status?.applied_index)}</span>
					<span className="node-num node-latency">{node.latency != null ? `${node.latency} ms` : ""}</span>
				</li>;
			})}
		</ul>
	</div>;
}

/* A live write: the value goes to the leader, then each node is read back. */
function WriteDemo({ live }) {
	const [value, setValue] = useState("");
	const [busy, setBusy] = useState(false);
	const [result, setResult] = useState(null);
	const [error, setError] = useState("");
	const fieldId = useId();

	async function submit(event) {
		event.preventDefault();
		const text = value.trim();
		if (!text) { setError("Enter a value to write."); return; }
		if (!live.leader) { setError("No leader is available at this moment. Try again shortly."); return; }
		setBusy(true); setError(""); setResult(null);
		const started = performance.now();
		try {
			await request(`/nodes/${live.leader.port}/api/keys/hello`, {
				method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: text }),
			});
			const committed = Math.round(performance.now() - started);
			const applied = {};
			const deadline = performance.now() + 4000;
			while (Object.keys(applied).length < PORTS.length && performance.now() < deadline) {
				await Promise.all(PORTS.filter(port => !applied[port]).map(async port => {
					try {
						const read = await request(`/nodes/${port}/api/keys/hello`);
						if (read.value === text) applied[port] = { ms: Math.round(performance.now() - started), index: read.applied_index };
					} catch { /* retried until the deadline */ }
				}));
				if (Object.keys(applied).length < PORTS.length) await new Promise(resolve => setTimeout(resolve, 60));
			}
			setResult({ committed, leader: live.leader.id, applied });
		} catch (failure) {
			setError(/429|rate/i.test(failure.message) ? "The demo accepts 20 writes per 10 seconds per visitor." : failure.message);
		} finally {
			setBusy(false);
		}
	}

	return <section className="lp-try" id="try" aria-labelledby="try-title">
		<div className="lp-try-text" data-reveal>
			<h2 id="try-title">Try a live write</h2>
			<p className="lp-lead">Set the key <code>hello</code> on the running cluster. The request goes to the current leader, and the panel reports when each node has applied the value.</p>
			<dl className="lp-try-facts">
				<div><dt>Endpoint</dt><dd>HTTP JSON API, port 8080–8082</dd></div>
				<div><dt>Routing</dt><dd>Leader only; followers redirect</dd></div>
				<div><dt>Limit</dt><dd>20 writes per 10 s per visitor</dd></div>
			</dl>
		</div>
		<form className="frag write-frag" data-ui onSubmit={submit} data-reveal>
			<div className="frag-head"><strong>PUT /api/keys/hello</strong><span>via node {live.leader?.id ?? "…"} (leader)</span></div>
			<label htmlFor={fieldId}>Value</label>
			<div className="write-row">
				<input id={fieldId} value={value} maxLength={120} placeholder="Hello from …" onChange={event => setValue(event.target.value)} autoComplete="off" />
				<button className="frag-button" disabled={busy}>{busy ? "Writing…" : "Write"}</button>
			</div>
			<p className="write-note" role="status">{error || (result ? `Committed by node ${result.leader} in ${result.committed} ms.` : "Values written here are visible to every visitor.")}</p>
			<ol className="write-nodes">
				{PORTS.map(port => {
					const id = port - 8079;
					const done = result?.applied[port];
					return <li key={port} className={done ? "done" : busy ? "waiting" : ""}>
						<span className="node-badge">{id}</span>
						<span>{id === (result?.leader ?? live.leader?.id) ? "Leader" : "Follower"}</span>
						<span className="node-num">{done ? `applied at index ${fmt(done.index)}` : busy ? "waiting…" : result ? "not observed within 4 s" : "idle"}</span>
						<span className="node-num">{done ? `${done.ms} ms` : ""}</span>
					</li>;
				})}
			</ol>
		</form>
	</section>;
}

const SPECS = [
	["3", "voting nodes in this deployment"],
	["300 ms", "election timeout"],
	["50 ms", "heartbeat interval"],
	["21", "RESP2 commands accepted"],
	["4", "interfaces per node: gRPC, RESP, HTTP, metrics"],
	["9", "Rust crates in the workspace"],
];

const FEATURES = [
	{
		title: "Pre-vote elections",
		text: "A node checks that it could win before it starts an election, so a node returning from a partition does not unseat a healthy leader.",
		frag: <table className="mini-table"><caption>Pre-vote, term 7 → 8</caption><tbody><tr><td>Node 1</td><td>leader active</td><td className="no">refused</td></tr><tr><td>Node 2</td><td>leader active</td><td className="no">refused</td></tr><tr><td>Node 3</td><td>candidate</td><td>term stays 7</td></tr></tbody></table>,
	},
	{
		title: "Automatic log repair",
		text: "Followers with divergent entries are detected by consistency checks and brought back in line with the leader’s log.",
		frag: <div className="log-rows" aria-label="Leader and follower logs with conflicting entries">{[["Leader", [1, 1, 2, 2, 4, 4, 4]], ["Follower", [1, 1, 2, 2, 3, 3]]].map(([who, terms]) => <div key={who}><span>{who}</span>{terms.map((t, i) => <i key={i} className={who === "Follower" && i >= 4 ? "bad" : t === 4 ? "new" : ""}>{t}</i>)}</div>)}<small>Conflicting entries 5–6 are replaced.</small></div>,
	},
	{
		title: "Linearizable reads",
		text: "Reads over RESP use the read-index protocol and reflect every committed write. HTTP reads are local and report their applied index.",
		frag: <pre><code>{`$ redis-cli -p 6379 GET greeting
"hi"

$ curl /api/keys/greeting
{"value":"hi","consistency":"local"}`}</code></pre>,
	},
	{
		title: "Durable storage",
		text: "A segmented log with CRC32C-checked records and persisted vote state. Incomplete writes are detected and truncated on restart.",
		frag: <pre><code>{`log/00000000000000000001.log
┌ u32 length
├ u32 crc32c(payload)
└ payload
meta/db   current_term, voted_for`}</code></pre>,
	},
	{
		title: "Redis-compatible protocol",
		text: "A RESP2 endpoint accepts the commands below, so redis-cli and standard Redis clients work for basic key operations. Followers redirect writes with MOVED.",
		frag: <ul className="chips">{["GET", "SET", "DEL", "MGET", "MSET", "EXISTS", "INCR", "DECR", "EXPIRE", "TTL", "PERSIST", "DBSIZE", "FLUSHDB", "PING", "ECHO", "INFO", "CLUSTER", "SELECT", "CLIENT", "COMMAND", "QUIT"].map(c => <li key={c}><code>{c}</code></li>)}</ul>,
	},
	{
		title: "Built-in observability",
		text: "Prometheus metrics and a JSON status API expose roles, terms, log indices, replication progress and runtime counters.",
		frag: <pre><code>{`raftkv_is_leader{node_id="2"} 1
raftkv_elections_won_total{node_id="2"} 3
raftkv_proposals_committed_total{node_id="2"} 1043
raftkv_storage_healthy{node_id="2"} 1`}</code></pre>,
	},
];

const SHOTS = [
	{ src: "/home/overview.webp", alt: "Cluster overview in the RaftKV console with the leader, term, commit index and a log strip for each node", caption: "Cluster overview: leadership, term, commit progress and per-node log state." },
	{ src: "/home/nodes.webp", alt: "Nodes and replication page with each node’s role, indices and the leader’s replication progress", caption: "Replication: per-node indices and leader progress." },
	{ src: "/home/keyspace.webp", alt: "Keyspace explorer listing stored keys with a form to write through the leader", caption: "Keyspace: browse applied state and write through the leader." },
	{ src: "/home/telemetry.webp", alt: "Telemetry page with commit and send rates, status latency and runtime counters", caption: "Telemetry: rates, latency and runtime counters." },
];

const CHECKS = ["cargo test --workspace", "Clippy, warnings as errors", "rustfmt", "Deterministic simulations", "Live 4- and 5-node clusters", "Playwright console tests"];

const ROADMAP = [
	["Planned", [
		["Snapshot state transfer", "planned"],
		["Online membership changes", "core support, no admin API"],
		["Leadership transfer", "planned"],
		["Authentication and TLS", "planned"],
		["Key expiry (TTL)", "accepted, not yet enforced"],
	]],
	["Current behaviour", [
		["HTTP API reads", "local, may trail the leader"],
		["Crash recovery of applied state", "not yet transactional"],
		["Public demo", "3 containers on 1 VM"],
		["Demo data", "readable by all visitors"],
	]],
];

const FAQ = [
	["What is RaftKV?", "RaftKV is an open-source distributed key-value store written in Rust. It replicates data across a cluster with Raft consensus and provides a RESP2 endpoint, a JSON HTTP API, Prometheus metrics and a web console."],
	["What does this demo run on?", "Three RaftKV nodes in separate containers on one Google Cloud VM, behind Caddy and a Cloudflare Tunnel. Only the HTTP API is reachable from the internet, and writes are rate-limited."],
	["Are reads consistent?", "Reads over RESP are linearizable. The HTTP API returns a node’s local state together with its applied index, so a follower may briefly trail the leader."],
	["How do accounts work?", "An account is a username stored in the cluster as the key account:<name>. There is no password or email. It personalises the console and is not an access control mechanism."],
	["Is data on this site private?", "No. The node APIs are open, and any visitor can read or overwrite any key. Do not store personal or sensitive information."],
	["Is RaftKV production-ready?", "Not yet. Version 0.1.0 is unreleased. Snapshot transfer, online membership changes and authentication are on the roadmap."],
	["How is it tested?", "Unit and integration tests across the workspace, deterministic simulations of elections and network partitions, a linearizability checker, live multi-node clusters in CI and browser tests for the console."],
];

const START = `git clone ${REPOSITORY_URL}.git && cd raftkv
cargo build --workspace --release
./scripts/run_cluster.sh --no-build
npm --prefix ui ci && npm --prefix ui run dev`;

function CtaForm() {
	const [name, setName] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const hintId = useId();
	async function submit(event) {
		event.preventDefault();
		setBusy(true); setError("");
		try {
			const account = await createAccount(name);
			navigate(`/signin?created=${encodeURIComponent(account.username)}`);
		} catch (failure) {
			setError(failure.message);
			setBusy(false);
		}
	}
	return <section className="lp-cta" id="join" aria-labelledby="cta-title">
		<h2 id="cta-title" className="sr-only">Create an account</h2>
		<form onSubmit={submit} className="lp-cta-form" data-reveal>
			<p className="lp-cta-line">Create an account as <label className="sr-only" htmlFor="cta-name">Username</label><input id="cta-name" value={name} onChange={event => setName(event.target.value)} placeholder="username" autoComplete="username" autoCapitalize="none" spellCheck="false" aria-describedby={hintId} /> and <button disabled={busy} aria-label="Create account and continue">{busy ? "…" : "continue."}</button></p>
			<p className="lp-cta-note" id={hintId} role="status">{error || `Your account is stored as a replicated key, then you sign in. ${USERNAME_HINT}`}</p>
		</form>
	</section>;
}

export default function Landing({ account, theme, setTheme }) {
	const live = useLiveCluster();
	useReveal();
	useEffect(() => { document.title = "RaftKV · Distributed key-value store in Rust"; }, []);
	const consoleTo = account ? "/console" : "/signin";

	return <div className="lp">
		<header className="lp-nav">
			<Link to="/" className="lp-brand" aria-label="RaftKV home"><Brand /></Link>
			<nav aria-label="Homepage">
				<a href="#features">Features</a>
				<a href="#console">Console</a>
				<a href="#start">Get started</a>
				<a href={REPOSITORY_URL}>GitHub</a>
			</nav>
			<ThemeToggle theme={theme} setTheme={setTheme} variant="icon" />
			{account ? <Link to="/console" className="lp-button">Open console</Link> : <span className="lp-nav-auth"><Link to="/signin" className="lp-nav-signin">Sign in</Link><Link to="/signup" className="lp-button"><span className="lp-long">Create account</span><span className="lp-short">Sign up</span></Link></span>}
		</header>

		<main>
			<section className="lp-hero" aria-labelledby="hero-title">
				<h1 id="hero-title" className="lp-hero-title"><span className="lp-half lp-half-a">Three nodes.</span> <span className="lp-half lp-half-b">One log.</span></h1>
				<div className="lp-hero-frame"><ClusterFragment live={live} /></div>
				<div className="lp-hero-foot">
					<p>RaftKV is a distributed key-value store written in Rust, replicating every write across nodes with Raft consensus. The panel shows the live cluster behind this site.</p>
					<div className="lp-hero-actions">
						<a className="lp-button lp-button-lg" href="#try">Try a write<ArrowRight size={17} aria-hidden="true" /></a>
						<Link to={consoleTo} className="lp-link">Open the console</Link>
					</div>
				</div>
			</section>

			<WriteDemo live={live} />

			<section className="lp-specs" aria-labelledby="specs-title">
				<h2 id="specs-title" data-reveal>At a glance</h2>
				<dl>{SPECS.map(([figure, label]) => <div key={label} data-reveal><dt>{label}</dt><dd>{figure}</dd></div>)}</dl>
			</section>

			<section className="lp-features" id="features" aria-labelledby="features-title">
				<h2 id="features-title" data-reveal>Features</h2>
				<div className="lp-cells">
					{FEATURES.map((feature, index) => <article className={`lp-cell ${(index % 3 === 1) !== (index >= 3) ? "frag-first" : ""}`} key={feature.title} data-reveal>
						<div className="lp-cell-text"><h3>{feature.title}</h3><p>{feature.text}</p></div>
						<div className="frag cell-frag" data-ui>{feature.frag}</div>
					</article>)}
				</div>
			</section>

			<section className="lp-show" id="console" aria-labelledby="show-title">
				<div className="lp-show-head" data-reveal>
					<h2 id="show-title">Operator console</h2>
					<p>A web console for the running cluster: topology, replication, the keyspace and live telemetry. Available after you create an account.</p>
				</div>
				<div className="lp-shots">
					{SHOTS.map((shot, index) => <figure key={shot.src} className={index === 0 ? "is-main" : ""} data-reveal>
						<div className="shot-crop"><img src={theme === "light" ? shot.src.replace(".webp", "-light.webp") : shot.src} width="1600" height="1000" alt={shot.alt} loading="lazy" decoding="async" /></div>
						<figcaption>{shot.caption}</figcaption>
					</figure>)}
				</div>
			</section>

			<section className="lp-proof" aria-label="Checks run on every commit">
				<p>Verified on every commit</p>
				<ul>{CHECKS.map(check => <li key={check}>{check}</li>)}</ul>
			</section>

			<section className="lp-start" id="start" aria-labelledby="start-title">
				<div data-reveal>
					<h2 id="start-title">Get started</h2>
					<p>Requires Rust stable, Python 3 and Node.js 22.12 or newer. The launcher starts three nodes on local ports and waits for a leader; the console then runs at 127.0.0.1:5173.</p>
					<p className="lp-start-links"><a className="lp-link" href={`${REPOSITORY_URL}#readme`}>Documentation</a><a className="lp-link" href={`${REPOSITORY_URL}/tree/main/deploy/prod`}>Deployment guide</a></p>
				</div>
				<pre className="lp-code" data-reveal><code>{START}</code></pre>
			</section>

			<section className="lp-limits" id="roadmap" aria-labelledby="limits-title">
				<h2 id="limits-title" data-reveal>Roadmap</h2>
				{ROADMAP.map(([group, rows]) => <div className="lp-limit-group" key={group} data-reveal>
					<p className="lp-limit-label">{group}</p>
					<ul>{rows.map(([name, value]) => <li key={name}><span><i aria-hidden="true" />{name}</span><span>{value}</span></li>)}</ul>
				</div>)}
			</section>

			<section className="lp-faq" aria-labelledby="faq-title">
				<h2 id="faq-title">FAQ</h2>
				<div className="lp-faq-list">
					{FAQ.map(([question, answer], index) => <details name="faq" key={question} open={index === 0}>
						<summary>{question}<span className="lp-plus" aria-hidden="true" /></summary>
						<p>{answer}</p>
					</details>)}
				</div>
			</section>

			<CtaForm />
		</main>

		<footer className="lp-foot">
			<div className="tile t-statement"><p>A distributed key-value store with Raft replication, written in Rust.</p><small>Apache-2.0 · RaftKV 0.1.0</small></div>
			<nav className="tile t-nav" aria-label="Site">
				<Link to={consoleTo}>Console</Link>
				<Link to="/signup">Create account</Link>
				<Link to="/signin">Sign in</Link>
				<a href={REPOSITORY_URL}>Source on GitHub</a>
			</nav>
			<nav className="tile t-read" aria-label="Documentation">
				<p>Documentation</p>
				<a href={`${REPOSITORY_URL}#readme`}>README</a>
				<a href={repo("RAFT_NOTES.md")}>Implementation notes</a>
				<a href={repo("PROJECT_REPORT.md")}>Project report</a>
				<a href={`${REPOSITORY_URL}/tree/main/deploy/prod`}>Deployment guide</a>
			</nav>
			<div className="tile t-host"><p>Status</p><span>{live.online.length} of 3 nodes online</span><span>{live.leader ? `Leader: node ${live.leader.id}` : "Leader: electing"}</span></div>
			<div className="tile t-word" aria-hidden="true">RaftKV</div>
			<Link to={consoleTo} className="tile t-go"><span>Open the console</span><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><path d="M8 24h30M26 12l12 12-12 12" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="square" /></svg></Link>
		</footer>
	</div>;
}
