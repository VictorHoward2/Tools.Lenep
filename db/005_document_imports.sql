CREATE TABLE document_imports (
  operation_key text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  upload_secret text,
  target_id text,
  CHECK ((upload_secret IS NULL) <> (target_id IS NULL))
);
