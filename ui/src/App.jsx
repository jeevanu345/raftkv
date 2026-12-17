import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowDownToLine, ArrowRight, BookOpen, Check, ChevronRight, CircleHelp, Database, FileJson, Cable, Gauge, GitBranch, House, KeyRound, LogOut, Menu, Network, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, RefreshCw, Search, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { clusterSummary, counterRate, diagnosticReport, duration, loadMonitors, number, validateMonitor } from "./model.js";
import { useCluster } from "./useCluster.js";
import { time, relative, text, safeStore, download, Pill, Panel, Metric, Detail, Empty, CopyButton, Sparkline, Topology, NodeTable, EventList, CodeBlock } from "./components.jsx";
import Keyspace from "./Keyspace.jsx";
import Architecture from "./Architecture.jsx";
import Connections from "./Connections.jsx";
import LogInspector from "./LogInspector.jsx";
import Home from "./Home.jsx";
import CommandMenu from "./CommandMenu.jsx";
import { endpointLabel, isLocalDeployment } from "./env.js";
import { Link } from "./router.jsx";
import { Brand } from "./brand.jsx";
import { ThemeToggle } from "./theme.jsx";

// Sidebar width: drag the edge to resize, collapse to an icon rail.
const RAIL = { key: "raftkv-sidebar-v1", min: 200, max: 360, collapsed: 68, snap: 150, step: 16 };
function loadRail() {
	try {
		const saved = JSON.parse(localStorage.getItem(RAIL.key));
		return { width: Number.isFinite(saved?.width) ? saved.width : null, collapsed: saved?.collapsed === true };
	} catch { return { width: null, collapsed: false }; }
}
const railMax = () => Math.max(RAIL.min, Math.min(RAIL.max, Math.round(innerWidth * 0.4)));
const clampRail = width => Math.round(Math.min(railMax(), Math.max(RAIL.min, width)));
const PANES = [
	{ id: "home", label: "Home", icon: House, description: "The cluster’s nodes, recent activity, and where to look next." },
	{
		id: "overview",
		label: "Cluster overview",
		icon: Gauge,
		description: "Consensus progress, topology, and operational signals across the cluster."
	},
	{
		id: "nodes",
		label: "Nodes & replication",
		icon: Network,
		description: "Inspect every observed runtime and the leader’s per-peer replication progress."
	},
	{
		id: "keys",
		label: "Keyspace explorer",
		icon: KeyRound,
		description: "Inspect each node’s applied state and propose durable writes through the observed leader."
	},
	{
		id: "telemetry",
		label: "Telemetry & events",
		icon: Activity,
		description: "Bounded browser histories, runtime counters, and observed consensus transitions."
	},
	{
		id: "report",
		label: "Architecture report",
		icon: BookOpen,
		description: "A source-grounded guide to the consensus engine, storage boundary, and current trade-offs."
	},
	{
		id: "settings",
		label: "Connections & runbook",
		icon: Cable,
		description: "Node API connections, observation settings, and how to run a cluster yourself."
	}
];
const COUNTERS = [
	["proposals_received", "Proposals received"],
	["proposals_committed", "Proposals committed"],
	["proposal_failures", "Proposal failures"],
	["reads_received", "Read-index requests"],
	["raft_messages_received", "Raft messages received"],
	["raft_messages_sent", "Raft messages sent"],
	["elections_started", "Elections started"],
	["elections_won", "Elections won"],
	["append_rejections", "Append rejections"],
	["storage_errors", "Storage errors"]
];
const readPane = () => PANES.some(pane => pane.id === location.hash.slice(1)) ? location.hash.slice(1) : "home";
function App({ user, onSignOut, theme, setTheme }) {
	const [pane, setActivePane] = useState(readPane);
	const [commandOpen, setCommandOpen] = useState(false);
	const [mobileNav, setMobileNav] = useState(false);
	const [rail, setRail] = useState(loadRail);
	const [dragging, setDragging] = useState(false);
	const railRef = useRef(null);
	useEffect(() => { safeStore(RAIL.key, JSON.stringify(rail)); }, [rail]);
	const toggleRail = useCallback(() => setRail(value => ({ ...value, collapsed: !value.collapsed })), []);
	const railWidth = () => railRef.current?.getBoundingClientRect().width ?? RAIL.min;
	const onResizeStart = event => {
		if (event.button !== 0) return;
		event.preventDefault();
		const handle = event.currentTarget;
		handle.setPointerCapture(event.pointerId);
		const startX = event.clientX, startWidth = railWidth();
		setDragging(true);
		const move = e => {
			const width = startWidth + e.clientX - startX;
			setRail(width < RAIL.snap ? value => ({ ...value, collapsed: true }) : { width: clampRail(width), collapsed: false });
		};
		const end = () => { setDragging(false); handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); handle.removeEventListener("pointercancel", end); };
		handle.addEventListener("pointermove", move);
		handle.addEventListener("pointerup", end);
		handle.addEventListener("pointercancel", end);
	};
	const onResizeKey = event => {
		const step = event.shiftKey ? RAIL.step * 3 : RAIL.step;
		const current = rail.collapsed ? RAIL.collapsed : railWidth();
		let next;
		if (event.key === "ArrowLeft") next = rail.collapsed ? null : current - step < RAIL.min ? { ...rail, collapsed: true } : { width: clampRail(current - step), collapsed: false };
		else if (event.key === "ArrowRight") next = rail.collapsed ? { width: rail.width ?? RAIL.min, collapsed: false } : { width: clampRail(current + step), collapsed: false };
		else if (event.key === "Home") next = { ...rail, collapsed: true };
		else if (event.key === "End") next = { width: railMax(), collapsed: false };
		else if (event.key === "Enter" || event.key === " ") next = { ...rail, collapsed: !rail.collapsed };
		else return;
		event.preventDefault();
		if (next) setRail(next);
	};
	const heading = useRef(null);
	const previousPane = useRef(pane);
	const setPane = (id) => {
		if (!PANES.some(p => p.id === id)) return;
		location.hash = id;
		setActivePane(id);
		setMobileNav(false);
	};
	useEffect(() => {
		const onHashChange = () => { setActivePane(readPane()); setMobileNav(false); };
		const onKeyDown = event => {
			if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "b" && !event.target.closest?.("input, textarea, select, [contenteditable]")) {
				event.preventDefault();
				toggleRail();
			}
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				setCommandOpen(value => !value);
			}
		};
		window.addEventListener("hashchange", onHashChange);
		window.addEventListener("keydown", onKeyDown);
		return () => { window.removeEventListener("hashchange", onHashChange); window.removeEventListener("keydown", onKeyDown); };
	}, []);
	useEffect(() => {
		document.title = `${PANES.find(p => p.id === pane).label} · RaftKV`;
		if (previousPane.current !== pane) { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }
		previousPane.current = pane;
	}, [pane]);
	const [monitors, setMonitors] = useState(loadMonitors);
	const [paused, setPaused] = useState(false);
	const [interval, setIntervalMs] = useState(2500);
	const [nonce, setNonce] = useState(0);
	const [selectedId, setSelectedId] = useState(1);
	const [notice, setNotice] = useState(null);
	const discover = (nodes) => {
		const ids = new Set(nodes.flatMap((n) => n.online ? n.status.nodes?.map((peer) => peer.id) || [] : []));
		setMonitors((old) => {
			const next = [...old];
			for (const id of ids) if (next.length < 64 && !next.some((n) => n.id === id) && !validateMonitor(id, 8079 + id)) next.push({
				id,
				port: 8079 + id
			});
			return next.length === old.length ? old : next.sort((a, b) => a.id - b.id);
		});
	};
	const cluster = useCluster(monitors, discover, paused, interval, nonce);
	const summary = useMemo(() => clusterSummary(cluster.observations), [cluster.observations]);
	const selected = cluster.observations.find((n) => n.id === selectedId) || cluster.observations[0];
	const status = selected?.status;
	const reference = summary.reference;
	const selectedHistory = cluster.history[selected?.id] || [];
	const activePane = PANES.find((p) => p.id === pane);
	const refresh = () => {
		setPaused(false);
		setNonce((n) => n + 1);
	};
	useEffect(() => {
		safeStore("raftkv-monitors-v1", JSON.stringify(monitors));
	}, [monitors]);
	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(null), 6e3);
		return () => clearTimeout(timer);
	}, [notice]);
	const exportData = () => {
		download(`raftkv-diagnostics-${Date.now()}.json`, JSON.stringify(diagnosticReport(cluster.observations, cluster.history, cluster.events), null, 2));
		setNotice("Diagnostic snapshot exported. It contains topology and telemetry, without key values.");
	};
	const alerts = [];
	if (cluster.observations.length && summary.online.length === 0) alerts.push(isLocalDeployment() ? "No node API is reachable. Start the cluster or check the local API ports in Connections & runbook." : "The cluster is not answering. Its containers restart automatically; try again in a minute.");
	for (const node of summary.online) if (node.status.health?.state === "failed") alerts.push(`Node ${node.id} runtime stopped after a storage failure: ${node.status.health.error || "inspect node logs"}. Writes to this node are disabled.`);
	if (summary.online.length && !summary.leaders.length) alerts.push("No leader was observed. Writes are disabled until a reachable node reports leadership.");
	if (summary.conflictingLeaders) alerts.push("Multiple nodes reported leadership in the same term. Samples are asynchronous; inspect node logs before drawing a safety conclusion.");
	if (summary.hashMismatch) alerts.push("State hashes differ at the same sampled applied index. Recheck and inspect logs; these are independent observations, not an atomic snapshot.");
	if (summary.quorum && summary.reachableVoters < summary.quorum) alerts.push(`Only ${summary.reachableVoters} of ${summary.voters.length} voter APIs are reachable. API reachability does not establish Raft quorum availability.`);
	return <div className="app-shell">
    <a href="#content" className="skip-link" onClick={event => {
      event.preventDefault();
      const content = document.getElementById("content");
      content?.focus();
      content?.scrollIntoView({ block: "start" });
    }}>Skip to dashboard</a>
    <div ref={railRef} className={`sidebar-rail ${mobileNav ? "nav-open" : ""} ${rail.collapsed ? "collapsed" : ""} ${dragging ? "dragging" : ""}`} style={rail.width && !rail.collapsed ? { "--rail": `${rail.width}px` } : undefined}>
    <aside className={`sidebar ${mobileNav ? "nav-open" : ""}`}>
      <div className="sidebar-head">
        <Link className="brand" to="/" aria-label="RaftKV homepage"><Brand size="sidebar" /></Link>
        <button className="icon-button rail-toggle" onClick={toggleRail} aria-label={rail.collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!rail.collapsed} aria-controls="workspace-navigation" data-label={`${rail.collapsed ? "Expand" : "Collapse"} sidebar · ⌘B`}>{rail.collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
      </div>
      <button className="mobile-nav-toggle icon-button" aria-label={mobileNav ? "Close navigation" : "Open navigation"} aria-expanded={mobileNav} aria-controls="workspace-navigation" onClick={() => setMobileNav(value => !value)}>{mobileNav ? <X size={21} /> : <Menu size={21} />}</button>
      <button className="workspace-search" aria-label="Find a tool" data-label="Find a tool · ⌘K" onClick={() => setCommandOpen(true)}><Search size={16} aria-hidden="true" /><span>Find a tool</span><kbd>⌘K</kbd></button>
      <nav id="workspace-navigation" aria-label="Dashboard panes">
        {PANES.map(({ id, label, icon: Icon }) => <a href={`#${id}`} className={pane === id ? "active" : ""} key={id} onClick={() => setMobileNav(false)} aria-current={pane === id ? "page" : undefined} aria-label={label} data-label={label}>
          <Icon size={17} aria-hidden="true" />
          <span className="nav-label">{label}</span>
        </a>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-cluster">
          <div className="sidebar-cluster-head"><span className={`status-dot ${summary.online.length ? "good" : "warn"}`} /><span className="nav-label">{summary.online.length ? `${summary.online.length} of ${monitors.length} nodes reachable` : "No nodes reachable"}</span></div>
          {cluster.observations.length > 0 && <div className="sidebar-cluster-nodes" aria-hidden="true">
            {cluster.observations.map(node => <span key={node.id} className={`node-pip ${node.online ? node.status.role : "unavailable"}`} title={`Node ${node.id}: ${node.online ? node.status.role : "unreachable"}`}>{node.id}</span>)}
          </div>}
          {summary.leaders.length === 1 && <div className="sidebar-cluster-meta">Leader node {summary.leaders[0].id} · term {summary.leaders[0].status.term}</div>}
        </div>
        <ThemeToggle theme={theme} setTheme={setTheme} />
        <div className="operator-profile"><span className="operator-avatar" aria-hidden="true">{user.username.charAt(0).toUpperCase()}</span><div><strong>{user.username}</strong><span>Stored as account:{user.username}</span></div><button className="icon-button" onClick={onSignOut} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button></div>
      </div>
    </aside>
    <div className="rail-resizer" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" aria-controls="workspace-navigation" aria-valuemin={RAIL.collapsed} aria-valuemax={RAIL.max} aria-valuenow={rail.collapsed ? RAIL.collapsed : rail.width ?? 248} tabIndex={0} title="Drag to resize · double-click to reset" onPointerDown={onResizeStart} onKeyDown={onResizeKey} onDoubleClick={() => setRail({ width: null, collapsed: false })} />
    </div>
    <div className="main-column">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={13} aria-hidden="true" /><activePane.icon size={15} aria-hidden="true" /><strong>
            {activePane.label}
          </strong></div>
        <div className="topbar-actions">
          <span className={`live-state ${paused ? "paused" : ""}`}>
            <span className={`status-dot ${paused ? "warn" : summary.online.length ? "good" : "bad"}`} />
            {paused ? "Polling paused" : cluster.refreshing ? "Refreshing…" : summary.online.length ? "Live observations" : "Nodes unavailable"}
          </span>
          <button
            className="icon-button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Resume polling" : "Pause polling"}
            title={paused ? "Resume polling" : "Pause polling"}>
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <button className="icon-button mobile-search" onClick={() => setCommandOpen(true)} aria-label="Find a tool"><Search size={17} /></button>
          <button className="icon-button" onClick={refresh} aria-label="Refresh all nodes" title="Refresh all nodes">
            <RefreshCw size={16} className={cluster.refreshing ? "refreshing" : ""} />
          </button>
          <button className="button export-button" onClick={exportData} aria-label="Export diagnostics"><ArrowDownToLine size={15} /><span>Export diagnostics</span></button>
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <div className="page-heading">
          <div>
            <h1 ref={heading} tabIndex={-1}>
              {activePane.label}
            </h1>
            {pane !== "home" && <p>
              {activePane.description}
            </p>}
          </div>
          <span className="sample-label">Last cycle <strong>
              {time(cluster.lastRefresh)}
            </strong><small>{monitors.length} endpoints · {interval / 1e3}s interval</small></span>
        </div>
        {alerts.length > 0 && <div className="alerts" role="status">
          {alerts.map((alert) => <p key={alert}>
            <TriangleAlert size={16} />
            <span>
              {alert}
            </span>
          </p>)}
          {!summary.online.length && pane !== "settings" && <button className="text-button" onClick={() => setPane("settings")}>Check connections<ArrowRight size={14} /></button>}
        </div>}
        {notice && <div className="notice" role="status">
          <Check size={16} />
          <span>
            {notice}
          </span>
          <button aria-label="Dismiss notification" className="icon-button" onClick={() => setNotice(null)}>
            <X size={15} />
          </button>
        </div>}

        <div className="pane-content" key={pane}>
        {pane === "home" && <Home user={user} summary={summary} observations={cluster.observations} monitors={monitors} events={cluster.events} lastRefresh={cluster.lastRefresh} refreshing={cluster.refreshing} onNavigate={setPane} onSelectNode={setSelectedId} />}
        {pane === "overview" && <>
          <div className="overview-strip">
            <div className="cluster-title">
              <div>
                <h2>
                  {summary.leaders.length === 1 ? `Node ${summary.leaders[0].id} leads the cluster` : summary.leaders.length > 1 ? "Leadership needs inspection" : "Waiting for an observed leader"}
                </h2>
                <p>
                  {reference ? `Term ${reference.term} · ${summary.voters.length} configured voters · ${reference.membership?.joint ? "joint membership" : "stable membership"}` : "Node APIs provide independently sampled runtime state."}
                </p>
              </div>
            </div>
            <Pill tone={summary.leaders.length === 1 ? "good" : "warn"}>
              {summary.leaders.length === 1 ? "Leader observed" : "Election / connection unknown"}
            </Pill>
          </div>
          <div className="metrics-row">
            <Metric label="Reachable node APIs" value={`${summary.online.length} / ${monitors.length}`} detail="HTTP observation, not Raft liveness" />
            <Metric
              label="Voting majority"
              value={reference?.membership?.joint ? "Both sets" : summary.quorum ?? "—"}
              detail={reference?.membership?.joint ? "Joint state: inspect both voter sets" : `⌊${summary.voters.length} / 2⌋ + 1 required`} />
            <Metric label="Commit index" value={number(reference?.commit_index)} detail={`${number(reference?.log?.uncommitted_entries)} uncommitted entries`} />
            <Metric label="Applied index" value={number(reference?.applied_index)} detail={`${number(reference?.log?.unapplied_entries)} awaiting application`} />
            <Metric label="Stored keys" value={number(reference?.keys)} detail={`Applied state on node ${reference?.node_id ?? "—"}`} />
          </div>
          <Panel
            title="Cluster topology"
            subtitle="Select a node to inspect its runtime. Peer API ports default to 8080 + node ID − 1."
            action={<button className="text-button" onClick={() => setPane("settings")}><Plus size={14} />Connect node</button>}>
            <Topology observations={cluster.observations} selectedId={selected?.id} onSelect={setSelectedId} />
          </Panel>
          <div className="two-columns">
            <Panel
              title={`Consensus progress · node ${selected?.id ?? "—"}`}
              subtitle={selected?.online ? "Runtime values sampled directly from this node." : "Waiting for a fresh node sample."}
              action={<Pill tone={selected?.online ? "good" : "bad"}>
                {selected?.online ? "Reachable" : "Unavailable"}
              </Pill>}>
              <Detail
                rows={[
		["Current term", selected?.online ? number(status?.term) : "—"],
		["Leader reported", selected?.online ? status?.leader_id == null ? "None" : `Node ${status.leader_id}` : "—"],
		["Last log index / term", selected?.online ? `${number(status?.last_log_index)} / ${number(status?.log?.last_term)}` : "—"],
		["Storage health", selected?.online ? status?.health?.state || "Unknown" : "—"],
		["Pending proposals / reads", selected?.online ? `${number(status?.queues?.pending_proposals)} / ${number(status?.queues?.pending_reads)}` : "—"],
		["Runtime uptime", selected?.online ? duration(status?.uptime_ms) : "—"]
	]} />
              <div className="chart-heading">
                <span>Commit progression</span>
                <Pill>{selectedHistory.length} samples</Pill>
              </div>
              <Sparkline history={selectedHistory} field="commit" label="Commit index" />
            </Panel>
            <Panel
              title="Observed activity"
              subtitle="Role changes, term changes, and operator requests in this browser session."
              action={<button className="text-button" onClick={() => setPane("telemetry")}>All events<ArrowRight size={14} /></button>}>
              <EventList events={cluster.events} compact />
            </Panel>
          </div>
          <div className="two-columns">
            <Panel title="State integrity" subtitle="Compare hashes only when applied indices match; nodes are sampled independently.">
              <Detail
                rows={[
		["Reference node", reference ? `Node ${reference.node_id}` : "—"],
		["Applied index", number(reference?.applied_index)],
		["Comparable node samples", number(summary.comparable)],
		["Hash comparison", summary.comparable < 2 ? "Waiting for comparable samples" : summary.hashMismatch ? "Mismatch observed; recheck" : "Sampled hashes agree"]
	]} />
              <div className="hash-display">
                <ShieldCheck size={17} />
                <code>
                  {reference?.state_hash || "No state hash observed"}
                </code>
              </div>
            </Panel>
            <Panel title="Runtime boundaries" subtitle="What this console can establish from the available HTTP surface.">
              <div className="facts">
                <div>
                  <Database size={17} />
                  <p>
                    <strong>Local diagnostic reads</strong>
                    <span>Key listing and inspection may lag the leader. Use RESP read-index for linearizable reads.</span>
                  </p>
                </div>
                <div>
                  <GitBranch size={17} />
                  <p>
                    <strong>Committed mutations</strong>
                    <span>SET and DELETE target the currently observed leader and wait for the runtime response.</span>
                  </p>
                </div>
                <div>
                  <CircleHelp size={17} />
                  <p>
                    <strong>Static initial membership</strong>
                    <span>Connect node APIs here. Bootstrap additional voters with the cluster launcher.</span>
                  </p>
                </div>
              </div>
            </Panel>
          </div>
        </>}

        {pane === "nodes" && <>
          <Panel
            title="Node observation matrix"
            subtitle="The reported role comes from each node’s own API; leader match is the reference leader’s view."
            action={<button className="text-button" onClick={() => setPane("settings")}><Plus size={14} />Manage connections</button>}>
            <NodeTable observations={cluster.observations} reference={reference} selectedId={selected?.id} onSelect={setSelectedId} />
          </Panel>
          <div className="node-selector">
            <label htmlFor="inspect-node">Inspect runtime</label>
            <select id="inspect-node" value={selected?.id || ""} onChange={(e) => setSelectedId(Number(e.target.value))}>
              {monitors.map((node) => <option key={node.id} value={node.id}>Node {node.id} · {endpointLabel(node.port)}</option>)}
            </select>
            {selected && <span className="muted">
              {selected.online ? `Observed ${relative(selected.time)}` : `Last successful observation: ${relative(selected.time)}`}
            </span>}
          </div>
          {status ? <>
            <div className="three-columns">
              <Panel title="Consensus state" subtitle={`Node ${selected.id}${selected.online ? "" : " · last known sample"}`}>
                <Detail
                  rows={[
		["Role", status.role],
		["Term", number(status.term)],
		["Leader ID", text(status.leader_id)],
		["Commit index", number(status.commit_index)],
		["Applied index", number(status.applied_index)],
		["Last log index", number(status.last_log_index)],
		["Pending proposals", number(status.queues?.pending_proposals)],
		["Pending reads", number(status.queues?.pending_reads)]
	]} />
              </Panel>
              <Panel title="Log & snapshots" subtitle="Persistent log boundaries and application backlog.">
                <Detail
                  rows={[
		["First retained index", number(status.log?.first_index)],
		["Last log term", number(status.log?.last_term)],
		["Snapshot index", number(status.log?.snapshot_index)],
		["Snapshot term", number(status.log?.snapshot_term)],
		["Uncommitted entries", number(status.log?.uncommitted_entries)],
		["Unapplied entries", number(status.log?.unapplied_entries)],
		["Snapshot threshold", `${number(status.config?.snapshot_entries_threshold)} entries`],
		["Stored keys", number(status.keys)]
	]} />
              </Panel>
              <Panel title="Runtime configuration" subtitle="Read-only configuration; changes require a node restart.">
                <Detail
                  rows={[
		["Election timeout", `${number(status.config?.election_timeout_ms)} ms`],
		["Heartbeat interval", `${number(status.config?.heartbeat_ms)} ms`],
		["Tick interval", `${number(status.config?.tick_ms)} ms`],
		["Pre-vote", status.config ? status.config.pre_vote ? "Enabled" : "Disabled" : "—"],
		["Append batch limit", number(status.config?.max_append_entries)],
		["Inflight limit", number(status.config?.max_inflight_msgs)],
		["Transport concurrency", number(status.config?.transport_concurrency_limit)],
		["Uptime", duration(status.uptime_ms)],
		["Membership", status.membership?.joint ? "Joint" : "Stable"]
	]} />
              </Panel>
            </div>
            <div className="two-columns">
              <Panel title="Peer replication progress" subtitle="Available from the selected leader. Recent activity is reported by the core, not an HTTP probe.">
                {status.nodes?.some((n) => n.replication) ? <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Peer</th>
                        <th>Match</th>
                        <th>Next</th>
                        <th>Lag</th>
                        <th>Inflight</th>
                        <th>State</th>
                        <th>Recent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {status.nodes?.filter((n) => n.replication).map((node) => <tr key={node.id}>
                        <td>Node {node.id}</td>
                        <td>
                          {number(node.replication.match_index)}
                        </td>
                        <td>
                          {number(node.replication.next_index)}
                        </td>
                        <td>
                          {number(node.replication.lag)}
                        </td>
                        <td>
                          {number(node.replication.inflight)}
                        </td>
                        <td>
                          {node.replication.state}
                        </td>
                        <td>
                          {node.replication.recent_active ? "Yes" : "No"}
                        </td>
                      </tr>)}
                    </tbody>
                  </table>
                </div> : <div className="panel-empty">
                  <p>Node {selected.id} is a {status.role}. Per-peer match and next indices are tracked only by the leader.</p>
                  {summary.leaders.length === 1 && <button className="button" onClick={() => setSelectedId(summary.leaders[0].id)}><Network size={15} />Inspect node {summary.leaders[0].id}</button>}
                </div>}
              </Panel>
              <Panel title="Membership & endpoints" subtitle="Configured addresses describe intent; they do not prove connectivity.">
                <Detail
                  rows={[
		["Voters", status.membership?.voters?.join(", ") || "—"],
		["Old voters (joint)", status.membership?.old_voters?.join(", ") || "—"],
		["New voters (joint)", status.membership?.new_voters?.join(", ") || "—"],
		["Raft gRPC", status.endpoints?.raft || "—"],
		["Client RESP", status.endpoints?.client || "—"],
		["Prometheus", status.endpoints?.metrics || "—"],
		["Node API", status.endpoints?.api || "—"]
	]} />
              </Panel>
            </div>
            <LogInspector monitor={selected} />
            <Panel
              title="Deterministic state fingerprint"
              subtitle="The rolling command-history hash is a diagnostic aid, not a checksum of the current keyspace.">
              <div className="hash-display">
                <ShieldCheck size={18} />
                <code>
                  {status.state_hash}
                </code>
                <CopyButton value={status.state_hash} label="Copy hash" />
              </div>
            </Panel>
          </> : <Empty title="No runtime sample yet">Connect the node API and refresh to inspect consensus, storage, and replication details.</Empty>}
        </>}

        {pane === "keys" && <Keyspace
          observations={cluster.observations}
          leaders={summary.leaders}
          selectedId={selected?.id}
          onSelect={setSelectedId}
          refresh={refresh}
          appendEvent={cluster.appendEvent} />}

        {pane === "telemetry" && <>
          <div className="node-selector">
            <label htmlFor="telemetry-node">Telemetry source</label>
            <select id="telemetry-node" value={selected?.id || ""} onChange={(e) => setSelectedId(Number(e.target.value))}>
              {monitors.map((n) => <option key={n.id} value={n.id}>Node {n.id}</option>)}
            </select>
            <span className="muted">Up to 120 samples per node. History resets when this page reloads.</span>
          </div>
          <div className="metrics-row four">
            <Metric
              label="Proposal commit rate"
              value={counterRate(selectedHistory, "proposals_committed") == null ? "—" : `${counterRate(selectedHistory, "proposals_committed").toFixed(1)}/s`}
              detail="Delta between latest runtime counters" />
            <Metric
              label="Raft send rate"
              value={counterRate(selectedHistory, "raft_messages_sent") == null ? "—" : `${counterRate(selectedHistory, "raft_messages_sent").toFixed(1)}/s`}
              detail="Outbound Raft messages per second from this node" />
            <Metric label="Status API round trip" value={selected?.online ? `${selected.latency} ms` : "—"} detail={isLocalDeployment() ? "Browser → Vite → node; not Raft RTT" : "Browser → Cloudflare → node; not Raft RTT"} />
            <Metric
              label="Session samples"
              value={selectedHistory.length}
              detail={`Window ${duration(selectedHistory.length ? selectedHistory.at(-1).time - selectedHistory[0].time : 0)}`} />
          </div>
          <div className="two-columns">
            <Panel title="Commit / applied progression" subtitle="Each line shows the selected node’s independently sampled indices.">
              <div className="legend">
                <span><i />Commit</span>
                <span className="secondary"><i />Applied</span>
              </div>
              <Sparkline history={selectedHistory} field="commit" label="Commit index" />
              <Sparkline history={selectedHistory} field="applied" label="Applied index" color="var(--violet)" />
            </Panel>
            <Panel title="Status API latency" subtitle="Observed request round trip in milliseconds; no synthetic points.">
              <Sparkline history={selectedHistory} field="latency" label="Status API round trip" />
              <div className="chart-heading">
                <span>Pending proposals</span>
              </div>
              <Sparkline history={selectedHistory} field="pending" label="Pending proposals" color="var(--amber)" />
            </Panel>
          </div>
          <div className="two-columns">
            <Panel
              title="Runtime counters"
              subtitle={`Node ${selected?.id ?? "—"} · cumulative since process start${selected?.online ? "" : " · last known sample"}`}>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Counter</th>
                      <th>Total</th>
                      <th>Latest rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COUNTERS.map(([field, label]) => <tr key={field}>
                      <td>
                        {label}
                        <small className="mono">
                          {field}
                        </small>
                      </td>
                      <td className="mono">
                        {number(status?.counters?.[field])}
                      </td>
                      <td className="mono">
                        {counterRate(selectedHistory, field) == null ? "—" : `${counterRate(selectedHistory, field).toFixed(2)}/s`}
                      </td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel
              title="Event history"
              subtitle="Last 100 browser-observed transitions and console operations. This is not a server audit log."
              action={<button className="small" onClick={cluster.clearEvents}>Clear events</button>}>
              <EventList events={cluster.events} />
            </Panel>
          </div>
          <Panel title="Prometheus integration" subtitle={isLocalDeployment() ? "Use the metrics endpoint and bundled Grafana configuration for persistent monitoring." : "On this deployment the metrics port stays on the private network. Run RaftKV yourself to scrape it."}>
            <CodeBlock value={isLocalDeployment() ? `curl http://${status?.endpoints?.metrics || "127.0.0.1:9101"}/metrics` : "curl http://127.0.0.1:9101/metrics   # on your own cluster"} />
            <div className="inline-notes">
              <span><FileJson size={16} />grafana/dashboards/raftkv.json</span>
              <span><TriangleAlert size={16} />grafana/alerting/alerts.yml</span>
            </div>
            <p className="muted inset">Process counters reset on restart. Rates are omitted across detected resets. Metrics do not include end-to-end client latency percentiles.</p>
          </Panel>
        </>}

        {pane === "report" && <Architecture exportData={exportData} />}

        {pane === "settings" && <Connections
          monitors={monitors}
          setMonitors={setMonitors}
          observations={cluster.observations}
          interval={interval}
          setIntervalMs={setIntervalMs}
          refresh={refresh}
          setNotice={setNotice} />}
        </div>

        <footer>
          <span><GitBranch size={14} />RaftKV 0.1.0 · Rust workspace · RESP2 command subset</span>
          <span>{isLocalDeployment() ? "Local cluster" : "Live demo cluster"} · Independent node samples · Unauthenticated node APIs</span>
        </footer>
      </main>
    </div>
    <CommandMenu open={commandOpen} onClose={() => setCommandOpen(false)} panes={PANES} onNavigate={setPane} />
  </div>;
}
export default function Workspace({ account, theme, setTheme, onSignOut }) {
  return <App user={account} theme={theme} setTheme={setTheme} onSignOut={onSignOut} />;
}
