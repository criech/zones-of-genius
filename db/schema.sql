-- Zones of Genius D1 Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  mode TEXT,  -- 'deep_dive', 'daily', 'both'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  magic_token TEXT,
  token_expires DATETIME,
  session_token TEXT,
  session_expires DATETIME
);

CREATE TABLE IF NOT EXISTS responses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  zone TEXT NOT NULL,  -- 'genius', 'excellence', 'competence', 'incompetence'
  source TEXT NOT NULL,  -- 'deep_dive' or 'daily_day_N'
  content TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS summaries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,  -- 'intermediate' or 'final'
  zones_map TEXT NOT NULL,  -- JSON: activities sorted into zones
  narrative TEXT NOT NULL,  -- AI-generated narrative
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS daily_progress (
  user_id TEXT NOT NULL,
  day_number INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  responded_at DATETIME,
  PRIMARY KEY (user_id, day_number),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Index for quick lookups
CREATE INDEX IF NOT EXISTS idx_responses_user ON responses(user_id);
CREATE INDEX IF NOT EXISTS idx_summaries_user ON summaries(user_id);
CREATE INDEX IF NOT EXISTS idx_daily_progress_user ON daily_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_users_session ON users(session_token);
CREATE INDEX IF NOT EXISTS idx_users_magic ON users(magic_token);
