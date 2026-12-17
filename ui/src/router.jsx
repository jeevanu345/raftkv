import { useEffect, useState } from "react";

// A minimal history router: the homepage at "/", accounts at "/signin" and
// "/signup", the operator console at "/console" (its panes use the hash).

const listeners = new Set();
const notify = () => listeners.forEach(listener => listener(globalThis.location.pathname));

export function navigate(to, { replace = false } = {}) {
	const url = new URL(to, globalThis.location.href);
	if (url.href === globalThis.location.href) return;
	globalThis.history[replace ? "replaceState" : "pushState"]({}, "", url.pathname + url.search + url.hash);
	notify();
	if (url.hash) requestAnimationFrame(() => document.getElementById(url.hash.slice(1))?.scrollIntoView());
	else globalThis.scrollTo(0, 0);
}

export function usePath() {
	const [path, setPath] = useState(() => globalThis.location.pathname);
	useEffect(() => {
		const sync = () => setPath(globalThis.location.pathname);
		listeners.add(setPath);
		globalThis.addEventListener("popstate", sync);
		// A child may have navigated before this effect subscribed.
		sync();
		return () => {
			listeners.delete(setPath);
			globalThis.removeEventListener("popstate", sync);
		};
	}, []);
	return path;
}

/** An anchor that navigates inside the app without a full reload. */
export function Link({ to, onClick, ...props }) {
	return <a href={to} {...props} onClick={event => {
		onClick?.(event);
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		navigate(to);
	}} />;
}
