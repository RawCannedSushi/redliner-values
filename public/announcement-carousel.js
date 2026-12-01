import { formatDiscordEmojis, formatDiscordText } from "./discord-format.js";

const ROTATION_DELAY = 8_000;

function button(label, text, className) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = className;
  control.textContent = text;
  control.setAttribute("aria-label", label);
  return control;
}

function announcementSlide({ body, link_url, link_text }) {
  const slide = document.createElement("div");
  slide.className = "site-announcement-slide site-update-text";
  slide.append(formatDiscordText(body));
  const url = link_url && URL.parse(link_url);
  if (link_url && link_text && url?.protocol === "https:") {
    const link = document.createElement("a");
    link.href = url.href;
    link.append(formatDiscordEmojis(link_text));
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    slide.append(" ", link);
  }
  for (const link of slide.querySelectorAll("a[href]")) {
    const destination = new URL(link.href);
    if (
      /^\/events\/?$/.test(destination.pathname) &&
      (destination.origin === location.origin ||
        destination.origin === "https://archivesvalues.com" ||
        destination.origin === "https://www.archivesvalues.com")
    ) {
      link.target = "_self";
    }
  }
  return slide;
}

export function createAnnouncementCarousel(banner, viewport) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const controls = document.createElement("div");
  controls.className = "site-announcement-controls";
  controls.hidden = true;
  const previous = button(
    "Previous announcement",
    "←",
    "site-announcement-arrow site-announcement-prev",
  );
  const next = button(
    "Next announcement",
    "→",
    "site-announcement-arrow site-announcement-next",
  );
  const dots = document.createElement("div");
  dots.className = "site-announcement-dots";
  controls.append(previous, dots, next);
  banner.append(controls);
  viewport.setAttribute("aria-live", "off");

  let posts = [];
  let slides = [];
  let selected = 0;
  let manuallySelected = false;
  let hovering = false;
  let timer;
  let rendered;

  function schedule() {
    clearTimeout(timer);
    if (
      !manuallySelected &&
      slides.length > 1 &&
      !motion.matches &&
      !document.hidden &&
      !hovering &&
      !banner.matches(":focus-within")
    )
      timer = setTimeout(() => show(selected + 1, 1), ROTATION_DELAY);
  }

  function show(index, direction = 0) {
    const oldSlide = slides[selected];
    selected = (index + slides.length) % slides.length;
    const newSlide = slides[selected];
    for (const [i, slide] of slides.entries()) {
      const active = i === selected;
      for (const animation of slide.getAnimations()) animation.cancel();
      slide.inert = !active;
      slide.setAttribute("aria-hidden", String(!active));
      dots.children[i]?.setAttribute("aria-current", String(active));
    }
    if (direction && oldSlide !== newSlide && !motion.matches) {
      const options = { duration: 320, easing: "cubic-bezier(.25,.7,.3,1)" };
      oldSlide?.animate(
        [
          { visibility: "visible", opacity: 1, transform: "translateX(0)" },
          {
            visibility: "visible",
            opacity: 0,
            transform: `translateX(${-direction * 28}%)`,
          },
        ],
        options,
      );
      newSlide.animate(
        [
          { opacity: 0, transform: `translateX(${direction * 28}%)` },
          { opacity: 1, transform: "translateX(0)" },
        ],
        options,
      );
    }
    schedule();
  }

  function select(index, direction) {
    manuallySelected = true;
    viewport.setAttribute("aria-live", "polite");
    show(index, direction);
  }

  previous.addEventListener("click", () => select(selected - 1, -1));
  next.addEventListener("click", () => select(selected + 1, 1));
  banner.addEventListener("focusin", schedule);
  banner.addEventListener("focusout", () => queueMicrotask(schedule));
  banner.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse") return;
    hovering = true;
    schedule();
  });
  banner.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    hovering = false;
    banner.classList.remove("show-announcement-arrows");
    schedule();
  });
  document.addEventListener("click", (event) => {
    banner.classList.toggle(
      "show-announcement-arrows",
      banner.contains(event.target),
    );
  });
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", schedule);

  return (announcements) => {
    const key = JSON.stringify(announcements);
    if (key === rendered) return;
    const previousId = posts[selected]?.id;
    rendered = key;
    posts = announcements.filter(({ body }) => body);
    slides = posts.map(announcementSlide);
    viewport.replaceChildren(...slides);
    dots.replaceChildren();
    banner.hidden = slides.length === 0;
    controls.hidden = slides.length < 2;
    if (slides.length > 1) {
      for (const [i] of slides.entries()) {
        const dot = button(
          `Show announcement ${i + 1} of ${slides.length}`,
          "",
          "site-announcement-dot",
        );
        dot.addEventListener("click", () => select(i, Math.sign(i - selected)));
        dots.append(dot);
      }
    }
    if (slides.length)
      show(
        Math.max(
          0,
          posts.findIndex(({ id }) => id === previousId),
        ),
      );
    else schedule();
  };
}
