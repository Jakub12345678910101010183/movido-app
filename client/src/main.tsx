import { createRoot, hydrateRoot } from "react-dom/client";
import { Router } from "wouter";
import App from "./App";
import "./index.css";

// Last-resort logging for promise rejections nothing handled. Features show
// their own error states; this only makes stray failures visible in logs.
window.addEventListener("unhandledrejection", (event) => {
  console.error("[MOViDO] Unhandled promise rejection:", event.reason);
});

const container = document.getElementById("root")!;

// Marketing pages arrive prerendered (scripts/prerender.mjs), so React takes
// over the existing markup. App screens arrive as an empty shell.
if (container.firstElementChild) {
  hydrateRoot(container, <Router><App /></Router>);
} else {
  createRoot(container).render(<Router><App /></Router>);
}
