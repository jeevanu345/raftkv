// Where the console is running. On a developer machine the Vite gateway
// reaches node APIs on loopback ports; on a public deployment (raftkv.app)
// Caddy routes /nodes/<port>/api to nodes on a private network.

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function isLocalDeployment(hostname = globalThis.location?.hostname) {
	return LOOPBACK.has(hostname) || !hostname;
}

/** How a node API endpoint is shown to the reader. */
export function endpointLabel(port, hostname) {
	return isLocalDeployment(hostname) ? `127.0.0.1:${port}` : `/nodes/${port}/api`;
}

export function clusterLabel(hostname) {
	return isLocalDeployment(hostname) ? "Local cluster" : "Live cluster";
}

export const REPOSITORY_URL = "https://github.com/jeevanu345/raftkv";
