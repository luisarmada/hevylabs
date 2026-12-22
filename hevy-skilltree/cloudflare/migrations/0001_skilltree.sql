-- Only keyed identifiers, random lock owners, counts and expiry times are plaintext.
CREATE TABLE flows (id TEXT PRIMARY KEY, state TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE accounts (id TEXT PRIMARY KEY, expires INTEGER NOT NULL, writer TEXT, lease INTEGER DEFAULT 0);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  payload TEXT NOT NULL, expires INTEGER NOT NULL, checked INTEGER NOT NULL,
  refreshing TEXT, lease INTEGER DEFAULT 0
);
CREATE INDEX by_account ON sessions(account);
CREATE INDEX check_due ON sessions(checked);
CREATE TABLE records (
  account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, payload TEXT NOT NULL, expires INTEGER NOT NULL,
  PRIMARY KEY(account,kind)
);
CREATE TABLE previews (
  id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE, payload TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE limits (scope TEXT NOT NULL, bucket INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY(scope,bucket));
CREATE INDEX account_expiry ON accounts(expires);
CREATE INDEX session_expiry ON sessions(expires);
CREATE INDEX record_expiry ON records(expires);
CREATE INDEX preview_expiry ON previews(expires);
CREATE INDEX flow_expiry ON flows(expires);
CREATE INDEX limit_expiry ON limits(bucket);

-- The application counter moves only when the per-account reservation succeeds.
CREATE TRIGGER count_first AFTER INSERT ON limits WHEN NEW.scope LIKE 'api:%'
BEGIN
  INSERT INTO limits(scope,bucket,hits) VALUES('app',NEW.bucket,1)
  ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1;
END;
CREATE TRIGGER count_more AFTER UPDATE ON limits WHEN NEW.scope LIKE 'api:%'
BEGIN
  INSERT INTO limits(scope,bucket,hits) VALUES('app',NEW.bucket,1)
  ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1;
END;
CREATE TRIGGER forget_counter AFTER DELETE ON accounts
BEGIN
  DELETE FROM limits WHERE scope='api:'||OLD.id;
END;
