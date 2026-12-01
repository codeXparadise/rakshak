-- ============================================================================
-- RAKSHAK — Production-Grade Emergency Response Schema (Supabase Auth + RLS)
-- Configures Auth-linked Tables, Strict auth.uid() Row Level Security,
-- Realtime Subscriptions, Storage Bucket (sos-media), and Safe Zones.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. User Profiles (id matches auth.users.id, strictly citizen accounts)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  phone text unique not null,
  full_name text not null,
  role text not null default 'citizen' check (role = 'citizen'),
  date_of_birth text default '',
  gender text default 'Prefer not to say',
  city text not null default '',
  address text not null default '',
  pincode text default '',
  blood_group text default 'O+',
  allergies text default '',
  medications text default '',
  medical_conditions text default '',
  organ_donor boolean default false,
  emergency_notes text default '',
  haptics_enabled boolean default true,
  theme_preference text default 'system',
  password_hash text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Trusted Emergency Contacts (Circle)
create table if not exists public.trusted_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade on update cascade,
  name text not null,
  relation text not null default 'Emergency Contact',
  phone text not null,
  is_primary boolean not null default false,
  notify_on_sos boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Android Device Permissions Matrix
create table if not exists public.device_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade on update cascade,
  permission_key text not null,
  label text not null,
  android_manifest_name text not null,
  granted boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(user_id, permission_key)
);

-- 4. Emergency SOS Cases
create table if not exists public.sos_cases (
  id uuid primary key default gen_random_uuid(),
  case_code text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade on update cascade,
  sos_mode text not null check (sos_mode in ('self', 'third_person')),
  category text not null check (category in ('human', 'animal', 'fire')),
  status text not null default 'dispatched' check (status in ('reported', 'verified', 'dispatched', 'on_scene', 'resolved', 'cancelled')),
  location_address text not null,
  latitude double precision,
  longitude double precision,
  accuracy_meters double precision default 3.0,
  description text default '',
  quick_tags text[] default '{}',
  responder_unit text not null,
  dispatch_center text not null,
  eta_minutes integer not null default 4,
  distance_km double precision not null default 1.2,
  triage_summary text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Real-Time Case Response Timeline (5-Stage Protocol)
create table if not exists public.case_timeline_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.sos_cases(id) on delete cascade,
  step_index integer not null,
  title text not null,
  subtitle text not null,
  status text not null check (status in ('completed', 'active', 'pending')),
  occurred_at timestamptz,
  created_at timestamptz not null default now(),
  unique(case_id, step_index)
);

-- 6. Case Evidence Media (Audio Notes, Photos, Videos stored in Supabase Storage)
create table if not exists public.case_media (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.sos_cases(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade on update cascade,
  media_type text not null check (media_type in ('audio', 'image', 'video')),
  file_name text not null,
  mime_type text not null,
  storage_path text not null,
  public_url text not null,
  duration_seconds integer default 0,
  created_at timestamptz not null default now()
);

-- 7. Regional Safe Zones & Emergency Dispatch Hubs
create table if not exists public.safe_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  zone_type text not null check (zone_type in ('hospital', 'police', 'fire', 'animal_rescue')),
  address text not null,
  city text not null,
  phone text not null,
  latitude double precision not null,
  longitude double precision not null,
  open_24_7 boolean not null default true,
  response_capacity text not null default 'High Readiness',
  created_at timestamptz not null default now()
);

