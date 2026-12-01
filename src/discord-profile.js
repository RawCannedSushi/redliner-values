import {
  ART_CONTEST_HOST,
  ART_CONTEST_PARTICIPANTS,
  ART_CONTEST_WINNERS,
} from "../public/settings.js";

const contestProfiles = new Map([
  [ART_CONTEST_HOST.id, ART_CONTEST_HOST.username],
  ...Object.entries(ART_CONTEST_PARTICIPANTS).map(([username, id]) => [
    id,
    username,
  ]),
]);

export function contestProfileUsername(id) {
  return contestProfiles.get(id);
}

export function discordAvatarDetails(user) {
  const { id, avatar, discriminator } = user;
  const defaultIndex =
    discriminator && discriminator !== "0"
      ? Number(discriminator) % 5
      : Number((BigInt(id) >> 22n) % 6n);
  const avatarUrl = /^(a_)?[a-f0-9]{32}$/i.test(avatar ?? "")
    ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
  const decoration = user.avatar_decoration_data?.asset;
  return {
    avatarUrl,
    avatarDecoration: /^(a_)?[a-f0-9]{32}$/i.test(decoration ?? "")
      ? decoration
      : null,
  };
}

export function discordProfileDetails(user) {
  const { username, banner, accent_color, public_flags } = user;
  return {
    username:
      typeof username === "string" && username.length <= 32
        ? username.trim() || null
        : null,
    bannerHash: /^(a_)?[a-f0-9]{32}$/i.test(banner ?? "") ? banner : null,
    accentColor:
      Number.isInteger(accent_color) &&
      accent_color >= 0 &&
      accent_color <= 0xffffff
        ? accent_color
        : null,
    badgeFlags:
      Number.isSafeInteger(public_flags) && public_flags >= 0
        ? public_flags
        : null,
  };
}

function discordServerTag(primaryGuild) {
  if (primaryGuild?.identity_enabled !== true) return null;
  const { tag, badge, identity_guild_id: guildId } = primaryGuild;
  const label = typeof tag === "string" ? tag.trim() : "";
  if (!label || [...label].length > 4) return null;

  const badgeUrl =
    typeof guildId === "string" &&
    /^\d{17,20}$/.test(guildId) &&
    typeof badge === "string" &&
    /^[a-f0-9]{32}$/i.test(badge)
      ? `https://cdn.discordapp.com/guild-tag-badges/${guildId}/${badge}.png?size=32`
      : null;
  return { label, badgeUrl };
}

export async function hasChangelogAuthor(db, id) {
  return Boolean(
    await db
      .prepare(
        "SELECT 1 FROM site_updates WHERE kind = 'changelog' AND author_id = ? LIMIT 1",
      )
      .bind(id)
      .first(),
  );
}

export async function writeChangelogProfileField(
  db,
  id,
  field,
  value,
  interactionId,
) {
  await db
    .prepare(
      `
    INSERT INTO changelog_profile_fields (author_id, field, value, interaction_id)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (author_id, field) DO UPDATE SET
      value = excluded.value, interaction_id = excluded.interaction_id
    WHERE (length(excluded.interaction_id), excluded.interaction_id) >
      (length(changelog_profile_fields.interaction_id), changelog_profile_fields.interaction_id)
  `,
    )
    .bind(id, field, value, interactionId)
    .run();
}

export async function readChangelogProfileFields(db, id) {
  const { results } = await db
    .prepare(
      "SELECT field, value FROM changelog_profile_fields WHERE author_id = ? AND value IS NOT NULL",
    )
    .bind(id)
    .all();
  const { gradient, pronouns, bio } = Object.fromEntries(
    results.map(({ field, value }) => [field, value]),
  );
  return {
    gradient: gradient ? JSON.parse(gradient) : null,
    pronouns: pronouns ?? null,
    bio: bio ?? null,
  };
}

async function fetchDiscordUser(env, id) {
  if (!env.DISCORD_BOT_TOKEN) return null;
  try {
    const response = await fetch(`https://discord.com/api/v10/users/${id}`, {
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    return user.id === id ? user : null;
  } catch {
    return null;
  }
}

export async function readContestWinnerAvatars(env) {
  const avatars = await Promise.all(
    Object.values(ART_CONTEST_WINNERS).map(async (id) => {
      const user = await fetchDiscordUser(env, id);
      return [id, discordAvatarDetails(user ?? { id }).avatarUrl];
    }),
  );
  return Object.fromEntries(avatars);
}

export async function readChangelogProfile(env, id) {
  const contestUsername = contestProfileUsername(id);
  const saved =
    (await env.DB.prepare(
      `
    SELECT author_username AS username, author_banner_hash AS bannerHash,
           author_accent_color AS accentColor, author_badge_flags AS badgeFlags
    FROM site_updates WHERE kind = 'changelog' AND author_id = ?
    ORDER BY published_at DESC, interaction_id DESC LIMIT 1
  `,
    )
      .bind(id)
      .first()) ?? (contestUsername ? { username: contestUsername } : null);
  if (!saved) return saved;
  const user = await fetchDiscordUser(env, id);
  if (!user) return saved;
  const details = discordProfileDetails(user);
  return {
    username: details.username ?? saved.username,
    bannerHash: Object.hasOwn(user, "banner")
      ? details.bannerHash
      : saved.bannerHash,
    accentColor: Object.hasOwn(user, "accent_color")
      ? details.accentColor
      : saved.accentColor,
    badgeFlags: details.badgeFlags ?? saved.badgeFlags,
    serverTag: discordServerTag(user.primary_guild),
    ...discordAvatarDetails(user),
  };
}
