CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  banned INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX identities_account ON identities(account_id);
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  alg INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX passkeys_account ON passkeys(account_id);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_account ON sessions(account_id);
CREATE INDEX sessions_expires ON sessions(expires);
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  data TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX challenges_expires ON challenges(expires);
-- state: public, hidden (by its owner), review (by three reports), blocked (by Melodraft)
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  city TEXT NOT NULL,
  online INTEGER NOT NULL,
  phrase TEXT NOT NULL,
  lang TEXT NOT NULL,
  sleeve TEXT NOT NULL,
  links TEXT NOT NULL,
  photo TEXT,
  state TEXT NOT NULL,
  search TEXT NOT NULL,
  published INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  stars INTEGER NOT NULL DEFAULT 0,
  hot REAL NOT NULL
);
CREATE INDEX profiles_hot ON profiles(state, hot DESC);
CREATE INDEX profiles_stars ON profiles(state, stars DESC, published DESC);
CREATE INDEX profiles_new ON profiles(state, published DESC);
CREATE TABLE photos (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  bytes TEXT NOT NULL
);
CREATE TABLE stars (
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  voter TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (profile_id, voter)
) WITHOUT ROWID;
CREATE INDEX stars_voter ON stars(voter);
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  detail TEXT NOT NULL,
  reporter TEXT NOT NULL,
  ip TEXT,
  created INTEGER NOT NULL,
  settled INTEGER
);
CREATE INDEX reports_profile ON reports(profile_id, settled);
CREATE TABLE limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  until INTEGER NOT NULL
);
CREATE INDEX limits_until ON limits(until);
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
