begin;
insert into tida_private.provider_registry(id,category) values('snippe','payment');
-- Store a minimal signed-event fingerprint, not raw webhook payload/PII.
create table tida_private.payment_event_inbox (
 provider_id text not null references tida_private.provider_registry(id),
 event_id text not null check(char_length(trim(event_id)) between 1 and 200),
 provider_reference text not null check(char_length(trim(provider_reference)) between 1 and 200),
 event_digest text not null check(event_digest ~ '^[a-f0-9]{64}$'),
 event_type text not null check(event_type in ('payment.completed','payment.failed','payment.voided','payment.expired')),
 received_at timestamptz not null default now(),
 reconciled_at timestamptz,
 primary key(provider_id,event_id)
);
create index tida_payment_event_reference on tida_private.payment_event_inbox(provider_id,provider_reference);
alter table tida_private.payment_event_inbox enable row level security;
revoke all on tida_private.payment_event_inbox from public,anon,authenticated;
commit;
