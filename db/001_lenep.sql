CREATE TABLE app_users (
  id uuid PRIMARY KEY,
  email text,
  password_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX app_users_local_email ON app_users (lower(email)) WHERE password_hash IS NOT NULL;

CREATE TABLE google_identities (
  issuer text NOT NULL,
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES app_users(id),
  PRIMARY KEY (issuer, subject)
);

CREATE TABLE website_sessions (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id),
  authenticated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days'
);
CREATE INDEX website_sessions_user ON website_sessions(user_id);

CREATE TABLE oauth_flows (
  digest text PRIMARY KEY,
  browser_digest text NOT NULL,
  intent text NOT NULL CHECK (intent IN ('login', 'drive', 'link')),
  user_id uuid REFERENCES app_users(id),
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE TABLE password_resets (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes'
);

CREATE TABLE drive_connections (
  user_id uuid PRIMARY KEY REFERENCES app_users(id),
  subject text NOT NULL,
  email text,
  secret text NOT NULL,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked boolean NOT NULL DEFAULT false
);

CREATE TABLE documents (
  user_id uuid NOT NULL REFERENCES app_users(id),
  file_id text NOT NULL,
  google_sub text NOT NULL,
  series_id uuid NOT NULL,
  title text NOT NULL,
  display_name text,
  active_version uuid,
  access text NOT NULL DEFAULT 'readable',
  removed boolean NOT NULL DEFAULT false,
  last_used_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, file_id)
);

CREATE TABLE template_versions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  file_id text NOT NULL,
  fields jsonb NOT NULL,
  occurrences jsonb NOT NULL,
  rule_version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, file_id) REFERENCES documents(user_id, file_id)
);
ALTER TABLE documents ADD FOREIGN KEY (active_version) REFERENCES template_versions(id);

CREATE TABLE update_drafts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  file_id text NOT NULL,
  time_zone text NOT NULL,
  today date NOT NULL,
  template_version uuid REFERENCES template_versions(id),
  mark_data jsonb,
  inputs jsonb NOT NULL DEFAULT '[]',
  candidates jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished boolean NOT NULL DEFAULT false,
  FOREIGN KEY (user_id, file_id) REFERENCES documents(user_id, file_id)
);
CREATE INDEX update_drafts_document ON update_drafts(user_id, file_id, updated_at DESC);

CREATE TABLE update_runs (
  id uuid PRIMARY KEY,
  draft_id uuid NOT NULL REFERENCES update_drafts(id),
  user_id uuid NOT NULL,
  file_id text NOT NULL,
  google_sub text NOT NULL,
  series_id uuid NOT NULL,
  template_version uuid REFERENCES template_versions(id),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, file_id) REFERENCES documents(user_id, file_id)
);

CREATE TABLE save_operations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id),
  operation_key uuid NOT NULL,
  run_id uuid NOT NULL REFERENCES update_runs(id),
  intent jsonb NOT NULL,
  phase text NOT NULL CHECK (phase IN ('queued', 'copy_sent', 'copy_ready', 'write_sent', 'done', 'verify_manual', 'conflict', 'void')),
  target_id text,
  proof jsonb,
  resume_phase text CHECK (resume_phase IN ('queued','copy_sent','copy_ready','write_sent')),
  outcome text,
  candidate_files jsonb NOT NULL DEFAULT '[]',
  attempts integer NOT NULL DEFAULT 0,
  next_at timestamptz NOT NULL DEFAULT now(),
  lease_version bigint NOT NULL DEFAULT 0,
  lease_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, operation_key)
);
CREATE INDEX save_operations_queue ON save_operations(next_at) WHERE phase IN ('queued', 'copy_sent', 'copy_ready', 'write_sent');

CREATE TABLE number_heads (
  user_id uuid NOT NULL REFERENCES app_users(id),
  series_id uuid NOT NULL,
  field_id uuid NOT NULL,
  allocated numeric(50,0) NOT NULL,
  committed numeric(50,0),
  PRIMARY KEY (user_id, series_id, field_id)
);

CREATE TABLE number_reservations (
  user_id uuid NOT NULL,
  series_id uuid NOT NULL,
  field_id uuid NOT NULL,
  number numeric(50,0) NOT NULL,
  operation_id uuid NOT NULL REFERENCES save_operations(id),
  state text NOT NULL CHECK (state IN ('reserved', 'committed', 'void')),
  PRIMARY KEY (user_id, series_id, field_id, number),
  FOREIGN KEY (user_id, series_id, field_id) REFERENCES number_heads(user_id, series_id, field_id)
);
CREATE INDEX number_reservations_operation ON number_reservations(operation_id);

CREATE TABLE output_documents (
  operation_id uuid PRIMARY KEY REFERENCES save_operations(id),
  user_id uuid NOT NULL REFERENCES app_users(id),
  file_id text NOT NULL,
  title text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('copy', 'existing')),
  occurrences jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
