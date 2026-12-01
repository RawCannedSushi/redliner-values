import {
  ART_CONTEST_HOST,
  SITE_MESSAGE,
  SITE_MESSAGE_LINK_TEXT,
  SITE_MESSAGE_LINK_URL,
} from "./settings.js";
import { formatDiscordEmojis, formatDiscordText } from "./discord-format.js";
import { bindProfileGradient } from "./profile-gradient.js";

const defaultAnnouncement = {
  body: SITE_MESSAGE.trim(),
  link_url: SITE_MESSAGE_LINK_URL,
  link_text: SITE_MESSAGE_LINK_TEXT,
};
const banner = document.getElementById("site-message");
const bannerText = document.getElementById("site-message-text");
const changelog = document.getElementById("site-changelog");
const entries = document.getElementById("site-changelog-entries");
const floatingChangelog = document.getElementById("floating-changelog");
const floatingSummary = document.getElementById("floating-changelog-summary");
const floatingEntries = document.getElementById("floating-changelog-entries");
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const calendarDateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC",
});
let request;
let loaded = false;
let renderedAnnouncement;
let renderedChangelog;

const navigation = document.querySelector(".site-navigation");
if (navigation && floatingSummary) {
  new ResizeObserver(() => {
    const { height } = navigation.getBoundingClientRect();
    if (height > 0) floatingSummary.style.height = `${height}px`;
  }).observe(navigation, { box: "border-box" });
}

floatingSummary?.addEventListener("click", () => {
  const expanded = floatingSummary.getAttribute("aria-expanded") !== "true";
  if (!expanded) {
    floatingEntries
      .querySelector(".site-changelog-profile-popout:popover-open")
      ?.hidePopover();
  }
  floatingSummary.setAttribute("aria-expanded", String(expanded));
  floatingEntries.inert = !expanded;
});

function renderAnnouncement({ body, link_url, link_text }) {
  const key = JSON.stringify([body, link_url, link_text]);
  if (key === renderedAnnouncement) return;
  bannerText.replaceChildren(formatDiscordText(body ?? ""));
  if (body && link_text && link_url) {
    try {
      const url = new URL(link_url);
      if (url.protocol === "https:") {
        const link = document.createElement("a");
        link.href = url.href;
        link.append(formatDiscordEmojis(link_text));
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        bannerText.append(" ", link);
      }
    } catch {
      // Keep the announcement text if its link is invalid.
    }
  }
  banner.hidden = !body;
  renderedAnnouncement = key;
}

export function changelogAvatar(
  avatarUrl,
  decorationAsset,
  frame = document.createElement("span"),
) {
  frame.className = "site-changelog-avatar";
  for (const oldPicture of frame.querySelectorAll(":scope > picture"))
    oldPicture.remove();
  const picture = document.createElement("picture");
  const avatar = document.createElement("img");
  avatar.src = "/favicon.png";
  avatar.alt = "";
  avatar.width = avatar.height = 34;
  avatar.loading = "lazy";
  if (avatarUrl?.startsWith("https://cdn.discordapp.com/")) {
    const animated = avatarUrl.match(
      /^https:\/\/cdn\.discordapp\.com\/avatars\/\d{17,20}\/a_[a-f\d]{32}\.png\?size=128$/i,
    );
    let source;
    if (animated) {
      source = document.createElement("source");
      source.type = "image/webp";
      source.media = "(prefers-reduced-motion: no-preference)";
      source.srcset = avatarUrl.replace(".png?", ".webp?") + "&animated=true";
      picture.append(source);
    }
    avatar.addEventListener("error", () => {
      if (source?.isConnected) source.remove();
      else if (avatar.getAttribute("src") !== "/favicon.png")
        avatar.src = "/favicon.png";
    });
    avatar.src = avatarUrl;
  }
  picture.append(avatar);
  frame.prepend(picture);

  if (/^(a_)?[a-f0-9]{32}$/i.test(decorationAsset ?? "")) {
    const layer = document.createElement("picture");
    layer.className = "site-changelog-decoration";
    const source = document.createElement("source");
    source.media = "(prefers-reduced-motion: no-preference)";
    source.srcset = `https://cdn.discordapp.com/avatar-decoration-presets/${decorationAsset}.png`;
    const decoration = document.createElement("img");
    decoration.alt = "";
    decoration.loading = "lazy";
    decoration.src =
      "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    decoration.addEventListener("error", () => layer.remove(), { once: true });
    layer.append(source, decoration);
    picture.after(layer);
  }
  return frame;
}

