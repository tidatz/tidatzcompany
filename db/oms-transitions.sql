-- Guard state transitions using persisted evidence, not AI- or client-supplied booleans.
-- The provider and global execution locks remain closed. No RPC is exposed to customers.
begin;
create function tida_private.transition_allowed(p_from text,p_to text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(case p_from
  when 'Draft' then p_to in ('Submitted','Cancelled')
  when 'Submitted' then p_to in ('Needs Information','Assessing','Cancelled')
  when 'Needs Information' then p_to in ('Submitted','Cancelled')
  when 'Assessing' then p_to in ('Needs Information','Awaiting Agreement','Blocked','Cancelled')
  when 'Awaiting Agreement' then p_to in ('Awaiting Payment','Cancelled')
  when 'Awaiting Payment' then p_to in ('Payment Verified','Cancelled')
  when 'Payment Verified' then p_to in ('Queued','Blocked')
  when 'Queued' then p_to in ('In Progress','Blocked','Cancelled')
  when 'In Progress' then p_to in ('Quality Review','Blocked','Failed')
  when 'Quality Review' then p_to in ('Revision','Awaiting Approval','Delivered','Blocked')
  when 'Awaiting Approval' then p_to in ('Revision','Delivered','Blocked')
  when 'Revision' then p_to in ('In Progress','Blocked')
  when 'Delivered' then p_to in ('Completed','Revision')
  else false end,false)
$$;
revoke all on function tida_private.transition_allowed(text,text) from public,anon,authenticated;

create or replace function tida_private.guard_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare agreement_ok boolean; payment_ok boolean;
begin
 if tg_op='INSERT' then
   if new.status<>'Draft' or not tida_private.service_ready(new.service_id) then raise exception 'Service not operationally ready' using errcode='55000';end if;
   return new;
 end if;
 if new.business_id<>old.business_id or new.service_id<>old.service_id or new.id<>old.id or new.scope_version<>old.scope_version
 or new.scope_text<>old.scope_text or new.currency<>old.currency or new.amount_minor<>old.amount_minor then
   raise exception 'Order identity and scoped quote are immutable; use a separately authorized scope amendment' using errcode='55000';
 end if;
 if new.status=old.status then return new; end if;
 if not tida_private.transition_allowed(old.status,new.status) then raise exception 'Invalid order transition' using errcode='55000';end if;
 -- Permit safe halt/cancellation if readiness was subsequently revoked; never auto-refund.
 if new.status in ('Cancelled','Failed','Blocked') then return new; end if;
 if not tida_private.service_ready(new.service_id) then raise exception 'Service not operationally ready' using errcode='55000';end if;
 agreement_ok:=exists(select 1 from tida_private.order_agreements a where a.order_id=new.id and a.scope_version=new.scope_version and a.approved_at<=now());
 payment_ok:=new.amount_minor>0 and (select coalesce(sum(r.amount_minor),0)=new.amount_minor from tida_private.payment_receipts r
 join tida_private.provider_registry p on p.id=r.provider_id and p.enabled and p.category='payment'
 where r.order_id=new.id and r.currency=new.currency and r.verified_at<=now());
 if new.status in ('Awaiting Payment','Payment Verified','Queued','In Progress','Quality Review','Awaiting Approval','Delivered','Completed') and not agreement_ok then
  raise exception 'Agreement evidence required' using errcode='55000';
 end if;
 if new.status in ('Payment Verified','Queued','In Progress','Quality Review','Awaiting Approval','Delivered','Completed') and not payment_ok then
  raise exception 'Verified matching payment required' using errcode='55000';
 end if;
 if new.status='In Progress' and not exists(select 1 from tida_private.oms_jobs j where j.order_id=new.id and j.scope_version=new.scope_version and j.status in ('leased','succeeded')) then
  raise exception 'Execution job evidence required' using errcode='55000';
 end if;
 if new.status in ('Quality Review','Awaiting Approval','Delivered','Completed') then
  if not exists(select 1 from tida_private.oms_jobs j where j.order_id=new.id and j.scope_version=new.scope_version)
  or exists(select 1 from tida_private.oms_jobs j where j.order_id=new.id and j.scope_version=new.scope_version and j.status<>'succeeded') then
    raise exception 'All in-scope jobs must have verified success' using errcode='55000';
  end if;
 end if;
 if new.status in ('Delivered','Completed') then
  if not exists(select 1 from tida_private.quality_evidence q where q.order_id=new.id and q.scope_version=new.scope_version and q.passed and q.verified_at<=now())
   or exists(select 1 from tida_private.quality_evidence q where q.order_id=new.id and q.scope_version=new.scope_version and not q.passed) then
    raise exception 'Quality evidence is incomplete or contains unresolved failures' using errcode='55000';
  end if;
  if exists(select 1 from public.tida_order_approvals a where a.order_id=new.id and a.scope_version=new.scope_version and a.decision<>'approved') then
    raise exception 'Required approval not granted' using errcode='55000';
  end if;
  if exists(select 1 from tida_private.oms_jobs j where j.order_id=new.id and j.scope_version=new.scope_version and
   j.action_type in ('render','publish','ad_change','send_message','deployment','payment','refund','destructive_change') and not exists(
     select 1 from public.tida_order_approvals a where a.order_id=j.order_id and a.scope_version=j.scope_version and a.action_digest=j.action_digest and a.decision='approved' and a.decided_at<=now())) then
    raise exception 'Exact action approval required' using errcode='55000';
  end if;
  if not exists(select 1 from public.tida_order_deliverables d where d.order_id=new.id and d.scope_version=new.scope_version and d.delivered_at<=now() and d.verified_at<=now()) then
    raise exception 'Verified delivery artifact required' using errcode='55000';
  end if;
 end if;
 if new.status='Completed' and not exists(select 1 from tida_private.order_acceptance a join public.tida_businesses b on b.id=new.business_id and b.owner_id=a.customer_id where a.order_id=new.id and a.scope_version=new.scope_version and a.accepted_at<=now()) then
   raise exception 'Customer acceptance evidence required' using errcode='55000';
 end if;
 return new;
end $$;
revoke all on function tida_private.guard_order() from public,anon,authenticated;

-- Durable evidence produced by a trusted future provider adapter.
create table tida_private.job_result_evidence (
 job_id uuid not null references tida_private.oms_jobs(id),
 attempt integer not null check(attempt between 1 and 3),
 provider_receipt text not null check(char_length(trim(provider_receipt)) between 1 and 500),
 result_digest text not null check(result_digest ~ '^[a-f0-9]{64}$'),
 verified_at timestamptz not null,
 primary key(job_id,attempt)
);
alter table tida_private.job_result_evidence enable row level security;
revoke all on tida_private.job_result_evidence from public,anon,authenticated;
-- A leased job needs exact action approval before it may perform an external/high-risk action.
-- No claim endpoint exists for public users. Private runtime must use an authorized server identity.
create or replace function tida_private.guard_job() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.tida_work_orders o join tida_private.provider_registry p on p.id=new.provider_id
 where o.id=new.order_id and o.scope_version=new.scope_version and o.status in ('Queued','In Progress') and p.enabled and tida_private.service_ready(o.service_id)) then
  raise exception 'Execution not operationally ready' using errcode='55000';
 end if;
 if new.estimated_cost_minor>coalesce((select spend_limit_minor from tida_private.execution_control where singleton),0) then raise exception 'Spend limit exceeded' using errcode='55000';end if;
 if tg_op='INSERT' and (new.status<>'pending' or new.attempts<>0) then raise exception 'Jobs start pending' using errcode='55000';end if;
 if tg_op='UPDATE' then
   if new.id<>old.id or new.order_id<>old.order_id or new.scope_version<>old.scope_version or new.provider_id<>old.provider_id or new.action_digest<>old.action_digest or new.action_type<>old.action_type or new.idempotency_key<>old.idempotency_key or new.estimated_cost_minor<>old.estimated_cost_minor or new.currency<>old.currency then
     raise exception 'Job identity is immutable' using errcode='55000';
   end if;
   if new.status<>old.status and not ((old.status='pending' and new.status in ('leased','blocked','cancelled')) or (old.status='leased' and new.status in ('succeeded','failed','blocked'))) then
     raise exception 'Invalid job transition; automatic retry is locked' using errcode='55000';
   end if;
   if new.status='leased' and old.status='pending' and new.attempts<>old.attempts+1 then raise exception 'Attempt accounting mismatch' using errcode='55000';end if;
   if new.status<>'leased' and new.attempts<>old.attempts then raise exception 'Attempt accounting immutable' using errcode='55000';end if;
   if new.status='succeeded' and not exists(select 1 from tida_private.job_result_evidence e where e.job_id=new.id and e.attempt=new.attempts and e.verified_at<=now()) then
     raise exception 'Verified provider output required' using errcode='55000';
   end if;
 end if;
 if new.status='leased' then
  if new.action_type in ('render','publish','ad_change','send_message','deployment','payment','refund','destructive_change') and not exists(
   select 1 from public.tida_order_approvals a where a.order_id=new.order_id and a.scope_version=new.scope_version and a.action_digest=new.action_digest and a.decision='approved' and a.decided_at<=now()) then
    raise exception 'Exact action approval required' using errcode='55000';
  end if;
  if not exists(select 1 from tida_private.cost_ledger l where l.job_id=new.id and l.event='reserved' and l.amount_minor=new.estimated_cost_minor and l.currency=new.currency)
    or exists(select 1 from tida_private.cost_ledger l where l.job_id=new.id and l.event in ('released','settled')) then
    raise exception 'Active budget reservation required' using errcode='55000';
  end if;
 end if;
 return new;
