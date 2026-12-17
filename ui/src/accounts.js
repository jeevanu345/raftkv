// Username accounts stored in RaftKV itself. Creating an account writes the
// key `account:<username>` through the current leader, so it is replicated
// like any other write. There is no password: a username identifies a
// visitor in the console and is not a security boundary.

const SESSION_KEY = "raftkv-account-v1";
const NODE_PORTS = [8080, 8081, 8082];
const RESERVED = new Set(["admin", "root", "raftkv", "leader", "follower", "system", "console", "api", "null", "undefined"]);

export const USERNAME_HINT = "3 to 24 characters: lowercase letters, numbers, - and _, starting with a letter.";

export function normalizeUsername(value) {
	return String(value ?? "").trim().toLowerCase();
}

export function usernameError(value) {
	const name = normalizeUsername(value);
	if (!name) return "Enter a username.";
	if (name.length < 3 || name.length > 24) return "Use 3 to 24 characters.";
	if (!/^[a-z0-9_-]+$/.test(name)) return "Use only letters, numbers, - and _.";
	if (!/^[a-z]/.test(name)) return "Usernames start with a letter.";
	if (RESERVED.has(name)) return `“${name}” is reserved. Choose another username.`;
	return null;
}

export const accountKey = (username) => `account:${username}`;

async function defaultRequest(url, options = {}) {
	const response = await fetch(url, { ...options, signal: options.signal || AbortSignal.timeout(8e3) });
	let data = null;
	try { data = await response.json(); } catch { /* handled below */ }
	if (!response.ok || !data) throw new Error(data?.error || `The cluster answered HTTP ${response.status}.`);
	return data;
}

async function findLeaderPort(request) {
	const results = await Promise.allSettled(NODE_PORTS.map(port => request(`/nodes/${port}/api/status`)));
	const statuses = results.filter(result => result.status === "fulfilled").map(result => result.value);
	if (!statuses.length) throw new Error("The cluster is not answering right now. Try again in a moment.");
	const leader = statuses.find(status => status.role === "leader");
	if (!leader) throw new Error("The cluster has no leader at this moment, so it cannot accept writes. An election usually finishes within a second; try again.");
	return 8079 + leader.node_id;
}

function keyUrl(port, username) {
	return `/nodes/${port}/api/keys/${encodeURIComponent(accountKey(username))}`;
}

function parseAccount(username, value) {
	let createdAt = null;
	try { createdAt = JSON.parse(value)?.created_at ?? null; } catch { /* older or hand-written value */ }
	return { username, createdAt };
}

function checked(value) {
	const error = usernameError(value);
	if (error) throw new Error(error);
	return normalizeUsername(value);
}

export async function createAccount(value, { request = defaultRequest, now = () => new Date().toISOString() } = {}) {
	const username = checked(value);
	const port = await findLeaderPort(request);
	const existing = await request(keyUrl(port, username));
	if (existing?.value != null) throw new Error(`The username “${username}” is already taken. Sign in instead, or choose another.`);
	const createdAt = now();
	await request(keyUrl(port, username), {
		method: "PUT",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ value: JSON.stringify({ created_at: createdAt }) }),
	});
	return { username, createdAt };
}

export async function signIn(value, { request = defaultRequest } = {}) {
	const username = checked(value);
	const port = await findLeaderPort(request);
	const existing = await request(keyUrl(port, username));
	if (existing?.value == null) throw new Error(`No account named ${username} exists yet. Create it first.`);
	return parseAccount(username, existing.value);
}

export function loadAccount() {
	try {
		const saved = JSON.parse(globalThis.localStorage.getItem(SESSION_KEY));
		return saved && !usernameError(saved.username) ? { username: normalizeUsername(saved.username), createdAt: saved.createdAt ?? null } : null;
	} catch {
		return null;
	}
}

export function saveAccount(account) {
	try { globalThis.localStorage.setItem(SESSION_KEY, JSON.stringify(account)); } catch { /* storage blocked: session stays in memory */ }
	return account;
}

export function clearAccount() {
	try { globalThis.localStorage.removeItem(SESSION_KEY); } catch { /* nothing to clear */ }
}