-- 8. Responder & Admin Operator Profiles (mutually exclusive with public.profiles)
create table if not exists public.responder_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  badge_id text not null default 'OPS-108',
  unit_callsign text not null default 'PCR-04 · Rapid Response Unit',
  division text not null default 'all' check (division in ('all', 'human', 'animal', 'fire')),
  dispatch_hub text not null default 'Central Dispatch Station',
  phone text,
  role text not null default 'operator' check (role in ('operator', 'supervisor', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_safe_zones_name_type on public.safe_zones (name, zone_type);
create index if not exists idx_trusted_contacts_user_id on public.trusted_contacts (user_id);
create index if not exists idx_device_permissions_user_id on public.device_permissions (user_id);
create index if not exists idx_sos_cases_user_id_created on public.sos_cases (user_id, created_at desc);
create index if not exists idx_case_timeline_events_case_id on public.case_timeline_events (case_id);
create index if not exists idx_case_media_case_id on public.case_media (case_id);
create index if not exists idx_case_media_user_id on public.case_media (user_id);

-- ============================================================================
-- Non-recursive SECURITY DEFINER Role Check Helpers
-- ============================================================================
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create or replace function private.is_responder(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.responder_profiles rp where rp.id = uid);
$$;

create or replace function private.is_citizen(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = uid);
$$;

revoke all on function private.is_responder(uuid) from public, anon;
revoke all on function private.is_citizen(uuid) from public, anon;
grant execute on function private.is_responder(uuid) to authenticated, service_role;
grant execute on function private.is_citizen(uuid) to authenticated, service_role;

-- ============================================================================
-- Strict Row Level Security (RLS) scoped to authenticated (select auth.uid())
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.trusted_contacts enable row level security;
alter table public.device_permissions enable row level security;
alter table public.sos_cases enable row level security;
alter table public.case_timeline_events enable row level security;
alter table public.case_media enable row level security;
alter table public.safe_zones enable row level security;
alter table public.responder_profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "profiles_select_responder" on public.profiles;
create policy "profiles_select_responder" on public.profiles
  for select to authenticated using (private.is_responder((select auth.uid())));
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (
    (select auth.uid()) = id
    and role = 'citizen'
    and not private.is_responder((select auth.uid()))
  );
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id and role = 'citizen');

drop policy if exists "trusted_contacts_select_own" on public.trusted_contacts;
create policy "trusted_contacts_select_own" on public.trusted_contacts
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "trusted_contacts_insert_own" on public.trusted_contacts;
create policy "trusted_contacts_insert_own" on public.trusted_contacts
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "trusted_contacts_update_own" on public.trusted_contacts;
create policy "trusted_contacts_update_own" on public.trusted_contacts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "trusted_contacts_delete_own" on public.trusted_contacts;
create policy "trusted_contacts_delete_own" on public.trusted_contacts
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "device_permissions_select_own" on public.device_permissions;
create policy "device_permissions_select_own" on public.device_permissions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "device_permissions_insert_own" on public.device_permissions;
create policy "device_permissions_insert_own" on public.device_permissions
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "device_permissions_update_own" on public.device_permissions;
create policy "device_permissions_update_own" on public.device_permissions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "sos_cases_select_own" on public.sos_cases;
create policy "sos_cases_select_own" on public.sos_cases
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "sos_cases_select_responder" on public.sos_cases;
create policy "sos_cases_select_responder" on public.sos_cases
  for select to authenticated using (private.is_responder((select auth.uid())));
drop policy if exists "sos_cases_insert_own" on public.sos_cases;
create policy "sos_cases_insert_own" on public.sos_cases
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and not private.is_responder((select auth.uid()))
  );
drop policy if exists "sos_cases_update_own" on public.sos_cases;
create policy "sos_cases_update_own" on public.sos_cases
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "sos_cases_update_responder" on public.sos_cases;
create policy "sos_cases_update_responder" on public.sos_cases
  for update to authenticated
  using (private.is_responder((select auth.uid())))
  with check (private.is_responder((select auth.uid())));

drop policy if exists "case_timeline_select_own" on public.case_timeline_events;
create policy "case_timeline_select_own" on public.case_timeline_events
  for select to authenticated
  using (exists (select 1 from public.sos_cases c where c.id = case_id and c.user_id = (select auth.uid())));
drop policy if exists "case_timeline_insert_own" on public.case_timeline_events;
create policy "case_timeline_insert_own" on public.case_timeline_events
  for insert to authenticated
  with check (exists (select 1 from public.sos_cases c where c.id = case_id and c.user_id = (select auth.uid())));
