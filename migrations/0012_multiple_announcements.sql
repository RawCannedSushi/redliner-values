ALTER TABLE site_updates ADD COLUMN cleared_by TEXT;

-- The old banner displayed only the latest announcement or clear marker.
UPDATE site_updates
SET cleared_by = interaction_id
WHERE kind = 'announcement'
  AND interaction_id <> (
    SELECT interaction_id FROM site_updates
    WHERE kind = 'announcement'
    ORDER BY published_at DESC, interaction_id DESC LIMIT 1
  );
