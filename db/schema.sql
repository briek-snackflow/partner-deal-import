-- One row per CSV line. Nothing is merged here: deduplication happens when
-- reading, so the original submissions always stay visible.
create table registrations (
  id            serial primary key,
  source_file   text        not null,
  row_number    int         not null,   -- line in the file, header = line 1
  raw           jsonb       not null,   -- the row exactly as it was in the CSV
  status        text        not null check (status in ('imported', 'rejected')),
  problems      text[]      not null default '{}',

  partner_key   text,
  partner_name  text,
  customer_key  text,
  company       text,
  domain        text,
  contact_email text,
  deal_key      text,
  deal_name     text,
  amount        numeric(14, 2),
  currency      char(3),
  submitted_at  timestamptz,

  unique (source_file, row_number)
);