drop policy if exists "case_timeline_update_own" on public.case_timeline_events;
create policy "case_timeline_update_own" on public.case_timeline_events
  for update to authenticated
  using (exists (select 1 from public.sos_cases c where c.id = case_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.sos_cases c where c.id = case_id and c.user_id = (select auth.uid())));

drop policy if exists "case_media_select_own" on public.case_media;
create policy "case_media_select_own" on public.case_media
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "case_media_insert_own" on public.case_media;
create policy "case_media_insert_own" on public.case_media
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "safe_zones_read_all" on public.safe_zones;
create policy "safe_zones_read_all" on public.safe_zones
  for select to anon, authenticated using (true);
drop policy if exists "safe_zones_manage_responder" on public.safe_zones;
create policy "safe_zones_manage_responder" on public.safe_zones
  for all to authenticated
  using (private.is_responder((select auth.uid())))
  with check (private.is_responder((select auth.uid())));

drop policy if exists "responder_profiles_select_own" on public.responder_profiles;
create policy "responder_profiles_select_own" on public.responder_profiles
  for select to authenticated
  using ((select auth.uid()) = id and not private.is_citizen((select auth.uid())));
drop policy if exists "responder_profiles_insert_authorized" on public.responder_profiles;
create policy "responder_profiles_insert_authorized" on public.responder_profiles
  for insert to authenticated
  with check (
    (select auth.uid()) = id
    and coalesce((select auth.jwt())->'app_metadata'->>'role', '') in ('operator', 'supervisor', 'admin', 'responder')
    and not private.is_citizen((select auth.uid()))
  );
drop policy if exists "responder_profiles_update_own" on public.responder_profiles;
create policy "responder_profiles_update_own" on public.responder_profiles
  for update to authenticated
  using ((select auth.uid()) = id and not private.is_citizen((select auth.uid())))
  with check ((select auth.uid()) = id and not private.is_citizen((select auth.uid())));
drop policy if exists "responder_profiles_delete_own" on public.responder_profiles;
create policy "responder_profiles_delete_own" on public.responder_profiles
  for delete to authenticated using ((select auth.uid()) = id);

-- Grant schema and table privileges to Supabase API roles
grant usage on schema public to anon, authenticated, service_role;
grant select on table public.safe_zones to anon, authenticated, service_role;
grant insert, update, delete on table public.safe_zones to authenticated, service_role;
grant select, insert, update, delete on table
  public.profiles,
  public.trusted_contacts,
  public.device_permissions,
  public.sos_cases,
  public.case_timeline_events,
  public.case_media,
  public.responder_profiles
to authenticated, service_role;

-- ============================================================================
-- Enable Supabase Realtime on Live Incident Tables (Idempotent)
-- ============================================================================
do $$ begin alter publication supabase_realtime add table public.sos_cases; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.case_timeline_events; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.case_media; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.trusted_contacts; exception when duplicate_object then null; end $$;

-- ============================================================================
-- Supabase Storage Bucket & User-Scoped Policies
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sos-media',
  'sos-media',
  true,
  15728640,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']
)
on conflict (id) do nothing;

drop policy if exists "sos_media_public_read" on storage.objects;
create policy "sos_media_public_read" on storage.objects
  for select to public using (bucket_id = 'sos-media');
drop policy if exists "sos_media_owner_insert" on storage.objects;
create policy "sos_media_owner_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'sos-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "sos_media_owner_update" on storage.objects;
create policy "sos_media_owner_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'sos-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'sos-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "sos_media_owner_delete" on storage.objects;
create policy "sos_media_owner_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'sos-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ============================================================================
-- Private Triggers: Role Mutual Exclusion & Auth Profile Linking
-- ============================================================================
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create or replace function private.enforce_citizen_role_exclusivity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from 'citizen' then
    raise exception 'Role violation: public.profiles only permits citizen accounts.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.responder_profiles rp
    where rp.id = new.id or lower(rp.email) = lower(new.email)
  ) then
    raise exception 'Role conflict: Responder/Admin accounts cannot create or use Citizen profiles.' using errcode = '42501';
  end if;
  if exists (
    select 1 from auth.users u
    where u.id = new.id
      and coalesce(u.raw_app_meta_data->>'role', '') in ('operator', 'supervisor', 'admin', 'responder')
  ) then
    raise exception 'Role conflict: Auth account is assigned a Responder/Admin role.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_citizen_role_exclusivity() from public, anon, authenticated, service_role;
