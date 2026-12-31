-- How many people opened each profile, and how many opened one of its links, by day: only totals, never who.
CREATE TABLE visits (
  profile_id TEXT NOT NULL,
  day INTEGER NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile_id, day)
) WITHOUT ROWID;
CREATE INDEX visits_day ON visits(day);
