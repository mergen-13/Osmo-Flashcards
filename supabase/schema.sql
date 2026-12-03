-- =============================================================================
-- Zekimo database setup (Supabase / Postgres)
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It is safe to run again; it only creates what's missing.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Profiles: one row per account, created automatically on sign-up.
-- role decides who can moderate: 'member' (default), 'moderator', 'admin'.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'member' check (role in ('member', 'moderator', 'admin')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles are readable" on public.profiles;
create policy "profiles are readable" on public.profiles for select using (true);
-- No update policy: roles can only be changed from the Supabase dashboard.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role in ('moderator', 'admin')
  );
$$;

-- ---------------------------------------------------------------------------
-- Progress sync: each user's whole local workspace as one JSON document.
-- ---------------------------------------------------------------------------
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.user_workspaces enable row level security;

drop policy if exists "own workspace" on public.user_workspaces;
create policy "own workspace" on public.user_workspaces
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Community decks. New/edited decks are 'pending' until a moderator publishes
-- them. Decks with 3+ reports are hidden automatically until a moderator looks.
-- ---------------------------------------------------------------------------
create table if not exists public.community_decks (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  owner_name text not null default '' check (char_length(owner_name) <= 60),
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 180),
  direction text not null check (char_length(direction) <= 12),
  level text not null check (char_length(level) <= 20),
  cover_url text,
  cards jsonb not null check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected', 'hidden')),
  report_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_decks_status_idx on public.community_decks (status, created_at desc);
alter table public.community_decks enable row level security;

drop policy if exists "read published, own, or as moderator" on public.community_decks;
create policy "read published, own, or as moderator" on public.community_decks
  for select using (status = 'published' or owner_id = auth.uid() or public.is_moderator());

drop policy if exists "owners submit for review" on public.community_decks;
create policy "owners submit for review" on public.community_decks
  for insert with check (owner_id = auth.uid() and status = 'pending' and report_count = 0);

drop policy if exists "owners edit (goes back to review)" on public.community_decks;
create policy "owners edit (goes back to review)" on public.community_decks
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid() and status = 'pending');

drop policy if exists "moderators manage" on public.community_decks;
create policy "moderators manage" on public.community_decks
  for update using (public.is_moderator());

drop policy if exists "owners or moderators delete" on public.community_decks;
create policy "owners or moderators delete" on public.community_decks
  for delete using (owner_id = auth.uid() or public.is_moderator());

-- Regular users can't reset their own report count; keep updated_at fresh.
create or replace function public.protect_community_deck()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_moderator() then
    new.report_count := old.report_count;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists community_decks_protect on public.community_decks;
create trigger community_decks_protect
  before update on public.community_decks
  for each row execute function public.protect_community_deck();

-- ---------------------------------------------------------------------------
-- Reports: one per person per deck. Only moderators can read them.
-- ---------------------------------------------------------------------------
create table if not exists public.deck_reports (
  id bigint generated always as identity primary key,
  deck_id text not null references public.community_decks on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (deck_id, reporter_id)
);
alter table public.deck_reports enable row level security;

drop policy if exists "signed-in users report" on public.deck_reports;
create policy "signed-in users report" on public.deck_reports
  for insert with check (reporter_id = auth.uid());

drop policy if exists "moderators read reports" on public.deck_reports;
create policy "moderators read reports" on public.deck_reports
  for select using (public.is_moderator());

create or replace function public.count_deck_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.community_decks
     set report_count = report_count + 1,
         status = case when report_count + 1 >= 3 and status = 'published' then 'hidden' else status end
   where id = new.deck_id;
  return new;
end;
$$;

drop trigger if exists deck_reports_count on public.deck_reports;
create trigger deck_reports_count
  after insert on public.deck_reports
  for each row execute function public.count_deck_report();

-- ---------------------------------------------------------------------------
-- Storage for deck cover images: public to read, each user writes only to
-- their own folder, JPEG only, max 1 MB (the app shrinks images before upload).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deck-covers', 'deck-covers', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "covers are public" on storage.objects;
create policy "covers are public" on storage.objects
  for select using (bucket_id = 'deck-covers');

