-- Listening history per Google account (the only thing sign-in is for).
create table if not exists public.history (
  user_id   uuid not null references auth.users(id) on delete cascade,
  video_id  text not null check (char_length(video_id) = 11),
  title     text not null default '',
  author    text not null default '',
  duration  integer not null default 0,
  at        timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index if not exists history_user_at on public.history (user_id, at desc);

alter table public.history enable row level security;

create policy "own history: read"   on public.history for select using (auth.uid() = user_id);
create policy "own history: insert" on public.history for insert with check (auth.uid() = user_id);
create policy "own history: update" on public.history for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own history: delete" on public.history for delete using (auth.uid() = user_id);
