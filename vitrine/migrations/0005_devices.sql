-- Which browsers ("b:", a drawn number) and devices ("d:", a code of the connection and the browser together) an account was
-- used in, so that whoever signs out is not somebody new for the stars.
CREATE TABLE devices (
  code TEXT NOT NULL,
  account_id TEXT NOT NULL,
  seen INTEGER NOT NULL,
  PRIMARY KEY (code, account_id)
) WITHOUT ROWID;
CREATE INDEX devices_account ON devices(account_id);
CREATE INDEX devices_seen ON devices(seen);
-- The device a star came from, forgotten after 30 days.
ALTER TABLE stars ADD COLUMN device TEXT;
