import { useId, useState } from "react";
import { Check, ChevronRight, Copy, Crown, Radio, Server } from "lucide-react";
import { number } from "./model.js";
import { endpointLabel, isLocalDeployment } from "./env.js";

const time = (value) => value ? new Date(value).toLocaleTimeString() : "—";
const relative = (value) => value ? `${Math.max(0, Math.floor((Date.now() - value) / 1e3))}s ago` : "Never";
const text = (value) => value == null ? "—" : String(value);
function safeStore(key, value) {
	try {
		localStorage.setItem(key, value);
	} catch {}
}
function download(filename, content, type = "application/json") {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
function Pill({ children, tone = "" }) {
	return <span className={`pill ${tone}`}>
    {children}
  </span>;
}
function Panel({ title, subtitle, action, children, className = "" }) {
	return <section className={`panel ${className}`}>
    <div className="panel-heading">
      <div>
        <h2>
          {title}
        </h2>
        {subtitle && <p>
          {subtitle}
        </p>}
      </div>
      {action}
    </div>
    {children}
  </section>;
}
function Metric({ label, value, detail, tone = "" }) {
	return <div className={`metric ${tone}`}>
    <span>
      {label}
    </span>
    <strong>
      {value}
    </strong>
    <small>
      {detail}
    </small>
  </div>;
}
function Detail({ rows }) {
	return <dl className="detail-list">
    {rows.map(([label, value]) => <div key={label}>
      <dt>
        {label}
      </dt>
      <dd>
        {typeof value === "string" && /^[a-z]/.test(value) ? value.charAt(0).toUpperCase() + value.slice(1) : value}
      </dd>
    </div>)}
  </dl>;
}
function Empty({ title, children }) {
	return <div className="empty">
    <Radio size={24} />
    <strong>
      {title}
    </strong>
    <p>
      {children}
    </p>
  </div>;
}
function CopyButton({ value, label = "Copy" }) {
	const [copied, setCopied] = useState(false);
	return <button
    className="small"
    onClick={async () => {
		try {
			await navigator.clipboard.writeText(value);
			setCopied(true);
			setTimeout(() => setCopied(false), 1800);
		} catch {
			setCopied(false);
		}
	}}
    aria-label={label}>
    {copied ? <Check size={14} /> : <Copy size={14} />}
    {copied ? "Copied" : label}
  </button>;
}
function Sparkline({ history, field, label, color = "var(--accent)" }) {
	const gradient = `spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
	const samples = history.filter((n) => Number.isFinite(n[field]));
	if (samples.length < 2) return <div className="chart-empty"><span className="chart-empty-pulse" aria-hidden="true" />Collecting {label.toLowerCase()} samples…</div>;
	const values = samples.map((n) => n[field]);
	const min = Math.min(...values);
	const max = Math.max(...values);
	const start = samples[0].time;
	const elapsed = samples.at(-1).time - start || 1;
	const flat = max === min;
	const coords = samples.map((n) => [(n.time - start) / elapsed * 600, flat ? 42 : 72 - (n[field] - min) / (max - min) * 60]);
	const points = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
	const area = `M${coords[0][0].toFixed(1)},84 L${points.replaceAll(" ", " L")} L${coords.at(-1)[0].toFixed(1)},84 Z`;
	const last = coords.at(-1);
	return <div className="sparkline">
    <div className={`chart-scale ${flat ? "flat" : ""}`}>
      {!flat && <span>
        {number(max)}
      </span>}
      <span>
        {number(min)}
      </span>
    </div>
    <div className="sparkline-plot">
      <svg
        viewBox="0 0 600 84"
        role="img"
        aria-label={`${label}, ${values.length} observed samples, minimum ${min}, maximum ${max}`}
        preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".24" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 12H600 M0 42H600 M0 72H600" className="chart-grid" />
        <path d={area} fill={`url(#${gradient})`} />
        <polyline points={points} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="sparkline-head" style={{ left: `${last[0] / 6}%`, top: `${last[1] / 84 * 100}%`, background: color }} aria-hidden="true" />
    </div>
    <div className="chart-times">
      <span>
        {time(start)}
      </span>
      <span>
        {number(values.at(-1))} latest · {time(samples.at(-1).time)}
      </span>
    </div>
  </div>;
}
const LOG_WINDOW = 16;
function slotState(status, index) {
	if (index < 1) return "void";
	if (!status) return "unknown";
	if (status.log?.first_index != null && index < status.log.first_index) return "snap";
	if (index > (status.last_log_index ?? 0)) return "missing";
	if (index <= (status.applied_index ?? 0)) return "applied";
	if (index <= (status.commit_index ?? 0)) return "committed";
	return "pending";
}
function LogStrip({ node, end }) {
	const status = node.online ? node.status : null;
	const first = end - LOG_WINDOW + 1;
	const slots = Array.from({ length: LOG_WINDOW }, (_, offset) => slotState(status, first + offset));
	const summary = status ? `Node ${node.id} log sample: last index ${status.last_log_index}, committed ${status.commit_index}, applied ${status.applied_index}` : `Node ${node.id} log unavailable`;
	return <span className="log-window">
    <span className={`log-strip ${status ? "" : "unknown"}`} role="img" aria-label={summary}>
      {slots.map((state, offset) => <i key={offset} className={state} />)}
    </span>
    <span className="log-scale" aria-hidden="true"><span>#{number(Math.max(1, first))}</span><span>#{number(Math.max(1, end))}</span></span>
  </span>;
}
function Topology({ observations, onSelect, selectedId }) {
	if (!observations.length) return <Empty title="Waiting for node APIs">{isLocalDeployment() ? "Start a node, then connect its local API in Connections & runbook." : "The node APIs have not answered yet. They usually do within a few seconds."}</Empty>;
	const end = Math.max(LOG_WINDOW, ...observations.filter((n) => n.online).map((n) => n.status.last_log_index ?? 0));
	return <>
    <div className="topology">
      {observations.map((node) => <button
        key={node.id}
        className={`topology-node ${node.online ? node.status.role : "unavailable"} ${selectedId === node.id ? "selected" : ""}`}
        onClick={() => onSelect(node.id)}
        aria-pressed={selectedId === node.id}>
        <span className="topology-node-head"><span className={`status-dot ${node.online ? "good" : "bad"}`} />Node {node.id}{node.online && node.status.role === "leader" ? <Crown size={15} aria-hidden="true" /> : <Server size={15} aria-hidden="true" />}</span>
        <strong>
          {node.online ? node.status.role : "Unavailable"}
        </strong>
        <span className="mono">:{node.port} <span>HTTP</span></span>
        <LogStrip node={node} end={end} />
        <span className="topology-meta">Term {node.online ? node.status.term : "—"}<span>Commit {node.online ? number(node.status.commit_index) : "—"}</span></span>
      </button>)}
    </div>
    <div className="log-legend" aria-label="Log strip legend">
      <span><i className="applied" />Applied</span>
      <span><i className="committed" />Committed</span>
      <span><i className="pending" />Not yet committed</span>
      <span><i className="missing" />Not in this node’s log</span>
      <span className="log-legend-note">Each strip is that node’s own sample of the last {LOG_WINDOW} indices.</span>
    </div>
  </>;
}
function NodeTable({ observations, reference, onSelect, selectedId }) {
	return <div className="table-scroll">
    <table>
      <caption className="sr-only">Observed node status and leader-reported replication</caption>
      <thead>
        <tr>
          <th>Node / endpoint</th>
          <th>Role / term</th>
          <th>Log / commit</th>
          <th>Applied / lag</th>
          <th>Leader match</th>
          <th>API round trip</th>
          <th>Observation</th>
        </tr>
      </thead>
      <tbody>
        {observations.map((node) => {
		const status = node.status;
		const replication = reference?.nodes?.find((n) => n.id === node.id)?.replication;
		return <tr key={node.id} className={selectedId === node.id ? "selected-row" : ""}>
          <td>
            <button className="text-button" onClick={() => onSelect(node.id)}>Node {node.id} <ChevronRight size={13} /></button>
            <small>{endpointLabel(node.port)}</small>
          </td>
          <td>
            <Pill tone={node.online ? status.role === "leader" ? "accent role" : "role" : "bad role"}>
              {node.online ? status.role : "unavailable"}
            </Pill>
            <small>Term {node.online ? status.term : "—"}</small>
          </td>
          <td className="num">{node.online ? number(status.last_log_index) : "—"} / {node.online ? number(status.commit_index) : "—"}</td>
          <td className="num">
            {node.online ? number(status.applied_index) : "—"}
            <small>
              {node.online ? `${Math.max(0, status.commit_index - status.applied_index)} unapplied` : "No fresh sample"}
            </small>
          </td>
          <td className="num">
            {replication ? number(replication.match_index) : "—"}
            <small>
              {replication ? `${number(replication.lag)} entries behind` : node.id === reference?.node_id && reference?.role === "leader" ? "Leader local log" : "No leader progress"}
            </small>
          </td>
          <td className="num">
            {node.online ? `${node.latency} ms` : "—"}
          </td>
          <td>
            <span className={`status-dot ${node.online ? "good" : "bad"}`} />
            {node.online ? "Observed" : "Unreachable"}
            <small title={node.error || ""}>
              {node.online ? time(node.time) : node.error}
            </small>
          </td>
        </tr>;
	})}
      </tbody>
    </table>
  </div>;
}
function EventList({ events, compact = false }) {
	const [filter, setFilter] = useState("all");
	const visible = (filter === "all" ? events : events.filter((e) => e.kind === filter)).slice(0, compact ? 5 : 100);
	return <>
    {!compact && <div className="segmented" role="group" aria-label="Filter event history">
      {[
		"all",
		"consensus",
		"operation",
		"warning",
		"recovery"
	].map((kind) => <button key={kind} className={filter === kind ? "active" : ""} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
        {kind}
      </button>)}
    </div>}
    <div className="events">
      {visible.map((event, index) => <div className={`event ${event.kind}`} key={`${event.time}-${event.title}-${index}`}>
        <span className="event-dot" />
        <div>
          <strong>
            {event.title}
          </strong>
          <p>
            {event.detail}
          </p>
        </div>
        <time dateTime={new Date(event.time).toISOString()}>
          {time(event.time)}
        </time>
      </div>)}
      {!visible.length && <p className="muted inset">No {filter === "all" ? "" : `${filter} `}events observed. Node transitions appear here as polling continues.</p>}
    </div>
  </>;
}
function CodeBlock({ value }) {
	return <div className="code-block">
    <pre>
      <code>
        {value}
      </code>
    </pre>
    <CopyButton value={value} label="Copy command" />
  </div>;
}
export { time, relative, text, safeStore, download, Pill, Panel, Metric, Detail, Empty, CopyButton, Sparkline, Topology, NodeTable, EventList, CodeBlock };
