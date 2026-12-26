-- Sudoku Dominion Complete Supabase Postgres Schema & Hardened RPCs
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  handle text not null check (char_length(handle) between 2 and 24),
  friend_code text not null unique,
  crest text not null default 'cyan',
  selected_skin text not null default 'obsidian',
  equipped_cards text[] not null default array['sovereign_surge', 'logic_lens', 'aegis_ward'],
  mmr integer not null default 1200,
  rank_tier text not null default 'Silver',
  ranked_wins integer not null default 0,
  ranked_losses integer not null default 0,
  casual_wins integer not null default 0,
  win_streak integer not null default 0,
  campaign_stars integer not null default 0,
  highest_level integer not null default 1,
  bosses_defeated integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_mmr on public.profiles (mmr desc);
create index if not exists idx_profiles_handle_lower on public.profiles (lower(handle));
create index if not exists idx_profiles_friend_code_upper on public.profiles (upper(friend_code));

create table if not exists public.player_secrets (
  player_id uuid primary key references public.profiles(id) on delete cascade,
  token_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.system_config (
  key text primary key,
  value_hash text not null
);

create table if not exists public.campaign_progress (
  player_id uuid not null references public.profiles(id) on delete cascade,
  level_number integer not null check (level_number between 1 and 500),
  stars integer not null check (stars between 0 and 3),
  best_time_sec integer not null check (best_time_sec >= 0),
  best_score integer not null default 0,
  boss_defeated boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (player_id, level_number)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')) default 'pending',
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

create table if not exists public.match_invites (
  id uuid primary key default gen_random_uuid(),
  from_player_id uuid not null references public.profiles(id) on delete cascade,
  from_handle text not null,
  to_player_id uuid not null references public.profiles(id) on delete cascade,
  room_code text not null,
  mode text not null default 'dominion',
  difficulty text not null default 'medium',
  status text not null check (status in ('pending', 'accepted', 'declined', 'expired')) default 'pending',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 minutes')
);

create table if not exists public.match_history (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  queue_type text not null check (queue_type in ('casual', 'ranked', 'private')),
  rules_mode text not null default 'dominion',
  difficulty text not null default 'medium',
  player_a_id uuid references public.profiles(id) on delete set null,
  player_a_handle text not null,
  player_a_score integer not null,
  player_a_sectors integer not null default 0,
  player_a_mmr_delta integer not null default 0,
  player_b_id uuid references public.profiles(id) on delete set null,
  player_b_handle text not null,
  player_b_score integer not null,
  player_b_sectors integer not null default 0,
  player_b_mmr_delta integer not null default 0,
  winner_id uuid,
  duration_sec integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.player_secrets enable row level security;
alter table public.system_config enable row level security;
alter table public.campaign_progress enable row level security;
alter table public.friendships enable row level security;
alter table public.match_invites enable row level security;
alter table public.match_history enable row level security;

create policy "Profiles are viewable by everyone" on public.profiles for select using (true);
create policy "Campaign progress is viewable by everyone" on public.campaign_progress for select using (true);
create policy "Friendships are viewable by participants" on public.friendships for select using (true);
create policy "Match invites are viewable by participants" on public.match_invites for select using (true);
create policy "Match history is viewable by everyone" on public.match_history for select using (true);

alter publication supabase_realtime add table public.match_invites;
alter publication supabase_realtime add table public.friendships;
