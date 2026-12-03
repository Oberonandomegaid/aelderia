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
