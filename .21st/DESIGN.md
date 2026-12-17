# RaftKV Console design context

Preserve the Avenir typography, graphite surfaces, teal actions, and compact diagnostic layout. Teal is reserved for action, selection, and leadership. The public homepage (`ui/src/Landing.jsx`, `landing.css`) and username accounts (`Auth.jsx`, `accounts.js`) sit in front of the console; the console keeps its own tools and primitives.

Tokens live in `ui/src/styles.css`: one neutral ramp per theme (`--bg`, `--sidebar`, `--panel`, `--raised`, `--input`, `--line`, `--line-strong`, `--text`, `--muted`, `--faint`) plus tinted semantic pairs (`--green`/`--green-bg`, `--amber`/`--amber-bg`, `--red`/`--red-bg`, `--accent`/`--accent-bg`/`--accent-line`). Use the `Panel`, `Pill`, `Metric`, `Detail`, `EventList`, `CodeBlock`, `Sparkline`, and `Topology` primitives. Body text is 14px; supporting text is at least 12px. Radii: 6px controls, 8px inner cards, 12px panels, 999px pills.

Icons are Lucide (`lucide-react`, kept on the latest release) at one 1.75 stroke set globally on `svg.lucide`. Do not use text glyphs as icons.

The cluster topology carries a log-alignment strip: each node's last 16 indices, coloured applied, committed, not yet committed, or absent from that node's own sample. It is derived from sampled indices only and must stay labelled as such.

Navigation is reflected in URL fragments, with a native modal command menu and a compact mobile menu. The appearance switch reveals the new theme band by band from the click point (`src/themeBands.js`), about 0.7s, and nothing else animates for it. Other motion is short (150–250ms), conveys state (live polling pulse, write-replication status on the homepage), and honors reduced motion. All runtime data comes from node observations. Accounts are replicated `account:<username>` keys and do not authenticate node APIs.

21st catalog search informed sidebar and command-menu patterns; project primitives remain the implementation.
