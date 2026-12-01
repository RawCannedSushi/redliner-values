if (new URLSearchParams(location.search).get("skip-intro") === "1") {
  document.documentElement.dataset.skipIntro = "true";
}

// Set saved display preferences before the stylesheet paints.
try {
  const saved = localStorage.getItem("archives-redliner-theme");
  document.documentElement.dataset.theme =
    saved === "light" || saved === "dark" ? saved : "dark";
  document.documentElement.dataset.density =
    localStorage.getItem("archives-redliner-density") === "compressed"
      ? "compressed"
      : "standard";
  document.documentElement.dataset.floatingChangelog =
    localStorage.getItem("archives-redliner-floating-changelog") === "off"
      ? "off"
      : "on";
} catch {
  document.documentElement.dataset.theme = "dark";
  document.documentElement.dataset.density = "standard";
  document.documentElement.dataset.floatingChangelog = "on";
}
