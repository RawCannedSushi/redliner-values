CREATE TABLE changelog_profile_fields (
  author_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('gradient', 'pronouns', 'bio')),
  value TEXT,
  interaction_id TEXT NOT NULL,
  PRIMARY KEY (author_id, field)
) WITHOUT ROWID;
