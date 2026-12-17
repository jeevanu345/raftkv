# RaftKV Console

Run `npm install` and `npm run dev` in this directory, then open the printed localhost URL. Launch the Rust cluster separately with `./scripts/run_cluster.sh` from the repository root. The console explains how to connect when nodes are offline.

The site has three parts: a public homepage at `/`, username accounts at `/signup` and `/signin`, and the operator console at `/console`. An account is a username only, with no password or email. Creating one writes the key `account:<username>` through the current leader, and signing in reads it back. The signed-in username is kept in local storage until you sign out. Accounts personalise the console. They are **not API authentication**: node APIs stay unauthenticated, and the public demo rate-limits writes instead.

On `localhost` the console shows loopback endpoints (`127.0.0.1:8080`) and local-cluster guidance. On any other host, such as raftkv.app, it shows the proxied `/nodes/<port>/api` endpoints and describes the live deployment.

Home links to the existing cluster, node, keyspace, telemetry, architecture, and connection tools. Pages have bookmarkable URL fragments. Open the tool search with **⌘K** or **Ctrl+K**; use arrows, Enter, and Escape. Collapse the sidebar to an icon rail with **⌘B** or **Ctrl+B**, or drag its edge to resize it; the width is kept in local storage. The homepage, account pages and console share one light/dark switch, animated with a View Transition that the reduced-motion setting turns off. Appearance and endpoint settings persist locally. Reduced-motion preferences are respected.

Validation:

```sh
npm test
npm run build
npx playwright install chromium  # first run, if Chromium is not installed
npm run test:e2e
```

Playwright uses deterministic node API fixtures to exercise the homepage write demo, account creation and sign-in, navigation, themes, connection changes, leader-routed writes, offline guidance, and all seven panes at mobile, tablet, and desktop sizes. It does not modify a running cluster. Failure traces are written to `.artifacts/test-results/`.
