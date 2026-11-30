function linearChannel(srgb) {
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]) {
  return (
    0.2126 * linearChannel(r) +
    0.7152 * linearChannel(g) +
    0.0722 * linearChannel(b)
  );
}

function gray(value) {
  return `rgb(${value} ${value} ${value})`;
}

function foregroundColors(colors, transmission) {
  const samples = Array.from({ length: 17 }, (_, index) =>
    luminance(
      colors[0].map(
        (start, channel) =>
          (start + (colors[1][channel] - start) * (index / 16)) * transmission,
      ),
    ),
  );
  const darkest = Math.min(...samples);
  const lightest = Math.max(...samples);
  const useLight = 1.05 / (lightest + 0.05) >= (darkest + 0.05) / 0.05;
  const limit = useLight
    ? 4.5 * (lightest + 0.05) - 0.05
    : (darkest + 0.05) / 4.5 - 0.05;
  const linear = Math.min(1, Math.max(0, limit));
  const encoded =
    linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  const tone = useLight ? Math.ceil(encoded * 255) : Math.floor(encoded * 255);
  return {
    text: gray(useLight ? 255 : 0),
    secondary: gray(useLight ? Math.max(245, tone) : Math.min(24, tone)),
    muted: gray(useLight ? Math.max(231, tone) : Math.min(48, tone)),
  };
}

export function bindProfileGradient(popout, content, avatar, presence) {
  let colors;
  let overlay;
  let solidHeight;
  const style = popout.style;
  const observer = new ResizeObserver(alignAvatar);

  function alignAvatar() {
    if (!colors || !popout.matches(":popover-open")) return;
    const bounds = popout.getBoundingClientRect();
    const avatarBounds = avatar.getBoundingClientRect();
    const indicator = presence.getBoundingClientRect();
    const center = indicator.height
      ? indicator.top + indicator.height / 2
      : avatarBounds.bottom;
    const position =
      (center - bounds.top - solidHeight) /
      Math.max(1, bounds.height - solidHeight);
    const fraction = Math.min(1, Math.max(0, position));
    const channels = colors[0].map(
      (start, index) =>
        (start + (colors[1][index] - start) * fraction) * (1 - overlay) * 255,
    );
    style.setProperty("--profile-appearance-height", `${bounds.height}px`);
    style.setProperty(
      "--profile-avatar-top",
      `${avatarBounds.top - bounds.top}px`,
    );
    style.setProperty(
      "--profile-presence-surface",
      `rgb(${channels.join(" ")})`,
    );
  }

  function refresh() {
    if (!colors || !popout.matches(":popover-open")) return;
    const computed = getComputedStyle(popout);
    overlay = Number(computed.getPropertyValue("--profile-overlay-opacity"));
    const panel = Number(computed.getPropertyValue("--profile-panel-opacity"));
    solidHeight = Number.parseFloat(
      computed.getPropertyValue("--profile-gradient-solid-height"),
    );
    const main = foregroundColors(colors, 1 - overlay);
    const inset = foregroundColors(colors, (1 - overlay) * (1 - panel));
    for (const [name, color] of Object.entries(main))
      style.setProperty(`--profile-content-${name}`, color);
    for (const [name, color] of Object.entries(inset))
      style.setProperty(`--profile-panel-${name}`, color);
    alignAvatar();
    observer.observe(popout);
  }

  content.addEventListener("scroll", alignAvatar, { passive: true });
  popout.addEventListener("toggle", ({ newState }) => {
    if (newState === "closed") observer.disconnect();
    else refresh();
  });

  return {
    set(gradient) {
      const primary = /^#?([a-f\d]{6})$/i.exec(gradient?.primary ?? "")?.[1];
      const accent = /^#?([a-f\d]{6})$/i.exec(gradient?.accent ?? "")?.[1];
      colors =
        primary && accent
          ? [primary, accent].map((hex) =>
              hex
                .match(/../g)
                .map((channel) => Number.parseInt(channel, 16) / 255),
            )
          : null;
      popout.toggleAttribute("data-profile-gradient", Boolean(colors));
      style.setProperty(
        "--profile-gradient-primary",
        colors ? `#${primary}` : "",
      );
      style.setProperty(
        "--profile-gradient-accent",
        colors ? `#${accent}` : "",
      );
      if (colors) refresh();
      else observer.disconnect();
    },
    alignAvatar,
  };
}
