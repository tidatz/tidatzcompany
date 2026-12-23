-- Transactional synthetic fixtures. No real account, SMS, provider call, payment or spend.
begin;
insert into auth.users(id,email,phone,phone_confirmed_at) values
 ('00000000-0000-4000-8000-00000000e001','request-a@example.invalid','+255700000011',now()),
 ('00000000-0000-4000-8000-00000000e002','request-b@example.invalid','+255700000012',now());
insert into public.tida_businesses(id,owner_id,name) values
 ('00000000-0000-4000-8000-00000000e003','00000000-0000-4000-8000-00000000e001','Synthetic A'),
 ('00000000-0000-4000-8000-00000000e004','00000000-0000-4000-8000-00000000e002','Synthetic B');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000e001',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000e001","aal":"aal1","is_anonymous":false}',true);
do $$ begin
 begin
 insert into public.tida_inquiries(business_id,service_id,summary) values('00000000-0000-4000-8000-00000000e003','DM01','Blocked SMS readiness regression');
 raise exception 'Unverified account submitted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Only inside this transaction: test authenticated RLS without a real SMS provider.
update tida_private.auth_readiness set sms_verified=true,verified_at=now();
set local role authenticated;
do $$
declare r uuid; j record; n integer:=0;
begin
 for j in select id from public.tida_service_catalog where design_status='approved' order by id loop
  insert into public.tida_inquiries(business_id,service_id,summary,delivery_preference,diagnosis_requested)
  values('00000000-0000-4000-8000-00000000e003',j.id,'Synthetic intake, no order or external execution','managed',true) returning id into r;
  if not exists(select 1 from public.tida_request_steps where inquiry_id=r and selected and step_key='brief') or not exists(select 1 from public.tida_request_steps where inquiry_id=r and selected and step_key='dashboard-delivery') then raise exception 'Missing required steps %',j.id;end if;
  if exists(select 1 from public.tida_request_steps where inquiry_id=r and (status<>'planned' or (optional and selected))) then raise exception 'Unexpected execution/optional scope';end if;
  n:=n+1;
 end loop;
 if n<>29 then raise exception 'Incorrect service coverage';end if;
 insert into public.tida_inquiries(business_id,service_id,summary,optional_steps,client_reference)
 values('00000000-0000-4000-8000-00000000e003','DM03','Synthetic Meta plan with optional launch',array['launch'],'00000000-0000-4000-8000-00000000e010') returning id into r;
 perform set_config('tida_request_test.id',r::text,true);
 if not exists(select 1 from public.tida_request_steps where inquiry_id=r and step_key='launch' and optional and selected and status='planned') then raise exception 'Missing optional plan';end if;
 if (select count(*) from public.tida_request_events where inquiry_id=r and kind='submitted')<>1 then raise exception 'Missing submitted event';end if;
 begin
 insert into public.tida_inquiries(business_id,service_id,summary,client_reference)
 values('00000000-0000-4000-8000-00000000e003','DM03','Duplicate synthetic request','00000000-0000-4000-8000-00000000e010');
 raise exception 'Duplicate request accepted';exception when unique_violation then null;end;
 begin
 insert into public.tida_inquiries(business_id,service_id,summary,optional_steps)
 values('00000000-0000-4000-8000-00000000e003','DM03','Unknown optional step',array['publish']);
 raise exception 'Unknown option accepted';exception when invalid_parameter_value then null;end;
 begin
 insert into public.tida_inquiries(business_id,service_id,summary)
 values('00000000-0000-4000-8000-00000000e003','BC10','Unapproved service design');
 raise exception 'Unapproved plan accepted';exception when object_not_in_prerequisite_state or insufficient_privilege then null;end;
 begin
 update public.tida_request_steps set status='succeeded' where inquiry_id=r;
 raise exception 'Customer forged success';exception when insufficient_privilege then null;end;
 insert into public.tida_request_events(inquiry_id,kind,message) values(r,'information','New synthetic context');
 insert into public.tida_request_events(inquiry_id,kind) values(r,'withdrawn');
 if (select request_state from public.tida_inquiries where id=r)<>'withdrawn' then raise exception 'Withdrawal not persisted';end if;
 begin
 insert into public.tida_request_events(inquiry_id,kind,message) values(r,'information','After withdrawal');
 raise exception 'Closed request mutated';exception when object_not_in_prerequisite_state then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000e002',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000e002","aal":"aal1","is_anonymous":false}',true);
do $$
begin
 if exists(select 1 from public.tida_request_steps) or exists(select 1 from public.tida_request_events) then raise exception 'Cross tenant plan exposed';end if;
 begin
 insert into public.tida_request_events(inquiry_id,kind,message) values(current_setting('tida_request_test.id')::uuid,'information','Foreign case access');
 raise exception 'Cross tenant case mutated';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if exists(select 1 from public.tida_work_orders) or exists(select 1 from tida_private.oms_jobs) then raise exception 'Customer intake created actual order/jobs';end if;
 if (select count(*) from tida_private.request_templates)<>29 then raise exception 'Template count wrong';end if;
end $$;
set local role anon;
do $$ begin
 begin perform 1 from public.tida_request_steps;raise exception 'Anon read allowed';exception when insufficient_privilege then null;end;
end $$;
rollback;
select 'PASS: 29 service-specific persisted plans; optional scope, idempotency, withdrawal, tenant isolation, closed execution; rollback' as result;
