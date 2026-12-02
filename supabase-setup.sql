-- DUO PLAY database schema. Run in Supabase SQL Editor.
-- Safe to add alongside other apps: all objects use duo_ prefix.
create extension if not exists pgcrypto;

create table if not exists public.duo_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) between 3 and 18),
  display_name text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.duo_friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references public.duo_profiles(id) on delete cascade,
  addressee uuid not null references public.duo_profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  unique(requester,addressee), check(requester <> addressee)
);
create table if not exists public.duo_rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner uuid not null references public.duo_profiles(id) on delete cascade,
  game text,
  status text not null default 'waiting' check(status in ('waiting','playing','finished')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.duo_room_members (
  room_id uuid not null references public.duo_rooms(id) on delete cascade,
  user_id uuid not null references public.duo_profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(room_id,user_id)
);
create table if not exists public.duo_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.duo_rooms(id) on delete cascade,
  sender uuid not null references public.duo_profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.duo_profiles enable row level security;
alter table public.duo_friendships enable row level security;
alter table public.duo_rooms enable row level security;
alter table public.duo_room_members enable row level security;
alter table public.duo_messages enable row level security;

drop policy if exists "duo profile read" on public.duo_profiles;
create policy "duo profile read" on public.duo_profiles for select to authenticated using(true);
drop policy if exists "duo profile insert own" on public.duo_profiles;
create policy "duo profile insert own" on public.duo_profiles for insert to authenticated with check(id=auth.uid());
drop policy if exists "duo profile update own" on public.duo_profiles;
create policy "duo profile update own" on public.duo_profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());

drop policy if exists "duo friendship read participants" on public.duo_friendships;
create policy "duo friendship read participants" on public.duo_friendships for select to authenticated using(requester=auth.uid() or addressee=auth.uid());
drop policy if exists "duo friendship request own" on public.duo_friendships;
create policy "duo friendship request own" on public.duo_friendships for insert to authenticated with check(requester=auth.uid());
drop policy if exists "duo friendship accept recipient" on public.duo_friendships;
create policy "duo friendship accept recipient" on public.duo_friendships for update to authenticated using(addressee=auth.uid()) with check(addressee=auth.uid());

drop policy if exists "duo rooms read authenticated" on public.duo_rooms;
create policy "duo rooms read authenticated" on public.duo_rooms for select to authenticated using(true);
drop policy if exists "duo rooms create owner" on public.duo_rooms;
create policy "duo rooms create owner" on public.duo_rooms for insert to authenticated with check(owner=auth.uid());
drop policy if exists "duo rooms update owner" on public.duo_rooms;
create policy "duo rooms update owner" on public.duo_rooms for update to authenticated using(owner=auth.uid()) with check(owner=auth.uid());

drop policy if exists "duo members read authenticated" on public.duo_room_members;
create policy "duo members read authenticated" on public.duo_room_members for select to authenticated using(true);
drop policy if exists "duo members join self" on public.duo_room_members;
create policy "duo members join self" on public.duo_room_members for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "duo members leave self" on public.duo_room_members;
create policy "duo members leave self" on public.duo_room_members for delete to authenticated using(user_id=auth.uid());

drop policy if exists "duo messages read room members" on public.duo_messages;
create policy "duo messages read room members" on public.duo_messages for select to authenticated using(exists(select 1 from public.duo_room_members m where m.room_id=duo_messages.room_id and m.user_id=auth.uid()));
drop policy if exists "duo messages send self" on public.duo_messages;
create policy "duo messages send self" on public.duo_messages for insert to authenticated with check(sender=auth.uid() and exists(select 1 from public.duo_room_members m where m.room_id=duo_messages.room_id and m.user_id=auth.uid()));

-- Auto-create profile on sign-up; username can be updated by the app after registration.
create or replace function public.duo_handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare uname text;
begin
  uname := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), '[^a-z0-9_]', '', 'g'));
  if uname is null or char_length(uname) < 3 then uname := 'player'; end if;
  if exists(select 1 from public.duo_profiles p where p.username=uname) then
    uname := uname || '_' || substr(new.id::text,1,4);
  end if;
  insert into public.duo_profiles(id,username,display_name)
  values(new.id,uname,coalesce(new.raw_user_meta_data->>'display_name',uname))
  on conflict(id) do nothing;
  return new;
end; $$;
drop trigger if exists duo_auth_user_created on auth.users;
create trigger duo_auth_user_created after insert on auth.users for each row execute procedure public.duo_handle_new_user();

-- Realtime: enable for rooms and room members if not already enabled in your project.
do $$ begin
  alter publication supabase_realtime add table public.duo_rooms;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.duo_room_members;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.duo_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
