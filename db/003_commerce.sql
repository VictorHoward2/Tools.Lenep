CREATE TABLE billing_orders (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id),
  order_code integer GENERATED ALWAYS AS IDENTITY (START WITH 100000) UNIQUE,
  plan text NOT NULL CHECK (plan='premium'),
  amount integer NOT NULL CHECK (amount>0),
  term_days integer NOT NULL CHECK (term_days BETWEEN 1 AND 366),
  quota integer NOT NULL CHECK (quota>0),
  state text NOT NULL CHECK (state IN ('creating','pending','paid','cancelled','expired','review','refunded')),
  provider_id text UNIQUE,
  checkout_url text,
  consent_terms text,
  expires_at timestamptz NOT NULL,
  paid_at timestamptz,
  sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  check_after timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX billing_orders_user ON billing_orders(user_id,created_at DESC);
CREATE INDEX billing_orders_reconcile ON billing_orders(check_after) WHERE state IN ('creating','pending','review','expired','cancelled');
CREATE UNIQUE INDEX billing_orders_open ON billing_orders(user_id) WHERE state IN ('creating','pending');

CREATE TABLE premium_periods (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id),
  order_id uuid UNIQUE REFERENCES billing_orders(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at>starts_at),
  quota integer NOT NULL CHECK (quota>0),
  revoked_at timestamptz
);
CREATE INDEX premium_periods_user ON premium_periods(user_id,ends_at);

CREATE TABLE premium_usage (
  operation_id uuid PRIMARY KEY REFERENCES save_operations(id),
  period_id uuid NOT NULL REFERENCES premium_periods(id),
  state text NOT NULL CHECK (state IN ('reserved','used','released'))
);
CREATE INDEX premium_usage_period ON premium_usage(period_id,state);

CREATE TABLE billing_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_users(id),
  order_id uuid REFERENCES billing_orders(id),
  action text NOT NULL,
  detail text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE billing_mail (
  period_id uuid NOT NULL REFERENCES premium_periods(id),
  kind text NOT NULL CHECK (kind IN ('paid','expiry')),
  state text NOT NULL CHECK (state IN ('sending','sent')),
  next_at timestamptz NOT NULL,
  PRIMARY KEY (period_id,kind)
);
