CREATE TABLE IF NOT EXISTS subscriptions (
  endpoint TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  family_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  reminders_on INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subs_family ON subscriptions (family_id, uid);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  for_uid TEXT NOT NULL,
  text TEXT NOT NULL,
  at INTEGER NOT NULL,
  repeat TEXT NOT NULL DEFAULT 'none',
  from_uid TEXT,
  from_name TEXT
);
CREATE INDEX IF NOT EXISTS idx_reminders_at ON reminders (at);

-- Item translations, shared by everyone (each word is translated only once).
CREATE TABLE IF NOT EXISTS translations (
  key TEXT PRIMARY KEY,
  result TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Stops one account sending a flood of notifications (per hour).
CREATE TABLE IF NOT EXISTS rate_limits (
  uid TEXT NOT NULL,
  hour INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, hour)
);