drop policy if exists "upload own covers" on storage.objects;
create policy "upload own covers" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'deck-covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "replace own covers" on storage.objects;
create policy "replace own covers" on storage.objects
  for update to authenticated
  using (bucket_id = 'deck-covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "delete own covers" on storage.objects;
create policy "delete own covers" on storage.objects
  for delete to authenticated
  using (bucket_id = 'deck-covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- =============================================================================
-- Part 2 (Dec 2026): ratings, add counts, card pictures, feedback, usage stats,
-- AI deck maker limits, premium plans and account deletion.
-- Also safe to run again.
-- =============================================================================

-- Plans: 'free' or 'premium'. Only the server (payments, dashboard) changes this.
alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'premium'));
alter table public.profiles add column if not exists premium_until timestamptz;
alter table public.profiles add column if not exists display_name text check (char_length(display_name) <= 60);

-- Community deck numbers shown in the app
alter table public.community_decks add column if not exists rating_avg numeric(3, 2) not null default 0;
alter table public.community_decks add column if not exists rating_count int not null default 0;
alter table public.community_decks add column if not exists add_count int not null default 0;
alter table public.community_decks add column if not exists source text not null default 'original';
alter table public.community_decks drop constraint if exists community_decks_source_check;
alter table public.community_decks add constraint community_decks_source_check check (source in ('original', 'ai', 'anki'));
alter table public.community_decks add column if not exists rights_confirmed boolean not null default false;
create index if not exists community_decks_rating_idx on public.community_decks (status, rating_avg desc, rating_count desc);
create index if not exists community_decks_adds_idx on public.community_decks (status, add_count desc);

-- Owners can't change their own numbers either
create or replace function public.protect_community_deck()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_moderator() then
    new.report_count := old.report_count;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    new.add_count := old.add_count;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Star ratings (1–5) with an optional short review. One per person per deck;
