-- FRS Mods leaderboard: run once in a Supabase project's SQL Editor. The extension (tools/ext-leaderboard.js) posts to "scores" and reads
-- "best_scores" with the project's public key; row-level security lets anyone read and add, nobody edit or delete (the owner can, in the
-- dashboard's Table Editor). Put the project's URL and public key in mods/leaderboard.json: {"url": "https://<ref>.supabase.co", "key": "..."}.
create table public.scores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  player text not null check (char_length(player) between 1 and 24),
  team int not null check (team between 1 and 99999),
  robot text not null default '' check (char_length(robot) <= 40),
  score int not null check (score between 0 and 3000),
  opponent int not null default 0 check (opponent between 0 and 3000),
  margin int generated always as (score - opponent) stored,
  alliance text not null default '' check (alliance in ('', 'red', 'blue')),
  mode text not null default 'solo' check (char_length(mode) <= 20),
  mod_version text not null default '' check (char_length(mod_version) <= 20),
  stamp text not null default '' check (char_length(stamp) <= 64),   -- sha256 of the fields, made by the mod and checked below
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) < 4000),
  replay text check (replay is null or char_length(replay) <= 80)   -- file name in the "replays" bucket (gzip of the game's .frcreplay), set when the player attaches one
);
alter table public.scores enable row level security;
create policy "anyone can read scores" on public.scores for select to anon, authenticated using (true);
create policy "the mod can add scores" on public.scores for insert to anon, authenticated with check (true);
grant select, insert on public.scores to anon, authenticated;
create index scores_margin on public.scores (margin desc);

-- a score must carry the mod's stamp. This only keeps out posts that did not come from a copy of the mod (the mod is open source, so it is a speed bump, not security)
create function public.scores_check_stamp() returns trigger language plpgsql as $$
begin
  if new.stamp <> encode(sha256(convert_to('frsmods|' || new.player || '|' || new.team || '|' || new.score || '|' || new.opponent || '|' || new.mod_version, 'UTF8')), 'hex') then
    raise exception 'this score did not come from the FRS Mods extension';
  end if;
  return new;
end $$;
create trigger scores_check_stamp before insert on public.scores for each row execute function public.scores_check_stamp();

-- at most 30 new scores a minute across everyone, so nobody can flood it
create function public.scores_slow_down() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.scores where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many scores this minute, try again soon';
  end if;
  return new;
end $$;
create trigger scores_slow_down before insert on public.scores for each row execute function public.scores_slow_down();

-- each player's best run with each robot
create view public.best_scores with (security_invoker = true) as
  select distinct on (lower(player), team) id, created_at, player, team, robot, score, opponent, margin, alliance, mode, replay
  from public.scores order by lower(player), team, margin desc, created_at asc;
grant select on public.best_scores to anon, authenticated;

-- replays: gzip files, at most 1 MB each. Anyone can add one and read them; nobody can overwrite or delete (the owner can, in Storage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('replays', 'replays', true, 1048576, array['application/gzip', 'application/octet-stream']);
create policy "anyone can add a replay" on storage.objects for insert to anon, authenticated with check (bucket_id = 'replays');
create policy "anyone can read replays" on storage.objects for select to anon, authenticated using (bucket_id = 'replays');
