-- Shared OMS data model, additive and fail-closed until operational readiness.
begin;
create table tida_private.provider_registry (
 id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
 category text not null check(category in ('ai','ads','communication','hosting','payment','rendering','analytics','other')),
 enabled boolean not null default false check(not enabled),
 credential_locator text check(credential_locator is null or char_length(credential_locator)<=200),
 verified_at timestamptz,
 created_at timestamptz not null default now()
);
create table tida_private.service_readiness_evidence (
 service_id text not null references public.tida_service_catalog(id),
 gate text not null check(gate in ('scope','requirements','workflow','integrations','permissions','cost','pricing','quality','recovery','endToEnd')),
 evidence_ref text not null check(char_length(trim(evidence_ref)) between 1 and 500),
 verified_at timestamptz not null,
 expires_at timestamptz,
 check(expires_at is null or expires_at>verified_at),
 primary key(service_id,gate)
);
create function tida_private.service_ready(p_service text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.tida_service_catalog s where s.id=p_service and s.design_status='approved' and s.operational_status='enabled')
 and (select count(*)=10 from tida_private.service_readiness_evidence e where e.service_id=p_service and e.verified_at<=now() and (e.expires_at is null or e.expires_at>now()))
 and coalesce((select execution_enabled from tida_private.execution_control where singleton),false)
$$;
revoke all on function tida_private.service_ready(text) from public,anon,authenticated;

