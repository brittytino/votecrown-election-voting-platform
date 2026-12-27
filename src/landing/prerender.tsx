import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import Landing from "./Landing";
export const html = () => renderToString(<StrictMode><Landing /></StrictMode>);
