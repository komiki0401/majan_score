-- Apply once to the existing project after service-management.sql.
-- Existing URLs, tokens, records and group isolation are preserved.
begin;
create or replace function jr_group_private.require_editor() returns uuid
language plpgsql volatile security definer set search_path='' as $$
declare target uuid:=jr_group_private.current_group();
begin
 -- Preserve serialization with group disable, export and deletion.
 perform pg_advisory_xact_lock_shared(hashtextextended('janroku-group:'||target::text,0));
 -- A valid group URL is sufficient for writing; current_group still scopes access.
 return jr_group_private.current_group();
end;$$;
revoke all on function jr_group_private.require_editor() from public,anon,authenticated;
create or replace function public.jr_group_links_status() returns jsonb
language sql stable set search_path='' as $$select '{"version":1,"shared_writes":true}'::jsonb;$$;
revoke all on function public.jr_group_links_status() from public;
grant execute on function public.jr_group_links_status() to anon,authenticated;
notify pgrst,'reload schema';
commit;
