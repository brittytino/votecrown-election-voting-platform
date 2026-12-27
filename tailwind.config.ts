import type { Config } from "tailwindcss";
const v = (n: string) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  darkMode: "class",
  content: ["./index.html", "./landing.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ground: v("ground"), panel: v("panel"), well: v("well"), ink: v("ink"), soft: v("soft"), line: v("line"), edge: v("edge"), blue: { DEFAULT: v("blue"), deep: v("blue-deep"), text: v("blue-text") }, marigold: { DEFAULT: "#ffb31a", deep: "#d98a00" }, tomato: { DEFAULT: v("tomato"), deep: "#a92c18" }, leaf: { DEFAULT: v("leaf"), deep: "#126b3b" } },
      fontFamily: { display: ['"Baloo 2 Variable"', "Mukta", "sans-serif"], sans: ["Mukta", "system-ui", "sans-serif"] },
      borderRadius: { tile: "18px" },
      keyframes: { hop: { "0%,100%": { transform: "none" }, "40%": { transform: "translateY(-34px) scale(.96,1.06)" }, "85%": { transform: "scale(1.08,.92)" } }, fall: { "0%": { transform: "translateY(-10vh) rotate(0)" }, "100%": { transform: "translateY(110vh) rotate(720deg)" } }, pop: { "0%": { transform: "scale(.9)", opacity: "0" }, "100%": { transform: "none", opacity: "1" } }, bob: { "0%,100%": { transform: "none" }, "50%": { transform: "translateY(-5px)" } }, stamp: { "0%": { transform: "scale(2) rotate(-20deg)", opacity: "0" }, "100%": { transform: "rotate(-8deg)", opacity: "1" } } },
      animation: { fall: "fall 5s linear infinite", hop: "hop .6s ease-in-out", pop: "pop .22s cubic-bezier(.2,.9,.3,1.2)", bob: "bob 3s ease-in-out infinite", stamp: "stamp .22s cubic-bezier(.3,1.4,.5,1) both" },
    },
  },
  plugins: [],
} satisfies Config;
