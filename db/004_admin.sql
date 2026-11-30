CREATE TABLE admin_roles (
  user_id uuid PRIMARY KEY REFERENCES app_users(id),
  role text NOT NULL CHECK (role IN ('owner','finance','support')),
  assigned_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE billing_audit
  ADD COLUMN actor_id uuid REFERENCES app_users(id),
  ADD COLUMN entity_kind text CHECK (entity_kind IN ('account','order','period','batch','role')),
  ADD COLUMN entity_key text,
  ADD COLUMN before_state jsonb,
  ADD COLUMN after_state jsonb,
  ADD COLUMN request_key uuid,
  ADD COLUMN request_fingerprint text;

CREATE UNIQUE INDEX billing_audit_request ON billing_audit(actor_id,request_key) WHERE request_key IS NOT NULL;
CREATE INDEX billing_audit_entity ON billing_audit(entity_kind,entity_key,id DESC);
CREATE INDEX billing_audit_order ON billing_audit(order_id,id DESC);
CREATE INDEX document_batches_recent ON document_batches(updated_at DESC);
CREATE INDEX billing_orders_recent ON billing_orders(created_at DESC);
