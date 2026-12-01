import { clearAnnouncement, writeSiteUpdate } from "./site-updates.js";
import {
  discordAvatarDetails,
  discordProfileDetails,
  hasChangelogAuthor,
  writeChangelogProfileField,
} from "./discord-profile.js";

const snowflake = /^\d{17,20}$/;
const publicKeyHex = /^[a-f0-9]{64}$/i;
const signatureHex = /^[a-f0-9]{128}$/i;
const maxRequestBytes = 64 * 1024;
const encoder = new TextEncoder();

function hexBytes(hex) {
  return Uint8Array.from(hex.match(/../g), (byte) => Number.parseInt(byte, 16));
}

function privateReply(content) {
  return Response.json({ type: 4, data: { content, flags: 64 } });
}

function textOption(name, description, maxLength, required = false) {
  return { type: 3, name, description, max_length: maxLength, required };
}

const announcementText = textOption(
  "text",
  "Text for the website banner",
  500,
  true,
);
const link = textOption("link", "Optional HTTPS link", 500);
const linkLabel = textOption("link-label", "Label for the link", 60);
const announcementId = textOption(
  "id",
  "Announcement ID from its Discord post",
  20,
  true,
);
const changelogTitle = textOption(
  "title",
  "Short title for the update",
  100,
  true,
);
const changelogText = textOption(
  "text",
  "What changed on the website",
  1800,
  true,
);
const changelogDate = textOption(
  "date",
  "Original update date in YYYY-MM-DD",
  10,
);
const profileFields = {
  gradient: textOption(
    "colors",
    "Two hex colors, e.g. #ed78ad #4124bb",
    32,
    true,
  ),
  pronouns: textOption(
    "text",
    "Pronouns to display beside your username",
    40,
    true,
  ),
  bio: textOption("text", "About Me text for your public profile", 190, true),
};
const profileFieldChoices = Object.keys(profileFields).map((field) => ({
  name: field,
  value: field,
}));

export const discordCommands = [
  {
    name: "announce",
    description: "Manage the website announcement banner",
    default_member_permissions: "0",
    options: [
      {
        type: 1,
        name: "set",
        description: "Add an announcement to the website carousel",
        options: [announcementText, link, linkLabel],
      },
      {
        type: 1,
        name: "clear",
        description: "Remove one website announcement by ID",
        options: [announcementId],
      },
    ],
  },
  {
    name: "changelog",
    description: "Publish an entry in the website changelog",
    default_member_permissions: "0",
    options: [changelogTitle, changelogText, changelogDate],
  },
  {
    name: "presence",
    description:
      "Manage your live Discord status on the public website changelog",
    options: [
      {
        type: 5,
        name: "show",
        description:
          "Let website visitors see if you're online, idle, busy, or offline",
        required: true,
      },
    ],
  },
  {
    name: "profile",
    description: "Customize your public profile on the website changelog",
    options: [
      ...Object.entries(profileFields).map(([name, option]) => ({
        type: 1,
        name,
        description: `Set your profile ${name} on the website`,
        options: [option],
      })),
      {
        type: 1,
        name: "clear",
        description: "Remove one of your website profile customizations",
        options: [
          {
            type: 3,
            name: "field",
            description: "What to remove",
            required: true,
            choices: profileFieldChoices,
          },
        ],
      },
    ],
  },
];

function optionValue(options, { name, max_length }) {
  const value = options?.find((option) => option.name === name)?.value;
  return typeof value === "string" && value.length <= max_length
    ? value.trim()
    : "";
}

