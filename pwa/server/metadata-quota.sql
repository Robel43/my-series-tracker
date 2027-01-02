-- Dedicated metadata quota database. No titles, artwork, history or ratings.
CREATE TABLE IF NOT EXISTS metadata_quota (
  bucket TEXT PRIMARY KEY NOT NULL,
  used INTEGER NOT NULL CHECK (used >= 0),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS metadata_quota_expiry ON metadata_quota(expires_at);
