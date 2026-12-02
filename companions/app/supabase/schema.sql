-- Your Story companion app: accounts, creatures, friends and GM linking.
-- Paste the whole file into Supabase > SQL Editor and press Run. Safe to run again.
--
-- Who can see what (enforced by the database, not just the app):
--   * Your creatures: you, your linked GM, and your friends (friends read only).
--   * GM hidden notes: only the person who wrote them. Never players or friends.
--   * Secrets: the GM who wrote them; the creature's owner only once revealed.
--   * Link codes: never readable; used only through the two functions below.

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
  kind text not null check (kind in ('gm', 'friend')),
  owner uuid not null references public.profiles (id) on delete cascade,
  creature_id uuid references public.creatures (id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);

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
  select exists (select 1 from public.creatures c where (c.owner = a and c.gm = b) or (c.owner = b and c.gm = a));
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

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.creatures enable row level security;
alter table public.creature_notes enable row level security;
alter table public.secrets enable row level security;
alter table public.friendships enable row level security;
alter table public.link_codes enable row level security;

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

revoke all on public.profiles, public.creatures, public.creature_notes, public.secrets, public.friendships, public.link_codes from anon;
revoke all on public.link_codes from authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.creatures, public.creature_notes, public.secrets to authenticated;
grant select, delete on public.friendships to authenticated;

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

revoke all on function public.create_link_code(text, uuid), public.redeem_link_code(text), public.unlink_gm(uuid), public.flip_secret(uuid) from public, anon;
grant execute on function public.create_link_code(text, uuid), public.redeem_link_code(text), public.unlink_gm(uuid), public.flip_secret(uuid) to authenticated;
revoke all on function public.is_friend(uuid, uuid), public.controls_creature(uuid), public.owns_creature(uuid), public.shares_table(uuid, uuid) from public, anon;
grant execute on function public.is_friend(uuid, uuid), public.controls_creature(uuid), public.owns_creature(uuid), public.shares_table(uuid, uuid) to authenticated;
