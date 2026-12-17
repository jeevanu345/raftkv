import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { bandKeyframes } from "./themeBands.js";

const KEY = "raftkv-theme";

export function initialTheme() {
	try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; }
	catch { return "dark"; }
}

export function applyTheme(theme) {
	const root = document.documentElement;
	root.dataset.theme = theme;
	root.style.colorScheme = theme;
	try { localStorage.setItem(KEY, theme); } catch { /* storage may be unavailable */ }
	const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
	if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
}

let active;

export function switchTheme(next, commit, origin) {
	const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const update = () => { applyTheme(next); flushSync(commit); };
	if (reduced || !document.startViewTransition) { update(); return; }
	active?.skipTransition();
	const transition = document.startViewTransition(update);
	active = transition;
	const { x, y } = origin ?? { x: innerWidth / 2, y: innerHeight / 2 };
	transition.ready.then(() => {
		const { frames, duration } = bandKeyframes(x, y);
		document.documentElement.animate(frames, { duration, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(root)" });
	}).catch(() => {});
	transition.finished.finally(() => { if (active === transition) active = undefined; });
}

export function ThemeToggle({ theme, setTheme, variant = "row" }) {
	const next = theme === "dark" ? "light" : "dark";
	const label = next === "light" ? "Light appearance" : "Dark appearance";
	const onClick = event => {
		const box = event.currentTarget.getBoundingClientRect();
		const origin = event.detail === 0 ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: event.clientX, y: event.clientY };
		switchTheme(next, () => setTheme(next), origin);
	};
	const icon = <span className="theme-icon" key={theme} aria-hidden="true">{theme === "dark" ? <Sun size={variant === "icon" ? 18 : 16} /> : <Moon size={variant === "icon" ? 18 : 16} />}</span>;
	if (variant === "icon") return <button type="button" className="theme-toggle-icon" onClick={onClick} aria-label={label} title={label}>{icon}</button>;
	return <button type="button" className="theme-button" onClick={onClick} aria-label={label} data-label={label}>{icon}<span className="nav-label">{label}</span></button>;
}
