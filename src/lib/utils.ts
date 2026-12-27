import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export const pct = (n: number) => `${n >= 99.95 || n < 0.05 ? n.toFixed(0) : n.toFixed(1)}%`;
export const num = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toFixed(2));
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const fromNow = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now(), a = Math.abs(ms), f = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }), s = Math.sign(ms);
  if (a < 60_000) return ms > 0 ? "in under a minute" : "just now";
  if (a < 3600_000) return f.format(s * Math.round(a / 60_000), "minute");
  if (a < 48 * 3600_000) return f.format(s * Math.round(a / 3600_000), "hour");
  return f.format(s * Math.round(a / 86400_000), "day");
};
export const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const download = (name: string, text: string, type = "text/csv") => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
/** Small CSV reader: quotes, commas, semicolons or tabs, any newline style. */
export function parseCsv(text: string): Record<string, string>[] {
  const t = text.replace(/^\ufeff/, ""), head = t.split(/\r?\n/, 1)[0];
  const sep = head.includes("\t") ? "\t" : head.split(";").length > head.split(",").length ? ";" : ",";
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i], row = rows[rows.length - 1];
    if (quoted) { if (c === '"') { if (t[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; } else row[row.length - 1] += c; }
    else if (c === '"' && row[row.length - 1] === "") quoted = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  const alias: Record<string, string> = { "full name": "name", "e-mail": "email", mail: "email", id: "identifier", "reg no": "identifier", regno: "identifier", "register number": "identifier", "roll no": "identifier", "roll number": "identifier", "employee id": "identifier", "member id": "identifier", dept: "department", house: "department", chapter: "department" };
  const keys = (rows.shift() ?? []).map((k) => { const s = k.trim().toLowerCase(); return alias[s] ?? s; });
  return rows.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()]).filter(([k]) => k)));
}
