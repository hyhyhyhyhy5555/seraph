import type { Client } from "pg";

export async function hasLegacyObjects(client: Client) {
  const { rows } = await client.query<{ legacy: boolean }>(`
    with public_objects (classid, objid) as (
      select 'pg_catalog.pg_class'::regclass, c.oid
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p', 'f', 'v', 'm', 'S', 'c')
        and c.relname <> 'schema_migrations'
      union all
      select 'pg_catalog.pg_proc'::regclass, p.oid
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
      union all
      select 'pg_catalog.pg_type'::regclass, t.oid
      from pg_catalog.pg_type t
      join pg_catalog.pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typtype in ('d', 'e', 'r', 'm')
    )
    select exists (
      select 1 from public_objects o
      where not exists (
        select 1 from pg_catalog.pg_depend d
        where d.classid = o.classid and d.objid = o.objid and d.objsubid = 0 and d.deptype = 'e'
      )
    ) as legacy
  `);
  return rows[0].legacy;
}

export async function assertLegacyBaseline(client: Client, version: number) {
  if (version !== 9 && version !== 10 && version !== 11) {
    throw new Error("Legacy baselines are supported through 009, 010, or 011.");
  }

  // These markers detect partial schemas. The operator confirms which historical files were applied.
  const { rows: [schema] } = await client.query<{
    missingCore: string[];
    has010: boolean;
    valid010: boolean;
    has011: boolean;
    valid011: boolean;
  }>(`
    with relations as (
      select c.oid, c.relname, c.relkind
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
    ), relation_columns as (
      select r.relname as table_name, a.attname as column_name, a.attnotnull as required,
        replace(pg_catalog.format_type(a.atttypid, a.atttypmod), 'public.vector(', 'vector(') as column_type
      from relations r
      join pg_catalog.pg_attribute a on a.attrelid = r.oid
      where r.relkind = 'r' and a.attnum > 0 and not a.attisdropped
    ), relation_indexes as (
      select indexed.relname as table_name, idx.relname as index_name, am.amname as method,
        i.indnkeyatts as key_count, pg_catalog.pg_get_indexdef(i.indexrelid, 1, false) as first_key
      from pg_catalog.pg_index i
      join relations indexed on indexed.oid = i.indrelid
      join relations idx on idx.oid = i.indexrelid
      join pg_catalog.pg_class c on c.oid = idx.oid
      join pg_catalog.pg_am am on am.oid = c.relam
      where i.indisvalid and i.indisready
    ), required_columns (table_name, column_name, column_type) as (
      values ('categories', 'slug_path', 'text'),
        ('source_sites', 'license_url', 'text'), ('source_sites', 'permission_document_url', 'text'),
        ('source_sites', 'permission_checked_at', 'timestamp with time zone'), ('source_sites', 'permission_checked_by', 'text'),
        ('source_categories', 'category_kind', 'text'), ('manual_import_candidates', 'last_seen_at', 'timestamp with time zone'),
        ('manual_import_candidates', 'pdf_discovered_at', 'timestamp with time zone'),
        ('manual_import_candidates', 'text_ingested_at', 'timestamp with time zone'),
        ('manual_pages', 'revision_id', 'uuid'), ('manual_chunks', 'revision_id', 'uuid'),
        ('manual_chunks', 'embedding_content', 'text'), ('manual_chunks', 'content_hash', 'text'),
        ('manual_chunks', 'embedding', 'vector(1024)')
    ), required_indexes (table_name, index_name, method) as (
      values ('manual_chunks', 'manual_chunks_embedding_hnsw_idx', 'hnsw'),
        ('manual_chunks', 'manual_chunks_content_trgm_idx', 'gin')
    )
    select array(
      select needed from unnest(array['categories', 'manufacturers', 'manuals', 'manual_pages', 'manual_chunks',
        'chat_sessions', 'chat_messages', 'contact_requests', 'manual_requests', 'source_sites', 'source_categories',
        'category_source_mappings', 'import_jobs', 'manual_import_candidates', 'source_rights_events',
        'manual_revisions', 'manual_applicability', 'manual_sections']) as required(needed)
      where not exists (select 1 from relations r where r.relname = required.needed and r.relkind = 'r')
      union all
      select needed from unnest(array['pgcrypto', 'pg_trgm', 'vector']) as required(needed)
      where not exists (select 1 from pg_catalog.pg_extension e where e.extname = required.needed)
      union all
      select r.table_name || '.' || r.column_name from required_columns r
      where not exists (select 1 from relation_columns c where (c.table_name, c.column_name, c.column_type) =
        (r.table_name, r.column_name, r.column_type))
      union all
      select r.index_name from required_indexes r
      where not exists (select 1 from relation_indexes i where (i.table_name, i.index_name, i.method) =
        (r.table_name, r.index_name, r.method))
    ) as "missingCore",
    exists (select 1 from relations where relname in ('local_manual_embeddings', 'local_manual_embeddings_chunk_id_idx')) as "has010",
    (
      not exists (
        select 1 from (values ('model_key', 'text'), ('chunk_id', 'uuid'), ('content_hash', 'text'),
          ('embedding', 'vector(1024)'), ('embedded_at', 'timestamp with time zone')) as expected(column_name, column_type)
        where not exists (select 1 from relation_columns c where c.table_name = 'local_manual_embeddings'
          and (c.column_name, c.column_type) = (expected.column_name, expected.column_type) and c.required)
      ) and exists (
        select 1 from relation_indexes where table_name = 'local_manual_embeddings'
          and index_name = 'local_manual_embeddings_chunk_id_idx' and method = 'btree' and key_count = 1 and first_key = 'chunk_id'
      ) and exists (
        select 1 from pg_catalog.pg_constraint c join relations r on c.conrelid = r.oid
        where r.relname = 'local_manual_embeddings' and c.contype = 'p'
          and pg_catalog.pg_get_constraintdef(c.oid) = 'PRIMARY KEY (model_key, chunk_id)'
      ) and exists (
        select 1 from pg_catalog.pg_constraint c join relations r on c.conrelid = r.oid
        where r.relname = 'local_manual_embeddings' and c.contype = 'f' and c.convalidated
          and replace(pg_catalog.pg_get_constraintdef(c.oid), 'public.manual_chunks', 'manual_chunks') =
            'FOREIGN KEY (chunk_id) REFERENCES manual_chunks(id) ON DELETE CASCADE'
      )
    ) as "valid010",
    (
      exists (select 1 from relation_columns where table_name = 'chat_sessions' and column_name = 'owner_token_hash')
      or exists (select 1 from pg_catalog.pg_constraint c join relations r on c.conrelid = r.oid
        where r.relname = 'chat_sessions' and c.conname = 'chat_sessions_owner_token_hash_length')
    ) as "has011",
    (
      exists (select 1 from relation_columns where table_name = 'chat_sessions' and column_name = 'owner_token_hash'
        and column_type = 'bytea' and not required)
      and exists (select 1 from pg_catalog.pg_constraint c join relations r on c.conrelid = r.oid
        where r.relname = 'chat_sessions' and c.conname = 'chat_sessions_owner_token_hash_length'
          and c.contype = 'c' and c.convalidated
          and translate(pg_catalog.pg_get_expr(c.conbin, c.conrelid), ' ()', '') = 'octet_lengthowner_token_hash=32')
    ) as "valid011"
  `);

  if (schema.missingCore.length) {
    throw new Error(`Legacy baseline cannot verify 009. Missing or incompatible: ${schema.missingCore.join(", ")}.`);
  }
  if (version < 10 ? schema.has010 : !schema.valid010) {
    throw new Error("Legacy schema does not match the requested 010 baseline boundary.");
  }
  if (version < 11 ? schema.has011 : !schema.valid011) {
    throw new Error("Legacy schema does not match the requested 011 baseline boundary.");
  }

  const { rows: [{ ready }] } = await client.query<{ ready: boolean }>(`
    select count(*) = 4 as ready
    from public.categories
    where depth = 1 and parent_id is null
      and slug_path in ('appliances', 'digital-mobile', 'tv-audio', 'computer')
  `);
  if (!ready) throw new Error("Legacy baseline requires the four original category roots from 002.");
}
