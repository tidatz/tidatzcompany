-- Private OMS lifecycle: never creates or enables an external worker.
begin;
create or replace function tida_private.guard_job() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and (new.status<>'pending' or new.attempts<>0) then raise exception 'Jobs start pending' using errcode='55000';end if;
 if tg_op='UPDATE' then
   if new.id<>old.id or new.order_id<>old.order_id or new.scope_version<>old.scope_version or new.provider_id<>old.provider_id or new.action_digest<>old.action_digest or new.action_type<>old.action_type or new.idempotency_key<>old.idempotency_key or new.estimated_cost_minor<>old.estimated_cost_minor or new.currency<>old.currency or new.max_attempts<>old.max_attempts or new.available_at<>old.available_at then
     raise exception 'Job identity is immutable' using errcode='55000';
   end if;
   if new.status<>old.status and not ((old.status='pending' and new.status in ('leased','blocked','cancelled')) or (old.status='leased' and new.status in ('succeeded','failed','blocked'))) then
     raise exception 'Invalid job transition; automatic retry is locked' using errcode='55000';
   end if;
   if old.status='leased' and new.status='leased' and (new.worker_id is distinct from old.worker_id or new.lease_until is distinct from old.lease_until or new.attempts<>old.attempts) then raise exception 'Lease identity is immutable' using errcode='55000'; end if;
   if new.status='leased' and old.status='pending' and new.attempts<>old.attempts+1 then raise exception 'Attempt accounting mismatch' using errcode='55000';end if;
   if new.status<>'leased' and new.attempts<>old.attempts then raise exception 'Attempt accounting immutable' using errcode='55000';end if;
   if new.status='succeeded' and old.status<>'succeeded' and (old.lease_until<=now() or not exists(select 1 from tida_private.job_result_evidence e where e.job_id=new.id and e.attempt=new.attempts and e.verified_at<=now()) or not exists(select 1 from tida_private.cost_ledger l where l.job_id=new.id and l.event='settled' and l.currency=new.currency and l.amount_minor<=new.estimated_cost_minor)) then
     raise exception 'Verified provider output required' using errcode='55000';
   end if;
 end if;
 -- Stopping a job must remain possible after readiness is revoked. No result or cost is invented.
 if tg_op='UPDATE' and new.status in ('blocked','cancelled','failed') and new.status<>old.status then
  return new;
 end if;
 if not exists(select 1 from public.tida_work_orders o join tida_private.provider_registry p on p.id=new.provider_id
 where o.id=new.order_id and o.scope_version=new.scope_version and o.status in ('Queued','In Progress') and p.enabled and tida_private.service_ready(o.service_id)) then
  raise exception 'Execution not operationally ready' using errcode='55000';
 end if;
 if new.estimated_cost_minor>coalesce((select spend_limit_minor from tida_private.execution_control where singleton),0) then raise exception 'Spend limit exceeded' using errcode='55000';end if;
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
-- Trusted runtime must first verify provider result and exact cost. A function call alone is not proof.
-- No authenticated/anon grants; no server key or worker is provisioned.
create function tida_private.settle_oms_job(p_job uuid,p_worker text,p_receipt text,p_digest text,p_cost bigint,p_currency text,p_evidence text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare j tida_private.oms_jobs%rowtype;
begin
 if p_worker is null or p_worker !~ '^[A-Za-z0-9_-]{1,100}$' or p_receipt is null or char_length(trim(p_receipt)) not between 1 and 500
 or p_digest is null or p_digest !~ '^[a-f0-9]{64}$' or p_cost is null or p_cost<0
 or p_evidence is null or char_length(trim(p_evidence)) not between 1 and 500 then raise exception 'Invalid settlement evidence' using errcode='22023';end if;
 -- Serialize with the claim path; acquire global lock before job lock.
 perform 1 from tida_private.execution_control where singleton for update;
 select * into j from tida_private.oms_jobs where id=p_job for update;
 if not found or j.status<>'leased' or j.worker_id<>p_worker or j.lease_until<=now() then raise exception 'Valid unexpired job lease required' using errcode='55000';end if;
 if p_currency is distinct from j.currency or p_cost>j.estimated_cost_minor then raise exception 'Cost exceeds the exact reservation' using errcode='55000';end if;
 insert into tida_private.job_result_evidence(job_id,attempt,provider_receipt,result_digest,verified_at)
 values(j.id,j.attempts,p_receipt,p_digest,now());
 insert into tida_private.cost_ledger(job_id,event,amount_minor,currency,evidence_ref)
 values(j.id,'settled',p_cost,j.currency,p_evidence);
 update tida_private.oms_jobs set status='succeeded',lease_until=null,worker_id=null where id=j.id;
 return true;
end $$;
revoke all on function tida_private.settle_oms_job(uuid,text,text,text,bigint,text,text) from public,anon,authenticated,service_role;
-- When a provider times out, outcome and billed cost are unknown. Retain reserved funds; do not automatically retry.
create function tida_private.recover_expired_jobs(p_limit integer default 25) returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'Invalid bounded recovery size' using errcode='22023';end if;
 perform 1 from tida_private.execution_control where singleton for update;
 with expired as(select id from tida_private.oms_jobs where status='leased' and lease_until<=now() order by lease_until,id for update skip locked limit p_limit)
 update tida_private.oms_jobs j set status='blocked',lease_until=null,worker_id=null from expired e where j.id=e.id;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function tida_private.recover_expired_jobs(integer) from public,anon,authenticated,service_role;
-- Improve the pending claim filter: do not reserve costs on a stale/unapproved/provider-disabled job.
create or replace function tida_private.claim_oms_job(p_worker_id text) returns setof tida_private.oms_jobs
language plpgsql security invoker set search_path='' as $$
declare ctrl tida_private.execution_control%rowtype; j tida_private.oms_jobs%rowtype; committed_cost numeric;
begin
 if p_worker_id is null or p_worker_id !~ '^[A-Za-z0-9_-]{1,100}$' then raise exception 'Invalid worker identity' using errcode='22023';end if;
 select * into ctrl from tida_private.execution_control where singleton for update;
 if not found or not ctrl.execution_enabled then return; end if;
 select coalesce(sum(case when s.id is not null then s.amount_minor when l.id is not null then 0 else r.amount_minor end),0)
 into committed_cost from tida_private.cost_ledger r
 left join tida_private.cost_ledger s on s.job_id=r.job_id and s.event='settled'
 left join tida_private.cost_ledger l on l.job_id=r.job_id and l.event='released'
 where r.event='reserved' and r.currency=ctrl.budget_currency;
 select x.* into j from tida_private.oms_jobs x join public.tida_work_orders o on o.id=x.order_id join tida_private.provider_registry p on p.id=x.provider_id
 where x.status='pending' and x.available_at<=now() and x.attempts<x.max_attempts and x.currency=ctrl.budget_currency
 and committed_cost+x.estimated_cost_minor<=ctrl.spend_limit_minor
 and o.scope_version=x.scope_version and o.status in ('Queued','In Progress') and p.enabled and tida_private.service_ready(o.service_id)
 and not exists(select 1 from tida_private.cost_ledger l where l.job_id=x.id)
 and (x.action_type not in ('render','publish','ad_change','send_message','deployment','payment','refund','destructive_change') or exists(
  select 1 from public.tida_order_approvals a where a.order_id=x.order_id and a.scope_version=x.scope_version and a.action_digest=x.action_digest and a.decision='approved' and a.decided_at<=now()))
 order by x.available_at,x.created_at,x.id for update of x skip locked limit 1;
 if not found then return;end if;
 insert into tida_private.cost_ledger(job_id,event,amount_minor,currency,evidence_ref)
 values(j.id,'reserved',j.estimated_cost_minor,j.currency,'lease:'||j.id::text);
 update tida_private.oms_jobs set status='leased',attempts=attempts+1,lease_until=now()+interval '5 minutes',worker_id=p_worker_id where id=j.id returning * into j;
 return next j;
end $$;
revoke all on function tida_private.claim_oms_job(text) from public,anon,authenticated,service_role;
commit;
