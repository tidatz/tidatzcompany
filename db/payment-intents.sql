-- Private Snippe reconciliation transaction, still locked by existing provider/readiness gates.
-- No payment creation, settlement, external API calls, refunds or financial transactions.
begin;
create table tida_private.payment_intents (
 provider_reference text primary key check(provider_reference ~ '^[A-Za-z0-9_-]{1,200}$'),
 order_id uuid not null unique references public.tida_work_orders(id),
 provider_id text not null default 'snippe' references tida_private.provider_registry(id) check(provider_id='snippe'),
 amount_minor bigint not null check(amount_minor>0),
 currency text not null default 'TZS' check(currency='TZS'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null check(expires_at>created_at),
 verified_at timestamptz
);
alter table tida_private.payment_intents enable row level security;
revoke all on tida_private.payment_intents from public,anon,authenticated,service_role;
create function tida_private.guard_payment_intent() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' and (new.verified_at is not null or not exists(
  select 1 from public.tida_work_orders o join tida_private.provider_registry p on p.id=new.provider_id
  where o.id=new.order_id and o.status='Awaiting Payment' and o.currency=new.currency and o.amount_minor=new.amount_minor
   and p.enabled and p.category='payment' and tida_private.service_ready(o.service_id)
 )) then raise exception 'Payment intent not ready' using errcode='55000';end if;
 if tg_op='UPDATE' and (new.provider_reference<>old.provider_reference or new.order_id<>old.order_id or new.provider_id<>old.provider_id or new.amount_minor<>old.amount_minor or new.currency<>old.currency or new.expires_at<>old.expires_at or new.created_at<>old.created_at or old.verified_at is not null or new.verified_at is null) then
  raise exception 'Payment intent immutable' using errcode='55000';end if;
 return new;
end $$;
revoke all on function tida_private.guard_payment_intent() from public,anon,authenticated,service_role;
create trigger tida_payment_intent_guard before insert or update on tida_private.payment_intents for each row execute function tida_private.guard_payment_intent();
-- Invocation is restricted to a future dedicated trusted runtime, never a browser REST client.
-- Caller MUST authenticate raw signed webhook and independently retrieve trusted Snippe status first.
create function tida_private.persist_snippe_reconciliation(p_event text,p_digest text,p_reference text,p_order uuid,p_amount bigint,p_currency text)
returns text language plpgsql security invoker set search_path='' as $$
declare i tida_private.payment_intents%rowtype; e tida_private.payment_event_inbox%rowtype; o public.tida_work_orders%rowtype;
begin
 if p_event is null or p_event !~ '^[A-Za-z0-9_-]{1,200}$' or p_digest is null or p_digest !~ '^[a-f0-9]{64}$'
 or p_reference is null or p_reference !~ '^[A-Za-z0-9_-]{1,200}$' or p_amount is null or p_amount<=0 or p_currency is distinct from 'TZS' then
   raise exception 'Invalid reconciliation metadata' using errcode='22023';
 end if;
 if not exists(select 1 from tida_private.provider_registry p where p.id='snippe' and p.enabled and p.category='payment') then raise exception 'Payment provider not ready' using errcode='55000';end if;
 select * into i from tida_private.payment_intents where provider_reference=p_reference for update;
 if not found or i.order_id is distinct from p_order or i.amount_minor<>p_amount or i.currency<>p_currency then raise exception 'Expected payment intent not matched' using errcode='55000';end if;
 select * into e from tida_private.payment_event_inbox where provider_id='snippe' and event_id=p_event;
 if found then
  if e.event_digest=p_digest and e.provider_reference=p_reference and e.reconciled_at is not null and i.verified_at is not null then return 'already-reconciled';end if;
  raise exception 'Conflicting or incomplete event' using errcode='55000';
 end if;
 if i.verified_at is not null or i.expires_at<=now() then raise exception 'Intent already reconciled or requires manual reconciliation' using errcode='55000';end if;
 select * into o from public.tida_work_orders where id=i.order_id for update;
 if not found or o.status<>'Awaiting Payment' or o.amount_minor<>p_amount or o.currency<>p_currency or not tida_private.service_ready(o.service_id) then raise exception 'Order not ready for reconciliation' using errcode='55000';end if;
 insert into tida_private.payment_event_inbox(provider_id,event_id,provider_reference,event_digest,event_type,reconciled_at)
 values('snippe',p_event,p_reference,p_digest,'payment.completed',now());
 insert into tida_private.payment_receipts(order_id,provider_id,external_receipt,amount_minor,currency,verified_at)
 values(i.order_id,'snippe',p_reference,p_amount,p_currency,now());
 update tida_private.payment_intents set verified_at=now() where provider_reference=p_reference;
 update public.tida_work_orders set status='Payment Verified' where id=i.order_id;
 return 'reconciled';
end $$;
revoke all on function tida_private.persist_snippe_reconciliation(text,text,text,uuid,bigint,text) from public,anon,authenticated,service_role;
commit;
