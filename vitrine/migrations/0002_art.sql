-- The drawing of a profile with no photo; empty is the first one of its kind.
ALTER TABLE profiles ADD COLUMN art TEXT NOT NULL DEFAULT '';
