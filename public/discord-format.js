const emojiName = "[A-Za-z0-9_]{1,32}";
const emojiId = String.raw`\d{17,20}`;
const emojiMarkup = `<a?:${emojiName}:${emojiId}>`;
const emojiToken = `<(?<animated>a?):(?<emojiName>${emojiName}):(?<emojiId>${emojiId})>`;
const emojiPattern = new RegExp(
  String.raw`\\(?<escape>${emojiMarkup})|${emojiToken}`,
  "g",
);
const inlinePattern = new RegExp(
  [
    String.raw`\\(?<escape>${emojiMarkup}|[\\*_~\`|[\]()#<>.-])`,
    "(?<ticks>`+)(?<code>[^\\n]+?)\\k<ticks>(?!`)",
    String.raw`\[(?<label>[^\]\n]+)\]\((?<href>[^\s()]+)\)`,
    emojiToken,
    String.raw`(?<marker>\*\*\*|\*\*|__|~~|\|\||\*|_)(?=\S)(?<content>(?:${emojiMarkup}|(?!${emojiMarkup})[^\n])+?)(?<=\S)\k<marker>`,
  ].join("|"),
  "g",
);
const inlineTags = {
  "**": "strong",
  "*": "em",
  _: "em",
  __: "u",
  "~~": "s",
};

function customEmoji({ emojiName, emojiId, animated }) {
  const url = `https://cdn.discordapp.com/emojis/${emojiId}`;
  const icon = document.createElement("img");
  icon.className = "site-discord-emoji";
  icon.alt = icon.title = `:${emojiName}:`;
  icon.width = icon.height = 20;
  icon.loading = "lazy";
  icon.decoding = "async";

  let picture;
  let motionSource;
  if (animated) {
    picture = document.createElement("picture");
    motionSource = document.createElement("source");
    motionSource.type = "image/webp";
    motionSource.media = "(prefers-reduced-motion: no-preference)";
    motionSource.srcset = `${url}.webp?size=64&animated=true`;
    picture.append(motionSource, icon);
  }
  icon.addEventListener("error", () => {
    if (motionSource?.parentElement) motionSource.remove();
    else (picture ?? icon).replaceWith(icon.alt);
  });
  icon.src = `${url}.png?size=64`;
  return picture ?? icon;
}

export function formatDiscordEmojis(value) {
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const match of value.matchAll(emojiPattern)) {
    fragment.append(
      value.slice(cursor, match.index),
      match.groups.escape ?? customEmoji(match.groups),
    );
    cursor = match.index + match[0].length;
  }
  fragment.append(value.slice(cursor));
  return fragment;
}

function concealedSpoiler() {
  const spoiler = document.createElement("span");
  spoiler.className = "site-update-spoiler";
  spoiler.tabIndex = 0;
  spoiler.setAttribute("role", "button");
  spoiler.setAttribute("aria-label", "Reveal spoiler");

  const content = document.createElement("span");
  content.inert = true;
  spoiler.append(content);

  function reveal() {
    spoiler.classList.add("is-revealed");
    spoiler.removeAttribute("tabindex");
    spoiler.removeAttribute("role");
    spoiler.removeAttribute("aria-label");
    content.inert = false;
    spoiler.removeEventListener("click", reveal);
    spoiler.removeEventListener("keydown", activate);
  }

  function activate(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    reveal();
  }

  spoiler.addEventListener("click", reveal);
  spoiler.addEventListener("keydown", activate);
  return { spoiler, content };
}

function appendInline(parent, value, allowLinks = true, depth = 0) {
  if (depth >= 8) {
    parent.append(value);
    return;
  }
  let cursor = 0;
  for (const match of value.matchAll(inlinePattern)) {
    const [raw] = match;
    const { escape, ticks, code, label, href, emojiId, marker, content } =
      match.groups;
    parent.append(value.slice(cursor, match.index));
    cursor = match.index + raw.length;
    if (escape) {
      parent.append(escape);
    } else if (ticks) {
      const node = document.createElement("code");
      node.textContent = code;
      parent.append(node);
    } else if (emojiId) {
      parent.append(customEmoji(match.groups));
    } else if (label) {
      let url;
      try {
        url = new URL(href);
      } catch {}
      if (
        !allowLinks ||
        url?.protocol !== "https:" ||
        url.username ||
        url.password
      ) {
        parent.append(raw);
        continue;
      }
      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      appendInline(link, label, false, depth + 1);
      parent.append(link);
    } else if (marker === "||" && allowLinks) {
      const { spoiler, content: concealed } = concealedSpoiler();
      appendInline(concealed, content, true, depth + 1);
      parent.append(spoiler);
    } else if (marker === "||") {
      parent.append(raw);
    } else {
      const node = document.createElement(
        marker === "***" ? "strong" : inlineTags[marker],
      );
      const target =
        marker === "***"
          ? node.appendChild(document.createElement("em"))
          : node;
      appendInline(target, content, allowLinks, depth + 1);
      parent.append(node);
    }
  }
  parent.append(value.slice(cursor));
}

export function formatDiscordText(value, { inline = false } = {}) {
  const fragment = document.createDocumentFragment();
  if (inline) {
    appendInline(fragment, value);
    return fragment;
  }
  const lines = value.split(/\r?\n/);
  let list;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (/^```[\w+-]*\s*$/.test(line)) {
      const end = lines.findIndex(
        (next, i) => i > index && /^```\s*$/.test(next),
      );
      if (end >= 0) {
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = lines.slice(index + 1, end).join("\n");
        pre.append(code);
        fragment.append(pre);
        list = null;
        index = end;
        continue;
      }
    }
    const item = line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.+)/);
    if (item) {
      const tag = item[2] ? "ol" : "ul";
      if (list?.localName !== tag) {
        list = document.createElement(tag);
        if (item[2]) list.start = Number(item[2]);
        fragment.append(list);
      }
      const li = document.createElement("li");
      appendInline(li, item[3]);
      list.append(li);
      continue;
    }
    list = null;
    const quote = line.match(/^(>>>|>)\s+(.*)/);
    const heading = line.match(/^(#{1,3}|-#)\s+(.*)/);
    if (quote || heading) {
      const node = document.createElement(quote ? "blockquote" : "div");
      if (heading?.[1] === "-#") {
        node.className = "site-update-subtext";
      } else if (heading) {
        node.className = "site-update-heading";
        node.dataset.level = String(heading[1].length);
      }
      const content = (quote || heading)[2];
      if (quote?.[1] === ">>>") {
        appendInline(node, [content, ...lines.slice(index + 1)].join("\n"));
        index = lines.length;
      } else {
        appendInline(node, content);
      }
      fragment.append(node);
    } else {
      appendInline(fragment, line);
      if (index < lines.length - 1) fragment.append("\n");
    }
  }
  return fragment;
}
