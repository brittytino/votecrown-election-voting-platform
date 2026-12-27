import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  blue: "bg-blue text-white [--key-edge:rgb(var(--blue-deep))]",
  marigold: "bg-marigold text-[#17153b] [--key-edge:#d98a00]",
  plain: "bg-panel text-ink border-2 border-line [--key-edge:rgb(var(--edge))]",
  danger: "bg-[#ce3620] text-white [--key-edge:#8a2110]",
  leaf: "bg-[#167a44] text-white [--key-edge:#0d4f2b]",
};
const SIZES = { sm: "px-3.5 py-1.5 text-[15px] rounded-xl [--d:3px]", md: "px-5 py-2.5 text-[17px]", lg: "px-7 py-3.5 text-xl" };
export type KeyLook = { tone?: keyof typeof TONES; size?: keyof typeof SIZES; className?: string };
export const keyClass = ({ tone = "blue", size = "md", className }: KeyLook) => cn("key", TONES[tone], SIZES[size], className);
export const Button = ({ tone, size, className, type = "button", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & KeyLook) => <button type={type} className={keyClass({ tone, size, className })} {...p} />;