create table public.tida_work_orders (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.tida_businesses(id),
 service_id text not null references public.tida_service_catalog(id),
 scope_version integer not null default 1 check(scope_version>0),
 scope_text text not null check(char_length(trim(scope_text)) between 10 and 10000),
 currency text not null default 'TZS' check(currency ~ '^[A-Z]{3}$'),
 amount_minor bigint not null check(amount_minor>=0),
 status text not null default 'Draft' check(status in ('Draft','Submitted','Needs Information','Assessing','Awaiting Agreement','Awaiting Payment','Payment Verified','Queued','In Progress','Quality Review','Awaiting Approval','Revision','Delivered','Completed','Blocked','Failed','Cancelled','Refunded')),
 created_at timestamptz not null default now()
);
create index tida_order_business on public.tida_work_orders(business_id);
create index tida_order_service on public.tida_work_orders(service_id);
create table public.tida_order_approvals (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.tida_work_orders(id),
 scope_version integer not null check(scope_version>0),
 action_digest text not null check(action_digest ~ '^[a-f0-9]{64}$'),
 risk text not null check(risk in ('medium','high','critical')),
 decision text not null default 'pending' check(decision in ('pending','approved','rejected')),
 decision_by uuid references auth.users(id),
 decided_at timestamptz,
 check((decision='pending' and decision_by is null and decided_at is null) or (decision<>'pending' and decision_by is not null and decided_at is not null)),
 unique(order_id,scope_version,action_digest),
 created_at timestamptz not null default now()
);
create index tida_order_approval_actor on public.tida_order_approvals(decision_by);
create table public.tida_order_deliverables (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.tida_work_orders(id),
 scope_version integer not null check(scope_version>0),
 name text not null check(char_length(trim(name)) between 1 and 200),
 object_digest text not null check(object_digest ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz not null,
 delivered_at timestamptz,
 check(delivered_at is null or delivered_at>=verified_at),
 unique(order_id,scope_version,object_digest)
);
create table tida_private.order_agreements (
 order_id uuid not null references public.tida_work_orders(id),
 scope_version integer not null,
 evidence_ref text not null check(char_length(trim(evidence_ref)) between 1 and 500),
 approved_at timestamptz not null,
 primary key(order_id,scope_version)
);
create table tida_private.payment_receipts (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.tida_work_orders(id),
 provider_id text not null references tida_private.provider_registry(id),
 external_receipt text not null check(char_length(trim(external_receipt)) between 1 and 200),
 amount_minor bigint not null check(amount_minor>=0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 verified_at timestamptz not null,
 unique(provider_id,external_receipt)
);
create index tida_payments_order on tida_private.payment_receipts(order_id);
create table tida_private.quality_evidence (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.tida_work_orders(id),
 scope_version integer not null,
 evidence_ref text not null check(char_length(trim(evidence_ref)) between 1 and 500),
 passed boolean not null default false,
 verified_at timestamptz not null
);
create index tida_quality_order on tida_private.quality_evidence(order_id,scope_version);
create table tida_private.order_acceptance (
 order_id uuid not null references public.tida_work_orders(id),
 scope_version integer not null,
 customer_id uuid not null references auth.users(id),
 evidence_ref text not null check(char_length(trim(evidence_ref)) between 1 and 500),
 accepted_at timestamptz not null,
 primary key(order_id,scope_version)
);
create index tida_acceptance_customer on tida_private.order_acceptance(customer_id);

create table tida_private.oms_jobs (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.tida_work_orders(id),
 scope_version integer not null check(scope_version>0),
 provider_id text not null references tida_private.provider_registry(id),
 action_digest text not null check(action_digest ~ '^[a-f0-9]{64}$'),
 action_type text not null check(action_type in ('research','draft','quality_check','render','publish','ad_change','send_message','deployment','payment','refund','destructive_change')),
 status text not null default 'pending' check(status in ('pending','leased','succeeded','failed','blocked','cancelled')),
 idempotency_key text not null unique check(char_length(trim(idempotency_key)) between 16 and 200),
 attempts integer not null default 0 check(attempts>=0),
 max_attempts integer not null default 1 check(max_attempts between 1 and 3 and attempts<=max_attempts),
 estimated_cost_minor bigint not null check(estimated_cost_minor>=0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 available_at timestamptz not null default now(),
 lease_until timestamptz,
 worker_id text,
 created_at timestamptz not null default now(),
 check((status='leased' and lease_until is not null and worker_id is not null) or (status<>'leased' and lease_until is null and worker_id is null))
);
create index tida_oms_job_queue on tida_private.oms_jobs(status,available_at);
create index tida_oms_job_order on tida_private.oms_jobs(order_id);
create index tida_oms_job_provider on tida_private.oms_jobs(provider_id);
create table tida_private.cost_ledger (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references tida_private.oms_jobs(id),
 event text not null check(event in ('reserved','settled','released')),
 amount_minor bigint not null check(amount_minor>=0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 evidence_ref text not null check(char_length(trim(evidence_ref)) between 1 and 500),
 created_at timestamptz not null default now(),
 unique(job_id,event)
);

-- No public client grants to any internal engine table.
alter table tida_private.provider_registry enable row level security;
alter table tida_private.service_readiness_evidence enable row level security;
alter table tida_private.order_agreements enable row level security;
alter table tida_private.payment_receipts enable row level security;
alter table tida_private.quality_evidence enable row level security;
alter table tida_private.order_acceptance enable row level security;
alter table tida_private.oms_jobs enable row level security;
alter table tida_private.cost_ledger enable row level security;
revoke all on tida_private.provider_registry,tida_private.service_readiness_evidence,tida_private.order_agreements,tida_private.payment_receipts,tida_private.quality_evidence,tida_private.order_acceptance,tida_private.oms_jobs,tida_private.cost_ledger from public,anon,authenticated;
alter table public.tida_work_orders enable row level security;
alter table public.tida_order_approvals enable row level security;
alter table public.tida_order_deliverables enable row level security;
revoke all on public.tida_work_orders,public.tida_order_approvals,public.tida_order_deliverables from public,anon,authenticated;
grant select on public.tida_work_orders,public.tida_order_approvals,public.tida_order_deliverables to authenticated;
create policy order_read on public.tida_work_orders for select to authenticated using (
 (select tida_private.is_founder()) or exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy approval_read on public.tida_order_approvals for select to authenticated using(exists(select 1 from public.tida_work_orders o where o.id=order_id));
create policy deliverable_read on public.tida_order_deliverables for select to authenticated using(delivered_at is not null and exists(select 1 from public.tida_work_orders o where o.id=order_id and o.status in ('Delivered','Completed')));

-- New orders and jobs cannot exist while the catalog or global execution lock is closed.
-- The trusted runtime is intentionally not provisioned. No API endpoint can call these triggers.
create function tida_private.guard_order() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.status<>'Draft' or not tida_private.service_ready(new.service_id) then raise exception 'Service not operationally ready' using errcode='55000';end if;
 elsif new.status is distinct from old.status then
   raise exception 'Order transitions require the future verified workflow handler' using errcode='55000';
 end if;
 return new;
end $$;
revoke all on function tida_private.guard_order() from public,anon,authenticated;
create trigger tida_work_order_guard before insert or update on public.tida_work_orders for each row execute function tida_private.guard_order();
create trigger tida_order_audit after insert or update on public.tida_work_orders for each row execute function tida_private.audit_row();
create function tida_private.guard_job() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.tida_work_orders o join tida_private.provider_registry p on p.id=new.provider_id
 where o.id=new.order_id and o.scope_version=new.scope_version
 and o.status in ('Queued','In Progress') and p.enabled and tida_private.service_ready(o.service_id)) then
  raise exception 'Execution not operationally ready' using errcode='55000';
 end if;
 if new.estimated_cost_minor>coalesce((select spend_limit_minor from tida_private.execution_control where singleton),0) then
  raise exception 'Spend limit exceeded' using errcode='55000';
 end if;
 return new;
end $$;
revoke all on function tida_private.guard_job() from public,anon,authenticated;
create trigger tida_oms_job_guard before insert or update on tida_private.oms_jobs for each row execute function tida_private.guard_job();
commit;
