begin;
-- Additive, customer-authored data only. No external activity or operational activation.
create table public.tida_knowledge_items (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.tida_businesses(id) on delete cascade,
 category text not null check(category in ('business','audience','brand','product','facts','terminology')),
 title text not null check(char_length(trim(title)) between 1 and 120),
 content text not null check(char_length(trim(content)) between 3 and 8000),
 supersedes uuid unique references public.tida_knowledge_items(id),
 version integer not null default 1 check(version>0),
 created_at timestamptz not null default now()
);
create index tida_knowledge_business on public.tida_knowledge_items(business_id,created_at desc);
create table public.tida_connection_requests (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.tida_businesses(id) on delete cascade,
 channel text not null check(channel in ('meta','google','tiktok','email','whatsapp','website','other')),
 purpose text not null check(char_length(trim(purpose)) between 3 and 1000),
 created_at timestamptz not null default now()
);
create index tida_connection_business on public.tida_connection_requests(business_id,created_at desc);
create table public.tida_delivery_feedback (
 id uuid primary key default gen_random_uuid(),
 deliverable_id uuid not null references public.tida_order_deliverables(id),
 kind text not null check(kind in ('acknowledgement','revision_request')),
 message text not null check(char_length(trim(message)) between 3 and 2000),
 created_at timestamptz not null default now()
);
create index tida_feedback_delivery on public.tida_delivery_feedback(deliverable_id,created_at desc);
alter table public.tida_knowledge_items enable row level security;
alter table public.tida_connection_requests enable row level security;
alter table public.tida_delivery_feedback enable row level security;
revoke all on public.tida_knowledge_items,public.tida_connection_requests,public.tida_delivery_feedback from public,anon,authenticated;
grant select on public.tida_knowledge_items,public.tida_connection_requests,public.tida_delivery_feedback to authenticated;
grant insert(business_id,category,title,content,supersedes) on public.tida_knowledge_items to authenticated;
grant insert(business_id,channel,purpose) on public.tida_connection_requests to authenticated;
grant insert(deliverable_id,kind,message) on public.tida_delivery_feedback to authenticated;
create policy knowledge_own_read on public.tida_knowledge_items for select to authenticated using ((select tida_private.verified()) and exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy knowledge_own_insert on public.tida_knowledge_items for insert to authenticated with check ((select tida_private.verified()) and exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy connection_own_read on public.tida_connection_requests for select to authenticated using ((select tida_private.verified()) and exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy connection_own_insert on public.tida_connection_requests for insert to authenticated with check ((select tida_private.verified()) and exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy connection_founder_read on public.tida_connection_requests for select to authenticated using ((select tida_private.is_founder()));
create policy feedback_own_read on public.tida_delivery_feedback for select to authenticated using ((select tida_private.verified()) and exists(select 1 from public.tida_order_deliverables d join public.tida_work_orders o on o.id=d.order_id join public.tida_businesses b on b.id=o.business_id where d.id=deliverable_id and b.owner_id=(select auth.uid()) and d.delivered_at is not null and o.status in ('Delivered','Completed')));
create policy feedback_own_insert on public.tida_delivery_feedback for insert to authenticated with check ((select tida_private.verified()) and exists(select 1 from public.tida_order_deliverables d join public.tida_work_orders o on o.id=d.order_id join public.tida_businesses b on b.id=o.business_id where d.id=deliverable_id and b.owner_id=(select auth.uid()) and d.delivered_at is not null and o.status in ('Delivered','Completed') and d.scope_version=o.scope_version));
create policy feedback_founder_read on public.tida_delivery_feedback for select to authenticated using ((select tida_private.is_founder()));
-- Security invoker: parent must be visible under RLS, and version is assigned by trigger.
create function tida_private.knowledge_version() returns trigger language plpgsql security invoker set search_path='' as $$
declare p public.tida_knowledge_items%rowtype;
begin
 if new.supersedes is not null then
 select * into p from public.tida_knowledge_items where id=new.supersedes;
 if not found or p.business_id<>new.business_id or p.category<>new.category then raise exception 'Invalid prior version' using errcode='22023';end if;
 new.version:=p.version+1;
 else new.version:=1;end if;
 return new;
end $$;
revoke all on function tida_private.knowledge_version() from public,anon,authenticated;
create trigger knowledge_version before insert on public.tida_knowledge_items for each row execute function tida_private.knowledge_version();
create trigger knowledge_audit after insert on public.tida_knowledge_items for each row execute function tida_private.audit_row();
create trigger connection_audit after insert on public.tida_connection_requests for each row execute function tida_private.audit_row();
create trigger feedback_audit after insert on public.tida_delivery_feedback for each row execute function tida_private.audit_row();
-- Sanitized operations aggregate. Never disclose credentials, raw receipts, private job inputs, or PII.
create function tida_private.founder_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not tida_private.is_founder() then raise exception 'Founder authorization required' using errcode='42501';end if;
 return jsonb_build_object(
 'observed_at',now(),
 'services',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'department',s.department,'design_status',s.design_status,'operational_status',s.operational_status,'verified_gates',(select count(*) from tida_private.service_readiness_evidence r where r.service_id=s.id and r.verified_at<=now() and r.expires_at>now())) order by s.id),'[]'::jsonb) from public.tida_service_catalog s),
 'providers',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'category',p.category,'enabled',p.enabled,'verified_at',p.verified_at) order by p.id),'[]'::jsonb) from tida_private.provider_registry p),
 'jobs',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from tida_private.oms_jobs group by status) j),
 'costs',(select coalesce(jsonb_agg(jsonb_build_object('event',event,'currency',currency,'amount_minor',amount_minor)),'[]'::jsonb) from (select event,currency,sum(amount_minor) amount_minor from tida_private.cost_ledger group by event,currency) c),
 'payments',(select count(*) from tida_private.payment_receipts),
 'quality',(select count(*) from tida_private.quality_evidence where passed),
 'businesses',(select count(*) from public.tida_businesses),
 'requests',(select count(*) from public.tida_inquiries),
 'orders',(select count(*) from public.tida_work_orders),
 'feedback',(select count(*) from public.tida_delivery_feedback),
 'connection_requests',(select count(*) from public.tida_connection_requests),
 'execution',(select jsonb_build_object('enabled',execution_enabled,'limit_minor',spend_limit_minor,'currency',budget_currency) from tida_private.execution_control where singleton),
 'sms',(select jsonb_build_object('verified',a.sms_verified,'enabled',s.enabled,'max_messages',s.max_messages) from tida_private.auth_readiness a cross join tida_private.sms_control s where a.singleton and s.singleton)
 );
end $$;
revoke all on function tida_private.founder_snapshot() from public,anon,authenticated;
grant execute on function tida_private.founder_snapshot() to authenticated;
create function public.tida_founder_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$select tida_private.founder_snapshot()$$;
revoke all on function public.tida_founder_snapshot() from public,anon,authenticated;
grant execute on function public.tida_founder_snapshot() to authenticated;
commit;
