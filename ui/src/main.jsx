import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import Workspace from "./App.jsx";
import Landing from "./Landing.jsx";
import Auth from "./Auth.jsx";
import { clearAccount, loadAccount, saveAccount } from "./accounts.js";
import { navigate, usePath } from "./router.jsx";
import { applyTheme, initialTheme } from "./theme.jsx";

const PANES = new Set(["home", "overview", "nodes", "keys", "telemetry", "report", "settings"]);

function Redirect({ to }) {
  useEffect(() => navigate(to, { replace: true }), [to]);
  return null;
}

function Root() {
  const path = usePath().replace(/\/+$/, "") || "/";
  const [account, setAccount] = useState(loadAccount);
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => { applyTheme(theme); }, [theme]);

  // Links to the old single-page console (/#keys) still land in the right pane.
  if (path === "/" && PANES.has(globalThis.location.hash.slice(1))) return <Redirect to={`/console${globalThis.location.hash}`} />;
  if (path === "/console") {
    if (!account) return <Redirect to="/signin?next=/console" />;
    return <Workspace account={account} theme={theme} setTheme={setTheme} onSignOut={() => { clearAccount(); setAccount(null); navigate("/signin", { replace: true }); }} />;
  }
  if (path === "/signin" || path === "/signup") {
    if (account && path === "/signup") return <Redirect to="/console" />;
    return <Auth key={path} mode={path.slice(1)} theme={theme} setTheme={setTheme} onSignedIn={next => setAccount(saveAccount(next))} />;
  }
  if (path !== "/") return <Redirect to="/" />;
  return <Landing account={account} theme={theme} setTheme={setTheme} />;
}

createRoot(document.getElementById("root")).render(<Root />);
