-- Transactional production-safe test; synthetic fixtures never persist.
begin;
insert into auth.users(id,email,phone,phone_confirmed_at) values('00000000-0000-4000-8000-00000000d004','oms-test@example.invalid','+255700000004',now());
insert into public.tida_businesses(id,owner_id,name) values('00000000-0000-4000-8000-00000000d005','00000000-0000-4000-8000-00000000d004','OMS transaction test');
do $$
begin
 if not tida_private.transition_allowed('Draft','Submitted') or tida_private.transition_allowed('Draft','Delivered') or tida_private.transition_allowed('Completed','Refunded') then raise exception 'Transition graph mismatch';end if;
 if exists(select 1 from tida_private.claim_oms_job('fixture-worker')) then raise exception 'Worker claimed a locked job';end if;
 if tida_private.service_ready('DM01') or tida_private.service_ready('BC10') then raise exception 'Service gate bypass';end if;
 if (select execution_enabled from tida_private.execution_control where singleton) then raise exception 'Execution lock open';end if;
 if (select spend_limit_minor from tida_private.execution_control where singleton)<>0 then raise exception 'Spend not zero';end if;
 begin
  insert into public.tida_work_orders(business_id,service_id,scope_text,amount_minor) values('00000000-0000-4000-8000-00000000d005','DM01','Synthetic test scope only',0);
  raise exception 'Disabled order allowed';
 exception when object_not_in_prerequisite_state then null;end;
 insert into tida_private.provider_registry(id,category) values('synthetic_test','ai');
 begin
  insert into tida_private.oms_jobs(order_id,scope_version,provider_id,action_digest,action_type,idempotency_key,estimated_cost_minor,currency) values('00000000-0000-4000-8000-00000000d006',1,'synthetic_test',repeat('0',64),'research','synthetic-fixture-idempotency',0,'TZS');
  raise exception 'Disabled job allowed';
 exception when object_not_in_prerequisite_state then null;end;
 begin
  update tida_private.provider_registry set enabled=true where id='synthetic_test';
  raise exception 'Provider activation allowed';
 exception when check_violation then null;end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000d004',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000d004","aal":"aal1","is_anonymous":false}',true);
do $$
begin
 if exists(select 1 from public.tida_work_orders) then raise exception 'Order leakage';end if;
 begin
  insert into public.tida_work_orders(business_id,service_id,scope_text,amount_minor) values('00000000-0000-4000-8000-00000000d005','DM01','Attempt direct order',0);
  raise exception 'Customer order mutation allowed';
 exception when insufficient_privilege then null;end;
 begin
  perform 1 from tida_private.oms_jobs;
  raise exception 'Private jobs exposed';
 exception when insufficient_privilege then null;end;
 begin
  perform 1 from tida_private.cost_ledger;
  raise exception 'Private costs exposed';
 exception when insufficient_privilege then null;end;
end $$;
set local role anon;
do $$
begin
 begin
  perform 1 from public.tida_work_orders;
  raise exception 'Anonymous order access';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
select 'PASS: OMS global lock, readiness, provider lock, customer/anonymous write and read isolation, zero spend; rolled back' as result;
