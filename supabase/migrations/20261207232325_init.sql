-- BoomScrollAI — initial schema
-- Access model: the browser only talks to Next.js API routes. Routes authenticate the user from the
-- Supabase session cookie and then read/write with the service-role client, always filtering by user_id.
-- RLS is enabled everywhere; owners get SELECT on their own rows (defense in depth / future realtime).
-- Writes to tutoring state are server-only so a user cannot grant themselves levels.
-- user_api_keys has NO policies at all: only the service role can touch ciphertexts.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null default '',
  onboarded boolean not null default false,
  preferred_provider text check (preferred_provider in ('openai', 'anthropic', 'google')),
  preferred_model text,
  last_seen_at timestamptz,
  last_catchup_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "profiles: owner can read" on public.profiles for select using (auth.uid() = id);

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
begin
  base := lower(regexp_replace(split_part(coalesce(new.email, 'user'), '@', 1), '[^a-z0-9_]', '', 'gi'));
  if length(base) < 3 then base := 'user'; end if;
  base := left(base, 18);
  insert into public.profiles (id, handle, display_name)
  values (new.id, base || '_' || substr(replace(new.id::text, '-', ''), 1, 5), split_part(coalesce(new.email, ''), '@', 1));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- user_areas
create table public.user_areas (
  user_id uuid not null references auth.users (id) on delete cascade,
  area text not null check (area in (
    'corporate-finance', 'quant-trading', 'trading', 'system-design',
    'software-engineering', 'machine-learning', 'ai', 'mathematics'
  )),
  created_at timestamptz not null default now(),
  primary key (user_id, area)
);

alter table public.user_areas enable row level security;
create policy "user_areas: owner can read" on public.user_areas for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- agents
-- Every knowledge branch is an "account" in the user's feed. Agents are per user because each one
-- carries that user's tutoring state (skill map, notes, misconceptions, checkpoint).
create table public.agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.agents (id) on delete cascade,
  area text not null,
  handle text not null check (handle ~ '^[a-z0-9_]{2,30}$'),
  display_name text not null,
  emoji text not null default '🎓',
  color text not null default '#1d9bf0',
  topic text not null,
  bio text not null default '',
  skill_md text not null default '',
  state jsonb not null default '{}'::jsonb,
  depth int not null default 0,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  unique (user_id, handle)
);

create index agents_user_idx on public.agents (user_id);
create index agents_parent_idx on public.agents (parent_id);

alter table public.agents enable row level security;
create policy "agents: owner can read" on public.agents for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- posts
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  kind text not null check (kind in ('question', 'fun_fact', 'review', 'concept_review', 'branch_intro', 'progress')),
  content text not null,
  subskill text,
  difficulty int check (difficulty between 1 and 5),
  liked boolean not null default false,
  reply_count int not null default 0,
  status text not null default 'open' check (status in ('open', 'answered', 'mastered')),
  source_post_id uuid references public.posts (id) on delete set null,
  created_at timestamptz not null default now()
);

create index posts_feed_idx on public.posts (user_id, created_at desc);
create index posts_agent_idx on public.posts (agent_id, created_at desc);

alter table public.posts enable row level security;
create policy "posts: owner can read" on public.posts for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- thread_messages
-- Replies under a post. role = 'user' (the learner) or 'agent' (the Socratic tutor persona).
create table public.thread_messages (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  agent_id uuid not null references public.agents (id) on delete cascade,
  role text not null check (role in ('user', 'agent')),
  content text not null,
  evaluation jsonb,
  created_at timestamptz not null default now()
);

create index thread_messages_post_idx on public.thread_messages (post_id, created_at);

alter table public.thread_messages enable row level security;
create policy "thread_messages: owner can read" on public.thread_messages for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- agent_memories
-- Append-only long-term memory per agent. The main-thread agent writes 'checkpoint' (save-state block),
-- 'branch' (why a child was spawned) and the child's initial 'skill' + 'note' rows.
create table public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('checkpoint', 'note', 'misconception', 'evaluation', 'skill', 'branch')),
  content text not null,
  data jsonb,
  created_at timestamptz not null default now()
);

create index agent_memories_agent_idx on public.agent_memories (agent_id, created_at desc);

alter table public.agent_memories enable row level security;
create policy "agent_memories: owner can read" on public.agent_memories for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- user_api_keys
-- BYOK LLM keys, encrypted server-side with a hybrid post-quantum KEM (X-Wing = ML-KEM-768 + X25519)
-- + HKDF-SHA256 + AES-256-GCM. Only ciphertext + metadata are stored. No RLS policies: service role only.
create table public.user_api_keys (
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('openai', 'anthropic', 'google')),
  alg text not null,              -- e.g. 'xwing-hkdf-sha256-aes256gcm/v1'
  key_id text not null,           -- server KEM key id (rotation)
  kem_ct text not null,           -- base64 KEM ciphertext
  nonce text not null,            -- base64 12-byte AES-GCM nonce
  ciphertext text not null,       -- base64 AES-GCM ciphertext || tag
  key_hint text not null,         -- e.g. 'sk-…a1B2' (safe to show)
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.user_api_keys enable row level security;
revoke all on public.user_api_keys from anon, authenticated;
