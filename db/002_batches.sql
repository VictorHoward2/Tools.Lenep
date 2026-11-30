CREATE TABLE document_batches (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  file_id text NOT NULL,
  draft jsonb NOT NULL,
  review jsonb,
  jobs jsonb,
  day text NOT NULL,
  retried uuid[] NOT NULL DEFAULT '{}',
  paused boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, file_id) REFERENCES documents(user_id, file_id)
);
CREATE INDEX document_batches_user ON document_batches(user_id, updated_at DESC);

ALTER TABLE save_operations ADD COLUMN batch_id uuid REFERENCES document_batches(id);
CREATE INDEX save_operations_batch ON save_operations(batch_id) WHERE batch_id IS NOT NULL;
