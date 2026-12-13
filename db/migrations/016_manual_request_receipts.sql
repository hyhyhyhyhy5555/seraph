alter table manual_requests
  add column if not exists owner_token_hash bytea
    constraint manual_requests_owner_token_hash_length check (octet_length(owner_token_hash) = 32),
  add column if not exists manual_id uuid references manuals(id) on delete set null;
