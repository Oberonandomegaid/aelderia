-- Your Story companion app: accounts, creatures, friends and GM linking.
-- Paste the whole file into Supabase > SQL Editor and press Run. Safe to run again.
--
-- Who can see what (enforced by the database, not just the app):
--   * Your creatures: you, your linked GM, and your friends (friends read only).
--   * GM hidden notes: only the person who wrote them. Never players or friends.
--   * Secrets: the GM who wrote them; the creature's owner only once revealed.
--   * Link codes: never readable; used only through the two functions below.
--   * Annals lore: the GM who wrote it; a player only once that GM has revealed it to them.
--   * History pages: the words and art only after you scan that page's code while signed in.
--     Everyone can see the blurred outline (years and a tiny smudge of colour). Codes are never readable.

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  role text not null default 'player' check (role in ('player', 'gm')),
  created_at timestamptz not null default now()
);

create table if not exists public.creatures (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  gm uuid references public.profiles (id) on delete set null,
  room text not null default 'genesis-egg',
  name text not null default '' check (char_length(name) <= 80),
  data jsonb not null default '{}'::jsonb,
  archived boolean not null default false,
  rev integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists creatures_owner_idx on public.creatures (owner);
create index if not exists creatures_gm_idx on public.creatures (gm);

create table if not exists public.creature_notes (
  creature_id uuid not null references public.creatures (id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  hidden jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (creature_id, author)
);

create table if not exists public.secrets (
  id uuid primary key default gen_random_uuid(),
  creature_id uuid not null references public.creatures (id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  revealed boolean not null default false,
  flipped boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists secrets_creature_idx on public.secrets (creature_id);

create table if not exists public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index if not exists friendships_b_idx on public.friendships (user_b);

create table if not exists public.link_codes (
  code text primary key,
  kind text not null check (kind in ('gm', 'friend', 'table')),
  owner uuid not null references public.profiles (id) on delete cascade,
  creature_id uuid references public.creatures (id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);

-- Annals of History: players who joined a GM's table with a table code.
create table if not exists public.table_members (
  gm uuid not null references public.profiles (id) on delete cascade,
  player uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (gm, player),
  check (gm <> player)
);
create index if not exists table_members_player_idx on public.table_members (player);

-- A piece of lore the GM writes. Players can read it only once revealed to them (lore_reveals).
create table if not exists public.lore_entries (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null default 'discovery' check (kind in ('discovery', 'history')),
  title text not null check (char_length(title) between 1 and 120),
  era text not null default '' check (char_length(era) <= 80),
  body text not null default '' check (char_length(body) <= 4000),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lore_entries_author_idx on public.lore_entries (author);

-- Which player can read which entry. revealed = the GM has shown it; flipped = the player turned the card over.
create table if not exists public.lore_reveals (
  entry_id uuid not null references public.lore_entries (id) on delete cascade,
  player uuid not null references public.profiles (id) on delete cascade,
  revealed boolean not null default true,
  flipped boolean not null default false,
  revealed_at timestamptz not null default now(),
  primary key (entry_id, player)
);
create index if not exists lore_reveals_player_idx on public.lore_reveals (player);

-- History of Aelderia: one page per adventure, filled in by scanning that page's code.
-- The pages' words and codes are NOT in this file (the repository is public). They are loaded
-- separately from a private file kept with the project, never committed.
create table if not exists public.history_pages (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  sort_key integer not null,
  year_label text not null default '',
  title text not null default '',
  place text not null default '',
  body jsonb not null default '[]'::jsonb,
  art text not null default '',
  smudge text not null default '',
  updated_at timestamptz not null default now()
);

-- One secret code per page. No policies: only the functions below read it.
create table if not exists public.history_codes (
  page_id text primary key references public.history_pages (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{8,12}$')
);

create table if not exists public.history_unlocks (
  page_id text not null references public.history_pages (id) on delete cascade,
  player uuid not null references public.profiles (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  scratched boolean not null default false,
  primary key (page_id, player)
);

-- Older copies of this file only allowed 'gm' and 'friend' codes.
alter table public.link_codes drop constraint if exists link_codes_kind_check;
alter table public.link_codes add constraint link_codes_kind_check check (kind in ('gm', 'friend', 'table'));

-- ---------- Helpers (run with owner rights, read only) ----------
create or replace function public.is_friend(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.user_a = least(a, b) and f.user_b = greatest(a, b));
$$;

-- The person who runs the creature's mechanics: its linked GM, or its owner when no GM is linked.
create or replace function public.controls_creature(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.creatures c
    where c.id = cid and (c.gm = auth.uid() or (c.gm is null and c.owner = auth.uid()))
  );
$$;

create or replace function public.owns_creature(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.creatures c where c.id = cid and c.owner = auth.uid());
$$;

create or replace function public.shares_table(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.creatures c where (c.owner = a and c.gm = b) or (c.owner = b and c.gm = a))
      or exists (select 1 from public.table_members t where (t.gm = a and t.player = b) or (t.gm = b and t.player = a));
$$;

-- Player p sits at GM g's table: joined with a table code, or has a creature linked to g.
create or replace function public.at_table(g uuid, p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select g <> p and (
    exists (select 1 from public.table_members t where t.gm = g and t.player = p)
    or exists (select 1 from public.creatures c where c.gm = g and c.owner = p)
  );
$$;

create or replace function public.wrote_lore(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lore_entries e where e.id = eid and e.author = auth.uid());
$$;

create or replace function public.lore_revealed_to_me(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lore_reveals r where r.entry_id = eid and r.player = auth.uid() and r.revealed);
$$;

-- ---------- Triggers ----------
-- New sign-ups get a profile.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 40))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Creature guard: hidden notes can never be stored in the shared record;
-- the owner can't be changed; the GM link only changes through the link functions.
create or replace function public.creature_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.data := new.data #- '{creature,gmHidden}';
  if tg_op = 'INSERT' then
    new.gm := null;
    new.rev := 1;
    return new;
  end if;
  if new.owner is distinct from old.owner or new.id is distinct from old.id or new.room is distinct from old.room then
    raise exception 'This creature''s owner can''t be changed here.';
  end if;
  if new.gm is distinct from old.gm and coalesce(current_setting('ys.linking', true), '') <> 'on' then
    raise exception 'GM links change only with a link code.';
  end if;
  new.rev := old.rev + 1;
  new.updated_at := now();
  new.created_at := old.created_at;
  return new;
end;
$$;
drop trigger if exists creature_guard on public.creatures;
create trigger creature_guard before insert or update on public.creatures
  for each row execute function public.creature_guard();

create or replace function public.secret_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.creature_id is distinct from old.creature_id or new.author is distinct from old.author then
    raise exception 'A secret can''t be moved.';
  end if;
  if not new.revealed then new.flipped := false; end if;
  return new;
end;
$$;
drop trigger if exists secret_guard on public.secrets;
create trigger secret_guard before update on public.secrets
  for each row execute function public.secret_guard();

-- Lore guard: an entry keeps its author; edits stamp the time.
create or replace function public.lore_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.author is distinct from old.author or new.id is distinct from old.id then
    raise exception 'Lore can''t change hands.';
  end if;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists lore_guard on public.lore_entries;
create trigger lore_guard before update on public.lore_entries
  for each row execute function public.lore_guard();

-- Reveal guard: a reveal can't be moved to another entry or player. Only the player turns the
-- card over (through flip_lore); hiding it again turns it back face down.
create or replace function public.lore_reveal_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.flipped := false;
    new.revealed_at := now();
    return new;
  end if;
  if new.entry_id is distinct from old.entry_id or new.player is distinct from old.player then
    raise exception 'A reveal can''t be moved.';
  end if;
  if coalesce(current_setting('ys.flipping', true), '') <> 'on' then
    new.flipped := old.flipped;
  end if;
  if new.revealed and not old.revealed then new.revealed_at := now(); end if;
  if not new.revealed then new.flipped := false; end if;
  return new;
end;
$$;
drop trigger if exists lore_reveal_guard on public.lore_reveals;
create trigger lore_reveal_guard before insert or update on public.lore_reveals
  for each row execute function public.lore_reveal_guard();

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.creatures enable row level security;
alter table public.creature_notes enable row level security;
alter table public.secrets enable row level security;
alter table public.friendships enable row level security;
alter table public.link_codes enable row level security;
alter table public.table_members enable row level security;
alter table public.lore_entries enable row level security;
alter table public.lore_reveals enable row level security;
alter table public.history_pages enable row level security;
alter table public.history_codes enable row level security;
alter table public.history_unlocks enable row level security;

drop policy if exists "profiles: see self, friends and table" on public.profiles;
create policy "profiles: see self, friends and table" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_friend(id, auth.uid()) or public.shares_table(id, auth.uid()));
drop policy if exists "profiles: edit self" on public.profiles;
create policy "profiles: edit self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "creatures: owner, GM and friends see" on public.creatures;
create policy "creatures: owner, GM and friends see" on public.creatures for select to authenticated
  using (owner = auth.uid() or gm = auth.uid() or public.is_friend(owner, auth.uid()));
drop policy if exists "creatures: owner adds" on public.creatures;
create policy "creatures: owner adds" on public.creatures for insert to authenticated
  with check (owner = auth.uid());
drop policy if exists "creatures: owner and GM edit" on public.creatures;
create policy "creatures: owner and GM edit" on public.creatures for update to authenticated
  using (owner = auth.uid() or gm = auth.uid())
  with check (owner = auth.uid() or gm = auth.uid());

drop policy if exists "notes: author only" on public.creature_notes;
create policy "notes: author only" on public.creature_notes for select to authenticated
  using (author = auth.uid());
drop policy if exists "notes: author adds" on public.creature_notes;
create policy "notes: author adds" on public.creature_notes for insert to authenticated
  with check (author = auth.uid() and public.controls_creature(creature_id));
drop policy if exists "notes: author edits" on public.creature_notes;
create policy "notes: author edits" on public.creature_notes for update to authenticated
  using (author = auth.uid() and public.controls_creature(creature_id))
  with check (author = auth.uid() and public.controls_creature(creature_id));

drop policy if exists "secrets: author, or owner once revealed" on public.secrets;
create policy "secrets: author, or owner once revealed" on public.secrets for select to authenticated
  using (author = auth.uid() or (revealed and public.owns_creature(creature_id)));
drop policy if exists "secrets: controller adds" on public.secrets;
create policy "secrets: controller adds" on public.secrets for insert to authenticated
  with check (author = auth.uid() and public.controls_creature(creature_id));
drop policy if exists "secrets: author edits" on public.secrets;
create policy "secrets: author edits" on public.secrets for update to authenticated
  using (author = auth.uid() and public.controls_creature(creature_id))
  with check (author = auth.uid() and public.controls_creature(creature_id));

drop policy if exists "friendships: see own" on public.friendships;
create policy "friendships: see own" on public.friendships for select to authenticated
  using (auth.uid() in (user_a, user_b));
drop policy if exists "friendships: leave" on public.friendships;
create policy "friendships: leave" on public.friendships for delete to authenticated
  using (auth.uid() in (user_a, user_b));
-- link_codes: no policies on purpose. Only the functions below touch it.

-- Table members: the GM and the player see the seat; either can end it. Joining only by code.
drop policy if exists "table: GM and player see" on public.table_members;
create policy "table: GM and player see" on public.table_members for select to authenticated
  using (auth.uid() in (gm, player));
drop policy if exists "table: GM or player leaves" on public.table_members;
create policy "table: GM or player leaves" on public.table_members for delete to authenticated
  using (auth.uid() in (gm, player));

-- History pages: readable only once you have unlocked them. Unlocks: only your own.
drop policy if exists "history: unlocked by me" on public.history_pages;
create policy "history: unlocked by me" on public.history_pages for select to authenticated
  using (exists (select 1 from public.history_unlocks u where u.page_id = id and u.player = auth.uid()));
drop policy if exists "history unlocks: mine" on public.history_unlocks;
create policy "history unlocks: mine" on public.history_unlocks for select to authenticated
  using (player = auth.uid());
-- history_codes: no policies on purpose.

-- Lore: the author always; a player only once it has been revealed to them.
drop policy if exists "lore: author, or revealed to me" on public.lore_entries;
create policy "lore: author, or revealed to me" on public.lore_entries for select to authenticated
  using (author = auth.uid() or public.lore_revealed_to_me(id));
drop policy if exists "lore: GMs write" on public.lore_entries;
create policy "lore: GMs write" on public.lore_entries for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'gm'));
drop policy if exists "lore: author edits" on public.lore_entries;
create policy "lore: author edits" on public.lore_entries for update to authenticated
  using (author = auth.uid()) with check (author = auth.uid());

-- Reveals: the author sees and sets them, only for players at their table. The player sees their own revealed ones.
drop policy if exists "reveals: author, or my revealed" on public.lore_reveals;
create policy "reveals: author, or my revealed" on public.lore_reveals for select to authenticated
  using (public.wrote_lore(entry_id) or (player = auth.uid() and revealed));
drop policy if exists "reveals: author reveals to table" on public.lore_reveals;
create policy "reveals: author reveals to table" on public.lore_reveals for insert to authenticated
  with check (public.wrote_lore(entry_id) and public.at_table(auth.uid(), player));
drop policy if exists "reveals: author shows or hides" on public.lore_reveals;
create policy "reveals: author shows or hides" on public.lore_reveals for update to authenticated
  using (public.wrote_lore(entry_id))
  with check (public.wrote_lore(entry_id) and (not revealed or public.at_table(auth.uid(), player)));

revoke all on public.profiles, public.creatures, public.creature_notes, public.secrets, public.friendships, public.link_codes from anon;
revoke all on public.table_members, public.lore_entries, public.lore_reveals from anon;
revoke all on public.history_pages, public.history_codes, public.history_unlocks from anon, authenticated;
revoke all on public.link_codes from authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.creatures, public.creature_notes, public.secrets to authenticated;
grant select, delete on public.friendships to authenticated;
grant select, delete on public.table_members to authenticated;
grant select, insert, update on public.lore_entries, public.lore_reveals to authenticated;
grant select on public.history_pages, public.history_unlocks to authenticated;

-- ---------- Functions the app calls ----------
-- Make a short code (shown as a QR) to link a creature to a GM (10 minutes) or to add a friend (24 hours).
create or replace function public.create_link_code(p_kind text, p_creature uuid default null)
returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
  ttl interval;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_kind = 'gm' then
    if not exists (select 1 from public.creatures x where x.id = p_creature and x.owner = auth.uid() and not x.archived) then
      raise exception 'Only the creature''s owner can make its GM code.';
    end if;
    ttl := interval '10 minutes';
  elsif p_kind = 'friend' then
    p_creature := null;
    ttl := interval '24 hours';
  elsif p_kind = 'table' then
    if (select role from public.profiles where id = auth.uid()) <> 'gm' then
      raise exception 'Set your role to GM in Account first.';
    end if;
    p_creature := null;
    ttl := interval '24 hours';
  else
    raise exception 'Unknown code type.';
  end if;
  -- One live code of each kind per person/creature: older unused ones stop working.
  update public.link_codes l set expires_at = now()
    where l.owner = auth.uid() and l.kind = p_kind and l.used_by is null and l.expires_at > now()
      and l.creature_id is not distinct from p_creature;
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.link_codes l where l.code = c);
  end loop;
  insert into public.link_codes (code, kind, owner, creature_id, expires_at)
    values (c, p_kind, auth.uid(), p_creature, now() + ttl);
  return query select c, now() + ttl;
end;
$$;

create or replace function public.redeem_link_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l public.link_codes;
  me uuid := auth.uid();
  cname text;
  oname text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into l from public.link_codes where code = upper(trim(p_code)) for update;
  if not found or l.used_by is not null or l.expires_at <= now() then
    raise exception 'That code has expired or was already used. Ask for a new one.';
  end if;
  if l.owner = me then raise exception 'That is your own code.'; end if;
  select display_name into oname from public.profiles where id = l.owner;
  if l.kind = 'gm' then
    if (select role from public.profiles where id = me) <> 'gm' then
      raise exception 'Set your role to GM in Account first.';
    end if;
    perform set_config('ys.linking', 'on', true);
    update public.creatures set gm = me where id = l.creature_id returning name into cname;
    perform set_config('ys.linking', 'off', true);
  elsif l.kind = 'table' then
    insert into public.table_members (gm, player) values (l.owner, me) on conflict do nothing;
  else
    insert into public.friendships (user_a, user_b) values (least(me, l.owner), greatest(me, l.owner))
      on conflict do nothing;
  end if;
  update public.link_codes set used_by = me, used_at = now() where code = l.code;
  return jsonb_build_object('kind', l.kind, 'creature_id', l.creature_id, 'creature_name', cname, 'owner_name', oname);
end;
$$;

-- The GM, or the owner, ends a GM link. The GM's hidden notes and secrets stay with that GM.
create or replace function public.unlink_gm(p_creature uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.creatures c where c.id = p_creature and auth.uid() in (c.owner, c.gm)) then
    raise exception 'Not your creature.';
  end if;
  perform set_config('ys.linking', 'on', true);
  update public.creatures set gm = null where id = p_creature;
  perform set_config('ys.linking', 'off', true);
end;
$$;

-- The owner turns over a revealed secret card.
create or replace function public.flip_secret(p_secret uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.secrets s set flipped = true
    where s.id = p_secret and s.revealed
      and exists (select 1 from public.creatures c where c.id = s.creature_id and c.owner = auth.uid());
end;
$$;

-- The player turns over a lore card revealed to them.
create or replace function public.flip_lore(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('ys.flipping', 'on', true);
  update public.lore_reveals r set flipped = true
    where r.entry_id = p_entry and r.player = auth.uid() and r.revealed;
  perform set_config('ys.flipping', 'off', true);
end;
$$;

-- The book's outline for anyone: order, year and a tiny smudge of colour. Never words or codes.
create or replace function public.history_outline()
returns table (id text, sort_key integer, year_label text, smudge text, unlocked boolean, scratched boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.sort_key, p.year_label, p.smudge,
         u.page_id is not null, coalesce(u.scratched, false)
  from public.history_pages p
  left join public.history_unlocks u on u.page_id = p.id and u.player = auth.uid()
  order by p.sort_key, p.id;
$$;

-- Scan a page's code: fills in that page for you. Returns the page id.
create or replace function public.unlock_history(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pid text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select c.page_id into pid from public.history_codes c where c.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if pid is null then raise exception 'That code doesn''t match a page in the Annals.'; end if;
  insert into public.history_unlocks (page_id, player) values (pid, auth.uid()) on conflict do nothing;
  return pid;
end;
$$;

-- The page has been scratched clear (so the scratching only happens once).
create or replace function public.scratch_history(p_page text) returns void
language sql security definer set search_path = '' as $$
  update public.history_unlocks set scratched = true where page_id = p_page and player = auth.uid();
$$;

revoke all on function public.history_outline(), public.unlock_history(text), public.scratch_history(text) from public;
grant execute on function public.history_outline() to anon, authenticated;
grant execute on function public.unlock_history(text), public.scratch_history(text) to authenticated;

revoke all on function public.flip_lore(uuid), public.at_table(uuid, uuid), public.wrote_lore(uuid), public.lore_revealed_to_me(uuid) from public, anon;
grant execute on function public.flip_lore(uuid), public.at_table(uuid, uuid), public.wrote_lore(uuid), public.lore_revealed_to_me(uuid) to authenticated;
revoke all on function public.create_link_code(text, uuid), public.redeem_link_code(text), public.unlink_gm(uuid), public.flip_secret(uuid) from public, anon;
grant execute on function public.create_link_code(text, uuid), public.redeem_link_code(text), public.unlink_gm(uuid), public.flip_secret(uuid) to authenticated;
revoke all on function public.is_friend(uuid, uuid), public.controls_creature(uuid), public.owns_creature(uuid), public.shares_table(uuid, uuid) from public, anon;
grant execute on function public.is_friend(uuid, uuid), public.controls_creature(uuid), public.owns_creature(uuid), public.shares_table(uuid, uuid) to authenticated;

-- ---------- Library and Your Adventures (3 Dec 2026) ----------
-- A publication (book, one-shot or campaign) is unlocked by typing or scanning the code printed with it.
-- The list of publications lives in the app (js/publications.js); codes are added by the owner's private SQL file.
-- No policies on publication_codes on purpose: only unlock_publication() reads it.
create table if not exists public.publication_codes (
  code text primary key check (code ~ '^[A-Z2-9]{8,12}$'),
  pub_id text not null
);
create table if not exists public.publication_unlocks (
  pub_id text not null,
  player uuid not null references public.profiles (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (pub_id, player)
);
-- One row per player: their Personal Diary and adventure progress. Only they can read or write it.
create table if not exists public.library_saves (
  player uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.publication_codes enable row level security;
alter table public.publication_unlocks enable row level security;
alter table public.library_saves enable row level security;
drop policy if exists "publication unlocks: mine" on public.publication_unlocks;
create policy "publication unlocks: mine" on public.publication_unlocks for select to authenticated
  using (player = auth.uid());
drop policy if exists "library: mine" on public.library_saves;
create policy "library: mine" on public.library_saves for all to authenticated
  using (player = auth.uid()) with check (player = auth.uid());
revoke all on public.publication_codes, public.publication_unlocks, public.library_saves from anon, authenticated;
grant select on public.publication_unlocks to authenticated;
grant select, insert, update on public.library_saves to authenticated;

-- Type or scan a publication's code: it goes into your library. Returns the publication id.
create or replace function public.unlock_publication(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pid text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select c.pub_id into pid from public.publication_codes c where c.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if pid is null then raise exception 'That code doesn''t match a book or adventure.'; end if;
  insert into public.publication_unlocks (pub_id, player) values (pid, auth.uid()) on conflict do nothing;
  return pid;
end;
$$;
revoke all on function public.unlock_publication(text) from public, anon;
grant execute on function public.unlock_publication(text) to authenticated;

-- ---------- The Hallowed Halls of the Pantheon (3 Dec 2026) ----------
-- The prayer floor of the four forces. Each god has one shrine at a spot on the floor (x, y on a 1000 x 1000 plan).
-- Anyone can see where the book's shrines stand (the outline) and the force a ring stone belongs to. A god's name
-- and words come back only when the shrine is open to all, or once you have discovered the god by typing its name
-- while signed in: the god's name is its code. The names, words and places are NOT in this file (the repository
-- is public). They are loaded from a private file kept with the project, never committed. Shrine ids are opaque.
-- GMs can also make their own gods (custom_shrines): only the GM and players at that GM's table who type the name see them.
create table if not exists public.shrines (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  sort_key integer not null,
  kind text not null default 'god' check (kind in ('centre', 'force', 'void', 'god')),
  label text not null default '',
  x integer not null check (x between 0 and 1000),
  y integer not null check (y between 0 and 1000),
  open boolean not null default false,
  name text not null default '',
  title text not null default '',
  words jsonb not null default '{}'::jsonb,
  art text not null default '',
  updated_at timestamptz not null default now()
);
-- The name to type for each shrine (letters only, upper case). No policies: only unlock_shrine() reads it.
create table if not exists public.shrine_codes (
  shrine_id text primary key references public.shrines (id) on delete cascade,
  code text not null unique
);
alter table public.shrine_codes drop constraint if exists shrine_codes_code_check;
alter table public.shrine_codes add constraint shrine_codes_code_check check (code ~ '^[A-Z]{2,30}$');
create table if not exists public.shrine_unlocks (
  shrine_id text not null references public.shrines (id) on delete cascade,
  player uuid not null references public.profiles (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (shrine_id, player)
);
-- A GM's own god. name_key is the name as letters only, upper case: what players type.
create table if not exists public.custom_shrines (
  id uuid primary key default gen_random_uuid(),
  gm uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 40),
  name_key text not null default '',
  style text not null default 'pedestal' check (style in ('pedestal', 'floor', 'tall')),
  x integer not null check (x between 0 and 1000),
  y integer not null check (y between 0 and 1000),
  symbol text not null default '' check (char_length(symbol) <= 4),
  words jsonb not null default '{}'::jsonb check (octet_length(words::text) <= 6000),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists custom_shrines_gm_name on public.custom_shrines (gm, name_key);
create table if not exists public.custom_shrine_unlocks (
  shrine_id uuid not null references public.custom_shrines (id) on delete cascade,
  player uuid not null references public.profiles (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (shrine_id, player)
);

-- The name key is always worked out here, and only GM-role accounts make gods. A book god's name can't be reused.
create or replace function public.custom_shrine_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.name := btrim(new.name);
  new.name_key := upper(regexp_replace(new.name, '[^A-Za-z]', '', 'g'));
  if char_length(new.name_key) < 2 then raise exception 'Give the god a name of at least two letters.'; end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'gm') then
    raise exception 'Set your role to GM in Account first.';
  end if;
  if tg_op = 'UPDATE' and new.gm <> old.gm then raise exception 'A god stays with the GM who made it.'; end if;
  if exists (select 1 from public.shrine_codes c where c.code = new.name_key) then
    raise exception 'That name belongs to one of the gods of the Pantheon already. Choose another.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists custom_shrine_guard on public.custom_shrines;
create trigger custom_shrine_guard before insert or update on public.custom_shrines
  for each row execute function public.custom_shrine_guard();

create or replace function public.shrine_lit_by_me(sid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shrine_unlocks u where u.shrine_id = sid and u.player = auth.uid());
$$;
create or replace function public.custom_shrine_found_by_me(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.custom_shrine_unlocks u where u.shrine_id = sid and u.player = auth.uid());
$$;
revoke all on function public.shrine_lit_by_me(text), public.custom_shrine_found_by_me(uuid) from public;
grant execute on function public.shrine_lit_by_me(text) to anon, authenticated;
grant execute on function public.custom_shrine_found_by_me(uuid) to authenticated;

alter table public.shrines enable row level security;
alter table public.shrine_codes enable row level security;
alter table public.shrine_unlocks enable row level security;
alter table public.custom_shrines enable row level security;
alter table public.custom_shrine_unlocks enable row level security;
drop policy if exists "shrines: open, or lit by me" on public.shrines;
create policy "shrines: open, or lit by me" on public.shrines for select to anon, authenticated
  using (open or public.shrine_lit_by_me(id));
drop policy if exists "shrine unlocks: mine" on public.shrine_unlocks;
create policy "shrine unlocks: mine" on public.shrine_unlocks for select to authenticated
  using (player = auth.uid());
drop policy if exists "custom shrines: my GM's that I found, or mine" on public.custom_shrines;
create policy "custom shrines: my GM's that I found, or mine" on public.custom_shrines for select to authenticated
  using (gm = auth.uid() or (not archived and public.custom_shrine_found_by_me(id)));
drop policy if exists "custom shrines: GM adds" on public.custom_shrines;
create policy "custom shrines: GM adds" on public.custom_shrines for insert to authenticated
  with check (gm = auth.uid());
drop policy if exists "custom shrines: GM edits" on public.custom_shrines;
create policy "custom shrines: GM edits" on public.custom_shrines for update to authenticated
  using (gm = auth.uid()) with check (gm = auth.uid());
drop policy if exists "custom shrine unlocks: mine" on public.custom_shrine_unlocks;
create policy "custom shrine unlocks: mine" on public.custom_shrine_unlocks for select to authenticated
  using (player = auth.uid());
revoke all on public.shrines, public.shrine_codes, public.shrine_unlocks, public.custom_shrines, public.custom_shrine_unlocks from anon, authenticated;
grant select on public.shrines to anon, authenticated;
grant select on public.shrine_unlocks, public.custom_shrine_unlocks to authenticated;
grant select, insert, update on public.custom_shrines to authenticated;

-- The floor for anyone: where each book shrine stands, its kind, a ring stone's force, and whether you can read it.
create or replace function public.shrine_outline()
returns table (id text, sort_key integer, kind text, label text, x integer, y integer, lit boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.sort_key, s.kind, s.label, s.x, s.y, s.open or public.shrine_lit_by_me(s.id)
  from public.shrines s
  order by s.sort_key, s.id;
$$;

-- Type a god's name: discovers that god for you. A book god, or a god made by a GM whose table you are at.
-- Returns the shrine id (text for a book god, a uuid for a GM's god).
create or replace function public.unlock_shrine(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  k text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  sid text;
  n integer := 0;
  c record;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select s.shrine_id into sid from public.shrine_codes s where s.code = k;
  if sid is not null then
    insert into public.shrine_unlocks (shrine_id, player) values (sid, auth.uid()) on conflict do nothing;
    return sid;
  end if;
  for c in select cs.id from public.custom_shrines cs
           where cs.name_key = k and not cs.archived and (cs.gm = auth.uid() or public.at_table(cs.gm, auth.uid()))
           order by cs.created_at loop
    n := n + 1;
    if n = 1 then sid := c.id::text; end if;
    insert into public.custom_shrine_unlocks (shrine_id, player) values (c.id, auth.uid()) on conflict do nothing;
  end loop;
  if sid is null then raise exception 'No god of that name is known in the Halls.'; end if;
  return sid;
end;
$$;
revoke all on function public.shrine_outline(), public.unlock_shrine(text) from public;
grant execute on function public.shrine_outline() to anon, authenticated;
grant execute on function public.unlock_shrine(text) to authenticated;

-- ---------- The Market: player-to-player trades (3 Dec 2026) ----------
-- Players swap or give finished Forge items, Forge materials, Apothecaria brews, herbs and binders.
-- No gold, prices or wallets anywhere: people agree any payment at the table. The app only moves ownership.
--   * A trade has two sides. The person who starts it is "a"; the other person ("b") joins by scanning a code,
--     or is picked from a's friends (or someone at the same GM's table).
--   * Each side lists what that person gives. The database copies each thing from the giver's own record, so
--     both people see exactly what will move. Any change clears both agreements.
--   * When both agree, everything moves in one go. If anything has gone, been used or changed, nothing moves.
--   * Only the two people and their GMs can see a trade. The code to join is readable only through trade_code().
--   * Trades are never deleted: cancelled and finished ones are each person's private history.
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  code text unique check (code is null or code ~ '^[A-Z2-9]{6}$'),
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid references public.profiles (id) on delete cascade,
  a_name text not null default '',
  b_name text not null default '',
  a_things jsonb not null default '[]'::jsonb,
  b_things jsonb not null default '[]'::jsonb,
  a_ok boolean not null default false,
  b_ok boolean not null default false,
  version integer not null default 1,
  status text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  problem text not null default '',
  gms uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  done_at timestamptz,
  check (b is null or b <> a)
);
create index if not exists trades_a_idx on public.trades (a);
create index if not exists trades_b_idx on public.trades (b);
alter table public.trades enable row level security;
drop policy if exists "trades: the two people and their GMs" on public.trades;
create policy "trades: the two people and their GMs" on public.trades for select to authenticated
  using (a = auth.uid() or b = auth.uid() or auth.uid() = any (gms)
         or public.at_table(auth.uid(), a) or (b is not null and public.at_table(auth.uid(), b)));
revoke all on public.trades from anon, authenticated;
grant select (id, a, b, a_name, b_name, a_things, b_things, a_ok, b_ok, version, status, problem, gms, created_at, updated_at, expires_at, done_at)
  on public.trades to authenticated;

-- Which room keeps each kind of thing.
create or replace function public.trade_room(lst text) returns text
language sql immutable set search_path = '' as $$
  select case when lst in ('items', 'materials') then 'arcane-forge' when lst in ('potions', 'herbs', 'binders') then 'apothecaria' end;
$$;

create or replace function public.trade_num(v jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then v::text::numeric
              when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then (v #>> '{}')::numeric
              else 0 end;
$$;

-- What can still be traded from one row: the same rules the rooms use, so nothing set aside for a project
-- or a brew can leave. Materials: held minus what open Forge projects use. Herbs and binders: by name,
-- held minus what draft, with-GM and approved brews have set aside.
create or replace function public.trade_free(d jsonb, lst text, e jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  q numeric := public.trade_num(e -> 'qty');
  nm text;
  held numeric;
  aside numeric;
begin
  if lst = 'materials' then
    select coalesce(sum(public.trade_num(p -> 'use' -> (e ->> 'id'))), 0) into aside
      from jsonb_array_elements(coalesce(d -> 'projects', '[]'::jsonb)) p;
    return greatest(0, q - aside);
  elsif lst in ('herbs', 'binders') then
    nm := case when lst = 'herbs' then e ->> 'plant' else e ->> 'binder' end;
    select coalesce(sum(public.trade_num(r -> 'qty')), 0) into held
      from jsonb_array_elements(coalesce(d -> lst, '[]'::jsonb)) r
      where (case when lst = 'herbs' then r ->> 'plant' else r ->> 'binder' end) = nm
        and coalesce(r ->> 'gone', 'false') <> 'true' and public.trade_num(r -> 'qty') > 0;
    if lst = 'herbs' then
      select coalesce(sum((select count(*) from jsonb_array_elements_text(coalesce(b -> 'pot', '[]'::jsonb)) h where h = nm)), 0) into aside
        from jsonb_array_elements(coalesce(d -> 'brews', '[]'::jsonb)) b where b ->> 'status' in ('draft', 'withGM', 'approved');
    else
      select count(*) into aside
        from jsonb_array_elements(coalesce(d -> 'brews', '[]'::jsonb)) b where b ->> 'status' in ('draft', 'withGM', 'approved') and b ->> 'binder' = nm;
    end if;
    return greatest(0, least(q, held - aside));
  end if;
  return 1;
end;
$$;

-- The parts of a thing that may change without spoiling an agreed trade (being attuned, a GM's card turned over).
create or replace function public.trade_strip(e jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select e - 'attuned' - 'secret' - 'secretSeen';
$$;

-- Check one thing someone wants to give, against their record d. Returns the snapshot to store in the trade.
create or replace function public.trade_thing(d jsonb, cid uuid, t jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  lst text := t ->> 'list';
  e jsonb;
  q numeric;
  free numeric;
  nm text;
begin
  select x into e from jsonb_array_elements(coalesce(d -> lst, '[]'::jsonb)) x where x ->> 'id' = t ->> 'id' limit 1;
  if e is null or coalesce(e ->> 'gone', 'false') = 'true' then
    raise exception 'Something in this trade is no longer there.';
  end if;
  nm := coalesce(e ->> 'name', e ->> 'plant', e ->> 'binder', e ->> 'origin', 'Something');
  if lst in ('items', 'potions') then
    q := 1;
    if lst = 'items' and exists (select 1 from jsonb_array_elements(coalesce(d -> 'projects', '[]'::jsonb)) p where p ->> 'baseId' = e ->> 'id') then
      raise exception '% is part of a project in the Forge. Finish or set aside that project first.', nm;
    end if;
  else
    q := public.trade_num(t -> 'qty');
    if q <= 0 then raise exception 'Choose how many of % to trade.', nm; end if;
    if lst <> 'materials' and q <> trunc(q) then raise exception 'Trade whole handfuls or binders.'; end if;
    free := public.trade_free(d, lst, e);
    if q > free then
      raise exception 'Only % of % can be traded. The rest is set aside or already gone.', free, nm;
    end if;
  end if;
  return jsonb_build_object('creature', cid, 'room', public.trade_room(lst), 'list', lst, 'id', e ->> 'id', 'qty', q, 'thing', e);
end;
$$;

create or replace function public.trade_new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.trades t where t.code = c);
  end loop;
  return c;
end;
$$;

-- Start a trade. With p_with (a friend, or someone at the same GM's table) it goes straight to them;
-- without, it gets a code to show as a QR. Returns the trade's id and code.
create or replace function public.trade_start(p_with uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t public.trades;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if (select count(*) from public.trades x where x.a = me and x.status = 'open' and x.expires_at > now()) >= 10 then
    raise exception 'You have 10 open trades. Finish or cancel one first.';
  end if;
  if p_with is not null then
    if p_with = me then raise exception 'You can''t trade with yourself.'; end if;
    if not (public.is_friend(me, p_with) or public.shares_table(me, p_with)
            or exists (select 1 from public.table_members m1 join public.table_members m2 on m1.gm = m2.gm where m1.player = me and m2.player = p_with)) then
      raise exception 'You can only send a trade to a friend, or someone at your GM''s table. Show them the code instead.';
    end if;
  end if;
  insert into public.trades (code, a, b, a_name, b_name)
    values (case when p_with is null then public.trade_new_code() end, me, p_with,
            coalesce((select display_name from public.profiles where id = me), ''),
            coalesce((select display_name from public.profiles where id = p_with), ''))
    returning * into t;
  return jsonb_build_object('id', t.id, 'code', t.code);
end;
$$;

-- The code for a trade you started, while nobody has joined it yet.
create or replace function public.trade_code(p_trade uuid) returns text
language sql stable security definer set search_path = '' as $$
  select t.code from public.trades t
  where t.id = p_trade and t.a = auth.uid() and t.b is null and t.status = 'open' and t.expires_at > now();
$$;

-- Scan or type a trade's code: you become the other side of that trade.
create or replace function public.trade_join(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t public.trades;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into t from public.trades where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then raise exception 'That trade code doesn''t match a trade.'; end if;
  if t.b = me then return t.id; end if;
  if t.a = me then raise exception 'That is your own trade. Show the code to the other player.'; end if;
  if t.status <> 'open' or t.expires_at <= now() or t.b is not null then
    raise exception 'That trade has finished, been cancelled or already has two people.';
  end if;
  update public.trades set b = me, b_name = coalesce((select display_name from public.profiles where id = me), ''), code = null,
    version = version + 1, updated_at = now() where id = t.id;
  return t.id;
end;
$$;

-- Lock a trade you are part of, and check it is still open.
create or replace function public.trade_mine(p_trade uuid) returns public.trades
language plpgsql security definer set search_path = '' as $$
declare
  t public.trades;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into t from public.trades where id = p_trade and auth.uid() in (a, b) for update;
  if not found then raise exception 'That trade isn''t yours.'; end if;
  if t.status = 'done' then raise exception 'That trade is already done.'; end if;
  if t.status = 'cancelled' then raise exception 'That trade was cancelled.'; end if;
  if t.expires_at <= now() then raise exception 'That trade ran out of time. Start a new one.'; end if;
  return t;
end;
$$;

-- Set what you give: [{creature, list, id, qty}]. Each thing is checked and copied from your own record.
-- Any change clears both agreements.
create or replace function public.trade_set(p_trade uuid, p_things jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t public.trades := public.trade_mine(p_trade);
  x jsonb;
  d jsonb;
  cid uuid;
  out jsonb := '[]'::jsonb;
  seen text[] := '{}';
  k text;
begin
  if jsonb_typeof(coalesce(p_things, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_things, '[]'::jsonb)) > 20 then
    raise exception 'A trade can hold up to 20 things from each person.';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_things, '[]'::jsonb)) loop
    if public.trade_room(x ->> 'list') is null then raise exception 'That can''t be traded.'; end if;
    k := (x ->> 'creature') || ':' || (x ->> 'list') || ':' || (x ->> 'id');
    if k = any (seen) then raise exception 'The same thing is in the trade twice.'; end if;
    seen := seen || k;
    begin
      cid := (x ->> 'creature')::uuid;
    exception when others then
      raise exception 'That isn''t yours to trade.';
    end;
    select c.data into d from public.creatures c
      where c.id = cid and c.owner = me and c.room = public.trade_room(x ->> 'list') and not c.archived;
    if d is null then raise exception 'That isn''t yours to trade.'; end if;
    out := out || jsonb_build_array(public.trade_thing(d, cid, x));
  end loop;
  if me = t.a then
    update public.trades set a_things = out, a_ok = false, b_ok = false, problem = '', version = version + 1, updated_at = now() where id = t.id;
  else
    update public.trades set b_things = out, a_ok = false, b_ok = false, problem = '', version = version + 1, updated_at = now() where id = t.id;
  end if;
end;
$$;

-- Move everything in a trade. Returns '' when done, or why nothing moved. Writes nothing unless all is well.
create or replace function public.trade_commit(t public.trades) returns text
language plpgsql security definer set search_path = '' as $$
declare
  work jsonb := '{}'::jsonb;   -- creature id -> data, changed in memory first
  changed text[] := '{}';
  gm_ids uuid[] := '{}';
  side int;
  giver uuid;
  taker uuid;
  giver_name text;
  taker_name text;
  things jsonb;
  x jsonb;
  d jsonb;
  e jsonb;
  lst text;
  idx int;
  q numeric;
  nm text;
  dest uuid;
  r record;
  stamp text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  incoming jsonb;
begin
  -- Lock every record either person keeps in the two rooms, in a fixed order.
  for r in select c.id, c.data, c.gm from public.creatures c
           where c.owner in (t.a, t.b) and c.room in ('arcane-forge', 'apothecaria') and not c.archived
           order by c.id for update loop
    work := work || jsonb_build_object(r.id::text, r.data);
  end loop;

  for side in 1..2 loop
    if side = 1 then giver := t.a; taker := t.b; things := t.a_things; giver_name := t.a_name; taker_name := t.b_name;
    else giver := t.b; taker := t.a; things := t.b_things; giver_name := t.b_name; taker_name := t.a_name; end if;
    incoming := '[]'::jsonb;
    for x in select * from jsonb_array_elements(things) loop
      lst := x ->> 'list';
      nm := coalesce(x -> 'thing' ->> 'name', x -> 'thing' ->> 'plant', x -> 'thing' ->> 'binder', x -> 'thing' ->> 'origin', 'Something');
      if not exists (select 1 from public.creatures c where c.id = (x ->> 'creature')::uuid and c.owner = giver and not c.archived) then
        return format('%s is no longer in %s''s %s.', nm, giver_name, case when x ->> 'room' = 'apothecaria' then 'satchel' else 'forge' end);
      end if;
      d := work -> (x ->> 'creature');
      select v, (ord - 1)::int into e, idx from jsonb_array_elements(coalesce(d -> lst, '[]'::jsonb)) with ordinality s(v, ord)
        where v ->> 'id' = x ->> 'id' limit 1;
      if e is null or coalesce(e ->> 'gone', 'false') = 'true' then
        return format('%s has gone from %s''s things since it was offered. Nothing moved.', nm, giver_name);
      end if;
      if lst in ('items', 'potions') then
        if public.trade_strip(e) is distinct from public.trade_strip(x -> 'thing') then
          return format('%s has changed since it was offered. Look again, then both agree again. Nothing moved.', nm);
        end if;
        if lst = 'items' and exists (select 1 from jsonb_array_elements(coalesce(d -> 'projects', '[]'::jsonb)) p where p ->> 'baseId' = e ->> 'id') then
          return format('%s is now part of a project in the Forge. Nothing moved.', nm);
        end if;
        -- Take it out of the giver's things (a copy goes in their record of traded things).
        d := jsonb_set(d, array[lst], (d -> lst) - idx);
        if lst = 'items' and jsonb_typeof(d -> 'equip') = 'object' then
          d := jsonb_set(d, '{equip}', (select coalesce(jsonb_object_agg(k, case when v = to_jsonb(e ->> 'id') then '""'::jsonb else v end), '{}'::jsonb) from jsonb_each(d -> 'equip') j(k, v)));
        end if;
        d := jsonb_set(d, '{traded}', coalesce(d -> 'traded', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', stamp, 'trade', t.id, 'to', taker_name, 'list', lst, 'thing', e)));
        incoming := incoming || jsonb_build_array(jsonb_build_object('list', lst, 'thing',
          (e - 'secret' - 'secretSeen' - 'tradedAway') || jsonb_build_object('attuned', false, 'came', jsonb_build_object('from', giver_name, 'at', stamp, 'trade', t.id))));
      else
        q := public.trade_num(x -> 'qty');
        if q > public.trade_free(d, lst, e) then
          return format('There isn''t enough %s left to trade now. Nothing moved.', nm);
        end if;
        d := jsonb_set(d, array[lst, idx::text], e || jsonb_build_object(
          'qty', public.trade_num(e -> 'qty') - q,
          'gone', (public.trade_num(e -> 'qty') - q) <= 0,
          'history', coalesce(e -> 'history', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', stamp, 'change', -q, 'why', 'traded to ' || taker_name))));
        incoming := incoming || jsonb_build_array(jsonb_build_object('list', lst, 'thing',
          e || jsonb_build_object('id', substr(md5(random()::text || clock_timestamp()::text), 1, 7), 'qty', q, 'gone', false, 'source', 'traded',
            'came', jsonb_build_object('from', giver_name, 'at', stamp, 'trade', t.id),
            'history', jsonb_build_array(jsonb_build_object('at', stamp, 'change', q, 'why', 'traded from ' || giver_name)))));
      end if;
      work := jsonb_set(work, array[x ->> 'creature'], d);
      if not (x ->> 'creature') = any (changed) then changed := changed || (x ->> 'creature'); end if;
    end loop;

    -- Give the taker everything, in the forger or apothecary they use (the newest), making one if they have none.
    for x in select * from jsonb_array_elements(incoming) loop
      lst := x ->> 'list';
      select c.id into dest from public.creatures c
        where c.owner = taker and c.room = public.trade_room(lst) and not c.archived
        order by c.updated_at desc, c.id limit 1;
      if dest is null then
        insert into public.creatures (owner, room, name, data)
          values (taker, public.trade_room(lst), left(taker_name, 80),
                  case when public.trade_room(lst) = 'arcane-forge'
                       then jsonb_build_object('v', 2, 'name', taker_name, 'items', '[]'::jsonb, 'materials', '[]'::jsonb)
                       else jsonb_build_object('v', 1, 'name', taker_name, 'herbs', '[]'::jsonb, 'binders', '[]'::jsonb, 'potions', '[]'::jsonb) end)
          returning id, data into dest, d;
        work := work || jsonb_build_object(dest::text, d);
      end if;
      d := work -> dest::text;
      e := x -> 'thing';
      -- If this very item once belonged here, its old copy makes way.
      d := jsonb_set(d, array[lst], coalesce((select jsonb_agg(v) from jsonb_array_elements(coalesce(d -> lst, '[]'::jsonb)) v where v ->> 'id' is distinct from e ->> 'id'), '[]'::jsonb) || jsonb_build_array(e));
      work := jsonb_set(work, array[dest::text], d);
      if not dest::text = any (changed) then changed := changed || dest::text; end if;
    end loop;
  end loop;

  for r in select c.id, c.gm from public.creatures c where c.id::text = any (changed) loop
    update public.creatures set data = work -> r.id::text where id = r.id;
    if r.gm is not null and not r.gm = any (gm_ids) then gm_ids := gm_ids || r.gm; end if;
  end loop;
  update public.trades set gms = gm_ids where id = t.id;
  return '';
end;
$$;

-- Agree to the trade exactly as you saw it (p_version). When both have agreed, everything moves at once.
-- Returns {status, problem}.
create or replace function public.trade_agree(p_trade uuid, p_version integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t public.trades := public.trade_mine(p_trade);
  why text;
begin
  if t.b is null then raise exception 'Nobody has joined this trade yet.'; end if;
  if t.version <> p_version then raise exception 'The trade just changed. Look again before you agree.'; end if;
  if jsonb_array_length(t.a_things) + jsonb_array_length(t.b_things) = 0 then raise exception 'Put something in the trade first.'; end if;
  if me = t.a then t.a_ok := true; else t.b_ok := true; end if;
  update public.trades set a_ok = t.a_ok, b_ok = t.b_ok, updated_at = now() where id = t.id;
  if not (t.a_ok and t.b_ok) then
    return jsonb_build_object('status', 'open', 'problem', '');
  end if;
  why := public.trade_commit(t);
  if why = '' then
    update public.trades set status = 'done', done_at = now(), problem = '', code = null, updated_at = now() where id = t.id;
    return jsonb_build_object('status', 'done', 'problem', '');
  end if;
  update public.trades set a_ok = false, b_ok = false, problem = why, version = version + 1, updated_at = now() where id = t.id;
  return jsonb_build_object('status', 'open', 'problem', why);
end;
$$;

-- Either person calls the trade off. Nothing moves; the trade stays in both histories.
create or replace function public.trade_cancel(p_trade uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.trades;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  select * into t from public.trades where id = p_trade and auth.uid() in (a, b) for update;
  if not found then raise exception 'That trade isn''t yours.'; end if;
  if t.status = 'done' then raise exception 'That trade is already done.'; end if;
  update public.trades set status = 'cancelled', code = null, a_ok = false, b_ok = false, updated_at = now() where id = t.id and status = 'open';
end;
$$;

revoke all on function public.trade_room(text), public.trade_num(jsonb), public.trade_free(jsonb, text, jsonb), public.trade_strip(jsonb),
  public.trade_thing(jsonb, uuid, jsonb), public.trade_new_code(), public.trade_mine(uuid), public.trade_commit(public.trades) from public, anon, authenticated;
revoke all on function public.trade_start(uuid), public.trade_code(uuid), public.trade_join(text), public.trade_set(uuid, jsonb),
  public.trade_agree(uuid, integer), public.trade_cancel(uuid) from public, anon;
grant execute on function public.trade_start(uuid), public.trade_code(uuid), public.trade_join(text), public.trade_set(uuid, jsonb),
  public.trade_agree(uuid, integer), public.trade_cancel(uuid) to authenticated;

-- ---------- Find me: linked people, "here now", and handing things to your GM (3 Dec 2026) ----------
-- Once two people are linked (friends, a player at a GM's table, or two players at the same GM's table)
-- they appear in each other's list. No code is needed again to trade or to hand something to your GM.
-- "Here now" = that person had the app open in the last 5 minutes. Only linked people ever see it.
create table if not exists public.presence (
  id uuid primary key references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now()
);
alter table public.presence enable row level security;
-- presence: no policies on purpose. Only i_am_here() writes it and my_people() reads it.

-- The app calls this about once a minute while it is open and you are signed in.
create or replace function public.i_am_here() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.presence (id, seen_at) values (auth.uid(), now())
    on conflict (id) do update set seen_at = now();
end;
$$;

-- Everyone you are linked to, how, and whether they are here now.
--   friend: you added each other.   my_gm: you joined their table.   my_player: they joined your table
--   (or have something handed to you).   tablemate: you both sit at the same GM's table.
create or replace function public.my_people()
returns table (id uuid, display_name text, role text, friend boolean, my_gm boolean, my_player boolean, tablemate boolean, here boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  links as (
    select case when f.user_a = me.id then f.user_b else f.user_a end as pid, 'friend' as how
      from public.friendships f, me where me.id in (f.user_a, f.user_b)
    union all select t.gm, 'my_gm' from public.table_members t, me where t.player = me.id
    union all select c.gm, 'my_gm' from public.creatures c, me where c.owner = me.id and c.gm is not null and not c.archived
    union all select t.player, 'my_player' from public.table_members t, me where t.gm = me.id
    union all select c.owner, 'my_player' from public.creatures c, me where c.gm = me.id and not c.archived
    union all select m2.player, 'tablemate' from public.table_members m1 join public.table_members m2 on m1.gm = m2.gm, me
      where m1.player = me.id
  )
  select p.id, p.display_name, p.role,
         bool_or(l.how = 'friend'), bool_or(l.how = 'my_gm'), bool_or(l.how = 'my_player'), bool_or(l.how = 'tablemate'),
         coalesce(max(pr.seen_at) > now() - interval '5 minutes', false)
  from links l
  join public.profiles p on p.id = l.pid
  left join public.presence pr on pr.id = p.id
  where l.pid is not null and l.pid <> (select id from me)
  group by p.id, p.display_name, p.role
  order by 8 desc, 2;
$$;

-- A player hands one of their creatures, forgers or apothecaries to a GM whose table they joined. One tap, no code.
create or replace function public.hand_to_gm(p_creature uuid, p_gm uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  cname text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.creatures c where c.id = p_creature and c.owner = me and not c.archived) then
    raise exception 'Only the owner can hand this to a GM.';
  end if;
  if not exists (select 1 from public.table_members t where t.gm = p_gm and t.player = me) then
    raise exception 'Join that GM''s table first (once): ask them for their table code.';
  end if;
  if (select role from public.profiles where id = p_gm) <> 'gm' then
    raise exception 'That person isn''t playing as a GM.';
  end if;
  perform set_config('ys.linking', 'on', true);
  update public.creatures set gm = p_gm where id = p_creature returning name into cname;
  perform set_config('ys.linking', 'off', true);
  return jsonb_build_object('creature_id', p_creature, 'creature_name', cname,
    'gm_name', (select display_name from public.profiles where id = p_gm));
end;
$$;

-- Hand everything you own that has no GM yet to that GM. Returns how many were handed over.
create or replace function public.hand_all_to_gm(p_gm uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n integer;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.table_members t where t.gm = p_gm and t.player = me) then
    raise exception 'Join that GM''s table first (once): ask them for their table code.';
  end if;
  if (select role from public.profiles where id = p_gm) <> 'gm' then
    raise exception 'That person isn''t playing as a GM.';
  end if;
  perform set_config('ys.linking', 'on', true);
  update public.creatures set gm = p_gm where owner = me and gm is null and not archived;
  get diagnostics n = row_count;
  perform set_config('ys.linking', 'off', true);
  return n;
end;
$$;

-- Two players sit at the same GM's table.
create or replace function public.tablemates(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select a <> b and exists (select 1 from public.table_members m1 join public.table_members m2 on m1.gm = m2.gm
                            where m1.player = a and m2.player = b);
$$;

-- Linked people can see each other's display name (two players at the same GM's table included).
drop policy if exists "profiles: see self, friends and table" on public.profiles;
create policy "profiles: see self, friends and table" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_friend(id, auth.uid()) or public.shares_table(id, auth.uid())
         or public.tablemates(auth.uid(), id));

revoke all on function public.i_am_here(), public.my_people(), public.hand_to_gm(uuid, uuid), public.hand_all_to_gm(uuid) from public, anon;
grant execute on function public.i_am_here(), public.my_people(), public.hand_to_gm(uuid, uuid), public.hand_all_to_gm(uuid) to authenticated;

-- ---------- GM reveals their own gods to players, like history (3 Dec 2026) ----------
-- As well as players typing the god's name, the GM can reveal (or hide again) one of their gods for a
-- player at their table. Revealing = the same discovery row as typing the name. The GM sees who has it.
drop policy if exists "custom shrine unlocks: GM of the god sees" on public.custom_shrine_unlocks;
create policy "custom shrine unlocks: GM of the god sees" on public.custom_shrine_unlocks for select to authenticated
  using (exists (select 1 from public.custom_shrines cs where cs.id = shrine_id and cs.gm = auth.uid()));

create or replace function public.reveal_custom_shrine(p_shrine uuid, p_player uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.custom_shrines cs where cs.id = p_shrine and cs.gm = auth.uid()) then
    raise exception 'Only the GM who made this god can reveal it.';
  end if;
  if p_on then
    if not public.at_table(auth.uid(), p_player) then
      raise exception 'That player isn''t at your table.';
    end if;
    insert into public.custom_shrine_unlocks (shrine_id, player) values (p_shrine, p_player) on conflict do nothing;
  else
    delete from public.custom_shrine_unlocks where shrine_id = p_shrine and player = p_player;
  end if;
end;
$$;
revoke all on function public.reveal_custom_shrine(uuid, uuid, boolean) from public, anon;
grant execute on function public.reveal_custom_shrine(uuid, uuid, boolean) to authenticated;
