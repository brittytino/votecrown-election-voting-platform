// Runs before first paint, so dark mode never flashes white. A file, not inline, to satisfy the CSP.
try {
  var t = localStorage.getItem("theme");
  if (t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.classList.add("dark");
} catch (e) {}
