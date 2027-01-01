alter table contact_requests
  add column if not exists owner_token_hash bytea
    constraint contact_requests_owner_token_hash_length check (octet_length(owner_token_hash) = 32);
