CREATE TABLE device_notification_readiness (
  session_id TEXT PRIMARY KEY REFERENCES device_sessions(id),
  permission TEXT NOT NULL CHECK(permission IN ('default','granted','denied','unsupported','unknown')),
  checked_at INTEGER NOT NULL,
  opted_out INTEGER NOT NULL DEFAULT 0 CHECK(opted_out IN (0,1))
);

CREATE TABLE expired_push_endpoints (
  digest TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX expired_push_endpoints_expiry ON expired_push_endpoints(expires_at);
