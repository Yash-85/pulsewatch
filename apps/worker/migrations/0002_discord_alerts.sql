-- Per-workspace alert channel settings (Discord Webhooks, etc.)
CREATE TABLE IF NOT EXISTS workspace_alert_settings (
  workspace_id TEXT PRIMARY KEY,
  discord_webhook_url TEXT,
  discord_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
