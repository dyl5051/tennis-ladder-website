const path = require("path");
const express = require("express");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 8080;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "data.sqlite");

const db = new sqlite3.Database(DB_PATH);

db.serialize(() => {
  db.run("PRAGMA foreign_keys = ON");
  db.run(`
    CREATE TABLE IF NOT EXISTS participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      winner_id INTEGER NOT NULL,
      loser_id INTEGER NOT NULL,
      score TEXT NOT NULL,
      played_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (winner_id) REFERENCES participants(id) ON DELETE CASCADE,
      FOREIGN KEY (loser_id) REFERENCES participants(id) ON DELETE CASCADE,
      CHECK (winner_id <> loser_id)
    )
  `);
});

app.use(express.json());
app.use(express.static(__dirname));

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onResult(err) {
      if (err) return reject(err);
      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function normalizeName(name) {
  return String(name || "").trim().replace(/\s+/g, " ");
}

async function readState() {
  const participants = await all(
    `SELECT id, name FROM participants ORDER BY lower(name) ASC`
  );

  const matches = await all(
    `
      SELECT
        m.id,
        m.winner_id AS winnerId,
        m.loser_id AS loserId,
        w.name AS winnerName,
        l.name AS loserName,
        m.score,
        m.played_at AS playedAt
      FROM matches m
      JOIN participants w ON w.id = m.winner_id
      JOIN participants l ON l.id = m.loser_id
      ORDER BY datetime(m.played_at) DESC, m.id DESC
    `
  );

  return { participants, matches };
}

app.get("/api/state", async (req, res) => {
  try {
    const state = await readState();
    res.json(state);
  } catch (error) {
    res.status(500).json({ error: "Failed to read state." });
  }
});

app.post("/api/participants", async (req, res) => {
  const name = normalizeName(req.body?.name);
  if (!name) {
    return res.status(400).json({ error: "Name is required." });
  }

  try {
    const result = await run(`INSERT INTO participants (name) VALUES (?)`, [name]);
    const participant = await get(`SELECT id, name FROM participants WHERE id = ?`, [result.id]);
    return res.status(201).json(participant);
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      return res.status(409).json({ error: "That player already exists." });
    }
    return res.status(500).json({ error: "Failed to add participant." });
  }
});

app.delete("/api/participants/:id", async (req, res) => {
  const participantId = Number(req.params.id);
  if (!Number.isInteger(participantId) || participantId <= 0) {
    return res.status(400).json({ error: "Invalid participant ID." });
  }

  try {
    const result = await run(`DELETE FROM participants WHERE id = ?`, [participantId]);
    if (!result.changes) {
      return res.status(404).json({ error: "Participant not found." });
    }
    return res.status(204).end();
  } catch (error) {
    return res.status(500).json({ error: "Failed to remove participant." });
  }
});

app.post("/api/matches", async (req, res) => {
  const winnerId = Number(req.body?.winnerId);
  const loserId = Number(req.body?.loserId);
  const score = String(req.body?.score || "").trim();

  if (!Number.isInteger(winnerId) || !Number.isInteger(loserId) || !score) {
    return res.status(400).json({ error: "winnerId, loserId, and score are required." });
  }

  if (winnerId === loserId) {
    return res.status(400).json({ error: "Winner and loser must be different players." });
  }

  try {
    const winner = await get(`SELECT id FROM participants WHERE id = ?`, [winnerId]);
    const loser = await get(`SELECT id FROM participants WHERE id = ?`, [loserId]);

    if (!winner || !loser) {
      return res.status(400).json({ error: "Winner and loser must be valid participants." });
    }

    const result = await run(
      `INSERT INTO matches (winner_id, loser_id, score) VALUES (?, ?, ?)`,
      [winnerId, loserId, score]
    );

    const match = await get(
      `
      SELECT
        m.id,
        m.winner_id AS winnerId,
        m.loser_id AS loserId,
        w.name AS winnerName,
        l.name AS loserName,
        m.score,
        m.played_at AS playedAt
      FROM matches m
      JOIN participants w ON w.id = m.winner_id
      JOIN participants l ON l.id = m.loser_id
      WHERE m.id = ?
      `,
      [result.id]
    );

    return res.status(201).json(match);
  } catch (error) {
    return res.status(500).json({ error: "Failed to add match." });
  }
});

app.delete("/api/matches/:id", async (req, res) => {
  const matchId = Number(req.params.id);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    return res.status(400).json({ error: "Invalid match ID." });
  }

  try {
    const result = await run(`DELETE FROM matches WHERE id = ?`, [matchId]);
    if (!result.changes) {
      return res.status(404).json({ error: "Match not found." });
    }
    return res.status(204).end();
  } catch (error) {
    return res.status(500).json({ error: "Failed to remove match." });
  }
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Tennis ladder server running on http://localhost:${PORT}`);
});
