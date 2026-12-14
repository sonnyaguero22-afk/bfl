// Dark, light or Grand Line (a parchment skin over light): dark unless this browser chose another (remembered on this device only)
const THEMES = ["dark", "light", "grandline"], THEME_BTN = { dark: "☾ Dark mode", light: "☀ Light mode", grandline: "🏴‍☠️ Grand Line" };
let THEME = "dark";
const setTheme = (t) => { THEME = THEMES.includes(t) ? t : "dark"; const el = document.documentElement;
  if (THEME === "dark") delete el.dataset.theme; else el.dataset.theme = "light";
  if (THEME === "grandline") el.dataset.skin = "grandline"; else delete el.dataset.skin;
  const b = document.getElementById("themebtn"); if (b) b.textContent = THEME_BTN[THEMES[(THEMES.indexOf(THEME) + 1) % THEMES.length]]; };
const GL = () => THEME === "grandline";
try { setTheme(localStorage.getItem("bfl-theme")); } catch { setTheme(null); }
document.getElementById("themebtn").addEventListener("click", () => {
  const next = THEMES[(THEMES.indexOf(THEME) + 1) % THEMES.length];
  setTheme(next); try { localStorage.setItem("bfl-theme", next); } catch {}
  if (typeof render === "function") render(); // the map and charts pick colors when drawn
});
