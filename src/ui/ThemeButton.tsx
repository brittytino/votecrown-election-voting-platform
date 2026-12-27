import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** The icon follows the `dark` class through CSS, so this can be prerendered. */
export function ThemeButton({ className }: { className?: string }) {
  const flip = () => { const d = document.documentElement.classList.toggle("dark"); try { localStorage.setItem("theme", d ? "dark" : "light"); } catch { /* private mode */ } };
  return <button type="button" onClick={flip} className={cn("rounded-xl p-2.5 text-soft hover:bg-well hover:text-ink", className)} aria-label="Switch between light and dark"><Sun size={21} className="hidden dark:block" /><Moon size={21} className="dark:hidden" /></button>;
}
