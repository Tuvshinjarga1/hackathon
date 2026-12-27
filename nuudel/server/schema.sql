-- One number per day and kind of event. No row says anything about a person.
CREATE TABLE IF NOT EXISTS counts (
  day   TEXT    NOT NULL, -- in Ulaanbaatar, such as 2026-12-27
  event TEXT    NOT NULL, -- see EVENTS in worker.mjs
  n     INTEGER NOT NULL,
  PRIMARY KEY (day, event)
) WITHOUT ROWID;