function profileIcon(pathData) {
  const ns = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(ns, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", pathData);
  icon.append(path);
  return icon;
}

const discordProfileBadges = [
  [0, "Discord Staff", "5e74e9b61934fc1f67c65515d1f7e60d"],
  [1, "Partnered Server Owner", "3f9748e53446a137a052f3454e2de41e"],
  [2, "HypeSquad Events", "bf01d1073931f921909045f3a39fd264"],
  [3, "Bug Hunter", "2717692c7dca7289b35297368a940dd0"],
  [6, "HypeSquad Bravery", "8a88d63823d8a71cd5e390baa45efa02"],
  [7, "HypeSquad Brilliance", "011940fd013da3f7fb926e4a1cd2e618"],
  [8, "HypeSquad Balance", "3aa41de486fa12454c3761e8e223442e"],
  [9, "Early Supporter", "7060786766c9c840eb3019e725d2b358"],
  [14, "Golden Bug Hunter", "848f79194d4be5ff5f81505cbd0ce1e6"],
  [17, "Early Verified Bot Developer", "6df5892e0f35b051f8b61eace34f4967"],
  [18, "Moderator Program Alumni", "fee1624003e2fee35cb398e125dc479b"],
];

const discordPresenceLabels = {
  online: "Online",
  idle: "Idle",
  dnd: "Do Not Disturb",
  offline: "Offline",
};

const profileNameColors = new Map([
  [ART_CONTEST_HOST.id, "maroon"],
  ["764316143770402887", "pastel-pink"],
]);

export function changelogProfile({
  id,
  name,
  avatar,
  bannerHash,
  accentColor,
  fallbackUsername,
}) {
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "site-changelog-profile";
  trigger.textContent = name;

  const popout = document.createElement("div");
  popout.className = "site-changelog-profile-popout";
  popout.setAttribute("popover", "auto");
  popout.setAttribute("role", "dialog");
  popout.setAttribute("aria-label", `${name}’s Discord profile`);
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.popoverTargetElement = popout;

  function profileLink(label) {
    const link = document.createElement("a");
    link.href = `https://discord.com/users/${id}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;
    return link;
  }

  const content = document.createElement("div");
  content.className = "site-changelog-profile-content";
  const banner = document.createElement("div");
  banner.className = "site-changelog-profile-banner";
  let bannerPicture;
  function renderBanner(hash, color) {
    const hasColor = Number.isInteger(color) && color >= 0 && color <= 0xffffff;
    const bannerColor = hasColor
      ? "#" + color.toString(16).padStart(6, "0")
      : "";
    popout.toggleAttribute("data-profile-themed", hasColor);
    popout.style.setProperty("--profile-banner-color", bannerColor);
    if (!/^(a_)?[a-f0-9]{32}$/i.test(hash ?? "")) {
      bannerPicture?.remove();
      bannerPicture = null;
      return;
    }
    if (
      bannerPicture?.dataset.hash === hash &&
      bannerPicture.parentElement === banner
    )
      return;
    bannerPicture?.remove();
    const picture = document.createElement("picture");
    picture.dataset.hash = hash;
    const url = `https://cdn.discordapp.com/banners/${id}/${hash}`;
    let animated;
    if (/^a_/i.test(hash)) {
      animated = document.createElement("source");
      animated.type = "image/webp";
      animated.media = "(prefers-reduced-motion: no-preference)";
      animated.srcset = url + ".webp?size=512&animated=true";
      picture.append(animated);
    }
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.addEventListener("error", () => {
      if (animated?.parentElement === picture) animated.remove();
      else picture.remove();
    });
    image.src = url + ".png?size=512";
    picture.append(image);
    banner.prepend(picture);
    bannerPicture = picture;
  }
  renderBanner(bannerHash, accentColor);

  const controls = document.createElement("div");
  controls.className = "site-changelog-profile-controls";
  const menu = document.createElement("details");
  menu.className = "site-changelog-profile-menu";
  const menuTrigger = document.createElement("summary");
  menuTrigger.className = "site-changelog-profile-control";
  menuTrigger.setAttribute("aria-label", "Profile options");
  menuTrigger.title = "Profile options";
  menuTrigger.append(profileIcon("M5 12h.01M12 12h.01M19 12h.01"));
  menu.append(menuTrigger, profileLink("Open profile in Discord"));

  const close = document.createElement("button");
  close.type = "button";
  close.className = "site-changelog-profile-control";
  close.setAttribute("aria-label", "Close profile");
  close.title = "Close profile";
  close.append(profileIcon("m6 6 12 12M18 6 6 18"));
  close.setAttribute("autofocus", "");
  close.popoverTargetElement = popout;
  close.popoverTargetAction = "hide";
  const addFriend = profileLink("Add Friend");
  addFriend.className = "site-changelog-profile-control";
  addFriend.setAttribute("aria-label", "Add Friend in Discord");
  addFriend.title = "Add Friend in Discord";
  addFriend.replaceChildren(
    profileIcon(
      "M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0m6 1v6m-3-3h6",
    ),
  );
  controls.append(addFriend, menu, close);
  banner.append(controls);

  const identity = document.createElement("div");
  identity.className = "site-changelog-profile-identity";
  const handle = document.createElement("div");
  handle.className = "site-changelog-profile-handle";
  handle.hidden = true;
  const username = document.createElement("small");
  username.hidden = !fallbackUsername;
  if (fallbackUsername) username.textContent = `@${fallbackUsername}`;
  handle.hidden = username.hidden;
  const serverTag = document.createElement("span");
  serverTag.className = "site-changelog-profile-server-tag";
  serverTag.title = "Discord server tag";
  serverTag.hidden = true;
  const pronouns = document.createElement("small");
  pronouns.hidden = true;
  handle.append(username, serverTag, pronouns);
  const badges = document.createElement("ul");
  badges.className = "site-changelog-profile-badges";
  badges.setAttribute("aria-label", "Discord badges");
  badges.hidden = true;
  const displayName = document.createElement("h5");
  displayName.textContent = name;
  const nameColor = profileNameColors.get(id);
  if (nameColor) {
    trigger.dataset.profileNameColor = nameColor;
    displayName.dataset.profileNameColor = nameColor;
  }
  const presence = document.createElement("span");
  presence.className = "site-changelog-profile-presence";
  presence.setAttribute("role", "img");
  presence.hidden = true;
  avatar.append(presence);
  const profileGradient = bindProfileGradient(
    popout,
    content,
    avatar,
    presence,
  );
  identity.append(avatar, displayName, handle, badges);

  const bio = document.createElement("section");
  bio.className = "site-changelog-profile-bio";
  bio.hidden = true;
  const bioHeading = document.createElement("h6");
  bioHeading.textContent = "About Me";
  const bioText = document.createElement("div");
  bio.append(bioHeading, bioText);
  content.append(banner, identity, bio);

  function renderDetails(details) {
    const customization = details.customization ?? {};
    if (details.avatarUrl)
      changelogAvatar(details.avatarUrl, details.avatarDecoration, avatar);
    renderBanner(details.bannerHash, details.accentColor);
    const handleName = details.username ?? fallbackUsername;
    username.textContent = handleName ? `@${handleName}` : "";
    username.hidden = !handleName;
    const tag = details.serverTag;
    serverTag.hidden = !tag;
    if (tag) {
      serverTag.textContent = tag.label;
      if (tag.badgeUrl) {
        const icon = document.createElement("img");
        icon.alt = "";
        icon.width = icon.height = 12;
        icon.addEventListener("error", () => icon.remove(), { once: true });
        icon.src = tag.badgeUrl;
        serverTag.prepend(icon);
      }
    }
    pronouns.hidden = !customization.pronouns;
    pronouns.replaceChildren();
    if (customization.pronouns) {
      if (!username.hidden || !serverTag.hidden) pronouns.append("· ");
      pronouns.append(formatDiscordEmojis(customization.pronouns));
    }
    handle.hidden = username.hidden && serverTag.hidden && pronouns.hidden;
    bio.hidden = !customization.bio;
    bioText.replaceChildren(
      formatDiscordText(customization.bio ?? "", { inline: true }),
    );
    const flags = details.badgeFlags ?? 0;
    const items = discordProfileBadges
      .filter(([bit]) => Math.floor(flags / 2 ** bit) % 2 === 1)
      .map(([, label, iconHash]) => {
        const badge = document.createElement("li");
        badge.title = label;
        const icon = document.createElement("img");
        icon.alt = label;
        icon.width = icon.height = 22;
        icon.addEventListener(
          "error",
          () => {
            badge.textContent = label;
          },
          { once: true },
        );
        icon.src = `https://cdn.discordapp.com/badge-icons/${iconHash}.png`;
        badge.append(icon);
        return badge;
      });
    badges.replaceChildren(...items);
    badges.hidden = items.length === 0;
    profileGradient.set(customization.gradient);
  }

  let presenceRequest;
  let presenceTimer;
  function renderPresence(status) {
    const label = Object.hasOwn(discordPresenceLabels, status)
      ? discordPresenceLabels[status]
      : null;
    presence.hidden = !label;
    if (!label) return;
    presence.dataset.status = status;
    presence.title = label;
    presence.setAttribute("aria-label", `Discord status: ${label}`);
    profileGradient.alignAvatar();
  }

  async function refreshPresence(signal, initial = false) {
    let delay = 15_000;
    if (!popout.isConnected || signal.aborted) return;
    if (!document.hidden) {
      try {
        const response = await fetch(
          `/api/site-updates/profiles/${id}/presence`,
          {
            signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
          },
        );
        if (response.status === 404) {
          renderPresence(null);
          return;
        }
        if (!response.ok) throw new Error("Presence unavailable");
        const { enabled, status } = await response.json();
        if (signal.aborted) return;
        renderPresence(status);
        if (!enabled) return;
        if (initial && status == null) delay = 3500;
      } catch {
        if (signal.aborted) return;
        renderPresence(null);
      }
    }
    presenceTimer = setTimeout(() => refreshPresence(signal), delay);
  }

  let detailsRequest;
  let themeSocket;
  let themeRetry;

  function connectThemeUpdates() {
    if (themeSocket || !popout.matches(":popover-open")) return;
    const url = new URL(
      `/api/site-updates/profiles/${id}/theme`,
      location.href,
    );
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    themeSocket = socket;
    socket.addEventListener("open", loadDetails);
    socket.addEventListener("message", loadDetails);
    socket.addEventListener("close", () => {
      if (themeSocket !== socket) return;
      themeSocket = null;
      themeRetry = setTimeout(connectThemeUpdates, 5000);
    });
  }

  function loadDetails() {
    if (!popout.isConnected || !popout.matches(":popover-open")) return;
    detailsRequest?.abort();
    const request = new AbortController();
    detailsRequest = request;
    fetch(`/api/site-updates/profiles/${id}?v=3`, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
    })
      .then((response) => {
        if (!response.ok) throw new Error("Profile unavailable");
        return response.json();
      })
      .then((details) => {
        if (request.signal.aborted) return;
        renderDetails(details);
        if (details.liveGradient) connectThemeUpdates();
      })
      .catch(() => {});
  }

  popout.addEventListener("toggle", ({ newState }) => {
    presenceRequest?.abort();
    clearTimeout(presenceTimer);
    if (newState === "closed") {
      renderPresence(null);
      menu.open = false;
      detailsRequest?.abort();
      clearTimeout(themeRetry);
      const socket = themeSocket;
      themeSocket = null;
      socket?.close();
      return;
    }
    presenceRequest = new AbortController();
    refreshPresence(presenceRequest.signal, true);
    loadDetails();
  });

  const created = new Date(Number(BigInt(id) >> 22n) + 1420070400000);
  if (created.getTime() <= Date.now()) {
    const memberSince = document.createElement("section");
    memberSince.className = "site-changelog-profile-member-since";
    const label = document.createElement("h6");
    label.textContent = "Discord Member Since";
    const date = document.createElement("time");
    date.dateTime = created.toISOString().slice(0, 10);
    date.textContent = calendarDateFormat.format(created);
    memberSince.append(label, date);
    content.append(memberSince);
  }

  const actions = document.createElement("div");
  actions.className = "site-changelog-profile-actions";
  actions.append(profileLink("Message in Discord"));
  popout.append(content, actions);
  return { trigger, popout };
}

