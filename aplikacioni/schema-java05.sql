CREATE TABLE IF NOT EXISTS profilet (
  github_id TEXT PRIMARY KEY,
  emri TEXT NOT NULL,
  roli TEXT NOT NULL DEFAULT 'udhetar' CHECK (roli IN ('udhetar', 'shofer'))
);

ALTER TABLE udhetimet ADD COLUMN IF NOT EXISTS shofer_id TEXT REFERENCES profilet(github_id);

INSERT INTO profilet (github_id, emri, roli)
VALUES ('DEMO-SHOFER-2', 'Shofer demonstrues', 'shofer')
ON CONFLICT (github_id) DO NOTHING;

UPDATE udhetimet SET shofer_id = 'DEMO-SHOFER-2' WHERE id = '1' AND shofer_id IS NULL;

-- Për të caktuar shoferin e udhëtimit 2, ndiqni hapin 6 në AUTH_SETUP.md
-- me ID-në që shfaq paneli pas hyrjes në GitHub.