async function updateChangelogProfile(interaction, env, ctx) {
  const db = env.DB;
  const id = interaction.member?.user?.id;
  if (!snowflake.test(id ?? ""))
    return privateReply("Discord user unavailable.");
  const action = interaction.data.options?.[0];
  const clearing = action?.name === "clear";
  const field = clearing
    ? action.options?.find(({ name }) => name === "field")?.value
    : action?.name;
  if (!Object.hasOwn(profileFields, field))
    return privateReply("Choose gradient, pronouns, or bio.");

  let value = clearing
    ? null
    : optionValue(action.options, profileFields[field]);
  if (!clearing && !value)
    return privateReply("Enter a value within the field’s character limit.");
  if (!clearing && field === "gradient") {
    const colors = value.match(
      /^(#?[a-f0-9]{6})(?:\s*,\s*|\s+)(#?[a-f0-9]{6})$/i,
    );
    if (!colors)
      return privateReply(
        "Enter two six-digit hex colors, like `#ed78ad #4124bb`.",
      );
    value = JSON.stringify({
      primary: colors[1],
      accent: colors[2],
    });
  }

  try {
    if (!(await hasChangelogAuthor(db, id)))
      return privateReply(
        "Post a changelog entry before customizing your website profile.",
      );
    await writeChangelogProfileField(db, id, field, value, interaction.id);
  } catch {
    return privateReply(
      "Couldn't save your website profile. Please try again.",
    );
  }
  if (field === "gradient" && env.PROFILE_THEME_UPDATES) {
    ctx.waitUntil(
      env.PROFILE_THEME_UPDATES.getByName(id)
        .notify()
        .catch(() => {
          console.warn("Could not broadcast the profile gradient update.");
        }),
    );
  }
  return privateReply(
    clearing
      ? `Removed your ${field} customization from your public website profile.`
      : `Saved your ${field} to your public website profile.`,
  );
}

function getUpdate(data) {
  if (data?.name === "changelog") {
    const title = optionValue(data.options, changelogTitle);
    const body = optionValue(data.options, changelogText);
    const entryDate = data.options?.some(
      ({ name }) => name === changelogDate.name,
    )
      ? optionValue(data.options, changelogDate)
      : null;
    return title && body ? { kind: "changelog", title, body, entryDate } : null;
  }
  if (data?.name !== "announce") return null;
  const action = data.options?.[0];
  if (action?.name === "clear")
    return {
      kind: "announcement",
      clearId: optionValue(action.options, announcementId),
    };
  if (action?.name !== "set") return null;

  const body = optionValue(action.options, announcementText);
  const linkUrl = optionValue(action.options, link);
  const linkText = optionValue(action.options, linkLabel);
  if (!body || (linkText && !linkUrl)) return null;
  if (!linkUrl) return { kind: "announcement", body };

  const url = URL.parse(linkUrl);
  if (!url || url.protocol !== "https:" || url.username || url.password)
    return null;
  return {
    kind: "announcement",
    body,
    linkUrl: url.href,
    linkText: linkText || "Learn more",
  };
}

function announcementReply(
  id,
  { body, link_url, link_text, linkUrl, linkText },
  status,
) {
  const url = link_url ?? linkUrl;
  const label = link_text ?? linkText;
  const linkLine = url ? `\n${label || "Link"} · <${url}>` : "";
  return Response.json({
    type: 4,
    data: {
      content: `**Website announcement ${status}** · ID \`${id}\`\n\n${body}${linkLine}`,
      allowed_mentions: { parse: [] },
      flags: 4,
    },
  });
}

function validEntryDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-"))
    return false;
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

async function verifiedInteraction(request, publicKey) {
  const signature = request.headers.get("X-Signature-Ed25519") ?? "";
  const timestamp = request.headers.get("X-Signature-Timestamp") ?? "";
  if (!signatureHex.test(signature) || !/^\d{10,11}$/.test(timestamp))
    return null;
  if (Math.abs(Date.now() - Number(timestamp) * 1000) > 5 * 60 * 1000)
    return null;
  if (Number(request.headers.get("Content-Length")) > maxRequestBytes)
    return null;

  const body = new Uint8Array(await request.arrayBuffer());
  if (body.length > maxRequestBytes) return null;
  const prefix = encoder.encode(timestamp);
  const signed = new Uint8Array(prefix.length + body.length);
  signed.set(prefix);
  signed.set(body, prefix.length);
  const key = await crypto.subtle.importKey(
    "raw",
    hexBytes(publicKey),
    "Ed25519",
    false,
    ["verify"],
  );
  if (
    !(await crypto.subtle.verify("Ed25519", key, hexBytes(signature), signed))
  )
    return null;
  return JSON.parse(new TextDecoder().decode(body));
}

function changelogAuthor(user) {
  if (!snowflake.test(user?.id ?? "")) return null;

  const { id, global_name } = user;
  const displayName =
    typeof global_name === "string" ? global_name.trim() || null : null;
  return {
    id,
    displayName,
    ...discordAvatarDetails(user),
    ...discordProfileDetails(user),
  };
}

export async function handleDiscordInteraction(request, env, ctx) {
  if (request.method !== "POST") {
    return new Response("Use POST.", {
      status: 405,
      headers: { Allow: "POST" },
    });
  }
  const {
    DISCORD_PUBLIC_KEY,
    DISCORD_GUILD_ID,
    DISCORD_CHANNEL_ID,
    DISCORD_STAFF_ROLE_ID,
  } = env;
  if (!publicKeyHex.test(DISCORD_PUBLIC_KEY ?? "")) {
    return new Response("Not found.", { status: 404 });
  }
  const interaction = await verifiedInteraction(
    request,
    DISCORD_PUBLIC_KEY,
  ).catch(() => null);
  if (!interaction)
    return new Response("Invalid Discord request.", { status: 401 });
  if (interaction.type === 1) return Response.json({ type: 1 });
  if (interaction.type !== 2 || !snowflake.test(interaction.id ?? "")) {
    return privateReply("Unsupported Discord command.");
  }
  const inCommandChannel =
    [DISCORD_GUILD_ID, DISCORD_CHANNEL_ID].every((id) =>
      snowflake.test(id ?? ""),
    ) &&
    interaction.guild_id === DISCORD_GUILD_ID &&
    (interaction.channel?.id ?? interaction.channel_id) === DISCORD_CHANNEL_ID;
  const isStaff =
    inCommandChannel &&
    snowflake.test(DISCORD_STAFF_ROLE_ID ?? "") &&
    interaction.member?.roles?.includes(DISCORD_STAFF_ROLE_ID);
  if (interaction.data?.name === "profile") {
    if (!inCommandChannel)
      return privateReply(
        "Use this command in the designated website channel.",
      );
    return updateChangelogProfile(interaction, env, ctx);
  }
  if (interaction.data?.name === "presence") {
    const id = interaction.member?.user?.id;
    const show = interaction.data.options?.find(
      ({ name }) => name === "show",
    )?.value;
    if (
      !snowflake.test(id ?? "") ||
      interaction.guild_id !== DISCORD_GUILD_ID ||
      typeof show !== "boolean" ||
      (show && !isStaff)
    )
      return privateReply(
        "Use the website staff channel to share your status. You can turn sharing off in any channel on this server.",
      );
    if (!env.DISCORD_PRESENCE || !env.DISCORD_BOT_TOKEN)
      return privateReply(
        "Discord status sharing is unavailable on the website.",
      );
    try {
      if (show && !(await hasChangelogAuthor(env.DB, id)))
        return privateReply(
          "Post a changelog entry before sharing your status.",
        );
      const presence = env.DISCORD_PRESENCE.getByName("changelog");
      const sharing = await presence.setSharing(id, show, interaction.id);
      return privateReply(
        sharing
          ? "Your live Discord status can now appear on your public website changelog profile. Use `/presence show:False` to turn it off."
          : "Your live Discord status is hidden from the website changelog.",
      );
    } catch {
      return privateReply(
        "Couldn't save your status preference. Please try again.",
      );
    }
  }
  if (!isStaff) {
    return privateReply(
      "Use this command in the designated channel with the website staff role.",
    );
  }
  const update = getUpdate(interaction.data);
  if (!update)
    return privateReply(
      "Check the text fields and use an HTTPS address for any announcement link.",
    );
  if (update.kind === "changelog") {
    if (update.entryDate !== null && !validEntryDate(update.entryDate))
      return privateReply(
        "Enter a real date in YYYY-MM-DD format, like `2026-11-18`.",
      );
    update.author = changelogAuthor(interaction.member.user);
  }

  try {
    if (update.clearId !== undefined) {
      if (!snowflake.test(update.clearId))
        return privateReply(
          "Enter the announcement ID shown in its Discord post.",
        );
      const removed = await clearAnnouncement(
        env.DB,
        update.clearId,
        interaction.id,
      );
      return removed
        ? announcementReply(update.clearId, removed, "cleared")
        : privateReply(
            "That announcement ID is already cleared or could not be found.",
          );
    }
    await writeSiteUpdate(env.DB, interaction.id, update);
  } catch (error) {
    console.error("Could not save the site update", error.message);
    return privateReply("Couldn't save the website update. Please try again.");
  }
  if (update.kind === "changelog")
    return privateReply("Changelog entry published to the website.");
  return announcementReply(interaction.id, update, "published");
}
