begin;
-- D002 amendment: email/password identifies the account; phone confirmation is mandatory.
-- A provider and real OTP delivery must be verified before opening user data access.
create table tida_private.auth_readiness (
 singleton boolean primary key default true check(singleton),
 sms_verified boolean not null default false,
 verified_at timestamptz,
 check ((sms_verified and verified_at is not null) or (not sms_verified and verified_at is null))
);
insert into tida_private.auth_readiness default values;
alter table tida_private.auth_readiness enable row level security;
revoke all on tida_private.auth_readiness from public,anon,authenticated;
create or replace function tida_private.verified() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select sms_verified from tida_private.auth_readiness where singleton),false)
 and coalesce((select email is not null and email<>'' and phone is not null
   and phone<>'' and phone_confirmed_at is not null
   from auth.users where id=auth.uid()),false)
 and coalesce(auth.jwt()->>'is_anonymous','false')='false'
$$;
revoke all on function tida_private.verified() from public,anon,authenticated;
grant execute on function tida_private.verified() to authenticated;
commit;
