-- Scoped server capability for eHub SMS Auth hook, locked and capped at zero by default.
begin;
create schema tida_sms_runtime;
revoke all on schema tida_sms_runtime from public,anon,authenticated;
grant usage on schema tida_sms_runtime to anon;
create table tida_private.sms_control(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 max_messages integer not null default 0 check(max_messages between 0 and 100000),
 token_hash bytea check(token_hash is null or octet_length(token_hash)=32),
 check(not enabled or (max_messages>0 and token_hash is not null))
);
insert into tida_private.sms_control default values;
create table tida_private.sms_dispatch(
 hook_hash text primary key check(hook_hash ~ '^[a-f0-9]{64}$'),
 payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 recipient_hash text not null check(recipient_hash ~ '^[a-f0-9]{64}$'),
 state text not null default 'reserved' check(state in ('reserved','accepted','uncertain')),
 provider_receipt_hash text check(provider_receipt_hash is null or provider_receipt_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 check((state='reserved' and finished_at is null and provider_receipt_hash is null) or (state='accepted' and finished_at is not null and provider_receipt_hash is not null) or (state='uncertain' and finished_at is not null and provider_receipt_hash is null))
);
create index tida_sms_dispatch_recipient on tida_private.sms_dispatch(recipient_hash,created_at);
alter table tida_private.sms_control enable row level security;
alter table tida_private.sms_dispatch enable row level security;
revoke all on tida_private.sms_control,tida_private.sms_dispatch from public,anon,authenticated,service_role;
-- A dedicated non-exposed schema and narrowly scoped secret. This is not user authentication.
create function tida_sms_runtime.reserve(p_token text,p_hook text,p_payload text,p_recipient text) returns text
language plpgsql security definer set search_path='' as $$
declare c tida_private.sms_control%rowtype; d tida_private.sms_dispatch%rowtype;
begin
 if auth.uid() is not null or p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_hook is null or p_hook !~ '^[a-f0-9]{64}$' or p_payload is null or p_payload !~ '^[a-f0-9]{64}$' or p_recipient is null or p_recipient !~ '^[a-f0-9]{64}$' then return 'denied';end if;
 select * into c from tida_private.sms_control where singleton for update;
 if not found or c.token_hash is null or c.token_hash<>pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')) then return 'denied';end if;
 if not c.enabled then return 'locked';end if;
 select * into d from tida_private.sms_dispatch where hook_hash=p_hook;
 if found then
   if d.payload_hash=p_payload and d.recipient_hash=p_recipient and d.state='accepted' then return 'already-accepted';end if;
   return 'blocked';
 end if;
 if (select count(*) from tida_private.sms_dispatch)>=c.max_messages then return 'budget-exhausted';end if;
 if exists(select 1 from tida_private.sms_dispatch where recipient_hash=p_recipient and created_at>now()-interval '60 seconds')
 or (select count(*) from tida_private.sms_dispatch where recipient_hash=p_recipient and created_at>now()-interval '24 hours')>=3 then return 'rate-limited';end if;
 insert into tida_private.sms_dispatch(hook_hash,payload_hash,recipient_hash) values(p_hook,p_payload,p_recipient);
 return 'reserved';
end $$;
revoke all on function tida_sms_runtime.reserve(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function tida_sms_runtime.reserve(text,text,text,text) to anon;
create function tida_sms_runtime.finish(p_token text,p_hook text,p_payload text,p_receipt text) returns boolean
language plpgsql security definer set search_path='' as $$
declare c tida_private.sms_control%rowtype;
begin
 if auth.uid() is not null or p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_hook is null or p_hook !~ '^[a-f0-9]{64}$' or p_payload is null or p_payload !~ '^[a-f0-9]{64}$' or (p_receipt is not null and p_receipt !~ '^[a-f0-9]{64}$') then return false;end if;
 select * into c from tida_private.sms_control where singleton for update;
 if not found or c.token_hash is null or c.token_hash<>pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')) then return false;end if;
 update tida_private.sms_dispatch set state=case when p_receipt is null then 'uncertain' else 'accepted' end,provider_receipt_hash=p_receipt,finished_at=now()
 where hook_hash=p_hook and payload_hash=p_payload and state='reserved';
 return found;
end $$;
revoke all on function tida_sms_runtime.finish(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function tida_sms_runtime.finish(text,text,text,text) to anon;
-- Public wrappers are invoker-only; the scoped capability checks the secret before any work.
create function public.tida_reserve_sms(p_token text,p_hook text,p_payload text,p_recipient text) returns text
language sql security invoker set search_path='' as $$ select tida_sms_runtime.reserve(p_token,p_hook,p_payload,p_recipient) $$;
create function public.tida_finish_sms(p_token text,p_hook text,p_payload text,p_receipt text) returns boolean
language sql security invoker set search_path='' as $$ select tida_sms_runtime.finish(p_token,p_hook,p_payload,p_receipt) $$;
revoke all on function public.tida_reserve_sms(text,text,text,text),public.tida_finish_sms(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.tida_reserve_sms(text,text,text,text),public.tida_finish_sms(text,text,text,text) to anon;
insert into tida_private.provider_registry(id,category) values('ehub-sms','communication');
commit;
