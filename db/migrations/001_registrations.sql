-- Round 1 schema. Databases from round 1 already have this table (created by
-- the container on first start), hence "if not exists".
--
-- One row per CSV line. Nothing is merged here: deduplication happens when
-- reading, so the original submissions always stay visible.
create table if not exists registrations (
  id            serial primary key,           -- also the import order
  source_file   text        not null,
  row_number    int         not null,         -- line in the file, header = line 1
  raw           jsonb       not null,         -- the row exactly as it was in the CSV
  status        text        not null check (status in ('imported', 'rejected')),
  problems      text[]      not null default '{}',

  partner_key   text,
  partner_name  text,
  customer_key  text,                         -- a domain, or 'name:<company>'
  company       text,
  domain        text,
  contact_email text,
  deal_key      text,
  deal_name     text,
  amount        numeric(14, 2),
  currency      text        check (currency ~ '^[A-Z]{3}$'),
  submitted_at  timestamptz,

  unique (source_file, row_number),
  -- The two things a row can't do without. The import rejects rows without
  -- them, and the database makes sure no imported row slips through anyway.
  check (status = 'rejected' or (partner_key is not null and partner_name is not null and customer_key is not null))
);
