import "@fontsource-variable/archivo/standard.css";
import "../index.css";
import "./landing.css";
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import Landing from "./Landing";

const root = document.getElementById("root")!, page = <StrictMode><Landing /></StrictMode>;
// The build prerenders this page (scripts/build-landing.mjs). In development the root is empty.
if (root.firstElementChild) hydrateRoot(root, page);
else createRoot(root).render(page);
