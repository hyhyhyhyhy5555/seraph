-- Run as the migration owner, after migrations, for a dedicated API login.
-- Supply api_role with psql -v api_role=... and stop on any error.
\set ON_ERROR_STOP on
begin;

select set_config('seraph.api_role', :'api_role', true);
do $$
declare
  api_role name := current_setting('seraph.api_role');
begin
  if not exists (
    select 1 from pg_roles r
    where r.rolname = api_role and r.rolcanlogin
      and not (r.rolsuper or r.rolcreatedb or r.rolcreaterole or r.rolbypassrls or r.rolreplication)
      and r.oid <> (select datdba from pg_database where datname = current_database())
      and not exists (select from pg_auth_members where member = r.oid)
      and not exists (select from pg_class where relowner = r.oid)
      and not exists (select from pg_namespace where nspowner = r.oid)
  ) then
    raise exception 'Use a dedicated, non-owner API login with no role memberships';
  end if;
end $$;

select current_database() as api_database \gset
grant connect on database :"api_database" to :"api_role";
grant usage on schema public to :"api_role";
grant select on public.categories, public.manufacturers, public.manuals,
  public.manual_revisions, public.manual_applicability, public.manual_sections,
  public.manual_pages, public.manual_chunks, public.local_manual_embeddings to :"api_role";
grant select, insert, delete on public.chat_sessions, public.manual_requests, public.contact_requests to :"api_role";
grant select, insert on public.chat_messages, public.chat_answer_reports to :"api_role";
grant update (manufacturer_name, model_name) on public.manual_requests to :"api_role";
grant update (message_id) on public.chat_answer_reports to :"api_role";
commit;
