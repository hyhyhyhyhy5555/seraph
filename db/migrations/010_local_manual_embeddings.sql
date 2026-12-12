create table if not exists local_manual_embeddings (
  model_key text not null,
  chunk_id uuid not null references manual_chunks(id) on delete cascade,
  content_hash text not null,
  embedding vector(1024) not null,
  embedded_at timestamptz not null default now(),
  primary key (model_key, chunk_id)
);

create index if not exists local_manual_embeddings_chunk_id_idx
  on local_manual_embeddings(chunk_id);
