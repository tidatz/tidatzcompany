begin;
insert into auth.users(id,email,phone,phone_confirmed_at) values
 ('00000000-0000-4000-8000-00000000d001','workspace-a@example.invalid','+255700000021',now()),
 ('00000000-0000-4000-8000-00000000d002','workspace-b@example.invalid','+255700000022',now());
insert into public.tida_businesses(id,owner_id,name) values
 ('00000000-0000-4000-8000-00000000d003','00000000-0000-4000-8000-00000000d001','Synthetic A'),
 ('00000000-0000-4000-8000-00000000d004','00000000-0000-4000-8000-00000000d002','Synthetic B');
insert into public.tida_founders(user_id) values('00000000-0000-4000-8000-00000000d001');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000d001',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000d001","aal":"aal1","is_anonymous":false}',true);
do $$begin
 begin insert into public.tida_knowledge_items(business_id,category,title,content) values('00000000-0000-4000-8000-00000000d003','brand','Denied','SMS not verified');raise exception 'Unverified write allowed';exception when insufficient_privilege then null;end;
 begin perform public.tida_founder_snapshot();raise exception 'Founder without AAL2 allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
update tida_private.auth_readiness set sms_verified=true,verified_at=now();
set local role authenticated;
do $$declare a uuid;v integer;begin
 insert into public.tida_knowledge_items(business_id,category,title,content) values('00000000-0000-4000-8000-00000000d003','brand','Test','Synthetic brand brief') returning id into a;
 insert into public.tida_knowledge_items(business_id,category,title,content,supersedes) values('00000000-0000-4000-8000-00000000d003','brand','Test','Synthetic brand brief v2',a) returning version into v;
 if v<>2 then raise exception 'Version incorrect';end if;
 begin insert into public.tida_knowledge_items(business_id,category,title,content,supersedes) values('00000000-0000-4000-8000-00000000d004','brand','Test','Cross tenant',a);raise exception 'Cross tenant version allowed';exception when invalid_parameter_value or insufficient_privilege then null;end;
 insert into public.tida_connection_requests(business_id,channel,purpose) values('00000000-0000-4000-8000-00000000d003','meta','Synthetic request only');
 begin update public.tida_knowledge_items set version=999 where id=a;raise exception 'Mutable version';exception when insufficient_privilege then null;end;
 begin perform public.tida_founder_snapshot();raise exception 'AAL1 access';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000d002',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000d002","aal":"aal2","is_anonymous":false}',true);
do $$begin
 if exists(select 1 from public.tida_knowledge_items) or exists(select 1 from public.tida_connection_requests) then raise exception 'Cross-tenant read';end if;
 begin perform public.tida_founder_snapshot();raise exception 'Non-founder AAL2 access';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000d001',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000d001","aal":"aal2","is_anonymous":false}',true);
do $$declare j jsonb;begin
 j:=public.tida_founder_snapshot();
 if jsonb_array_length(j->'services')<>30 or (j->'execution'->>'enabled')::boolean then raise exception 'Invalid snapshot';end if;
 if j::text like '%credential_locator%' or j::text like '%token_hash%' then raise exception 'Secret field exposed';end if;
end$$;
rollback;
select 'Master workspace: RLS, versioning, founder MFA aggregate passed; rolled back' result;