end $$;
revoke all on function tida_private.guard_job() from public,anon,authenticated;
-- Global zero-spend lock is currency-scoped. Future unlock requires a separate migration/evidence review.
alter table tida_private.execution_control add column budget_currency text not null default 'TZS' check(budget_currency ~ '^[A-Z]{3}$');

create function tida_private.guard_cost_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare reserved bigint; job_currency text;
begin
 select j.currency into job_currency from tida_private.oms_jobs j where j.id=new.job_id for update;
 if not found or new.currency<>job_currency then raise exception 'Cost currency mismatch' using errcode='55000';end if;
 if new.event in ('settled','released') then
   select l.amount_minor into reserved from tida_private.cost_ledger l where l.job_id=new.job_id and l.event='reserved';
   if not found or new.amount_minor>reserved or exists(select 1 from tida_private.cost_ledger l where l.job_id=new.job_id and l.event in ('settled','released')) then
     raise exception 'Invalid reservation settlement' using errcode='55000';
   end if;
 end if;
 return new;
end $$;
revoke all on function tida_private.guard_cost_event() from public,anon,authenticated;
create trigger tida_cost_event_guard before insert on tida_private.cost_ledger for each row execute function tida_private.guard_cost_event();

-- State-changing DB lease is private and ungranted; safe to call as a DBA in tests.
-- It serializes global spending and job claims. No provider call occurs here.
create function tida_private.claim_oms_job(p_worker_id text) returns setof tida_private.oms_jobs
language plpgsql security invoker set search_path='' as $$
declare ctrl tida_private.execution_control%rowtype; j tida_private.oms_jobs%rowtype; committed_cost numeric;
begin
 if p_worker_id is null or p_worker_id !~ '^[A-Za-z0-9_-]{1,100}$' then raise exception 'Invalid worker identity' using errcode='22023';end if;
 select * into ctrl from tida_private.execution_control where singleton for update;
 if not found or not ctrl.execution_enabled then return; end if;
 select * into j from tida_private.oms_jobs x where x.status='pending' and x.available_at<=now()
 and x.attempts<x.max_attempts and x.currency=ctrl.budget_currency
 order by x.available_at,x.created_at for update skip locked limit 1;
 if not found then return;end if;
 select coalesce(sum(case when s.id is not null then s.amount_minor when l.id is not null then 0 else r.amount_minor end),0)
 into committed_cost from tida_private.cost_ledger r
 left join tida_private.cost_ledger s on s.job_id=r.job_id and s.event='settled'
 left join tida_private.cost_ledger l on l.job_id=r.job_id and l.event='released'
 where r.event='reserved' and r.currency=ctrl.budget_currency;
 if committed_cost+j.estimated_cost_minor>ctrl.spend_limit_minor then return;end if;
 insert into tida_private.cost_ledger(job_id,event,amount_minor,currency,evidence_ref)
 values(j.id,'reserved',j.estimated_cost_minor,j.currency,'lease:'||j.id::text);
 update tida_private.oms_jobs set status='leased',attempts=attempts+1,lease_until=now()+interval '5 minutes',worker_id=p_worker_id where id=j.id returning * into j;
 return next j;
end $$;
revoke all on function tida_private.claim_oms_job(text) from public,anon,authenticated;
commit;
