import test from "node:test";
import assert from "node:assert/strict";
import { accountKey, createAccount, normalizeUsername, signIn, usernameError } from "./accounts.js";

test("usernames are trimmed, lower-cased and validated", () => {
	assert.equal(normalizeUsername("  Ada_Lovelace "), "ada_lovelace");
	assert.equal(usernameError("ada"), null);
	assert.equal(usernameError("a-1_b"), null);
	assert.match(usernameError(""), /Enter a username/);
	assert.match(usernameError("ab"), /3 to 24/);
	assert.match(usernameError("a".repeat(25)), /3 to 24/);
	assert.match(usernameError("1abc"), /start with a letter/);
	assert.match(usernameError("ada lovelace"), /letters, numbers/);
	assert.match(usernameError("ädä"), /letters, numbers/);
	assert.match(usernameError("admin"), /reserved/);
});

test("the account key is namespaced", () => {
	assert.equal(accountKey("ada"), "account:ada");
});

function fakeCluster({ leader = 2, accounts = {}, failPut = false } = {}) {
	const calls = [];
	const store = new Map(Object.entries(accounts));
	const request = async (url, options = {}) => {
		calls.push({ url, method: options.method || "GET", body: options.body });
		const port = Number(url.match(/\/nodes\/(\d+)\//)[1]);
		if (url.endsWith("/api/status")) {
			if (leader == null) return { node_id: port - 8079, role: "candidate", leader_id: null };
			return { node_id: port - 8079, role: port - 8079 === leader ? "leader" : "follower", leader_id: leader };
		}
		const key = decodeURIComponent(url.split("/api/keys/")[1]);
		if (options.method === "PUT") {
			if (failPut) throw new Error("not leader; observed leader: Some(3)");
			store.set(key, JSON.parse(options.body).value);
			return { ok: true, key };
		}
		return { value: store.has(key) ? store.get(key) : null, node_id: port - 8079 };
	};
	return { request, calls, store };
}

test("creating an account writes it through the leader", async () => {
	const cluster = fakeCluster({ leader: 2 });
	const account = await createAccount(" Ada ", { request: cluster.request, now: () => "2026-01-01T00:00:00.000Z" });
	assert.deepEqual(account, { username: "ada", createdAt: "2026-01-01T00:00:00.000Z" });
	const put = cluster.calls.find(call => call.method === "PUT");
	assert.equal(put.url, "/nodes/8081/api/keys/account%3Aada");
	assert.deepEqual(JSON.parse(JSON.parse(put.body).value), { created_at: "2026-01-01T00:00:00.000Z" });
});

test("a taken username is refused without writing", async () => {
	const cluster = fakeCluster({ accounts: { "account:ada": "{\"created_at\":\"x\"}" } });
	await assert.rejects(createAccount("ada", { request: cluster.request }), /already taken/);
	assert.equal(cluster.calls.some(call => call.method === "PUT"), false);
});

test("signing in reads the account from the leader", async () => {
	const cluster = fakeCluster({ leader: 3, accounts: { "account:ada": "{\"created_at\":\"2026-01-01T00:00:00.000Z\"}" } });
	assert.deepEqual(await signIn("ADA", { request: cluster.request }), { username: "ada", createdAt: "2026-01-01T00:00:00.000Z" });
	assert.ok(cluster.calls.some(call => call.url === "/nodes/8082/api/keys/account%3Aada"));
	await assert.rejects(signIn("grace", { request: cluster.request }), /No account named grace/);
});

test("without a leader the cluster cannot accept accounts", async () => {
	const cluster = fakeCluster({ leader: null });
	await assert.rejects(createAccount("ada", { request: cluster.request }), /no leader/);
	await assert.rejects(signIn("ada", { request: cluster.request }), /no leader/);
});

test("invalid usernames never reach the cluster", async () => {
	const cluster = fakeCluster();
	await assert.rejects(createAccount("a b", { request: cluster.request }), /letters, numbers/);
	assert.equal(cluster.calls.length, 0);
});
