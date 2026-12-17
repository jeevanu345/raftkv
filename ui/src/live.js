import { useEffect, useRef, useState } from "react";
import { request } from "./useCluster.js";

// Lightweight polling of the three demo nodes for the public pages. The
// console keeps its own richer sampler; this one only needs status, and it
// pauses while the tab is hidden.

export const DEMO_PORTS = [8080, 8081, 8082];

export function useLiveCluster(interval = 2500) {
	const [nodes, setNodes] = useState(() => DEMO_PORTS.map(port => ({ id: port - 8079, port, online: null })));
	const [updated, setUpdated] = useState(null);
	const [tick, setTick] = useState(0);
	const timer = useRef(null);

	useEffect(() => {
		let disposed = false;
		const poll = async () => {
			if (document.hidden) { timer.current = setTimeout(poll, interval); return; }
			const next = await Promise.all(DEMO_PORTS.map(async port => {
				const start = performance.now();
				try {
					const status = await request(`/nodes/${port}/api/status`, { signal: AbortSignal.timeout(4000) });
					return { id: status.node_id, port, online: true, status, latency: Math.round(performance.now() - start) };
				} catch (error) {
					return { id: port - 8079, port, online: false, error: error.message };
				}
			}));
			if (disposed) return;
			setNodes(next);
			setUpdated(Date.now());
			timer.current = setTimeout(poll, interval);
		};
		poll();
		return () => { disposed = true; clearTimeout(timer.current); };
	}, [interval, tick]);

	const online = nodes.filter(node => node.online);
	const leaders = online.filter(node => node.status.role === "leader");
	const leader = leaders.length === 1 ? leaders[0] : null;
	return { nodes, online, leader, updated, refresh: () => setTick(value => value + 1) };
}
