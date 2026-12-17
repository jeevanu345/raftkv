// One lockup everywhere: the mark beside the wordmark, set like the footer's
// large RaftKV (heavy weight, tight tracking), only smaller.
export function Brand({ size = "nav" }) {
	return <span className={`brand-lockup brand-${size}`}>
		<img src="/mark.svg" alt="" width="40" height="40" />
		<span className="brand-word">RaftKV</span>
	</span>;
}