export function changelogCard({
  title,
  body,
  published_at,
  entry_date,
  author_id,
  author_display_name,
  author_avatar_url,
  author_avatar_decoration,
  author_banner_hash,
  author_accent_color,
  author_username,
  author_details,
}) {
  const article = document.createElement("article");
  article.className = "site-changelog-entry";
  const avatar = changelogAvatar(author_avatar_url, author_avatar_decoration);
  let avatarControl = avatar;
  const message = document.createElement("div");
  const byline = document.createElement("div");
  byline.className = "site-changelog-byline";
  const publisher = document.createElement("strong");
  let profile;
  if (/^\d{17,20}$/.test(author_id ?? "")) {
    const name = author_display_name || "Discord user";
    const popoutAvatar = changelogAvatar(
      author_avatar_url,
      author_avatar_decoration,
    );
    profile = changelogProfile({
      id: author_id,
      name,
      avatar: popoutAvatar,
      bannerHash: author_banner_hash,
      accentColor: author_accent_color,
      fallbackUsername: author_username,
    });
    author_details
      ?.then((details) => {
        if (!details?.avatarUrl) return;
        changelogAvatar(details.avatarUrl, details.avatarDecoration, avatar);
        changelogAvatar(
          details.avatarUrl,
          details.avatarDecoration,
          popoutAvatar,
        );
      })
      .catch(() => {});
    avatarControl = document.createElement("button");
    avatarControl.type = "button";
    avatarControl.className = "site-changelog-avatar-trigger";
    avatarControl.setAttribute("aria-label", `Open ${name}’s Discord profile`);
    avatarControl.setAttribute("aria-haspopup", "dialog");
    avatarControl.popoverTargetElement = profile.popout;
    avatarControl.append(avatar);
    publisher.append(profile.trigger);
  } else {
    publisher.textContent = "archives®";
  }
  const text = document.createElement("div");
  text.className = "site-update-text";
  text.append(formatDiscordText(body));
  byline.append(publisher);
  if (entry_date || published_at) {
    const date = document.createElement("time");
    date.dateTime = entry_date ?? published_at;
    date.textContent = (entry_date ? calendarDateFormat : dateFormat).format(
      new Date(date.dateTime),
    );
    byline.append(date);
  }
  message.append(byline);
  if (title) {
    const heading = document.createElement("h4");
    heading.append(formatDiscordText(title, { inline: true }));
    message.append(heading);
  }
  message.append(text);
  if (profile) message.append(profile.popout);
  article.append(avatarControl, message);
  return article;
}

function renderChangelog(posts) {
  const key = JSON.stringify(posts);
  if (key === renderedChangelog) return;
  document
    .querySelector(".site-changelog-profile-popout:popover-open")
    ?.hidePopover();
  entries.replaceChildren(...posts.map(changelogCard));
  floatingEntries.replaceChildren(...posts.map(changelogCard));
  changelog.hidden = floatingChangelog.hidden = posts.length === 0;
  renderedChangelog = key;
}

export async function loadSiteUpdates() {
  if (request) return;
  request = fetch("/api/site-updates", { signal: AbortSignal.timeout(5000) });
  try {
    const response = await request;
    if (!response.ok) throw new Error("Site updates unavailable");
    const data = await response.json();
    renderChangelog(data.changelog);
    renderAnnouncement(data.announcement ?? defaultAnnouncement);
    loaded = true;
  } catch {
    if (!loaded) renderAnnouncement(defaultAnnouncement);
  } finally {
    request = null;
  }
}
