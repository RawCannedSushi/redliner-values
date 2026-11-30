const RECENT_CHANGELOG_COUNT = 20;

export async function readSiteUpdates(db) {
  const [announcements, changelog] = await db.batch([
    db.prepare(`
      SELECT body, link_url, link_text
      FROM site_updates WHERE kind = 'announcement'
      ORDER BY published_at DESC, interaction_id DESC LIMIT 1
    `),
    db
      .prepare(
        `
      SELECT title, body, published_at, entry_date, author_id, author_display_name, author_avatar_url,
             author_avatar_decoration, author_banner_hash, author_accent_color
      FROM site_updates WHERE kind = 'changelog'
      ORDER BY COALESCE(entry_date, published_at) DESC, interaction_id DESC LIMIT ?
    `,
      )
      .bind(RECENT_CHANGELOG_COUNT),
  ]);
  return {
    announcement: announcements.results[0] ?? null,
    changelog: changelog.results,
  };
}

export async function writeSiteUpdate(db, interactionId, update) {
  // Discord snowflakes carry the original command time, including on retries.
  const timestamp = Number(BigInt(interactionId) >> 22n) + 1420070400000;
  await db
    .prepare(
      `
    INSERT INTO site_updates
      (interaction_id, kind, title, body, link_url, link_text, published_at, entry_date,
       author_id, author_display_name, author_avatar_url, author_avatar_decoration,
       author_banner_hash, author_accent_color, author_username, author_badge_flags)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (interaction_id) DO NOTHING
  `,
    )
    .bind(
      interactionId,
      update.kind,
      update.title ?? null,
      update.body ?? null,
      update.linkUrl ?? null,
      update.linkText ?? null,
      new Date(timestamp).toISOString(),
      update.entryDate ?? null,
      update.author?.id ?? null,
      update.author?.displayName ?? null,
      update.author?.avatarUrl ?? null,
      update.author?.avatarDecoration ?? null,
      update.author?.bannerHash ?? null,
      update.author?.accentColor ?? null,
      update.author?.username ?? null,
      update.author?.badgeFlags ?? null,
    )
    .run();
}
