-- TIDA TZ D001-D004: additive foundation. Service execution remains disabled.
-- Apply once using Supabase migration tooling to the verified existing project.
begin;
create schema if not exists tida_private;
revoke all on schema tida_private from public, anon, authenticated;
grant usage on schema tida_private to authenticated;

create table public.tida_profiles (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 intent text not null default 'business' check (intent in ('business','academy','income','idea','guidance')),
 language text not null default 'sw' check (language in ('sw','en')),
 created_at timestamptz not null default now()
);
create table public.tida_businesses (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check (char_length(trim(name)) between 1 and 120),
 industry text not null default '' check (char_length(industry) <= 120),
 created_at timestamptz not null default now()
);
create index tida_business_owner on public.tida_businesses(owner_id);
create table public.tida_contacts (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.tida_businesses(id) on delete cascade,
 name text not null check (char_length(trim(name)) between 1 and 120),
 email text not null default '' check (char_length(email) <= 254),
 stage text not null default 'lead' check (stage in ('lead','qualified','customer','inactive')),
 created_at timestamptz not null default now()
);
create index tida_contact_business on public.tida_contacts(business_id);
create table public.tida_service_catalog (
 id text primary key check (id ~ '^(DM|TS|BC)(0[1-9]|10)$'),
 department text not null,
 name text not null,
 design_status text not null check (design_status in ('approved','review')),
 operational_status text not null default 'disabled' check (operational_status = 'disabled')
);
create table public.tida_inquiries (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.tida_businesses(id) on delete cascade,
 service_id text not null references public.tida_service_catalog(id),
 summary text not null check (char_length(trim(summary)) between 10 and 2000),
 status text not null default 'received' check (status = 'received'),
 created_at timestamptz not null default now()
);
create index tida_inquiry_business on public.tida_inquiries(business_id);
create index tida_inquiry_service on public.tida_inquiries(service_id);
create table public.tida_academy_goals (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 goal text not null check (char_length(trim(goal)) between 3 and 500),
 created_at timestamptz not null default now()
);
create index tida_academy_user on public.tida_academy_goals(user_id);
create table public.tida_founders (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table public.tida_audit_events (
 id bigint generated always as identity primary key,
 actor_id uuid,
 action text not null,
 resource text not null,
 resource_id uuid not null,
 created_at timestamptz not null default now()
);
create index tida_audit_actor on public.tida_audit_events(actor_id);
-- No customer or AI may change budget settings; zero spend by default.
create table tida_private.execution_control (
 singleton boolean primary key default true check (singleton),
 execution_enabled boolean not null default false check (not execution_enabled),
 spend_limit_minor bigint not null default 0 check (spend_limit_minor = 0)
);
insert into tida_private.execution_control default values;
alter table tida_private.execution_control enable row level security;
revoke all on tida_private.execution_control from public,anon,authenticated;

-- Return only whether the caller's own account has a confirmed email.
-- Private schema, fixed search path, explicit execution grant, no input IDs.
create function tida_private.verified() returns boolean
language sql stable security definer set search_path = '' as $$
 select coalesce((select email_confirmed_at is not null
   from auth.users where id = auth.uid()),false)
   and coalesce(auth.jwt()->>'is_anonymous','false') = 'false'
$$;
revoke all on function tida_private.verified() from public,anon,authenticated;
grant execute on function tida_private.verified() to authenticated;
-- Customer ownership is checked by RLS on businesses.
-- Founder requires a separately provisioned database membership AND an aal2 session.
create function tida_private.is_founder() returns boolean
language sql stable security definer set search_path = '' as $$
 select tida_private.verified() and coalesce(auth.jwt()->>'aal','') = 'aal2'
 and exists (select 1 from public.tida_founders f where f.user_id = auth.uid())
$$;
revoke all on function tida_private.is_founder() from public,anon,authenticated;
grant execute on function tida_private.is_founder() to authenticated;

alter table public.tida_profiles enable row level security;
alter table public.tida_businesses enable row level security;
alter table public.tida_contacts enable row level security;
alter table public.tida_service_catalog enable row level security;
alter table public.tida_inquiries enable row level security;
alter table public.tida_academy_goals enable row level security;
alter table public.tida_founders enable row level security;
alter table public.tida_audit_events enable row level security;
revoke all on public.tida_profiles,public.tida_businesses,public.tida_contacts,public.tida_service_catalog,public.tida_inquiries,public.tida_academy_goals,public.tida_founders,public.tida_audit_events from public,anon,authenticated;
grant select on public.tida_service_catalog to anon,authenticated;
grant select on public.tida_profiles,public.tida_businesses,public.tida_contacts,public.tida_inquiries,public.tida_academy_goals,public.tida_founders,public.tida_audit_events to authenticated;
grant insert(intent,language),update(intent,language) on public.tida_profiles to authenticated;
grant insert(name,industry),update(name,industry) on public.tida_businesses to authenticated;
grant insert(business_id,name,email,stage),update(name,email,stage),delete on public.tida_contacts to authenticated;
grant insert(business_id,service_id,summary) on public.tida_inquiries to authenticated;
grant insert(goal),delete on public.tida_academy_goals to authenticated;

create policy profile_read on public.tida_profiles for select to authenticated using ((select tida_private.verified()) and user_id=(select auth.uid()));
create policy profile_insert on public.tida_profiles for insert to authenticated with check ((select tida_private.verified()) and user_id=(select auth.uid()));
create policy profile_update on public.tida_profiles for update to authenticated using ((select tida_private.verified()) and user_id=(select auth.uid())) with check ((select tida_private.verified()) and user_id=(select auth.uid()));
create policy business_read on public.tida_businesses for select to authenticated using ((select tida_private.verified()) and owner_id=(select auth.uid()));
create policy business_founder_read on public.tida_businesses for select to authenticated using ((select tida_private.is_founder()));
create policy business_insert on public.tida_businesses for insert to authenticated with check ((select tida_private.verified()) and owner_id=(select auth.uid()));
create policy business_update on public.tida_businesses for update to authenticated using ((select tida_private.verified()) and owner_id=(select auth.uid())) with check ((select tida_private.verified()) and owner_id=(select auth.uid()));
create policy contact_read on public.tida_contacts for select to authenticated using (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy contact_insert on public.tida_contacts for insert to authenticated with check (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy contact_update on public.tida_contacts for update to authenticated using (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid()))) with check (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy contact_delete on public.tida_contacts for delete to authenticated using (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy catalog_read on public.tida_service_catalog for select to anon,authenticated using (true);
create policy inquiry_read on public.tida_inquiries for select to authenticated using (exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy inquiry_founder_read on public.tida_inquiries for select to authenticated using ((select tida_private.is_founder()));
create policy inquiry_insert on public.tida_inquiries for insert to authenticated with check (
 exists(select 1 from public.tida_businesses b where b.id=business_id and b.owner_id=(select auth.uid()))
 and exists(select 1 from public.tida_service_catalog s where s.id=service_id and s.design_status='approved'));
create policy goal_read on public.tida_academy_goals for select to authenticated using ((select tida_private.verified()) and user_id=(select auth.uid()));
create policy goal_insert on public.tida_academy_goals for insert to authenticated with check ((select tida_private.verified()) and user_id=(select auth.uid()));
create policy goal_delete on public.tida_academy_goals for delete to authenticated using ((select tida_private.verified()) and user_id=(select auth.uid()));
create policy founder_own on public.tida_founders for select to authenticated using ((select tida_private.is_founder()) and user_id=(select auth.uid()));
create policy audit_read on public.tida_audit_events for select to authenticated using ((select tida_private.is_founder()));

-- Append-only metadata (no contact details, request bodies, tokens or passwords).
create function tida_private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
 if tg_op='DELETE' then rid := old.id; else rid := new.id; end if;
 insert into public.tida_audit_events(actor_id,action,resource,resource_id)
 values (auth.uid(),tg_op,tg_table_name,rid);
 return null;
end
$$;
revoke all on function tida_private.audit_row() from public,anon,authenticated;
create trigger tida_business_audit after insert or update or delete on public.tida_businesses for each row execute function tida_private.audit_row();
create trigger tida_contact_audit after insert or update or delete on public.tida_contacts for each row execute function tida_private.audit_row();
create trigger tida_inquiry_audit after insert on public.tida_inquiries for each row execute function tida_private.audit_row();
create trigger tida_goal_audit after insert or delete on public.tida_academy_goals for each row execute function tida_private.audit_row();
insert into public.tida_service_catalog(id,department,name,design_status) values
('DM01','Digital Marketing','Digital Marketing Strategy','approved'),
('DM02','Digital Marketing','Social Media Management','approved'),
('DM03','Digital Marketing','Facebook & Instagram Ads','approved'),
('DM04','Digital Marketing','Google Ads','approved'),
('DM05','Digital Marketing','TikTok Ads','approved'),
('DM06','Digital Marketing','Search Engine Optimization','approved'),
('DM07','Digital Marketing','Content Marketing','approved'),
('DM08','Digital Marketing','Email Marketing','approved'),
('DM09','Digital Marketing','WhatsApp Marketing','approved'),
('DM10','Digital Marketing','Conversion Rate Optimization','approved'),
('TS01','Technology & Software','Business Website Development','approved'),
('TS02','Technology & Software','Landing Page Development','approved'),
('TS03','Technology & Software','eCommerce Development','approved'),
('TS04','Technology & Software','Web Application Development','approved'),
('TS05','Technology & Software','Custom Software Development','approved'),
('TS06','Technology & Software','Business Management Systems','approved'),
('TS07','Technology & Software','Website Maintenance','approved'),
('TS08','Technology & Software','Website Performance Optimization','approved'),
('TS09','Technology & Software','API Integration','approved'),
('TS10','Technology & Software','Website Security & Technical Audit','approved'),
('BC01','Branding & Creative','Brand Strategy','approved'),
('BC02','Branding & Creative','Brand Identity','approved'),
('BC03','Branding & Creative','Logo Design','approved'),
('BC04','Branding & Creative','Graphic Design','approved'),
('BC05','Branding & Creative','Social Media Designs','approved'),
('BC06','Branding & Creative','Copywriting','approved'),
('BC07','Branding & Creative','Sales Copywriting','approved'),
('BC08','Branding & Creative','Video Production','approved'),
('BC09','Branding & Creative','Product Creative Design','approved'),
('BC10','Branding & Creative','Brand Guidelines','review');
commit;
