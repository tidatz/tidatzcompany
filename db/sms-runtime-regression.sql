-- Scoped token and quota only, in rolled-back synthetic transaction. No actual SMS.
begin;
update tida_private.sms_control set token_hash=sha256(convert_to(repeat('a',64),'UTF8')) where singleton;
set local role anon;
do $$ begin
 if public.tida_reserve_sms(repeat('b',64),repeat('1',64),repeat('2',64),repeat('3',64))<>'denied' then raise exception 'Wrong token allowed';end if;
 if public.tida_reserve_sms(repeat('a',64),repeat('1',64),repeat('2',64),repeat('3',64))<>'locked' then raise exception 'SMS gate bypass';end if;
end $$;
reset role;
update tida_private.sms_control set enabled=true,max_messages=2 where singleton;
set local role anon;
do $$ begin
 if public.tida_reserve_sms(repeat('a',64),repeat('1',64),repeat('2',64),repeat('3',64))<>'reserved' then raise exception 'Valid reservation denied';end if;
 if public.tida_reserve_sms(repeat('a',64),repeat('1',64),repeat('2',64),repeat('3',64))<>'blocked' then raise exception 'Duplicate send risk';end if;
 if not public.tida_finish_sms(repeat('a',64),repeat('1',64),repeat('2',64),repeat('4',64)) then raise exception 'Acceptance update failed';end if;
 if public.tida_reserve_sms(repeat('a',64),repeat('1',64),repeat('2',64),repeat('3',64))<>'already-accepted' then raise exception 'Accepted replay not idempotent';end if;
 if public.tida_reserve_sms(repeat('a',64),repeat('7',64),repeat('8',64),repeat('3',64))<>'rate-limited' then raise exception 'Recipient rate limit bypass';end if;
 if public.tida_reserve_sms(repeat('a',64),repeat('5',64),repeat('6',64),repeat('7',64))<>'reserved' then raise exception 'Second reservation failed';end if;
 if not public.tida_finish_sms(repeat('a',64),repeat('5',64),repeat('6',64),null) then raise exception 'Uncertain result not recorded';end if;
 if public.tida_reserve_sms(repeat('a',64),repeat('8',64),repeat('9',64),repeat('0',64))<>'budget-exhausted' then raise exception 'Budget limit bypass';end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform public.tida_reserve_sms(repeat('a',64),repeat('1',64),repeat('2',64),repeat('3',64));raise exception 'Client quota authority';exception when insufficient_privilege then null;end;
end $$;
rollback;
select 'PASS: SMS scoped token, replay/recipient limits, conservative accounting and global limit; rollback' as result;
