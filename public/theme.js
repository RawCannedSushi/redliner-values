import "./background-dots.js";

const themeKey = "archives-redliner-theme";
const densityKey = "archives-redliner-density";
const floatingChangelogKey = "archives-redliner-floating-changelog";
const root = document.documentElement;
const themeButton = document.getElementById("theme-toggle");
const densityButton = document.getElementById("compressed-toggle");
const floatingChangelogButton = document.getElementById(
  "floating-changelog-toggle",
);
const settings = document.getElementById("site-settings");
const themeColor = document.querySelector('meta[name="theme-color"]');
const pageTabs = document.querySelector(".view-tabs");
const navigation = document.querySelector(".site-navigation");
const pageMain = document.querySelector("main.shell");
const compactToolbar = document.getElementById("compact-toolbar");
let animationTimer;

pageTabs.addEventListener(
  "wheel",
  (event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)
    )
      return;
    const maxScroll = pageTabs.scrollWidth - pageTabs.clientWidth;
    if (maxScroll <= 1) return;
    const distance =
      event.deltaY *
      (event.deltaMode === 1
        ? 16
        : event.deltaMode === 2
          ? pageTabs.clientWidth
          : 1);
    if (
      !distance ||
      (distance < 0 && pageTabs.scrollLeft <= 0) ||
      (distance > 0 && pageTabs.scrollLeft >= maxScroll - 1)
    )
      return;
    event.preventDefault();
    pageTabs.scrollLeft += distance;
  },
  { passive: false },
);

function setTheme(theme, save = false) {
  if (
    root.dataset.theme !== theme &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    root.classList.add("theme-changing");
    clearTimeout(animationTimer);
    animationTimer = setTimeout(
      () => root.classList.remove("theme-changing"),
      400,
    );
  }
  root.dataset.theme = theme;
  themeButton.setAttribute("aria-pressed", String(theme === "dark"));
  themeButton.setAttribute(
    "aria-label",
    `Dark mode ${theme === "dark" ? "on" : "off"}`,
  );
  themeColor?.setAttribute("content", theme === "dark" ? "#101114" : "#eeede8");
  if (save) {
    try {
      localStorage.setItem(themeKey, theme);
    } catch {}
  }
  window.dispatchEvent(new Event("themechange"));
}

function setDensity(density, save = false) {
  root.dataset.density = density;
  if (pageTabs) {
    if (density === "compressed") pageMain.append(pageTabs);
    else navigation.prepend(pageTabs);
  }
  if (compactToolbar) {
    if (density === "compressed") compactToolbar.append(settings);
    else navigation.append(settings);
  }
  densityButton.setAttribute("aria-pressed", String(density === "compressed"));
  densityButton.setAttribute(
    "aria-label",
    `Compressed mode ${density === "compressed" ? "on" : "off"}`,
  );
  if (save) {
    try {
      localStorage.setItem(densityKey, density);
    } catch {}
  }
  window.dispatchEvent(new Event("densitychange"));
}

function setFloatingChangelog(enabled, save = false) {
  const setting = enabled ? "on" : "off";
  root.dataset.floatingChangelog = setting;
  floatingChangelogButton?.setAttribute("aria-pressed", String(enabled));
  if (!enabled) {
    document
      .querySelector(
        "#floating-changelog .site-changelog-profile-popout:popover-open",
      )
      ?.hidePopover();
  }
  if (save) {
    try {
      localStorage.setItem(floatingChangelogKey, setting);
    } catch {}
  }
}

setTheme(root.dataset.theme || "dark");
setDensity(root.dataset.density || "standard");
setFloatingChangelog(root.dataset.floatingChangelog !== "off");
themeButton.addEventListener("click", () =>
  setTheme(root.dataset.theme === "dark" ? "light" : "dark", true),
);
densityButton.addEventListener("click", () =>
  setDensity(
    root.dataset.density === "compressed" ? "standard" : "compressed",
    true,
  ),
);
floatingChangelogButton?.addEventListener("click", () =>
  setFloatingChangelog(root.dataset.floatingChangelog === "off", true),
);
document.addEventListener("pointerdown", (event) => {
  if (settings.open && !settings.contains(event.target)) settings.open = false;
});
settings.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  settings.open = false;
  settings.querySelector("summary").focus();
});
window.addEventListener("storage", (event) => {
  if (event.key === themeKey)
    setTheme(event.newValue === "light" ? "light" : "dark");
  if (event.key === densityKey)
    setDensity(event.newValue === "compressed" ? "compressed" : "standard");
  if (event.key === floatingChangelogKey)
    setFloatingChangelog(event.newValue !== "off");
});
