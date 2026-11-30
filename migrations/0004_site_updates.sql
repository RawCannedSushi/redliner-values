CREATE TABLE site_updates (
  interaction_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('announcement', 'changelog')),
  title TEXT,
  body TEXT,
  link_url TEXT,
  link_text TEXT,
  published_at TEXT NOT NULL
);

CREATE INDEX site_updates_recent
  ON site_updates (kind, published_at DESC, interaction_id DESC);
