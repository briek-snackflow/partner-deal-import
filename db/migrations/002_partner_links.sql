-- One secret link per partner. The token is the only thing that opens a
-- partner's page, so it is random (made in lib/store.ts with crypto.randomBytes)
-- and never derived from the partner's name.
create table partner_links (
  partner_key text primary key,
  token       text not null unique,
  created_at  timestamptz not null default now()
);
