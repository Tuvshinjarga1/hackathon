-- One number per day and kind of event. No row says anything about a person.
CREATE TABLE IF NOT EXISTS counts (
  day   TEXT    NOT NULL, -- in Ulaanbaatar, such as 2026-12-27
  event TEXT    NOT NULL, -- see EVENTS in worker.mjs
  n     INTEGER NOT NULL,
  PRIMARY KEY (day, event)
) WITHOUT ROWID;


-- What players write in the game. Only the words and where in the game they were written:
-- no name, address or anything else about who wrote them.
CREATE TABLE IF NOT EXISTS feedback (
  id     INTEGER PRIMARY KEY,
  at     INTEGER NOT NULL, -- milliseconds since 1970
  day    TEXT    NOT NULL, -- in Ulaanbaatar, to stop a flood
  text   TEXT    NOT NULL,
  lang   TEXT    NOT NULL, -- mn, en
  look   INTEGER NOT NULL, -- 1, 2
  screen TEXT    NOT NULL, -- title, choose, moving, camp, report, end
  turn   INTEGER           -- 0 to 11, empty before a game
);
CREATE INDEX IF NOT EXISTS feedback_day ON feedback (day);