drop trigger if exists trg_enforce_citizen_role_exclusivity on public.profiles;
create trigger trg_enforce_citizen_role_exclusivity
  before insert or update on public.profiles
  for each row
  execute function private.enforce_citizen_role_exclusivity();

create or replace function private.enforce_responder_role_exclusivity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role not in ('operator', 'supervisor', 'admin') then
    raise exception 'Role violation: Invalid responder role %.', new.role using errcode = '42501';
  end if;
  if exists (
    select 1 from public.profiles p
    where p.id = new.id or lower(p.email) = lower(new.email)
  ) then
    raise exception 'Role conflict: Citizen accounts cannot access or create Responder/Admin profiles.' using errcode = '42501';
  end if;
  if exists (
    select 1 from auth.users u
    where u.id = new.id
      and coalesce(u.raw_app_meta_data->>'role', '') = 'citizen'
  ) then
    raise exception 'Role conflict: Auth account is assigned a Citizen role.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_responder_role_exclusivity() from public, anon, authenticated, service_role;
drop trigger if exists trg_enforce_responder_role_exclusivity on public.responder_profiles;
create trigger trg_enforce_responder_role_exclusivity
  before insert or update on public.responder_profiles
  for each row
  execute function private.enforce_responder_role_exclusivity();

create or replace function private.link_confirmed_auth_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    if not exists (select 1 from public.responder_profiles rp where rp.id = new.id or lower(rp.email) = lower(new.email))
       and coalesce(new.raw_app_meta_data->>'role', 'citizen') = 'citizen' then
      update public.profiles
      set id = new.id, updated_at = now()
      where lower(email) = lower(new.email) and id <> new.id;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.link_confirmed_auth_profile() from public, anon, authenticated, service_role;

drop trigger if exists on_auth_user_confirmed_link_profile on auth.users;
create trigger on_auth_user_confirmed_link_profile
  after insert or update of email_confirmed_at on auth.users
  for each row
  execute function private.link_confirmed_auth_profile();

-- ============================================================================
-- Populate Official Safe Zones & Emergency Dispatch Hubs
-- ============================================================================
insert into public.safe_zones (name, zone_type, address, city, phone, latitude, longitude, open_24_7, response_capacity)
values
  ('AIIMS Trauma & Emergency Center', 'hospital', 'Ring Road, Ansari Nagar East, New Delhi', 'New Delhi', '108', 28.5672, 77.2100, true, 'Level 1 Trauma • 14 Ambulances'),
  ('Central Dispatch Station Desk #4', 'police', 'Sector 14 Main Expressway, Gurugram', 'Gurugram', '112', 28.4744, 77.0432, true, 'Rapid PCR Dispatch • 24/7'),
  ('Safdarjung Fire & Rescue Station', 'fire', 'Aurobindo Marg, South Delhi', 'New Delhi', '101', 28.5681, 77.2066, true, '4 Fire Tenders • Hydraulic Rescue'),
  ('Sanjay Gandhi Animal Care Rescue', 'animal_rescue', 'Raja Garden, Shivaji Marg, New Delhi', 'New Delhi', '011-25448062', 28.6534, 77.1219, true, 'Wildlife & Stray Ambulance Unit'),
  ('Medanta Emergency Trauma Hub', 'hospital', 'CH Baktawar Singh Rd, Sector 38, Gurugram', 'Gurugram', '108', 28.4395, 77.0407, true, 'Cardiac & Trauma ICU • Active'),
  ('Connaught Place Women & Citizen Safety Post', 'police', 'Outer Circle, Block M, New Delhi', 'New Delhi', '112', 28.6328, 77.2197, true, 'Emergency PCR & Drone Patrol')
on conflict (name, zone_type) do nothing;
