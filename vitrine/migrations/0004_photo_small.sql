-- A photo comes in two sizes: the large one for the profile, and a small one for the wall. Empty: only the large one.
ALTER TABLE photos ADD COLUMN small TEXT NOT NULL DEFAULT '';
ALTER TABLE photos ADD COLUMN small_type TEXT NOT NULL DEFAULT '';
