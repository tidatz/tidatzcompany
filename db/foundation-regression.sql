-- Production-safe transactional regression: synthetic users and business records roll back.
begin;
insert into auth.users (id,email,email_confirmed_at,phone,phone_confirmed_at)
values ('00000000-0000-4000-8000-00000000a001','tida-test-a@example.invalid',now(),'+255700000001',now()),
       ('00000000-0000-4000-8000-00000000b002','tida-test-b@example.invalid',now(),'+255700000002',now()),
       ('00000000-0000-4000-8000-00000000c003','tida-test-c@example.invalid',now(),null,null);
insert into public.tida_founders(user_id) values ('00000000-0000-4000-8000-00000000b002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000a001',true),
 set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a001","aal":"aal1","is_anonymous":false}',true);
do $$
begin
 begin
  insert into public.tida_businesses(name) values('Must fail while SMS is not ready');
  raise exception 'Readiness bypass';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Test-only readiness override inside this transaction; not persisted.
update tida_private.auth_readiness set sms_verified=true,verified_at=now();
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000a001',true),
 set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a001","aal":"aal1","is_anonymous":false}',true);
do $$
declare bid uuid;
begin
 insert into public.tida_profiles(intent,language) values('business','sw');
 insert into public.tida_businesses(name,industry) values('TIDA test A','test') returning id into bid;
 insert into public.tida_businesses(name,industry) values('TIDA test A2','test');
 if (select count(*) from public.tida_businesses)<>2 then raise exception 'multiple business creation failed'; end if;
 insert into public.tida_contacts(business_id,name,email) values(bid,'test contact','test@example.invalid');
 insert into public.tida_inquiries(business_id,service_id,summary) values(bid,'DM01','Test interest only, not an order');
 insert into public.tida_academy_goals(goal) values('Learn in test');
 perform set_config('tida_test.business_a',bid::text,true);
 begin
  insert into public.tida_inquiries(business_id,service_id,summary) values(bid,'BC10','Unapproved service interest');
  raise exception 'Unapproved service allowed';
 exception when insufficient_privilege or object_not_in_prerequisite_state then null; end;
 begin
  update public.tida_service_catalog set operational_status='enabled' where id='DM01';
  raise exception 'Activation allowed';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.tida_founders(user_id) values(auth.uid());
  raise exception 'Founder escalation allowed';
 exception when insufficient_privilege then null; end;
 begin
  update public.tida_inquiries set status='completed';
  raise exception 'Forged completion allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000b002',true),
 set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000b002","aal":"aal1","is_anonymous":false}',true);
do $$
declare foreign_id uuid := current_setting('tida_test.business_a')::uuid;
begin
 if exists(select 1 from public.tida_businesses) then raise exception 'Cross-tenant business read'; end if;
 if exists(select 1 from public.tida_contacts) then raise exception 'Cross-tenant CRM read'; end if;
 if exists(select 1 from public.tida_inquiries) then raise exception 'Cross-tenant inquiry read'; end if;
 if exists(select 1 from public.tida_academy_goals) then raise exception 'Cross-user Academy read'; end if;
 if exists(select 1 from public.tida_audit_events) then raise exception 'Audit visible at aal1'; end if;
 if exists(select 1 from public.tida_founders) then raise exception 'Founder visible at aal1'; end if;
 begin
  insert into public.tida_contacts(business_id,name) values(foreign_id,'test blocked');
  raise exception 'Cross-tenant CRM insert';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.tida_inquiries(business_id,service_id,summary) values(foreign_id,'DM01','Test blocked inquiry');
  raise exception 'Cross-tenant intake insert';
 exception when insufficient_privilege then null; end;
 update public.tida_businesses set name='Tamper' where id=foreign_id;
 if found then raise exception 'Cross-tenant business update'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000b002","aal":"aal2","is_anonymous":false}',true);
do $$
begin
 if (select count(*) from public.tida_founders)<>1 then raise exception 'Founder aal2 lookup failed'; end if;
 if (select count(*) from public.tida_inquiries)<>1 then raise exception 'Founder intake read failed'; end if;
 if (select count(*) from public.tida_audit_events)<5 then raise exception 'Audit trigger failed'; end if;
 if exists(select 1 from public.tida_contacts) then raise exception 'Founder unnecessary CRM data exposure'; end if;
 begin
  delete from public.tida_audit_events;
  raise exception 'Audit tampering allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000c003',true),
 set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000c003","aal":"aal1","is_anonymous":false}',true);
do $$
begin
 begin
  insert into public.tida_businesses(name) values('Unverified');
  raise exception 'Unverified phone writes allowed';
 exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$
begin
 if (select count(*) from public.tida_service_catalog)<>30 then raise exception 'Catalog missing'; end if;
 if exists(select 1 from public.tida_service_catalog where operational_status<>'disabled') then raise exception 'Unexpected ready service'; end if;
 begin
  perform 1 from public.tida_businesses;
  raise exception 'Anonymous access allowed';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'PASS: SMS gate, isolation, phone verification, founder MFA gate, audit, readiness, anonymous access; rolled back' as result;