-- rating again replaces the old one. You can't rate your own deck.
-- ---------------------------------------------------------------------------
create table if not exists public.deck_ratings (
  deck_id text not null references public.community_decks on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  stars int not null check (stars between 1 and 5),
  review text not null default '' check (char_length(review) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (deck_id, user_id)
);
alter table public.deck_ratings enable row level security;

drop policy if exists "ratings are readable" on public.deck_ratings;
create policy "ratings are readable" on public.deck_ratings for select using (true);

drop policy if exists "rate others' decks" on public.deck_ratings;
create policy "rate others' decks" on public.deck_ratings
  for insert with check (
    user_id = auth.uid()
    and not exists (select 1 from public.community_decks d where d.id = deck_id and d.owner_id = auth.uid())
  );

drop policy if exists "change own rating" on public.deck_ratings;
create policy "change own rating" on public.deck_ratings
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "remove own rating or moderate" on public.deck_ratings;
create policy "remove own rating or moderate" on public.deck_ratings
  for delete using (user_id = auth.uid() or public.is_moderator());

create or replace function public.refresh_deck_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target text := coalesce(new.deck_id, old.deck_id);
begin
  update public.community_decks d
     set rating_avg = coalesce((select round(avg(stars)::numeric, 2) from public.deck_ratings where deck_id = target), 0),
         rating_count = (select count(*) from public.deck_ratings where deck_id = target)
   where d.id = target;
  return null;
end;
$$;

drop trigger if exists deck_ratings_refresh on public.deck_ratings;
create trigger deck_ratings_refresh
  after insert or update or delete on public.deck_ratings
  for each row execute function public.refresh_deck_rating();

-- ---------------------------------------------------------------------------
-- "Added" counter: anyone (guests too) can bump it when they add a deck.
-- ---------------------------------------------------------------------------
create or replace function public.count_deck_add(p_deck_id text)
returns void language sql security definer set search_path = public as $$
  update public.community_decks set add_count = add_count + 1 where id = p_deck_id and status = 'published';
$$;
grant execute on function public.count_deck_add(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Card pictures of published decks: public to read, each user writes only to
-- their own folder, small images only (the app shrinks them first).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "card images are public" on storage.objects;
create policy "card images are public" on storage.objects
  for select using (bucket_id = 'card-images');

drop policy if exists "upload own card images" on storage.objects;
create policy "upload own card images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "replace own card images" on storage.objects;
create policy "replace own card images" on storage.objects
  for update to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "delete own card images" on storage.objects;
create policy "delete own card images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Feedback from the app. Anyone can send; only moderators read.
-- ---------------------------------------------------------------------------
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users on delete set null default auth.uid(),
  device_id text not null default '' check (char_length(device_id) <= 64),
  kind text not null default 'idea' check (kind in ('idea', 'bug', 'content', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  page text not null default '' check (char_length(page) <= 60),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;

drop policy if exists "anyone sends feedback" on public.feedback;
create policy "anyone sends feedback" on public.feedback
  for insert with check (user_id is null or user_id = auth.uid());

drop policy if exists "moderators read feedback" on public.feedback;
create policy "moderators read feedback" on public.feedback
  for select using (public.is_moderator());

drop policy if exists "moderators close feedback" on public.feedback;
create policy "moderators close feedback" on public.feedback
  for update using (public.is_moderator());

-- ---------------------------------------------------------------------------
-- Days the app was opened, per device (a random id, no personal data).
-- This is how we see whether people come back. Only moderators read it.
-- ---------------------------------------------------------------------------
create table if not exists public.activity_days (
  device_id text not null check (char_length(device_id) between 8 and 64),
  day date not null,
  user_id uuid references auth.users on delete set null default auth.uid(),
  primary key (device_id, day)
);
alter table public.activity_days enable row level security;

drop policy if exists "devices log their day" on public.activity_days;
create policy "devices log their day" on public.activity_days
  for insert with check ((user_id is null or user_id = auth.uid()) and day between current_date - 1 and current_date + 1);

drop policy if exists "moderators read activity" on public.activity_days;
create policy "moderators read activity" on public.activity_days
  for select using (public.is_moderator());

-- Numbers for the Moderation tab: active devices and how many came back.
create or replace function public.usage_stats()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  result json;
begin
  if not public.is_moderator() then
    raise exception 'Moderators only';
  end if;
  with firsts as (
    select device_id, min(day) as first_day from public.activity_days group by device_id
  )
  select json_build_object(
    'today', (select count(*) from public.activity_days where day = current_date),
    'last7', (select count(distinct device_id) from public.activity_days where day > current_date - 7),
    'last30', (select count(distinct device_id) from public.activity_days where day > current_date - 30),
    'new7', (select count(*) from firsts where first_day > current_date - 7),
    'accounts', (select count(*) from public.profiles),
    'premium', (select count(*) from public.profiles where plan = 'premium'),
    -- Of devices first seen 8–14 days ago, the share that came back 7+ days after their first day
    'week1_return', (
      select case when count(*) = 0 then null else round(100.0 * count(*) filter (where back) / count(*)) end
      from (
        select f.device_id,
               exists (select 1 from public.activity_days a where a.device_id = f.device_id and a.day >= f.first_day + 7) as back
        from firsts f
        where f.first_day between current_date - 14 and current_date - 8
      ) c
    ),
    'daily', (
      select coalesce(json_agg(json_build_object('day', d, 'devices', n) order by d), '[]'::json)
      from (
        select day as d, count(*) as n from public.activity_days
        where day > current_date - 30 group by day
      ) x
    ),
    'pending_decks', (select count(*) from public.community_decks where status = 'pending'),
    'hidden_decks', (select count(*) from public.community_decks where status = 'hidden'),
    'open_feedback', (select count(*) from public.feedback where not done)
  ) into result;
  return result;
end;
$$;
grant execute on function public.usage_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- AI deck maker: one row per deck made. The make-deck function writes these
-- with the service key; people can only read their own (to see what's left).
-- ---------------------------------------------------------------------------
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null default 'deck',
  cards int not null default 0,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_user_month_idx on public.ai_usage (user_id, created_at desc);
alter table public.ai_usage enable row level security;

drop policy if exists "read own ai usage" on public.ai_usage;
create policy "read own ai usage" on public.ai_usage
  for select using (user_id = auth.uid() or public.is_moderator());

-- Monthly AI limits. Change the numbers here any time.
create or replace function public.ai_quota()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'plan', coalesce(p.plan, 'free'),
    'used', (select count(*) from public.ai_usage u
             where u.user_id = auth.uid() and u.created_at >= date_trunc('month', now())),
    'limit', case when coalesce(p.plan, 'free') = 'premium'
                       and (p.premium_until is null or p.premium_until > now()) then 50 else 3 end
  )
  from (select auth.uid() as id) me
  left join public.profiles p on p.id = me.id;
$$;
grant execute on function public.ai_quota() to authenticated;

-- ---------------------------------------------------------------------------
-- Delete my account (App Store and Play Store require this). Removes the login;
-- everything tied to it (profile, synced progress, decks, ratings) goes with it.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  -- (The app removes the person's uploaded pictures through the Storage API first.)
  delete from auth.users where id = auth.uid();
end;
$$;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Data API access. New Supabase projects can start with no table access for
-- the API. Row Level Security (above, on every table) still decides which rows
-- each person can see or change; these lines only let the API reach the tables.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
