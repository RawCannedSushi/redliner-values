ALTER TABLE site_updates ADD COLUMN entry_date TEXT;

CREATE INDEX site_updates_changelog_date
  ON site_updates (COALESCE(entry_date, published_at) DESC, interaction_id DESC)
  WHERE kind = 'changelog';
