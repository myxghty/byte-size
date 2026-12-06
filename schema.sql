-- Byte-Sized Trivia: database setup
-- Run this once in the Supabase SQL Editor (Project -> SQL Editor -> New query -> Run).

-- The question bank
create table questions (
  id      serial primary key,
  q       text not null,
  choices jsonb not null,
  answer  int  not null,
  fact    text
);

-- The games table
create table games (
  id           uuid primary key default gen_random_uuid(),
  question_ids int[] not null,
  current      int  not null default 0,
  score        int  not null default 0,
  streak       int  not null default 0,
  best_streak  int  not null default 0,
  correct      int  not null default 0,
  asked_at     timestamptz,
  finished     boolean not null default false,
  submitted    boolean not null default false
);

-- The leaderboard
create table scores (
  id          serial primary key,
  name        text not null check (char_length(name) between 1 and 20),
  score       int  not null,
  correct     int  not null,
  best_streak int  not null,
  created_at  timestamptz default now()
);

-- Security
alter table questions enable row level security;
alter table games     enable row level security;
alter table scores    enable row level security;
-- Policies
grant select, insert, update, delete
  on public.questions, public.games, public.scores
  to service_role;
grant usage, select on all sequences in schema public to service_role;