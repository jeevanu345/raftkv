import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, navigate } from "./router.jsx";
import { createAccount, signIn, usernameError, USERNAME_HINT } from "./accounts.js";
import { useLiveCluster } from "./live.js";
import { ClusterFragment } from "./Landing.jsx";
import "./landing.css";
import { Brand } from "./brand.jsx";
import { ThemeToggle } from "./theme.jsx";

const COPY = {
	signup: {
		title: "Create your account",
		lead: "Choose a username. RaftKV stores it as a key, replicated to all three nodes like any other write.",
		action: "Create account",
		busy: "Writing to the cluster…",
		other: ["Already have an account?", "Sign in", "/signin"],
	},
	signin: {
		title: "Sign in",
		lead: "Enter the username you created. The leader looks it up in the replicated keyspace.",
		action: "Sign in",
		busy: "Asking the leader…",
		other: ["New here?", "Create an account", "/signup"],
	},
};

export default function Auth({ mode, onSignedIn, theme, setTheme }) {
	const params = new URLSearchParams(globalThis.location.search);
	const created = mode === "signin" ? params.get("created") : null;
	const copy = COPY[mode];
	const [name, setName] = useState(created || "");
	const [touched, setTouched] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const input = useRef(null);
	const live = useLiveCluster(3000);
	const fieldId = useId();
	const hintId = useId();
	const errorId = useId();

	useEffect(() => {
		document.title = `${copy.title} · RaftKV`;
		input.current?.focus();
		setError("");
		setTouched(false);
	}, [mode, copy.title]);

	const problem = touched ? usernameError(name) : null;
	const message = error || problem;

	async function submit(event) {
		event.preventDefault();
		setTouched(true);
		if (usernameError(name)) { input.current?.focus(); return; }
		setBusy(true);
		setError("");
		try {
			if (mode === "signup") {
				const account = await createAccount(name);
				navigate(`/signin?created=${encodeURIComponent(account.username)}`, { replace: true });
				setName(account.username);
			} else {
				const account = await signIn(name);
				onSignedIn(account);
				navigate(params.get("next")?.startsWith("/console") ? params.get("next") : "/console", { replace: true });
			}
		} catch (failure) {
			setError(failure.message);
			input.current?.focus();
		} finally {
			setBusy(false);
		}
	}

	return <div className="lp auth">
		<header className="lp-nav">
			<Link to="/" className="lp-brand" aria-label="RaftKV home"><Brand /></Link>
			<span className="lp-nav-auth"><ThemeToggle theme={theme} setTheme={setTheme} variant="icon" /><Link to="/" className="lp-nav-signin"><ArrowLeft size={16} aria-hidden="true" /><span className="lp-nav-text">Homepage</span></Link></span>
		</header>
		<main className="auth-main">
			<section className="auth-form-wrap" aria-labelledby="auth-title">
				<h1 id="auth-title">{copy.title}</h1>
				<p className="auth-lead">{copy.lead}</p>
				{created && <p className="auth-created" role="status">Account <strong>{created}</strong> is committed on the cluster. Sign in to open the console.</p>}
				<form onSubmit={submit} noValidate className="auth-form">
					<label htmlFor={fieldId}>Username</label>
					<input id={fieldId} ref={input} value={name} onChange={event => { setName(event.target.value); setError(""); }} onBlur={() => name && setTouched(true)}
						autoComplete="username" autoCapitalize="none" spellCheck="false" maxLength={24} aria-invalid={!!message} aria-describedby={`${hintId}${message ? ` ${errorId}` : ""}`} />
					<p id={hintId} className="auth-hint">{USERNAME_HINT}</p>
					{message && <p id={errorId} className="auth-error" role="alert">{message}</p>}
					<button className="lp-button lp-button-lg auth-submit" disabled={busy}>{busy ? copy.busy : copy.action}</button>
				</form>
				<p className="auth-switch">{copy.other[0]} <Link to={copy.other[2]} className="lp-link">{copy.other[1]}</Link></p>
				<p className="auth-note">No password and no email. Your username is the key <code>account:{name.trim().toLowerCase() || "name"}</code>, readable by anyone, and it only personalises the console. The node APIs themselves are open to every visitor.</p>
			</section>
			<aside className="auth-side" aria-label="The cluster that stores your account">
				<ClusterFragment live={live} />
				<p>{mode === "signup" ? "Accounts are stored as replicated keys in the cluster." : "Sign-in reads your account key from the current leader."}</p>
			</aside>
		</main>
	</div>;
}
