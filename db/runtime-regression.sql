begin;
do $$
begin
 if exists(select 1 from tida_private.claim_oms_job('synthetic-worker')) then raise exception 'Claim opened';end if;
 if tida_private.recover_expired_jobs(25)<>0 then raise exception 'Unexpected real job';end if;
 begin perform tida_private.settle_oms_job('00000000-0000-4000-8000-00000000f001','synthetic-worker','synthetic-receipt',repeat('0',64),0,'TZS','synthetic evidence');
 raise exception 'Nonexistent job settled';exception when object_not_in_prerequisite_state then null;end;
 begin perform tida_private.persist_snippe_reconciliation('synthetic-event',repeat('0',64),'synthetic-ref','00000000-0000-4000-8000-00000000f002',100,'TZS');
 raise exception 'Locked payment reconciled';exception when object_not_in_prerequisite_state then null;end;
 if exists(select 1 from tida_private.payment_intents) or exists(select 1 from tida_private.payment_receipts) or exists(select 1 from tida_private.cost_ledger) then raise exception 'Unexpected financial records';end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform tida_private.recover_expired_jobs(25);raise exception 'Customer worker authority';exception when insufficient_privilege then null;end;
 begin perform tida_private.persist_snippe_reconciliation('synthetic-event',repeat('0',64),'synthetic-ref','00000000-0000-4000-8000-00000000f002',100,'TZS');raise exception 'Customer payment authority';exception when insufficient_privilege then null;end;
end $$;
rollback;
select 'PASS: runtime lease and settlement fail closed; payment locked; no financial records/authority; rollback' as result;
