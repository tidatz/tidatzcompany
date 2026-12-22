begin;
-- Consolidate equivalent SELECT policies without broadening access.
drop policy business_founder_read on public.tida_businesses;
alter policy business_read on public.tida_businesses using (((select tida_private.verified()) and owner_id=(select auth.uid())) or (select tida_private.is_founder()));
drop policy inquiry_founder_read on public.tida_inquiries;
alter policy inquiry_read on public.tida_inquiries using (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())) or (select tida_private.is_founder()));
-- This pre-existing event-trigger function is not an RPC endpoint.
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
commit;
