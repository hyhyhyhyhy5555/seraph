alter table chat_sessions
  add column if not exists owner_token_hash bytea
  constraint chat_sessions_owner_token_hash_length check (octet_length(owner_token_hash) = 32);
