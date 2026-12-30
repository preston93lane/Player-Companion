-- Live campaigns: the DM's screen and the players' phones share one state.
-- Tables live in their own schema, which the web API does not expose. The only ways in are
-- dnd_state (read) and dnd_act (change), and both work out who is asking from the code they pass.
-- Anything only the DM may know is left out here, on the server, before a player's phone sees it.
create schema if not exists dnd;
revoke all on schema dnd from public;

create table dnd.campaign (
  id uuid primary key default gen_random_uuid(), name text not null, dm_hash text not null unique,
  topic text not null default replace(gen_random_uuid()::text, '-', ''),
  rev bigint not null default 1, lib_rev bigint not null default 1,
  round int not null default 1, turn uuid, fighting boolean not null default false,
  self_serve boolean not null default false, -- whether players may add gold and items to their own bags
  loot jsonb not null default '{}', -- the DM's loot scenes by name, with private notes; never sent to players
  map_hash text unique, map_seen timestamptz, -- the 3D map's own key, and when it last looked
  area jsonb, -- the area attack lying on the 3D map this turn: {id, shape, feet, who: [player and foe ids]}
  packs jsonb not null default '[]', -- loot the DM has bundled ahead of time; never sent to players
  log_from bigint not null default 0); -- the DM cleared "What just happened" up to this line. The lines stay, for recaps, corrections and exports
create table dnd.player (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  name text not null, code text not null unique, line text not null default '',
  ac int not null default 10, max_hp int not null default 10, hp int not null default 10, temp int not null default 0,
  init_bonus int not null default 0, pp int not null default 10, speed int not null default 30, cp bigint not null default 0 check (cp >= 0),
  conditions jsonb not null default '[]', used jsonb not null default '{}', deaths jsonb not null default '{"ok":0,"bad":0}',
  sheet jsonb, ord serial, seen_at timestamptz,
  extra jsonb not null default '{}'); -- what a paper sheet holds: ability scores, passives, spells, maneuvers, traits. The DM writes it, its own player may read it
-- The table's own items. "data" is what a player may read; "dm" never leaves the DM's screen.
create table dnd.item (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  data jsonb not null, dm jsonb not null default '{}');
-- A null player means the party loot everyone shares.
create table dnd.inv (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  player_id uuid references dnd.player on delete cascade, item_id uuid references dnd.item on delete set null, data jsonb not null,
  qty int not null default 1 check (qty > 0), worn boolean not null default false, attuned boolean not null default false, note text not null default '', ord bigserial);
create table dnd.shop (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  name text not null, blurb text not null default '', open boolean not null default false, ord serial,
  -- Percent of an item's price the shop gives a player for it: common or no rarity, uncommon, then rare and above. With offers on, only the DM can sell to it, at a price the DM names.
  pays int not null default 75 check (pays between 0 and 100), pays_uncommon int not null default 90 check (pays_uncommon between 0 and 100), pays_rare int not null default 100 check (pays_rare between 0 and 100), offers boolean not null default false,
  cash bigint not null default 50000 check (cash >= 0), purse bigint not null default 50000 check (purse >= 0)); -- what the shop can still spend on players' things, and what the DM's reset puts it back to. Only the DM sees either
create table dnd.stock (
  id uuid primary key default gen_random_uuid(), shop_id uuid not null references dnd.shop on delete cascade, item_id uuid references dnd.item on delete set null,
  data jsonb not null, price bigint not null check (price >= 0), qty int check (qty >= 0), ord serial,
  hidden boolean not null default false); -- players never receive a hidden row. A row whose data has the kind "service" is work the shop does, so buying it puts nothing in a bag
create table dnd.foe (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  kind text not null check (kind in ('monster', 'player', 'lair')), player_id uuid references dnd.player on delete cascade,
  name text not null, alias text not null default '', hidden boolean not null default false,
  ac int not null default 10, max_hp int not null default 1, hp int not null default 1, temp int not null default 0,
  init int, roll int, init_bonus int not null default 0, conditions jsonb not null default '[]', notes text not null default '', ref text not null default '', data jsonb, ord serial,
  guard jsonb, -- what damage it shrugs off or fears, as {"fire": "r"}: r resists, i immune, v vulnerable, and a capital only counts against damage that isn't magical. The DM's screen reads it from the stat block; players never get it
  unique (campaign_id, player_id));
create table dnd.saved (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  name text not null, foes jsonb not null, unique (campaign_id, name));
create table dnd.log (
  id bigserial primary key, campaign_id uuid not null references dnd.campaign on delete cascade, at timestamptz not null default now(),
  player_id uuid references dnd.player on delete cascade, kind text not null, text text not null, dm_only boolean not null default false, data jsonb,
  round int, turn text); -- when in a fight it happened, and on whose turn; data is what the DM's screen needs to change or finish something; players never get it
create index on dnd.player (campaign_id); create index on dnd.item (campaign_id); create index on dnd.inv (campaign_id, player_id); create index on dnd.inv (player_id); create index on dnd.inv (item_id);
create index on dnd.shop (campaign_id); create index on dnd.stock (shop_id); create index on dnd.stock (item_id); create index on dnd.foe (player_id); create index on dnd.log (campaign_id, id desc); create index on dnd.log (player_id);
do $$ declare t text; begin foreach t in array array['campaign','player','item','inv','shop','stock','foe','saved','log'] loop execute format('alter table dnd.%I enable row level security', t); end loop; end $$;

create function dnd.new_code(n int) returns text language sql volatile set search_path = '' as $$
  select string_agg(case when i > 1 and i % 4 = 1 then '-' else '' end || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i - 1) % 31), 1), '' order by i)
  from (select sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())) b) x, generate_series(1, n) i $$;
create function dnd.tidy(code text) returns text language sql immutable set search_path = '' as $$ select regexp_replace(upper(coalesce(code, '')), '[^A-Z0-9]', '', 'g') $$;
create function dnd.hash(code text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(dnd.tidy(code), 'UTF8')), 'hex') $$;
create function dnd.coins(cp bigint) returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(concat_ws(' ', case when cp / 100 > 0 then (cp / 100) || ' gp' end, case when cp % 100 / 10 > 0 then (cp % 100 / 10) || ' sp' end, case when cp % 10 > 0 then (cp % 10) || ' cp' end), ''), '0 gp') $$;

-- Only ever run by hand, by the owner of the database. Returns the DM's code once; it is stored hashed.
create function dnd.new_campaign(title text) returns text language plpgsql set search_path = '' as $$
declare c text := dnd.new_code(16);
begin insert into dnd.campaign (name, dm_hash) values (title, dnd.hash(c)); return c; end $$;

-- Damage (below zero) or healing on one creature of this campaign, saying exactly what moved so it can be taken back.
create function dnd.deal(gid uuid, target uuid, n int) returns jsonb language plpgsql set search_path = '' as $$
declare p dnd.player; q dnd.player; f dnd.foe; soak int; now_ int; dc int;
begin
  select * into p from dnd.player where id = target and campaign_id = gid;
  if found then
    soak := case when n < 0 then least(p.temp, -n) else 0 end;
    update dnd.player set temp = temp - soak, hp = greatest(0, least(max_hp, hp + n + soak)), deaths = case when n > 0 then '{"ok":0,"bad":0}'::jsonb else deaths end where id = p.id returning * into q;
    if n < 0 and p.conditions ? 'concentrating' then
      if q.hp = 0 then update dnd.player set conditions = conditions - 'concentrating', used = used - 'conc' where id = p.id;
      else dc := least(30, greatest(10, -n / 2)); update dnd.player set used = used || jsonb_build_object('conc', left(concat_ws(',', used->>'conc', dc), 60)) where id = p.id; end if;
    end if;
    return jsonb_build_object('to', p.id, 'player', true, 'name', p.name, 'dhp', q.hp - p.hp, 'dtemp', -soak, 'ended', q.hp = 0 and p.conditions ? 'concentrating');
  end if;
  select * into f from dnd.foe z where z.id = target and z.campaign_id = gid and z.kind = 'monster';
  if not found then return null; end if;
  soak := case when n < 0 then least(f.temp, -n) else 0 end;
  update dnd.foe set temp = temp - soak, hp = hp + n + soak where id = f.id returning hp into now_;
  return jsonb_build_object('to', f.id, 'player', false, 'name', f.name, 'dhp', now_ - f.hp, 'dtemp', -soak, 'was', f.hp, 'hp', now_);
end $$;

-- Damage by kind, as a roll sends it: [{n, t: "fire", m: it is magical, p: it ignores Resistance}]. Null when it can't be read.
create function dnd.parts(l jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) not between 1 and 12 then return null; end if;
  return (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('n', greatest(0, least(1000, (z->>'n')::int)), 't', lower(left(coalesce(z->>'t', ''), 20)), 'm', case when (z->>'m')::boolean then true end, 'p', case when (z->>'p')::boolean then true end))) from jsonb_array_elements(l) z);
exception when others then return null; end $$;
-- What is left of n damage once this creature's Resistances, Vulnerabilities and Immunities have had their say, and why. soften in src/live/harm.ts does the same sums.
create function dnd.guarded(guard jsonb, conditions jsonb, l jsonb, n int) returns jsonb language plpgsql immutable set search_path = '' as $$
declare x jsonb; k text; t text; plain int := 0; half int := 0; twice int := 0; mixed int := 0; why text[] := '{}'; ps jsonb := dnd.parts(l);
begin
  if ps is null or n is distinct from (select sum((z->>'n')::int) from jsonb_array_elements(ps) z) then return jsonb_build_object('n', n, 'why', ''); end if;
  for x in select * from jsonb_array_elements(ps) loop
    t := x->>'t'; k := coalesce(guard->>t, ''); k := case when x ? 'm' then translate(k, 'RIV', '') else lower(k) end;
    if conditions ? 'petrified' then k := k || 'r'; end if;
    if x ? 'p' then k := translate(k, 'r', ''); end if;
    if k like '%i%' then why := why || ('immune to ' || t);
    elsif k like '%r%' and k like '%v%' then mixed := mixed + (x->>'n')::int;
    elsif k like '%r%' then half := half + (x->>'n')::int; why := why || ('resists ' || coalesce(nullif(t, ''), 'it'));
    elsif k like '%v%' then twice := twice + (x->>'n')::int; why := why || ('vulnerable to ' || t);
    else plain := plain + (x->>'n')::int; end if;
  end loop;
  return jsonb_build_object('n', plain + half / 2 + twice * 2 + mixed / 2 * 2, 'why', case when why = '{}' then '' else ' (' || n || ' rolled: ' || array_to_string(why, ', ') || ')' end);
end $$;

-- "2d6+3" thrown here, for effects the player's own screen must not know about.
create function dnd.dice(t text) returns int language plpgsql volatile set search_path = '' as $$
declare m text[] := regexp_match(coalesce(t, ''), '^\s*(\d{0,2})d(\d{1,3})\s*(?:\+\s*(\d{1,3}))?'); n int;
begin
  if m is null then return coalesce((regexp_match(coalesce(t, ''), '^\s*(\d{1,3})'))[1]::int, 0); end if;
  select coalesce(sum(1 + floor(random() * m[2]::int)::int), 0) into n from generate_series(1, coalesce(nullif(m[1], '')::int, 1));
  return n + coalesce(m[3]::int, 0);
end $$;

-- Shows a curse to whoever holds the thing.
create function dnd.reveal_curse(gid uuid, iid uuid) returns void language plpgsql set search_path = '' as $$
declare t dnd.item;
begin
  update dnd.item set data = data || jsonb_build_object('curse', coalesce(nullif(dm->'curse'->>'text', ''), 'It is cursed.')) where id = iid and campaign_id = gid and dm ? 'curse' returning * into t;
  if not found then return; end if;
  update dnd.inv set data = t.data where item_id = iid; update dnd.stock set data = t.data where item_id = iid;
  update dnd.campaign set lib_rev = lib_rev + 1 where id = gid;
end $$;

create function public.dnd_state(code text, lib bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g dnd.campaign; me dnd.player; dm boolean;
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code); dm := found;
  if not dm then
    select * into me from dnd.player p where dnd.tidy(p.code) = dnd.tidy(dnd_state.code);
    if not found then raise exception 'That code does not match a campaign.' using errcode = 'P0001', hint = 'code'; end if;
    select * into g from dnd.campaign where id = me.campaign_id;
    if me.seen_at is null or me.seen_at < now() - interval '30 seconds' then update dnd.player set seen_at = now() where id = me.id; end if;
  end if;
  return jsonb_build_object('role', case when dm then 'dm' else 'player' end, 'campaign', g.name, 'topic', g.topic, 'rev', g.rev, 'libRev', g.lib_rev, 'me', me.id, 'now', now(),
    'selfServe', g.self_serve, 'round', g.round, 'turn', case when dm or not exists (select 1 from dnd.foe f where f.id = g.turn and f.hidden) then g.turn end, 'fighting', g.fighting,
    'players', (select coalesce(jsonb_agg(case when dm or p.id = me.id then to_jsonb(p) - 'campaign_id' - 'ord'
        else jsonb_build_object('id', p.id, 'name', p.name, 'line', p.line, 'hp', p.hp, 'max_hp', p.max_hp, 'temp', p.temp, 'conditions', p.conditions) end order by p.ord), '[]') from dnd.player p where p.campaign_id = g.id),
    'inv', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'player', i.player_id, 'item', case when dm then i.item_id end, 'data', i.data, 'qty', i.qty, 'worn', i.worn, 'attuned', i.attuned, 'note', i.note) order by i.ord), '[]')
        from dnd.inv i where i.campaign_id = g.id and (dm or i.player_id = me.id or i.player_id is null)),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'blurb', s.blurb, 'open', s.open, 'pays', jsonb_build_array(s.pays, s.pays_uncommon, s.pays_rare), 'offers', s.offers, 'cash', case when dm then s.cash end, 'purse', case when dm then s.purse end,
        'stock', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'item', case when dm then k.item_id end, 'data', k.data, 'price', k.price, 'qty', k.qty, 'hidden', k.hidden) order by k.ord), '[]') from dnd.stock k where k.shop_id = s.id and (dm or not k.hidden))) order by s.ord), '[]')
        from dnd.shop s where s.campaign_id = g.id and (dm or s.open)),
    'foes', (select coalesce(jsonb_agg(case when dm then to_jsonb(f) - 'campaign_id'
        else jsonb_build_object('id', f.id, 'kind', f.kind, 'player_id', f.player_id, 'name', case when f.kind = 'monster' and f.alias <> '' then f.alias else f.name end, 'init', f.init, 'conditions', f.conditions,
          'state', case when f.kind <> 'monster' then '' when f.hp <= 0 then 'down' when f.hp * 2 <= f.max_hp then 'bloodied' when f.hp < f.max_hp then 'hurt' else 'fresh' end) end
        order by f.ord), '[]') from dnd.foe f where f.campaign_id = g.id and (dm or (g.fighting and not f.hidden))),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'player', l.player_id, 'kind', l.kind, 'text', l.text, 'data', case when dm then l.data end) order by l.id desc), '[]')
        from (select * from dnd.log l where l.campaign_id = g.id and (dm or (not l.dm_only and (l.player_id is null or l.player_id = me.id))) order by l.id desc limit case when dm then 120 else 30 end) l))
    || jsonb_build_object('area', case when dm then g.area when g.fighting then g.area || jsonb_build_object('who', (select coalesce(jsonb_agg(w), '[]') from jsonb_array_elements_text(g.area->'who') w where not exists (select 1 from dnd.foe f where f.id = w::uuid and f.hidden))) end)
    || case when dm then jsonb_build_object('map', jsonb_build_object('on', g.map_hash is not null, 'seen', g.map_seen), 'loot', g.loot, 'packs', g.packs, 'cleared', g.log_from, 'saved', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'foes', v.foes) order by v.name), '[]') from dnd.saved v where v.campaign_id = g.id)) else '{}' end
    || case when dm and lib is distinct from g.lib_rev then jsonb_build_object('library', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'data', t.data, 'dm', t.dm) order by t.data->>'name'), '[]') from dnd.item t where t.campaign_id = g.id)) else '{}' end;
end $$;

create function public.dnd_act(code text, act text, a jsonb default '{}', lib bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  g dnd.campaign; me dnd.player; p dnd.player; q dnd.player; i dnd.inv; k dnd.stock; s dnd.shop; f dnd.foe; it dnd.item; x jsonb;
  dm boolean; mapped boolean := false; pid uuid; n int; cost bigint; old int; soak int; tid uuid; msg text; order_ids uuid[]; at_ int; note_ text;
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code); dm := found;
  if not dm then -- the 3D map's key works like the DM's, but only for the few things a map does
    select * into g from dnd.campaign where map_hash = dnd.hash(code); mapped := found; dm := found;
    if mapped and act not in ('next', 'back', 'foes', 'area') then raise exception 'The map cannot do that.'; end if;
    if mapped then a := a - 'hp'; end if; -- adding someone to the board never touches a player's hit points
  end if;
  if not dm then
    select * into me from dnd.player z where dnd.tidy(z.code) = dnd.tidy(dnd_act.code);
    if not found then raise exception 'That code does not match a campaign.' using errcode = 'P0001', hint = 'code'; end if;
  end if;
  if length(a::text) > (case when dm then 400000 else 60000 end) then raise exception 'That is too much to save at once.'; end if;
  -- One change at a time per campaign, so two taps can never spend the same coin or sell the same sword.
  select * into g from dnd.campaign where id = coalesce(g.id, me.campaign_id) for update;
  if not dm and act not in ('hp', 'temp', 'conditions', 'used', 'deaths', 'rest', 'money', 'pay', 'buy', 'give', 'drop', 'item', 'wear', 'add', 'stats', 'sheet', 'init', 'endturn', 'roll', 'strike') then
    raise exception 'Only the DM can do that.'; end if;
  if not dm and not g.self_serve and (act = 'add' or (act = 'money' and (a->>'by')::bigint > 0)) then raise exception 'Your DM hands out gold and items. Ask them to add it.'; end if;
  pid := case when dm then (a->>'player')::uuid else me.id end;
  if pid is not null then select * into p from dnd.player where id = pid and campaign_id = g.id; if not found then raise exception 'That player is gone.'; end if; end if;
  if pid is null and act in ('temp', 'used', 'deaths', 'rest', 'money', 'pay', 'buy', 'stats', 'sheet', 'init', 'roll') then raise exception 'Pick a player first.'; end if;
  n := greatest(1, least(100000, coalesce((a->>'qty')::int, 1)));

  -- Shapes are checked here because the DM's screen draws whatever a player saves, and a broken one could blank it.
  if act = 'conditions' and (jsonb_typeof(a->'list') is distinct from 'array' or length((a->'list')::text) > 1000 or jsonb_path_exists(a->'list', 'strict $[*] ? (@.type() != "string")')) then raise exception 'That list of conditions is not readable.'; end if;
  if act in ('used', 'rest') then
    x := coalesce(case act when 'used' then a->'set' else a->'used' end, '{}');
    if jsonb_typeof(x) <> 'object' or length(x::text) > 20000 then raise exception 'That is too much to save at once.'; end if;
    if exists (select 1 from jsonb_each(x) z where (jsonb_typeof(z.value) = 'array' and z.key <> 'own') or (jsonb_typeof(z.value) = 'object' and z.key <> 'turn') or (z.key = 'own' and jsonb_typeof(z.value) not in ('array', 'null')) or (z.key = 'turn' and jsonb_typeof(z.value) not in ('object', 'null')))
      or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(x->'own') = 'array' then x->'own' else '[]' end) z where jsonb_typeof(z->'n') is distinct from 'string' or jsonb_typeof(z->'max') is distinct from 'number' or jsonb_typeof(z->'u') is distinct from 'number') then raise exception 'Those trackers are not readable.'; end if;
  end if;
  if act = 'add' and not dm then
    x := a->'data';
    if jsonb_typeof(x) is distinct from 'object' or length(x::text) > 8000 or exists (select 1 from jsonb_each(x) z where jsonb_typeof(z.value) in ('object', 'array', 'null')
      or (z.key in ('name', 'kind', 'text', 'rarity', 'base', 'more') and jsonb_typeof(z.value) <> 'string') or (z.key in ('bonus', 'ac', 'saves', 'cp', 'wt') and jsonb_typeof(z.value) <> 'number')) or x ? 'revealed' then raise exception 'That item is not readable.'; end if;
  end if;

  case act
  -- Health -----------------------------------------------------------------
  when 'hp' then
    n := greatest(-100000, least(100000, (a->>'by')::int));
    if a ? 'foe' then
      if not dm then raise exception 'Only the DM can do that.'; end if;
      select * into f from dnd.foe where id = (a->>'foe')::uuid and campaign_id = g.id; if not found then raise exception 'That creature is gone.'; end if;
      if f.kind = 'player' then select * into p from dnd.player where id = f.player_id; pid := p.id;
      else
        soak := case when n < 0 then least(f.temp, -n) else 0 end;
        update dnd.foe set temp = temp - soak, hp = hp + n + soak where id = f.id; -- a creature may go below 0 or above its maximum; the DM decides what that means
        insert into dnd.log (campaign_id, kind, text, dm_only, data) values (g.id, 'hp', f.name || case when n < 0 then ' took ' || -n || ' damage.' else ' healed ' || n || '.' end, true,
          jsonb_build_object('hit', jsonb_build_object('to', f.id, 'player', false, 'name', f.name, 'n', n, 'dhp', n + soak, 'dtemp', -soak, 'fight', g.fighting, 'from', (select z.player_id from dnd.foe z where z.id = g.turn))));
      end if;
    end if;
    if pid is not null then
      soak := case when n < 0 then least(p.temp, -n) else 0 end; old := p.hp;
      update dnd.player set temp = temp - soak, hp = greatest(0, least(max_hp, hp + n + soak)),
        deaths = case when n > 0 then '{"ok":0,"bad":0}'::jsonb else deaths end where id = pid returning * into p;
      msg := case when n < 0 then ' took ' || -n || ' damage' || case when soak > 0 then ' (' || soak || ' from temporary HP)' else '' end || case when p.hp = 0 and old > 0 then ' and is down at 0 HP.' else '.' end
        else ' regained ' || (p.hp - old) || ' HP.' end;
      if n < 0 and p.hp > 0 and p.conditions ? 'concentrating' then msg := msg || ' Concentration save, DC ' || least(30, greatest(10, -n / 2)) || '.';
        update dnd.player set used = used || jsonb_build_object('conc', left(concat_ws(',', used->>'conc', least(30, greatest(10, -n / 2))), 60)) where id = pid; end if; -- their app asks them to roll it
      if p.hp = 0 and p.conditions ? 'concentrating' then update dnd.player set conditions = conditions - 'concentrating', used = used - 'conc' where id = pid; msg := msg || ' Concentration ends.'; end if;
      insert into dnd.log (campaign_id, player_id, kind, text, data) values (g.id, pid, case when dm then 'hp' else 'self' end, p.name || msg,
        jsonb_build_object('hit', jsonb_build_object('to', pid, 'player', true, 'name', p.name, 'n', n, 'dhp', p.hp - old, 'dtemp', -soak, 'fight', g.fighting, 'from', (select z.id from dnd.player z where z.id::text = a->>'from' and z.campaign_id = g.id))));
    end if;
  when 'sethp' then -- also how the DM undoes a hit
    if (a->>'undo')::boolean then update dnd.log set data = (data - 'hit') || '{"undone":true}' where id = (select max(l.id) from dnd.log l where l.campaign_id = g.id and l.data->'hit'->>'to' = coalesce(a->>'foe', a->>'player')); end if;
    if a ? 'foe' then update dnd.foe set hp = (a->>'hp')::int, temp = greatest(0, coalesce((a->>'temp')::int, temp)) where id = (a->>'foe')::uuid and campaign_id = g.id;
    else update dnd.player set hp = greatest(0, least(max_hp, (a->>'hp')::int)), temp = greatest(0, coalesce((a->>'temp')::int, temp)), conditions = coalesce(a->'conditions', conditions), deaths = coalesce(a->'deaths', deaths) where id = pid; end if;
  when 'temp' then update dnd.player set temp = greatest(0, least(9999, (a->>'to')::int)) where id = pid returning * into q;
    if not dm and q.temp > p.temp then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' set temporary HP to ' || q.temp || '.'); end if;
  when 'conditions' then
    if a ? 'foe' then
      if not dm then raise exception 'Only the DM can do that.'; end if;
      update dnd.foe set conditions = a->'list' where id = (a->>'foe')::uuid and campaign_id = g.id;
    else
      if pid is null then raise exception 'Pick a player first.'; end if;
      update dnd.player set conditions = a->'list' where id = pid; end if;
  when 'used' then -- spent slots, limited uses and this turn's actions, as {key: value}; null clears a key
    if length((p.used || (a->'set'))::text) > 20000 then raise exception 'That is too much to save at once.'; end if;
    update dnd.player set used = jsonb_strip_nulls(used || (a->'set')) where id = pid;
  when 'deaths' then update dnd.player set deaths = jsonb_build_object('ok', greatest(0, least(3, (a->>'ok')::int)), 'bad', greatest(0, least(3, (a->>'bad')::int))) where id = pid returning * into q;
    if not dm then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' death saves: ' || (q.deaths->>'ok') || ' passed, ' || (q.deaths->>'bad') || ' failed.'); end if;
  when 'rest' then -- the app works out which uses come back, and sends what is still spent
    update dnd.player set used = coalesce(a->'used', '{}'), hp = case when (a->>'long')::boolean then max_hp else hp end, temp = case when (a->>'long')::boolean then 0 else temp end,
      deaths = '{"ok":0,"bad":0}' where id = pid;
    if a ? 'attune' and not coalesce((a->>'long')::boolean, false) then -- one item can be attuned during a short rest
      select * into i from dnd.inv where id = (a->>'attune')::uuid and campaign_id = g.id and player_id = pid and not attuned and data->>'att' = 'true';
      if not found then raise exception 'That item has moved.'; end if;
      if (select count(*) from dnd.inv where player_id = pid and attuned) >= 3 then raise exception 'Already attuned to three items. End one first.'; end if;
      update dnd.inv set attuned = true where id = i.id;
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' attuned to ' || (i.data->>'name') || '.');
    end if;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || case when (a->>'long')::boolean then ' finished a long rest.' else ' finished a short rest.' end);

  -- Money and things -------------------------------------------------------
  when 'money' then
    cost := (a->>'by')::bigint; if p.cp + cost < 0 then raise exception '% only has %.', p.name, dnd.coins(p.cp); end if;
    update dnd.player set cp = cp + cost where id = pid;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, case when dm then 'loot' else 'self' end, p.name || case when cost < 0 then ' spent ' else ' received ' end || dnd.coins(abs(cost)) || coalesce(' (' || nullif(left(a->>'why', 80), '') || ')', '') || '.');
  when 'pay' then
    cost := (a->>'cp')::bigint; if cost <= 0 then raise exception 'Enter an amount first.'; end if; if p.cp < cost then raise exception 'You only have %.', dnd.coins(p.cp); end if;
    select * into q from dnd.player where id = (a->>'to')::uuid and campaign_id = g.id and id <> pid; if not found then raise exception 'Pick someone to pay.'; end if;
    update dnd.player set cp = cp - cost where id = pid; update dnd.player set cp = cp + cost where id = q.id;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' gave ' || q.name || ' ' || dnd.coins(cost) || '.'), (g.id, q.id, 'loot', p.name || ' gave you ' || dnd.coins(cost) || '.');
  when 'buy' then
    select k0.* into k from dnd.stock k0 join dnd.shop s0 on s0.id = k0.shop_id where k0.id = (a->>'stock')::uuid and s0.campaign_id = g.id and (dm or (s0.open and not k0.hidden));
    if not found then raise exception 'That is no longer for sale.'; end if;
    if k.qty is not null and k.qty < n then raise exception '%', case when k.qty = 0 then 'That is sold out.' else 'Only ' || k.qty || ' left.' end; end if;
    cost := k.price * n; if p.cp < cost then raise exception 'That costs %, and % has %.', dnd.coins(cost), p.name, dnd.coins(p.cp); end if;
    update dnd.player set cp = cp - cost where id = pid; update dnd.stock set qty = qty - n where id = k.id; update dnd.shop set cash = cash + cost where id = k.shop_id;
    if k.data->>'kind' is distinct from 'service' then perform dnd.put(g.id, pid, k.item_id, k.data, n); end if;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'shop', p.name || case when k.data->>'kind' = 'service' then ' paid for ' else ' bought ' end || case when n > 1 then n || ' × ' else '' end || (k.data->>'name') || ' for ' || dnd.coins(cost) || '.');
  when 'add' then -- the DM hands something out, or a player writes down what they already own; no player means the stash
    if a ? 'item' then
      if not dm then raise exception 'Only the DM can do that.'; end if;
      select * into it from dnd.item where id = (a->>'item')::uuid and campaign_id = g.id; if not found then raise exception 'That item is gone.'; end if; x := it.data;
    else x := a->'data'; end if;
    if coalesce(x->>'name', '') = '' then raise exception 'Give it a name.'; end if;
    perform dnd.put(g.id, pid, it.id, x, n);
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, case when dm then 'loot' else 'self' end, coalesce(p.name, 'The party loot') || case when dm then ' received ' else ' added ' end || case when n > 1 then n || ' × ' else '' end || (x->>'name') || '.');
  when 'give', 'drop', 'item' then
    select * into i from dnd.inv where id = (a->>'inv')::uuid and campaign_id = g.id and (dm or player_id = me.id or (act = 'give' and player_id is null));
    if not found then raise exception 'That item has moved.'; end if; n := least(n, i.qty);
    if act = 'item' then
      if (a->>'attuned')::boolean and not i.attuned and (select count(*) from dnd.inv where player_id = i.player_id and attuned) >= 3 then raise exception 'Already attuned to three items. End one first.'; end if;
      if not dm and (a->>'attuned')::boolean and not i.attuned then raise exception 'Attune to it during a short rest.'; end if;
      if not dm and not (a->>'attuned')::boolean and i.attuned and exists (select 1 from dnd.item t where t.id = i.item_id and (t.dm->'curse'->>'stuck')::boolean) then -- a curse that holds on
        perform dnd.reveal_curse(g.id, i.item_id); a := a - 'attuned';
        insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, i.player_id, 'hp', 'Something will not let you let go of ' || (i.data->>'name') || '.');
      end if;
      update dnd.inv set worn = coalesce((a->>'worn')::boolean, worn), attuned = coalesce((a->>'attuned')::boolean, attuned), note = left(coalesce(a->>'note', note), 600) where id = i.id;
    else
      if act = 'give' then
        tid := (a->>'to')::uuid; if tid is not distinct from i.player_id then raise exception 'It is already there.'; end if;
        if tid is not null then select * into q from dnd.player where id = tid and campaign_id = g.id; if not found then raise exception 'That player is gone.'; end if; end if;
        perform dnd.put(g.id, tid, i.item_id, i.data, n);
      end if;
      if act = 'drop' and a ? 'shop' then -- sold: only to an open shop, at its rate, and never for more than the same thing costs on its shelf. The DM can name the price instead, at any shop
        select * into s from dnd.shop where id = (a->>'shop')::uuid and campaign_id = g.id and (open or dm); if not found then raise exception 'That shop is closed.'; end if;
        if i.player_id is null then raise exception 'Take it from the party loot first.'; end if; if s.offers and not dm then raise exception '% only takes offers. Ask your DM.', s.name; end if;
        if dm and a ? 'price' then cost := (a->>'price')::bigint; else cost := floor(least((i.data->>'cp')::numeric, (select min(price) from dnd.stock where shop_id = s.id and not hidden and data->>'name' = i.data->>'name')) * n * case when i.data->>'rarity' = 'uncommon' then s.pays_uncommon when i.data->>'rarity' in ('rare', 'very rare', 'legendary', 'artifact') then s.pays_rare else s.pays end / 100); end if;
        if coalesce(cost, 0) <= 0 then raise exception 'That has no set price. Ask your DM what the shop would pay.'; end if;
        if s.cash < cost then raise exception '% cannot afford that.', s.name; end if;
        update dnd.shop set cash = cash - cost where id = s.id; update dnd.player set cp = cp + cost where id = i.player_id;
      end if;
      if n = i.qty then delete from dnd.inv where id = i.id; else update dnd.inv set qty = qty - n where id = i.id; end if;
      select z.name into note_ from dnd.player z where z.id = coalesce(i.player_id, me.id);
      msg := case when n > 1 then n || ' × ' else '' end || (i.data->>'name');
      if act = 'drop' and a ? 'shop' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, i.player_id, 'shop', note_ || ' sold ' || msg || ' to ' || s.name || ' for ' || dnd.coins(cost) || '.');
      elsif act = 'drop' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, i.player_id, case when dm then 'loot' else 'self' end, case when i.player_id is null then msg || ' left the party loot.' when a->>'why' = 'used' then note_ || ' used ' || msg || '.' else note_ || ' no longer has ' || msg || '.' end);
      else
        insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, i.player_id, 'self', msg || ' went from ' || case when i.player_id is null then 'the party loot' else note_ end || ' to ' || coalesce(q.name, 'the party loot') || '.');
        if tid is not null and i.player_id is not null then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, tid, 'loot', note_ || ' gave you ' || msg || '.'); end if;
      end if;
    end if;

  when 'wear' then -- swaps gear in one go, so attacks and Armor Class never see a half-changed set
    if pid is null then raise exception 'Pick a player first.'; end if;
    update dnd.inv set worn = (a->'on') ? id::text where player_id = pid and ((a->'on') ? id::text or (a->'off') ? id::text);

  -- Characters -------------------------------------------------------------
  when 'stats' then
    update dnd.player set name = coalesce(nullif(left(a->>'name', 60), ''), name), line = left(coalesce(a->>'line', line), 90), ac = greatest(0, least(60, coalesce((a->>'ac')::int, ac))),
      max_hp = greatest(1, least(2000, coalesce((a->>'max_hp')::int, max_hp))), init_bonus = coalesce((a->>'init_bonus')::int, init_bonus), pp = coalesce((a->>'pp')::int, pp), speed = coalesce((a->>'speed')::int, speed) where id = pid returning * into q;
    -- Someone at full health stays at full health when their maximum changes.
    update dnd.player set hp = case when p.hp = p.max_hp then q.max_hp else least(q.hp, q.max_hp) end where id = pid;
    update dnd.foe set name = q.name, init_bonus = q.init_bonus, init = coalesce(roll + q.init_bonus, init) where player_id = pid;
    if not dm and (q.name, q.ac, q.max_hp) is distinct from (p.name, p.ac, p.max_hp) then -- so a quiet change to their own numbers is never quiet
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' changed: ' || concat_ws(', ', case when q.name <> p.name then 'name ' || q.name end, case when q.ac <> p.ac then 'AC ' || p.ac || ' to ' || q.ac end, case when q.max_hp <> p.max_hp then 'maximum HP ' || p.max_hp || ' to ' || q.max_hp end) || '.'); end if;
  when 'sheet' then
    if jsonb_typeof(a->'sheet') not in ('object', 'null') then raise exception 'That is not a character.'; end if;
    update dnd.player set sheet = nullif(a->'sheet', 'null'::jsonb) where id = pid returning * into q;
    msg := p.name || case when q.sheet is null then ' took their character sheet off the table.' when p.sheet is null then ' added a character sheet.' when p.sheet->>'level' is distinct from q.sheet->>'level' then ' changed level from ' || left(coalesce(p.sheet->>'level', '?'), 3) || ' to ' || left(coalesce(q.sheet->>'level', '?'), 3) || '.' else ' edited their character sheet.' end;
    if not dm and p.sheet is distinct from q.sheet and not exists (select 1 from dnd.log where player_id = pid and text = msg and at > now() - interval '10 minutes') then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', msg); end if;
  when 'player' then
    insert into dnd.player (campaign_id, name, code) values (g.id, coalesce(nullif(left(a->>'name', 60), ''), 'New player'), dnd.new_code(8)) returning * into p;
    update dnd.player set line = left(coalesce(a->>'line', ''), 90), ac = coalesce((a->>'ac')::int, 10), max_hp = greatest(1, coalesce((a->>'max_hp')::int, 10)), hp = greatest(1, coalesce((a->>'max_hp')::int, 10)),
      init_bonus = coalesce((a->>'init_bonus')::int, 0), pp = coalesce((a->>'pp')::int, 10), extra = coalesce(a->'extra', '{}'), cp = greatest(0, coalesce((a->>'cp')::bigint, 0)),
      used = case when jsonb_typeof(a->'own') = 'array' and a->'own' <> '[]' then jsonb_build_object('own', a->'own') else '{}' end where id = p.id;
  when 'extra' then
    if pid is null then raise exception 'Pick a player first.'; end if; if jsonb_typeof(a->'set') is distinct from 'object' then raise exception 'That is not readable.'; end if;
    update dnd.player set extra = jsonb_strip_nulls(extra || (a->'set')) where id = pid;
  when 'delplayer' then delete from dnd.player where id = pid;
  when 'newcode' then update dnd.player set code = dnd.new_code(8) where id = pid;
  when 'selfserve' then update dnd.campaign set self_serve = coalesce((a->>'on')::boolean, false) where id = g.id;
  when 'mapkey' then -- a new key for the 3D map, shown once; the old one stops working. "off" disconnects the map
    msg := case when (a->>'off')::boolean then null else dnd.new_code(16) end;
    update dnd.campaign set map_hash = case when msg is not null then dnd.hash(msg) end, map_seen = null, area = null where id = g.id;
  when 'newdmcode' then code := dnd.new_code(16); update dnd.campaign set dm_hash = dnd.hash(code) where id = g.id;
  when 'rename' then update dnd.campaign set name = coalesce(nullif(left(a->>'name', 80), ''), name) where id = g.id;

  -- The DM's item library --------------------------------------------------
  when 'saveitem' then
    if coalesce(a->'data'->>'name', '') = '' then raise exception 'Give the item a name.'; end if;
    if a ? 'id' then update dnd.item set data = a->'data', dm = coalesce(a->'dm', dm) where id = (a->>'id')::uuid and campaign_id = g.id returning * into it;
      -- Copies already in bags and shops follow the library, so a reveal reaches the phone holding the item.
      update dnd.inv set data = it.data where item_id = it.id; update dnd.stock set data = it.data where item_id = it.id;
      if a->>'tell' = 'yes' then insert into dnd.log (campaign_id, player_id, kind, text) select distinct g.id, player_id, 'loot', 'You learn more about ' || (it.data->>'name') || '.' from dnd.inv where item_id = it.id and player_id is not null; end if;
    else insert into dnd.item (campaign_id, data, dm) values (g.id, a->'data', coalesce(a->'dm', '{}')); end if;
    update dnd.campaign set lib_rev = lib_rev + 1 where id = g.id;
  when 'saveitems' then -- a whole spreadsheet at once; names already in the library are left alone
    insert into dnd.item (campaign_id, data, dm) select g.id, z->'data', coalesce(z->'dm', '{}') from jsonb_array_elements(a->'items') z
      where coalesce(z->'data'->>'name', '') <> '' and not exists (select 1 from dnd.item o where o.campaign_id = g.id and lower(o.data->>'name') = lower(z->'data'->>'name'));
    update dnd.campaign set lib_rev = lib_rev + 1 where id = g.id;
  when 'delitem' then delete from dnd.item where id = (a->>'id')::uuid and campaign_id = g.id; update dnd.campaign set lib_rev = lib_rev + 1 where id = g.id;

  -- Shops ------------------------------------------------------------------
  when 'shop' then
    if a ? 'id' then update dnd.shop set name = coalesce(nullif(left(a->>'name', 80), ''), name), blurb = left(coalesce(a->>'blurb', blurb), 400), open = coalesce((a->>'open')::boolean, open), offers = coalesce((a->>'offers')::boolean, offers),
        pays = greatest(0, least(100, coalesce((a->'pays'->>0)::int, pays))), pays_uncommon = greatest(0, least(100, coalesce((a->'pays'->>1)::int, pays_uncommon))), pays_rare = greatest(0, least(100, coalesce((a->'pays'->>2)::int, pays_rare))),
        purse = greatest(0, coalesce((a->>'purse')::bigint, purse)), cash = case when (a->>'reset')::boolean then purse else greatest(0, coalesce((a->>'cash')::bigint, cash)) end where id = (a->>'id')::uuid and campaign_id = g.id returning * into s;
      if (a->>'open')::boolean then insert into dnd.log (campaign_id, kind, text) values (g.id, 'shop', s.name || ' is open for business.'); end if;
    else insert into dnd.shop (campaign_id, name, blurb) values (g.id, coalesce(nullif(left(a->>'name', 80), ''), 'New shop'), left(coalesce(a->>'blurb', ''), 400)); end if;
  when 'delshop' then delete from dnd.shop where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'stock' then
    if a ? 'id' then update dnd.stock k0 set price = coalesce((a->>'price')::bigint, k0.price), qty = case when a ? 'qty' then (a->>'qty')::int else k0.qty end, hidden = coalesce((a->>'hidden')::boolean, k0.hidden),
        data = case when k0.data->>'kind' = 'service' and coalesce(a->'data'->>'name', '') <> '' then jsonb_build_object('kind', 'service', 'name', left(a->'data'->>'name', 80), 'text', left(coalesce(a->'data'->>'text', ''), 2000)) else k0.data end from dnd.shop s0 where k0.id = (a->>'id')::uuid and s0.id = k0.shop_id and s0.campaign_id = g.id;
    else
      select * into s from dnd.shop where id = (a->>'shop')::uuid and campaign_id = g.id; if not found then raise exception 'That shop is gone.'; end if;
      for x in select * from jsonb_array_elements(a->'items') loop
        it := null; if x ? 'item' then select * into it from dnd.item where id = (x->>'item')::uuid and campaign_id = g.id; if not found then continue; end if; end if;
        if exists (select 1 from dnd.stock where shop_id = s.id and data->>'name' = coalesce(it.data, x->'data')->>'name') then continue; end if;
        insert into dnd.stock (shop_id, item_id, data, price, qty, hidden) values (s.id, it.id, coalesce(it.data, x->'data'), greatest(0, coalesce((x->>'price')::bigint, 0)), (x->>'qty')::int, coalesce((x->>'hidden')::boolean, false));
      end loop;
    end if;
  when 'delstock' then delete from dnd.stock k0 using dnd.shop s0 where k0.id = (a->>'id')::uuid and s0.id = k0.shop_id and s0.campaign_id = g.id;

  -- The fight --------------------------------------------------------------
  -- The board keeps the order things were added in until the DM sorts it, exactly like the DM Screen.
  when 'foes' then -- adds to the end of the board; "exact" is a saved encounter coming back as it was, otherwise repeated names are numbered
    for x in select * from jsonb_array_elements(a->'list') loop
      if x->>'kind' = 'player' then
        select * into q from dnd.player z where z.campaign_id = g.id and (z.id::text = x->>'player_id' or lower(z.name) = lower(x->>'name')) order by (z.id::text = x->>'player_id') desc nulls last limit 1;
        if found then
          insert into dnd.foe (campaign_id, kind, player_id, name, init_bonus, init, roll, notes, ord) values (g.id, 'player', q.id, q.name, q.init_bonus, (x->>'init')::int, (x->>'roll')::int, left(coalesce(x->>'notes', ''), 2000), dnd.last_ord(g.id)) on conflict do nothing;
          if (a->>'hp')::boolean and x ? 'hp' then update dnd.player set hp = greatest(0, least(max_hp, (x->>'hp')::int)) where id = q.id; end if;
        end if;
      else
        note_ := left(coalesce(nullif(x->>'name', ''), 'Creature'), 80);
        if not coalesce((a->>'exact')::boolean, false) and coalesce(x->>'kind', 'monster') = 'monster' then note_ := dnd.numbered(g.id, note_); end if;
        insert into dnd.foe (campaign_id, kind, name, alias, hidden, ac, max_hp, hp, init, roll, init_bonus, conditions, notes, ref, data, ord)
        values (g.id, case when x->>'kind' = 'lair' then 'lair' else 'monster' end, note_, left(coalesce(x->>'alias', ''), 80), coalesce((x->>'hidden')::boolean, false), coalesce((x->>'ac')::int, 10), greatest(1, coalesce((x->>'max_hp')::int, 1)), coalesce((x->>'hp')::int, greatest(1, (x->>'max_hp')::int), 1),
          (x->>'init')::int, (x->>'roll')::int, coalesce((x->>'init_bonus')::int, 0), coalesce(x->'conditions', '[]'), left(coalesce(x->>'notes', ''), 2000), left(coalesce(x->>'ref', ''), 120), nullif(x->'data', 'null'::jsonb), dnd.last_ord(g.id));
      end if;
    end loop;
  when 'dupfoe' then -- a copy with its own number, right after the original
    select * into f from dnd.foe where id = (a->>'id')::uuid and campaign_id = g.id and kind <> 'player'; if not found then raise exception 'That creature is gone.'; end if;
    note_ := dnd.numbered(g.id, regexp_replace(f.name, ' \d+$', ''));
    update dnd.foe set ord = ord + 1 where campaign_id = g.id and ord > f.ord;
    insert into dnd.foe (campaign_id, kind, name, alias, hidden, ac, max_hp, hp, temp, init_bonus, conditions, notes, ref, data, ord) values (g.id, f.kind, note_, f.alias, f.hidden, f.ac, f.max_hp, f.hp, f.temp, f.init_bonus, f.conditions, f.notes, f.ref, f.data, f.ord + 1);
  when 'party' then -- everyone who is not on the board yet, or only the players named in "ids"
    for q in select * from dnd.player z where z.campaign_id = g.id and (not a ? 'ids' or (a->'ids') ? z.id::text) order by z.ord loop
      insert into dnd.foe (campaign_id, kind, player_id, name, init_bonus, ord) values (g.id, 'player', q.id, q.name, q.init_bonus, dnd.last_ord(g.id)) on conflict do nothing;
    end loop;
  when 'foe' then
    update dnd.foe set name = coalesce(nullif(left(a->>'name', 80), ''), name), alias = left(coalesce(a->>'alias', alias), 80), hidden = coalesce((a->>'hidden')::boolean, hidden), ac = coalesce((a->>'ac')::int, ac), max_hp = greatest(1, coalesce((a->>'max_hp')::int, max_hp)),
      hp = coalesce((a->>'hp')::int, hp), roll = case when a ? 'roll' then (a->>'roll')::int else roll end, init_bonus = coalesce((a->>'init_bonus')::int, init_bonus), notes = left(coalesce(a->>'notes', notes), 2000),
      init = case when a ? 'init' then (a->>'init')::int when a ? 'roll' or a ? 'init_bonus' then coalesce(coalesce((a->>'roll')::int, roll) + coalesce((a->>'init_bonus')::int, init_bonus), init) else init end
      where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'guard' then -- the DM's screen has read these stat blocks, so players' hits can be halved, doubled or shrugged off here
    if jsonb_typeof(a->'list') is distinct from 'array' or exists (select 1 from jsonb_array_elements(a->'list') v where jsonb_typeof(v->'guard') is distinct from 'object') then raise exception 'That is not readable.'; end if;
    update dnd.foe z set guard = v->'guard' from jsonb_array_elements(a->'list') v where z.id = (v->>'id')::uuid and z.campaign_id = g.id and z.kind = 'monster';
  when 'foehp' then -- rolled hit points for many creatures at once
    update dnd.foe z set max_hp = greatest(1, (v->>'hp')::int), hp = greatest(1, (v->>'hp')::int) from jsonb_array_elements(a->'list') v where z.id = (v->>'id')::uuid and z.campaign_id = g.id and z.kind = 'monster';
  when 'rollinit' then -- creatures only; players roll their own, and their phones ask them to
    update dnd.foe z set roll = v.n, init = v.n + z.init_bonus from (select w.id, 1 + floor(random() * 20)::int n from dnd.foe w where w.campaign_id = g.id and w.kind = 'monster' and (w.init is null or (a->>'all')::boolean)) v where z.id = v.id;
    if not g.fighting then
      update dnd.campaign set fighting = true where id = g.id; insert into dnd.log (campaign_id, kind, text) values (g.id, 'turn', 'Roll initiative!');
    end if;
  when 'init' then
    update dnd.foe set init = greatest(-20, least(60, (a->>'total')::int)), roll = greatest(-20, least(60, (a->>'total')::int)) - init_bonus where campaign_id = g.id and player_id = pid; if not found then raise exception 'You are not in a fight yet.'; end if;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' has initiative ' || (a->>'total')::int || '.');
  when 'sort', 'start' then -- highest initiative first, and the turn goes to the top
    update dnd.foe z set ord = v.n from (select id, row_number() over (order by coalesce(init, 0) desc, init_bonus desc, ord) n from dnd.foe where campaign_id = g.id) v where z.id = v.id;
    if g.turn is null then update dnd.player z set used = z.used - 'turn' where z.campaign_id = g.id; insert into dnd.log (campaign_id, kind, text) values (g.id, 'turn', 'A fight begins.'); end if;
    select * into f from dnd.foe where campaign_id = g.id order by ord limit 1; update dnd.campaign set fighting = f.id is not null, turn = f.id where id = g.id;
    if f.player_id is not null and f.id is distinct from g.turn then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, f.player_id, 'turn', f.name || ', it is your turn.'); end if;
  when 'resetround' then update dnd.campaign set round = 1, turn = null where id = g.id;
  when 'showfight' then update dnd.campaign set fighting = coalesce((a->>'on')::boolean, true) where id = g.id; -- whether the phones show the board
  when 'gather' then update dnd.campaign set fighting = true, round = 1, turn = null where id = g.id; -- opens the fight on the phones so players can enter initiative
    insert into dnd.foe (campaign_id, kind, player_id, name, init_bonus, ord) select g.id, 'player', z.id, z.name, z.init_bonus, dnd.last_ord(g.id) + row_number() over (order by z.ord) from dnd.player z where z.campaign_id = g.id on conflict do nothing;
    insert into dnd.log (campaign_id, kind, text) values (g.id, 'turn', 'Roll initiative!');
  when 'next', 'back', 'endturn', 'goto' then
    select array_agg(z.id order by z.ord) into order_ids from dnd.foe z where z.campaign_id = g.id and (z.kind <> 'monster' or z.hp > 0 or z.id = g.turn);
    at_ := array_position(order_ids, g.turn);
    if act = 'endturn' and not dm and not exists (select 1 from dnd.foe where id = g.turn and player_id = me.id) then raise exception 'It is not your turn.'; end if;
    if order_ids is null then raise exception 'Nobody is in the fight yet.'; end if;
    if act = 'goto' then tid := (a->>'id')::uuid; if not tid = any(order_ids) then raise exception 'That creature is out of the fight.'; end if;
    elsif act = 'back' then
      if coalesce(at_, 1) = 1 then if g.round > 1 then g.round := g.round - 1; tid := order_ids[array_length(order_ids, 1)]; else tid := order_ids[1]; end if; else tid := order_ids[at_ - 1]; end if;
    elsif at_ is null then tid := order_ids[1];
    elsif at_ = array_length(order_ids, 1) then tid := order_ids[1]; g.round := g.round + 1; else tid := order_ids[at_ + 1]; end if;
    update dnd.campaign set turn = tid, round = g.round, fighting = true where id = g.id;
    if act <> 'back' then
      select * into f from dnd.foe where id = tid;
      if f.player_id is not null then
        update dnd.player set used = used - 'turn' where id = f.player_id;
        insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, f.player_id, 'turn', f.name || ', it is your turn.');
      end if;
    end if;
  when 'area' then -- who stands in the shape on the 3D map. Without "who", the shape by that id was taken off
    if jsonb_typeof(a->'who') is distinct from 'array' then update dnd.campaign set area = null where id = g.id and area->>'id' = a->>'id';
    else
      if jsonb_array_length(a->'who') > 100 then raise exception 'That is too many at once.'; end if;
      -- Either id of a player on the board will do. Anyone who is not in this campaign is left out.
      update dnd.campaign set area = jsonb_build_object('id', left(coalesce(a->>'id', ''), 40), 'shape', case when a->>'shape' in ('circle', 'cone', 'line', 'square') then a->>'shape' else 'area' end, 'feet', greatest(0, least(1000, coalesce((a->>'feet')::int, 0))),
        'who', (select coalesce(jsonb_agg(distinct v.id), '[]') from (select coalesce(z.player_id, z.id) id from dnd.foe z where z.campaign_id = g.id and z.kind <> 'lair' and a->'who' ? z.id::text
          union select z.id from dnd.player z where z.campaign_id = g.id and a->'who' ? z.id::text) v)) where id = g.id;
    end if;
  when 'delfoe' then
    if g.turn = (a->>'id')::uuid then
      select array_agg(z.id order by z.ord) into order_ids from dnd.foe z where z.campaign_id = g.id;
      at_ := array_position(order_ids, g.turn); update dnd.campaign set turn = order_ids[case when at_ > 1 then at_ - 1 else 2 end] where id = g.id; -- back one, so Next turn lands on whoever was due
    end if;
    delete from dnd.foe where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'end' then
    x := null;
    if g.fighting then
      with h as (select l.data->'hit' v from dnd.log l where l.campaign_id = g.id and l.data->'hit'->>'fight' = 'true'
          and l.id > coalesce((select max(e.id) from dnd.log e where e.campaign_id = g.id and e.kind = 'turn' and e.text = 'The fight is over.'), 0))
      select jsonb_build_object('recap', jsonb_build_object('rounds', g.round, 'players', coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'hp', z.hp, 'max_hp', z.max_hp,
          'dealt', (select coalesce(sum(-(v->>'n')::int), 0) from h where v->>'from' = z.id::text and v->>'player' = 'false' and (v->>'n')::int < 0),
          'biggest', (select coalesce(max(-(v->>'n')::int), 0) from h where v->>'from' = z.id::text and v->>'player' = 'false' and (v->>'n')::int < 0),
          'healed', (select coalesce(sum((v->>'dhp')::int), 0) from h where v->>'from' = z.id::text and (v->>'n')::int > 0),
          'taken', (select coalesce(sum(-(v->>'n')::int), 0) from h where v->>'to' = z.id::text and (v->>'n')::int < 0)) order by z.ord), '[]'))) into x
      from dnd.player z where z.campaign_id = g.id and exists (select 1 from dnd.foe y where y.campaign_id = g.id and y.player_id = z.id);
      x := jsonb_set(x, '{recap,foes}', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'hp', y.hp, 'max_hp', y.max_hp) order by y.ord), '[]') from dnd.foe y where y.campaign_id = g.id and y.kind = 'monster'));
    end if;
    update dnd.campaign set fighting = false, turn = null, round = 1 where id = g.id; delete from dnd.foe where campaign_id = g.id and ((a->>'clear')::boolean or kind = 'player');
    update dnd.player z set used = z.used - 'turn' where z.campaign_id = g.id;
    insert into dnd.log (campaign_id, kind, text, data) values (g.id, 'turn', 'The fight is over.', x);
  when 'savefight' then
    -- The whole board as it stands. Players are kept by name with their hit points, never with their bag or sheet.
    insert into dnd.saved (campaign_id, name, foes) values (g.id, coalesce(nullif(left(a->>'name', 80), ''), 'Encounter'), coalesce(a->'foes', (select coalesce(jsonb_agg((to_jsonb(z) - 'campaign_id' - 'id' - 'ord') || case when y.id is null then '{}' else jsonb_build_object('hp', y.hp, 'max_hp', y.max_hp, 'ac', y.ac, 'conditions', y.conditions) end order by z.ord), '[]') from dnd.foe z left join dnd.player y on y.id = z.player_id where z.campaign_id = g.id)))
      on conflict (campaign_id, name) do update set foes = excluded.foes;
  when 'delsaved' then delete from dnd.saved where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'loot' then -- one loot scene by name; null removes it
    if coalesce(a->>'name', '') = '' then raise exception 'Give it a name.'; end if;
    update dnd.campaign set loot = case when jsonb_typeof(a->'table') = 'object' then loot || jsonb_build_object(a->>'name', a->'table') else loot - (a->>'name') end where id = g.id;
  when 'roll' then
    x := null;
    if jsonb_typeof(a->'miss') = 'object' then x := jsonb_build_object('miss', jsonb_build_object('to', left(a->'miss'->>'to', 36), 'from', pid, 'what', left(a->'miss'->>'what', 60), 'fight', g.fighting)); end if;
    if jsonb_typeof(a->'ask') = 'object' then
      if a->'ask'->>'ab' not in ('str', 'dex', 'con', 'int', 'wis', 'cha') or jsonb_typeof(a->'ask'->'to') is distinct from 'array' or jsonb_array_length(a->'ask'->'to') > 30 then raise exception 'That save is not readable.'; end if;
      x := jsonb_build_object('ask', jsonb_build_object('ab', a->'ask'->>'ab', 'dc', greatest(1, least(40, (a->'ask'->>'dc')::int)), 'by', greatest(0, least(1000, (a->'ask'->>'by')::int)), 'half', coalesce((a->'ask'->>'half')::boolean, false), 'what', left(a->'ask'->>'what', 60),
        'to', (select coalesce(jsonb_agg(left(z, 36)), '[]') from jsonb_array_elements_text(a->'ask'->'to') z)) || jsonb_strip_nulls(jsonb_build_object('parts', dnd.parts(a->'ask'->'parts'))));
    end if;
    insert into dnd.log (campaign_id, player_id, kind, text, data) values (g.id, pid, 'roll', p.name || ' ' || left(coalesce(a->>'text', ''), 160), x);
  when 'save' then -- the DM settles a group save: monsters' damage lands now, and players are asked to roll on their phones
    if jsonb_array_length(coalesce(a->'foes', '[]')) > 40 or jsonb_array_length(coalesce(a->'players', '[]')) > 20 then raise exception 'That is too many at once.'; end if;
    if a->>'ab' not in ('str', 'dex', 'con', 'int', 'wis', 'cha') then raise exception 'Pick which save.'; end if;
    tid := null;
    if a ? 'log' then
      update dnd.log set data = data || '{"done":true}' where id = (a->>'log')::bigint and campaign_id = g.id and data ? 'ask' and not data ? 'done' returning player_id into tid;
      if not found then raise exception 'That save was already settled.'; end if;
    end if;
    note_ := coalesce(' from ' || nullif(left(a->>'what', 60), ''), '');
    for x in select * from jsonb_array_elements(coalesce(a->'foes', '[]')) loop
      n := greatest(0, least(1000, coalesce((x->>'by')::int, 0))); if n = 0 then continue; end if;
      x := dnd.deal(g.id, (x->>'id')::uuid, -n); if x is null or (x->>'player')::boolean then continue; end if;
      insert into dnd.log (campaign_id, player_id, kind, text, dm_only, data) values (g.id, tid, 'hp', (x->>'name') || ' took ' || n || ' damage' || note_ || ' (HP ' || (x->>'was') || ' → ' || (x->>'hp') || ').', true,
        jsonb_build_object('hit', x || jsonb_build_object('n', -n, 'from', tid, 'fight', g.fighting)));
    end loop;
    for q in select z.* from dnd.player z where z.campaign_id = g.id and coalesce(a->'players', '[]') ? z.id::text loop
      update dnd.player set used = used || jsonb_build_object('saves', (coalesce(nullif(used->>'saves', '')::jsonb, '[]') || jsonb_build_array(jsonb_build_object('ab', a->>'ab', 'dc', greatest(1, least(40, (a->>'dc')::int)), 'by', greatest(0, least(1000, coalesce((a->>'by')::int, 0))), 'half', coalesce((a->>'half')::boolean, false), 'what', left(coalesce(a->>'what', ''), 60), 'from', tid) || jsonb_strip_nulls(jsonb_build_object('parts', dnd.parts(a->'parts')))))::text) where id = q.id and length(coalesce(used->>'saves', '')) < 3000;
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, q.id, 'hp', q.name || ', roll a saving throw.');
    end loop;
  when 'fix' then -- the DM changes what a hit did: who it landed on, whether it landed, and how much
    select l.data into x from dnd.log l where l.id = (a->>'log')::bigint and l.campaign_id = g.id and (l.data ? 'hit' or l.data ? 'miss');
    if not found then raise exception 'That one can no longer be changed.'; end if;
    n := greatest(0, least(1000, coalesce((a->>'by')::int, 0))); tid := (a->>'to')::uuid;
    if not exists (select 1 from dnd.player z where z.id = tid and z.campaign_id = g.id) and not exists (select 1 from dnd.foe z where z.id = tid and z.campaign_id = g.id and z.kind = 'monster') then raise exception 'Pick who it was aimed at.'; end if;
    order_ids := array[tid];
    if x ? 'hit' then
      x := x->'hit'; order_ids := order_ids || (x->>'to')::uuid;
      if (x->>'player')::boolean then update dnd.player set hp = greatest(0, least(max_hp, hp - (x->>'dhp')::int)), temp = greatest(0, temp - (x->>'dtemp')::int), used = used - 'conc',
          conditions = case when (x->>'ended')::boolean then (conditions - 'concentrating') || '["concentrating"]' else conditions end where id = (x->>'to')::uuid and campaign_id = g.id;
      else update dnd.foe set hp = hp - (x->>'dhp')::int, temp = greatest(0, temp - (x->>'dtemp')::int) where id = (x->>'to')::uuid and campaign_id = g.id; end if;
      x := x || jsonb_build_object('heal', (x->>'n')::int > 0);
    else x := x->'miss'; end if;
    note_ := (select z.name from dnd.player z where z.id = nullif(x->>'from', '')::uuid and z.campaign_id = g.id);
    at_ := case when coalesce((x->>'heal')::boolean, false) then n else -n end;
    if n > 0 then
      x := dnd.deal(g.id, tid, at_) || jsonb_build_object('n', at_, 'from', x->'from', 'what', x->'what', 'fight', x->'fight');
      msg := (x->>'name') || case when at_ > 0 then ' regained ' || n || ' HP' else ' took ' || n || ' damage' end || coalesce(' from ' || note_, '') || ' (corrected).';
      x := jsonb_build_object('hit', x);
    else
      msg := coalesce(note_ || '’s attack', 'The attack') || ' missed ' || coalesce((select z.name from dnd.player z where z.id = tid), (select z.name from dnd.foe z where z.id = tid)) || ' (corrected).';
      x := jsonb_build_object('miss', jsonb_build_object('to', tid, 'from', x->'from', 'what', x->'what', 'fight', x->'fight', 'heal', coalesce((x->>'heal')::boolean, false)));
    end if;
    select z.id into pid from dnd.player z where z.id = tid;
    update dnd.log set text = msg, data = x, player_id = coalesce(pid, nullif(coalesce(x->'hit', x->'miss')->>'from', '')::uuid), dm_only = pid is null where id = (a->>'log')::bigint;
    for q in select z.* from dnd.player z where z.campaign_id = g.id and z.id = any(order_ids) loop
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, q.id, 'hp', q.name || ' has ' || q.hp || ' of ' || q.max_hp || ' HP after the DM’s correction.');
    end loop;
  when 'strike' then -- what a magic weapon does by itself after an attack: extra damage on a hit, and a curse that bites on a natural 1
    select * into i from dnd.inv where id = (a->>'inv')::uuid and campaign_id = g.id and player_id = pid;
    if found then select * into it from dnd.item where id = i.item_id and campaign_id = g.id; end if;
    if it.id is not null and (i.attuned or coalesce(i.data->>'att', '') <> 'true') then
      if (a->>'nat')::int = 1 then
        x := it.dm->'curse'->'nat1';
        if x is not null then
          n := dnd.dice(x->>'dice');
          if n > 0 then perform dnd.deal(g.id, pid, -n); end if;
          if (x->>'unattune')::boolean then update dnd.inv set attuned = false where id = i.id; end if;
          perform dnd.reveal_curse(g.id, it.id);
          insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'hp', (i.data->>'name') || '’s curse: ' || p.name
            || case when n > 0 then ' takes ' || n || ' ' || coalesce(x->>'type', '') || ' damage' else ' feels it bite' end || case when (x->>'unattune')::boolean then ' and is no longer attuned to it' else '' end || '.');
        end if;
      else
        for tid in select v::uuid from jsonb_array_elements_text(coalesce(a->'targets', '[]')) v limit 10 loop
          for x in select * from jsonb_array_elements(coalesce(it.dm->'fx'->'hit', it.data->'fx'->'hit', '[]')) loop
            select * into f from dnd.foe z where z.id = tid and z.campaign_id = g.id and z.kind = 'monster';
            exit when not found;
            continue when x ? 'beat' and coalesce((a->>'total')::int, 0) - f.ac < (x->>'beat')::int;
            if x ? 'save' then -- the monster's own save, rolled here
              old := 1 + floor(random() * 20)::int + coalesce((f.data->'save'->>(x->'save'->>'ab'))::int,
                floor(((f.data->'ab'->>(case x->'save'->>'ab' when 'str' then 0 when 'dex' then 1 when 'con' then 2 when 'int' then 3 when 'wis' then 4 else 5 end))::int - 10) / 2.0)::int, 0);
              continue when old >= (x->'save'->>'dc')::int;
            end if;
            n := dnd.dice(x->>'dice'); continue when n <= 0; old := n;
            x := x || dnd.guarded(f.guard, f.conditions, jsonb_build_array(jsonb_build_object('n', n, 't', x->>'type', 'm', true)), n); n := (x->>'n')::int;
            x := jsonb_build_object('type', coalesce(x->>'type', ''), 'why', x->>'why', 'deal', dnd.deal(g.id, f.id, -n));
            insert into dnd.log (campaign_id, player_id, kind, text, dm_only, data) values (g.id, pid, 'hp', f.name || ' took ' || n || ' ' || (x->>'type') || ' damage from ' || (i.data->>'name') || (x->>'why') || ' (HP ' || (x->'deal'->>'was') || ' → ' || (x->'deal'->>'hp') || ').', true,
              jsonb_build_object('hit', (x->'deal') || jsonb_build_object('n', -n, 'from', pid, 'fight', g.fighting)));
            insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', (i.data->>'name') || ' adds ' || old || ' ' || (x->>'type') || ' damage to ' || coalesce(nullif(f.alias, ''), f.name) || '.');
          end loop;
        end loop;
      end if;
    end if;
  when 'curse' then -- the DM shows or hides a curse
    select * into it from dnd.item where id = (a->>'item')::uuid and campaign_id = g.id and dm ? 'curse'; if not found then raise exception 'That item has no curse.'; end if;
    if (a->>'on')::boolean then
      perform dnd.reveal_curse(g.id, it.id);
      insert into dnd.log (campaign_id, player_id, kind, text) select distinct g.id, player_id, 'loot', 'You learn that ' || (it.data->>'name') || ' is cursed.' from dnd.inv where item_id = it.id and player_id is not null;
    else
      update dnd.item set data = data - 'curse' where id = it.id returning * into it;
      update dnd.inv set data = it.data where item_id = it.id; update dnd.stock set data = it.data where item_id = it.id;
      update dnd.campaign set lib_rev = lib_rev + 1 where id = g.id;
    end if;
  when 'pack' then -- a bundle of loot the DM builds ahead of time
    if coalesce(a->>'id', '') = '' or coalesce(a->>'name', '') = '' then raise exception 'Give the pack a name.'; end if;
    if jsonb_typeof(a->'items') is distinct from 'array' or jsonb_array_length(a->'items') > 100 then raise exception 'That pack is too big.'; end if;
    x := jsonb_build_object('id', left(a->>'id', 40), 'name', left(a->>'name', 60), 'cp', greatest(0, least(100000000, coalesce((a->>'cp')::bigint, 0))), 'items', a->'items');
    update dnd.campaign set packs = case when exists (select 1 from jsonb_array_elements(packs) z where z->>'id' = x->>'id')
      then (select jsonb_agg(case when z->>'id' = x->>'id' then x else z end order by o) from jsonb_array_elements(packs) with ordinality as t(z, o))
      else packs || x end where id = g.id;
  when 'delpack' then update dnd.campaign set packs = (select coalesce(jsonb_agg(z order by o), '[]') from jsonb_array_elements(packs) with ordinality as t(z, o) where z->>'id' <> a->>'id') where id = g.id;
  when 'givepack' then -- to one player, or with nobody named: things to the party loot and coins split between everyone
    select z into x from jsonb_array_elements(g.packs) z where z->>'id' = a->>'id'; if not found then raise exception 'That pack is gone.'; end if;
    tid := (a->>'to')::uuid;
    if tid is not null then select * into q from dnd.player where id = tid and campaign_id = g.id; if not found then raise exception 'That player is gone.'; end if; end if;
    msg := '';
    for it.id, it.data, n in select t.id, coalesce(t.data, z->'data'), greatest(1, least(999, coalesce((z->>'qty')::int, 1))) from jsonb_array_elements(x->'items') with ordinality as r(z, o) left join dnd.item t on t.id = (z->>'item')::uuid and t.campaign_id = g.id order by o loop
      continue when coalesce(it.data->>'name', '') = '';
      perform dnd.put(g.id, tid, it.id, it.data, n);
      msg := concat_ws(', ', nullif(msg, ''), case when n > 1 then n || ' × ' else '' end || (it.data->>'name'));
    end loop;
    if msg <> '' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, tid, 'loot', coalesce(q.name, 'The party loot') || ' received ' || msg || '.'); end if;
    cost := (x->>'cp')::bigint;
    if cost > 0 then
      select count(*) into old from dnd.player where campaign_id = g.id;
      at_ := 0;
      for q in select z.* from dnd.player z where z.campaign_id = g.id and (tid is null or z.id = tid) order by z.ord loop
        n := case when tid is null then cost / old + case when at_ < cost % old then 1 else 0 end else cost end; at_ := at_ + 1;
        update dnd.player set cp = cp + n where id = q.id;
        insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, q.id, 'loot', q.name || ' received ' || dnd.coins(n) || '.');
      end loop;
    end if;
  when 'clearlog' then -- empties "What just happened" on the DM's screens; with "to" it puts back what was there
    update dnd.campaign set log_from = coalesce((a->>'to')::bigint, (select max(l.id) from dnd.log l where l.campaign_id = g.id), 0) where id = g.id;
  when 'say' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'say', left(coalesce(a->>'text', ''), 400));
  else raise exception 'The app does not know how to do that.';
  end case;

  delete from dnd.log where campaign_id = g.id and id < (select id from dnd.log where campaign_id = g.id order by id desc offset 1500 limit 1);
  update dnd.campaign set rev = rev + 1 where id = g.id returning * into g;
  -- Phones only hear "something changed" and fetch their own view, so the shared channel carries no secrets.
  begin perform realtime.send(jsonb_build_object('rev', g.rev), 'rev', 'dnd-' || g.topic, false); exception when others then null; end;
  if mapped then return public.dnd_map(code); end if;
  return public.dnd_state(code, lib) || case when act = 'newdmcode' then jsonb_build_object('newCode', code) when act = 'mapkey' and msg is not null then jsonb_build_object('mapKey', msg) else '{}' end;
end $$;

-- Adds to a matching stack when there is one.
create function dnd.put(gid uuid, pid uuid, iid uuid, d jsonb, n int) returns void language plpgsql set search_path = '' as $$
begin
  update dnd.inv set qty = qty + n where id = (select id from dnd.inv where campaign_id = gid and player_id is not distinct from pid and item_id is not distinct from iid and data = d and not worn and not attuned and note = '' limit 1);
  if not found then insert into dnd.inv (campaign_id, player_id, item_id, data, qty) values (gid, pid, iid, d, n); end if;
end $$;

create function dnd.last_ord(gid uuid) returns int language sql volatile set search_path = '' as $$ select coalesce(max(ord), 0) + 1 from dnd.foe where campaign_id = gid $$;
-- "Goblin", then "Goblin 2", with the first one becoming "Goblin 1".
create function dnd.numbered(gid uuid, base text) returns text language plpgsql set search_path = '' as $$
declare n int; top int;
begin
  select count(*), coalesce(max(substring(name from ' (\d+)$')::int), 0) into n, top from dnd.foe where campaign_id = gid and kind <> 'player' and (lower(name) = lower(base) or (lower(left(name, length(base) + 1)) = lower(base) || ' ' and substr(name, length(base) + 2) ~ '^\d{1,6}$'));
  if n = 0 then return base; end if;
  if exists (select 1 from dnd.foe where campaign_id = gid and kind <> 'player' and lower(name) = lower(base)) then update dnd.foe set name = base || ' 1' where campaign_id = gid and kind <> 'player' and lower(name) = lower(base); top := greatest(top, 1); end if;
  return base || ' ' || (top + 1);
end $$;

revoke all on all functions in schema dnd from public;
revoke all on function public.dnd_state(text, bigint), public.dnd_act(text, text, jsonb, bigint) from public;
grant execute on function public.dnd_state(text, bigint), public.dnd_act(text, text, jsonb, bigint) to anon, authenticated;

-- Boosts one character gives another, such as Bardic Inspiration. Each sits in the receiver's "used" list as
-- "buff:kind": "giver's id|giver's name|die", so only that player and the DM see it, and a long rest clears it.
create function public.dnd_buff(code text, a jsonb, lib bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare g dnd.campaign; me dnd.player; giver dnd.player; q dnd.player; dm boolean; k text := a->>'kind'; die text;
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code); dm := found;
  if not dm then
    select * into me from dnd.player z where dnd.tidy(z.code) = dnd.tidy(dnd_buff.code);
    if not found then raise exception 'That code does not match a campaign.' using errcode = 'P0001', hint = 'code'; end if;
  end if;
  select * into g from dnd.campaign where id = coalesce(g.id, me.campaign_id) for update;
  if k is null or k not in ('bardic', 'bless', 'guidance', 'help') then raise exception 'The app does not know that boost.'; end if;
  select * into giver from dnd.player where id = case when dm then (a->>'player')::uuid else me.id end and campaign_id = g.id;
  if not found then raise exception 'Pick a player first.'; end if;
  if (a->>'off')::boolean then -- everything of this kind that this character handed out ends
    update dnd.player set used = used - ('buff:' || k) where campaign_id = g.id and used->>('buff:' || k) like giver.id || '|%';
  else
    select * into q from dnd.player where id = (a->>'to')::uuid and campaign_id = g.id; if not found then raise exception 'That player is gone.'; end if;
    die := case when k = 'help' then '' when k = 'bardic' and a->>'die' in ('d6', 'd8', 'd10', 'd12') then a->>'die' when k = 'bardic' then 'd6' else 'd4' end;
    update dnd.player set used = used || jsonb_build_object('buff:' || k, giver.id || '|' || replace(giver.name, '|', ' ') || '|' || die) where id = q.id;
    if q.id <> giver.id then
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, q.id, 'buff', giver.name || case k when 'bardic' then ' gave you Bardic Inspiration (' || die || ').' when 'bless' then ' blessed you.' when 'guidance' then ' gave you Guidance.' else ' is helping you. You have Advantage.' end);
    end if;
  end if;
  update dnd.campaign set rev = rev + 1 where id = g.id returning * into g;
  begin perform realtime.send(jsonb_build_object('rev', g.rev), 'rev', 'dnd-' || g.topic, false); exception when others then null; end;
  return public.dnd_state(code, lib);
end $$;

-- Help lasts until the helper's next turn starts.
create function dnd.end_help() returns trigger language plpgsql set search_path = '' as $$
begin
  update dnd.player set used = used - 'buff:help' where campaign_id = new.id and used->>'buff:help' like (select f.player_id from dnd.foe f where f.id = new.turn) || '|%';
  return new;
end $$;
create trigger end_help after update of turn on dnd.campaign for each row when (new.turn is distinct from old.turn and new.turn is not null) execute function dnd.end_help();

revoke all on function dnd.end_help() from public;
revoke all on function public.dnd_buff(text, jsonb, bigint) from public;
grant execute on function public.dnd_buff(text, jsonb, bigint) to anon, authenticated;

-- A player's roll landing on the tracker: damage or healing on the targets they picked, and marks such as Faerie Fire.
-- Players may only reach creatures they can see in a running fight, never more than 1000 at a time, and every change
-- is written where the DM sees it, with the hit points before and after. A mark is a condition: "name" or "name:caster".
create function public.dnd_hit(code text, a jsonb, lib bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare g dnd.campaign; me dnd.player; giver dnd.player; q dnd.player; f dnd.foe; dm boolean; x jsonb; v text;
  n int; soak int; old int; mark text := a->>'mark'; tag text; heal boolean := coalesce((a->>'heal')::boolean, false); buffer boolean := coalesce((a->>'temp')::boolean, false); what text; shown text; msg text; why text;
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code); dm := found;
  if not dm then
    select * into me from dnd.player z where dnd.tidy(z.code) = dnd.tidy(dnd_hit.code);
    if not found then raise exception 'That code does not match a campaign.' using errcode = 'P0001', hint = 'code'; end if;
  end if;
  select * into g from dnd.campaign where id = coalesce(g.id, me.campaign_id) for update;
  select * into giver from dnd.player where id = case when dm then (a->>'player')::uuid else me.id end and campaign_id = g.id;
  if not found then raise exception 'Pick a player first.'; end if;
  if length(a::text) > 12000 or jsonb_array_length(coalesce(a->'hits', '[]')) > 30 or jsonb_array_length(coalesce(a->'on', '[]')) > 30 or jsonb_array_length(coalesce(a->'spent', '[]')) > 30 then raise exception 'That is too many at once.'; end if;
  if mark is not null and mark not in ('faerie-fire', 'bane', 'guiding-bolt') then raise exception 'The app does not know that mark.'; end if;
  what := coalesce(' with ' || nullif(left(a->>'what', 60), ''), '');

  if (a->>'off')::boolean then -- this caster stopped holding their marks
    update dnd.foe z set conditions = (select coalesce(jsonb_agg(c), '[]') from jsonb_array_elements_text(z.conditions) c where c not like '%:' || giver.id) where z.campaign_id = g.id;
    update dnd.player z set conditions = (select coalesce(jsonb_agg(c), '[]') from jsonb_array_elements_text(z.conditions) c where c not like '%:' || giver.id) where z.campaign_id = g.id;
  end if;
  -- Guiding Bolt is used up by the next attack on its target.
  update dnd.foe z set conditions = z.conditions - 'guiding-bolt' where z.campaign_id = g.id and coalesce(a->'spent', '[]') ? z.id::text and (dm or (g.fighting and not z.hidden));

  for x in select * from jsonb_array_elements(coalesce(a->'hits', '[]')) loop
    n := (x->>'by')::int; if n is null or n < 1 or n > 1000 then raise exception 'Enter an amount from 1 to 1000.'; end if;
    select * into q from dnd.player where id = (x->>'id')::uuid and campaign_id = g.id;
    if buffer then -- temporary hit points, such as Mantle of Inspiration, only ever go to players and do not stack
      if q.id is null then raise exception 'Only players can be given temporary HP.'; end if;
      update dnd.player set temp = greatest(temp, n) where id = q.id;
      soak := 0;
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, q.id, case when q.id = giver.id then 'self' else 'hp' end, q.name || ' received ' || n || ' temporary HP from ' || giver.name || what || '.');
    elsif q.id is not null then
      old := q.hp;
      if heal then
        update dnd.player set hp = least(max_hp, hp + n), deaths = '{"ok":0,"bad":0}' where id = q.id returning * into q;
        msg := q.name || ' regained ' || (q.hp - old) || ' HP from ' || giver.name || '.';
      else
        soak := least(q.temp, n);
        update dnd.player set temp = temp - soak, hp = greatest(0, hp - n + soak) where id = q.id returning * into q;
        msg := q.name || ' took ' || n || ' damage from ' || giver.name || case when q.hp = 0 and old > 0 then ' and is down at 0 HP.' else '.' end;
        if q.hp > 0 and q.conditions ? 'concentrating' then msg := msg || ' Concentration save, DC ' || least(30, greatest(10, n / 2)) || '.';
          update dnd.player set used = used || jsonb_build_object('conc', left(concat_ws(',', used->>'conc', least(30, greatest(10, n / 2))), 60)) where id = q.id; end if;
        if q.hp = 0 and q.conditions ? 'concentrating' then update dnd.player set conditions = conditions - 'concentrating', used = used - 'conc' where id = q.id; msg := msg || ' Concentration ends.'; end if;
      end if;
      insert into dnd.log (campaign_id, player_id, kind, text, data) values (g.id, q.id, case when q.id = giver.id then 'self' else 'hp' end, msg,
        jsonb_build_object('hit', jsonb_build_object('to', q.id, 'player', true, 'name', q.name, 'n', case when heal then n else -n end, 'dhp', q.hp - old, 'dtemp', case when heal then 0 else -soak end, 'from', giver.id, 'what', a->>'what', 'fight', g.fighting)));
    else
      select * into f from dnd.foe z where z.id = (x->>'id')::uuid and z.campaign_id = g.id and z.kind = 'monster' and (dm or (g.fighting and not z.hidden));
      if not found then raise exception 'That target is not in the fight.'; end if;
      why := '';
      if not heal then x := dnd.guarded(f.guard, f.conditions, x->'parts', n); n := (x->>'n')::int; why := x->>'why'; end if;
      if heal then update dnd.foe set hp = least(greatest(hp, max_hp), hp + n) where id = f.id returning hp into old;
      else soak := least(f.temp, n); update dnd.foe set temp = temp - soak, hp = hp - n + soak where id = f.id returning hp into old; end if;
      insert into dnd.log (campaign_id, player_id, kind, text, dm_only, data) values (g.id, giver.id, 'roll', giver.name || case when heal then ' healed ' else ' hit ' end || f.name || ' for ' || n || what || why || ' (HP ' || f.hp || ' → ' || old || ').', true,
        jsonb_build_object('hit', jsonb_build_object('to', f.id, 'player', false, 'name', f.name, 'n', case when heal then n else -n end, 'dhp', old - f.hp, 'dtemp', case when heal then 0 else -soak end, 'from', giver.id, 'what', a->>'what', 'fight', g.fighting)));
    end if;
  end loop;

  if mark is not null then
    tag := case when mark = 'guiding-bolt' then mark else mark || ':' || giver.id end;
    for v in select * from jsonb_array_elements_text(coalesce(a->'on', '[]')) loop
      msg := case mark when 'faerie-fire' then ' is lit by Faerie Fire. Attacks against it have Advantage.' when 'guiding-bolt' then ' is marked by Guiding Bolt. The next attack against it has Advantage.' else ' is under Bane, and takes a d4 off its attacks and saves.' end;
      select * into q from dnd.player where id = v::uuid and campaign_id = g.id;
      if found then
        update dnd.player set conditions = (conditions - tag) || to_jsonb(tag) where id = q.id;
        insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, q.id, 'buff', q.name || replace(replace(replace(msg, ' it ', ' you '), ' it.', ' you.'), ' its ', ' your '));
      else
        select * into f from dnd.foe z where z.id = v::uuid and z.campaign_id = g.id and z.kind = 'monster' and (dm or (g.fighting and not z.hidden));
        if not found then raise exception 'That target is not in the fight.'; end if;
        update dnd.foe set conditions = (conditions - tag) || to_jsonb(tag) where id = f.id;
        shown := case when f.alias <> '' then f.alias else f.name end;
        insert into dnd.log (campaign_id, kind, text) values (g.id, 'buff', shown || msg);
      end if;
    end loop;
  end if;

  update dnd.campaign set rev = rev + 1 where id = g.id returning * into g;
  begin perform realtime.send(jsonb_build_object('rev', g.rev), 'rev', 'dnd-' || g.topic, false); exception when others then null; end;
  return public.dnd_state(code, lib);
end $$;

-- Marks held by concentration go when the caster loses it.
create function dnd.end_marks() returns trigger language plpgsql set search_path = '' as $$
begin
  update dnd.foe z set conditions = (select coalesce(jsonb_agg(c), '[]') from jsonb_array_elements_text(z.conditions) c where c not like '%:' || new.id) where z.campaign_id = new.campaign_id;
  update dnd.player z set conditions = (select coalesce(jsonb_agg(c), '[]') from jsonb_array_elements_text(z.conditions) c where c not like '%:' || new.id) where z.campaign_id = new.campaign_id and z.id <> new.id;
  return new;
end $$;
create trigger end_marks after update of conditions on dnd.player for each row when (old.conditions ? 'concentrating' and not new.conditions ? 'concentrating') execute function dnd.end_marks();

revoke all on function dnd.end_marks() from public;
revoke all on function public.dnd_hit(text, jsonb, bigint) from public;
grant execute on function public.dnd_hit(text, jsonb, bigint) to anon, authenticated;

-- What the 3D map on the DM's computer follows: the board, the turn, everyone's health, and what each character has equipped, so its
-- figures wear and hold the same. It never gets codes, sheets, the rest of a bag, notes or money. It asks often, so it passes the last "rev" it saw, and gets only that number back when nothing changed.
create function public.dnd_map(key text, rev bigint default -1) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g dnd.campaign;
begin
  select * into g from dnd.campaign c where c.map_hash = dnd.hash(key);
  if not found then raise exception 'That map key does not match a campaign. Make a new one in the app, under Campaign.' using errcode = 'P0001', hint = 'code'; end if;
  if g.map_seen is null or g.map_seen < now() - interval '30 seconds' then update dnd.campaign c set map_seen = now() where c.id = g.id; end if;
  if g.rev = dnd_map.rev then return jsonb_build_object('rev', g.rev); end if;
  return jsonb_build_object('campaign', g.name, 'topic', g.topic, 'rev', g.rev, 'round', g.round, 'turn', g.turn, 'fighting', g.fighting, 'area', g.area->>'id',
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'hp', p.hp, 'max_hp', p.max_hp, 'temp', p.temp, 'conditions', p.conditions,
        'gear', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('base', i.data->>'base', 'kind', i.data->>'kind', 'name', left(i.data->>'name', 80))) order by i.ord), '[]') from dnd.inv i where i.player_id = p.id and i.worn)) order by p.ord), '[]') from dnd.player p where p.campaign_id = g.id),
    'foes', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'player_id', f.player_id, 'name', f.name, 'alias', f.alias, 'hidden', f.hidden, 'init', f.init,
        'hp', coalesce(p.hp, f.hp), 'max_hp', coalesce(p.max_hp, f.max_hp), 'temp', coalesce(p.temp, f.temp), 'conditions', coalesce(p.conditions, f.conditions)) order by f.ord), '[]')
      from dnd.foe f left join dnd.player p on p.id = f.player_id where f.campaign_id = g.id));
end $$;

-- An area attack belongs to the turn it was placed in, so the next one never starts with old targets ticked.
create function dnd.end_area() returns trigger language plpgsql set search_path = '' as $$ begin new.area := null; return new; end $$;
create trigger end_area before update of turn, fighting on dnd.campaign for each row when (new.turn is distinct from old.turn or not new.fighting and old.fighting) execute function dnd.end_area();

revoke all on function dnd.end_area() from public;
revoke all on function public.dnd_map(text, bigint) from public;
grant execute on function public.dnd_map(text, bigint) to anon, authenticated;

-- Backups of a whole campaign, for the DM alone. The database makes one each night that something changed and one before each
-- fight, the DM can make more, and a restore keeps a copy of what it replaces. They hold every secret the campaign has.
create table dnd.backup (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade, at timestamptz not null default now(),
  why text not null check (why in ('daily', 'fight', 'asked', 'restore')), rev bigint not null, -- rev is the campaign's when it was made, so an unchanged campaign is not copied again
  info jsonb not null, data jsonb not null); -- info is what the list shows, so the list never has to open the backups themselves
create index on dnd.backup (campaign_id, at desc);
alter table dnd.backup enable row level security;

-- Everything a campaign holds. Codes that open the DM's side and the map are left out, and so is the log, which is only a record.
create function dnd.picture(gid uuid) returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_build_object('app', 'player-companion', 'v', 1, 'id', g.id, 'at', now(), 'log', (select coalesce(max(l.id), 0) from dnd.log l where l.campaign_id = g.id),
    'campaign', to_jsonb(g) - array['id', 'dm_hash', 'map_hash', 'map_seen', 'topic', 'rev', 'lib_rev'],
    'player', (select coalesce(jsonb_agg(to_jsonb(z) order by z.ord), '[]') from dnd.player z where z.campaign_id = g.id),
    'item', (select coalesce(jsonb_agg(to_jsonb(z)), '[]') from dnd.item z where z.campaign_id = g.id),
    'inv', (select coalesce(jsonb_agg(to_jsonb(z) order by z.ord), '[]') from dnd.inv z where z.campaign_id = g.id),
    'shop', (select coalesce(jsonb_agg(to_jsonb(z) order by z.ord), '[]') from dnd.shop z where z.campaign_id = g.id),
    'stock', (select coalesce(jsonb_agg(to_jsonb(z) order by z.ord), '[]') from dnd.stock z join dnd.shop y on y.id = z.shop_id where y.campaign_id = g.id),
    'foe', (select coalesce(jsonb_agg(to_jsonb(z) order by z.ord), '[]') from dnd.foe z where z.campaign_id = g.id),
    'saved', (select coalesce(jsonb_agg(to_jsonb(z)), '[]') from dnd.saved z where z.campaign_id = g.id))
  from dnd.campaign g where g.id = gid $$;

create function dnd.back_up(gid uuid, reason text) returns uuid language plpgsql set search_path = '' as $$
declare d jsonb; r bigint; bid uuid;
begin
  select rev into r from dnd.campaign where id = gid for update; -- so nothing moves halfway through
  d := dnd.picture(gid);
  insert into dnd.backup (campaign_id, why, rev, info, data) values (gid, reason, r, jsonb_build_object('fighting', d->'campaign'->'fighting', 'items', jsonb_array_length(d->'item'), 'shops', jsonb_array_length(d->'shop'),
    'foes', (select count(*) from jsonb_array_elements(d->'foe') z where z->>'kind' = 'monster'),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p->'id', 'name', p->'name', 'line', p->'line', 'hp', p->'hp', 'max_hp', p->'max_hp', 'cp', p->'cp', 'things', (select count(*) from jsonb_array_elements(d->'inv') i where i->>'player_id' = p->>'id'))), '[]') from jsonb_array_elements(d->'player') p)), d)
    returning id into bid;
  -- 14 stay: 7 nightly ones and 7 of the rest, so an evening with many fights never pushes out last week.
  delete from dnd.backup where id in (select z.id from (select b.id, row_number() over (partition by b.why = 'daily' order by b.at desc, b.id = bid desc) n from dnd.backup b where b.campaign_id = gid) z where z.n > 7);
  return bid;
end $$;

create function dnd.daily_backup() returns void language plpgsql set search_path = '' as $$
declare g uuid;
begin
  for g in select c.id from dnd.campaign c where c.rev is distinct from (select b.rev from dnd.backup b where b.campaign_id = c.id order by b.at desc limit 1) loop perform dnd.back_up(g, 'daily'); end loop;
end $$;

-- Runs before the change that opens a fight, so the backup holds the table as it was. A backup that fails never stops the fight.
create function dnd.backup_fight() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.rev is distinct from (select b.rev from dnd.backup b where b.campaign_id = old.id order by b.at desc limit 1)
    and not exists (select 1 from dnd.backup b where b.campaign_id = old.id and b.why = 'fight' and b.at > now() - interval '5 minutes') then -- hiding and showing the board is not a new fight
    begin perform dnd.back_up(old.id, 'fight');
    exception when others then insert into dnd.log (campaign_id, kind, text, dm_only) values (old.id, 'say', 'The backup before this fight did not save.', true); end;
  end if;
  return new;
end $$;
create trigger backup_fight before update of fighting on dnd.campaign for each row when (new.fighting and not old.fighting and old.turn is null) execute function dnd.backup_fight();

-- Writes rows from a backup into one table. Columns the backup does not know, because they are newer than it, keep their defaults.
create function dnd.put_back(t text, r jsonb) returns void language plpgsql set search_path = '' as $$
declare cols text; sets text;
begin
  select string_agg(quote_ident(attname), ', '), string_agg(format('%1$I = excluded.%1$I', attname), ', ') into cols, sets
    from pg_catalog.pg_attribute where attrelid = ('dnd.' || quote_ident(t))::regclass and attnum > 0 and not attisdropped and r->0 ? attname;
  if cols is null then return; end if;
  execute format('insert into dnd.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::dnd.%1$I, $1)', t, cols) || case when t = 'player' then ' on conflict (id) do update set ' || sets else '' end using r;
end $$;

-- Puts a campaign, or one of its players, back the way a backup has it. Codes in use now stay in use.
create function dnd.restore(gid uuid, d jsonb, who uuid) returns void language plpgsql set search_path = '' as $$
declare c dnd.campaign; t text; r jsonb; mine jsonb := jsonb_build_object('campaign_id', gid);
begin
  if d->>'app' is distinct from 'player-companion' or d->>'v' is distinct from '1' or jsonb_typeof(d->'campaign') is distinct from 'object' then raise exception 'That is not a backup from this app.'; end if;
  foreach t in array array['player', 'item', 'inv', 'shop', 'stock', 'foe', 'saved'] loop if jsonb_typeof(d->t) is distinct from 'array' then raise exception 'That is not a backup from this app.'; end if; end loop;
  if exists (select 1 from jsonb_array_elements(d->'player') z join dnd.player p on p.id = (z->>'id')::uuid where p.campaign_id <> gid) then raise exception 'That backup belongs to another campaign.'; end if;
  if who is not null and not exists (select 1 from jsonb_array_elements(d->'player') z where z->>'id' = who::text) then raise exception 'That player is not in this backup.'; end if;

  if who is null then
    delete from dnd.foe where campaign_id = gid; delete from dnd.inv where campaign_id = gid; delete from dnd.shop where campaign_id = gid; delete from dnd.saved where campaign_id = gid; delete from dnd.item where campaign_id = gid;
    delete from dnd.player where campaign_id = gid and not exists (select 1 from jsonb_array_elements(d->'player') z where z->>'id' = dnd.player.id::text);
    -- A new column on the campaign has to be named here to come back. The rest of the tables look after themselves.
    select * into c from dnd.campaign where id = gid; c := jsonb_populate_record(c, d->'campaign');
    update dnd.campaign set name = c.name, round = c.round, turn = c.turn, fighting = c.fighting, self_serve = c.self_serve, loot = c.loot, packs = c.packs where id = gid;
    update dnd.campaign set area = c.area where id = gid; -- by itself, because a new turn clears it
  else delete from dnd.inv where campaign_id = gid and player_id = who; end if;

  select jsonb_agg(z || mine || jsonb_build_object('code', coalesce(p.code, case when exists (select 1 from dnd.player o where o.code = z->>'code') then dnd.new_code(8) else z->>'code' end), 'seen_at', p.seen_at)) into r
    from jsonb_array_elements(d->'player') z left join dnd.player p on p.id = (z->>'id')::uuid where who is null or z->>'id' = who::text;
  perform dnd.put_back('player', r);
  if who is null then perform dnd.put_back('item', (select jsonb_agg(z || mine) from jsonb_array_elements(d->'item') z)); end if;
  -- One player's things follow the library as it is now, so anything learned since stays known.
  select jsonb_agg(z || mine || jsonb_build_object('item_id', i.id, 'data', coalesce(i.data, z->'data'), 'id', case when exists (select 1 from dnd.inv o where o.id = (z->>'id')::uuid) then gen_random_uuid() else (z->>'id')::uuid end)) into r
    from jsonb_array_elements(d->'inv') z left join dnd.item i on i.id = (z->>'item_id')::uuid and i.campaign_id = gid
    where (who is null and (z->>'player_id' is null or exists (select 1 from dnd.player p where p.id = (z->>'player_id')::uuid and p.campaign_id = gid))) or z->>'player_id' = who::text;
  perform dnd.put_back('inv', r);
  if who is null then
    perform dnd.put_back('shop', (select jsonb_agg(z || mine) from jsonb_array_elements(d->'shop') z));
    perform dnd.put_back('stock', (select jsonb_agg(z || jsonb_build_object('item_id', i.id)) from jsonb_array_elements(d->'stock') z join dnd.shop s on s.id = (z->>'shop_id')::uuid and s.campaign_id = gid left join dnd.item i on i.id = (z->>'item_id')::uuid and i.campaign_id = gid));
    perform dnd.put_back('foe', (select jsonb_agg(z || mine) from jsonb_array_elements(d->'foe') z where z->>'player_id' is null or exists (select 1 from dnd.player p where p.id = (z->>'player_id')::uuid and p.campaign_id = gid)));
    perform dnd.put_back('saved', (select jsonb_agg(z || mine) from jsonb_array_elements(d->'saved') z));
  end if;
  -- Hits since the backup never happened now, so the log must not offer to change or settle them.
  update dnd.log set data = data - array['hit', 'miss', 'ask'] where campaign_id = gid and id > (d->>'log')::bigint and data is not null and (who is null or data->'hit'->>'to' = who::text);
end $$;

-- The DM's way to all of it. "do" is list, save, get (a backup, or without an id the campaign as it is now) or restore (from an id, or from a file's own data).
create function public.dnd_backup(code text, a jsonb default '{}', lib bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g dnd.campaign; d jsonb; who uuid := (a->>'player')::uuid; safe uuid; act text := coalesce(a->>'do', 'list'); r jsonb := '{}';
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code) for update;
  if not found then
    if exists (select 1 from dnd.player p where dnd.tidy(p.code) = dnd.tidy(dnd_backup.code)) or exists (select 1 from dnd.campaign c where c.map_hash = dnd.hash(dnd_backup.code)) then raise exception 'Only the DM can do that.'; end if;
    raise exception 'That code does not match a campaign.' using errcode = 'P0001', hint = 'code';
  end if;
  if length(a::text) > 8000000 then raise exception 'That file is too big to be a backup.'; end if;
  if a ? 'id' then select b.data into d from dnd.backup b where b.id = (a->>'id')::uuid and b.campaign_id = g.id; if not found then raise exception 'That backup is gone.'; end if; end if;
  case act
  when 'list' then null;
  when 'save' then perform dnd.back_up(g.id, 'asked');
  when 'get' then return jsonb_build_object('data', coalesce(d, dnd.picture(g.id)));
  when 'restore' then
    d := coalesce(d, a->'data'); safe := dnd.back_up(g.id, 'restore');
    begin perform dnd.restore(g.id, d, who);
    exception when raise_exception then raise; when others then raise exception 'That backup could not be read. Nothing was changed.'; end;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, who, 'say', coalesce((select p.name from dnd.player p where p.id = who), 'The campaign') || ' was put back to an earlier backup.');
    update dnd.campaign set rev = rev + 1, lib_rev = lib_rev + 1 where id = g.id returning * into g;
    begin perform realtime.send(jsonb_build_object('rev', g.rev), 'rev', 'dnd-' || g.topic, false); exception when others then null; end;
    r := jsonb_build_object('safe', safe, 'state', public.dnd_state(code, lib));
  else raise exception 'The app does not know how to do that.';
  end case;
  return r || jsonb_build_object('backups', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'at', b.at, 'why', b.why) || b.info order by b.at desc), '[]') from dnd.backup b where b.campaign_id = g.id));
end $$;

revoke all on function dnd.picture(uuid), dnd.back_up(uuid, text), dnd.daily_backup(), dnd.backup_fight(), dnd.put_back(text, jsonb), dnd.restore(uuid, jsonb, uuid) from public;
revoke all on function public.dnd_backup(text, jsonb, bigint) from public;
grant execute on function public.dnd_backup(text, jsonb, bigint) to anon, authenticated;
-- Every night at 12:00 UTC, which is early morning in the US.
do $$ begin if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then perform cron.schedule('dnd-daily-backup', '0 12 * * *', 'select dnd.daily_backup()'); end if; end $$;

-- Every line of a fight notes its round and whose turn it was, for the exported breakdown.
create function dnd.log_when() returns trigger language plpgsql set search_path = '' as $$
begin
  select c.round, (select f.name from dnd.foe f where f.id = c.turn) into new.round, new.turn from dnd.campaign c where c.id = new.campaign_id and c.fighting;
  return new;
end $$;
create trigger log_when before insert on dnd.log for each row execute function dnd.log_when();

-- One whole fight for the DM to export: the one that ended with line "log", or else the one going on now, or else the last one.
create function public.dnd_fight(code text, a jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare g dnd.campaign; last bigint; first bigint;
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code); if not found then raise exception 'Only the DM can do that.'; end if;
  if a ? 'log' or not g.fighting then
    select max(l.id) into last from dnd.log l where l.campaign_id = g.id and l.data ? 'recap' and (not a ? 'log' or l.id = (a->>'log')::bigint);
    if last is null then raise exception 'There is no fight to export yet.'; end if;
  end if;
  select coalesce(max(l.id), 0) into first from dnd.log l where l.campaign_id = g.id and l.kind = 'turn' and l.text = 'The fight is over.' and (last is null or l.id < last);
  select coalesce(min(l.id), first + 1) into first from dnd.log l where l.campaign_id = g.id and l.id > first and (last is null or l.id < last) and l.kind = 'turn' and l.text in ('Roll initiative!', 'A fight begins.');
  return jsonb_build_object('lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'player', l.player_id, 'kind', l.kind, 'text', l.text, 'data', l.data, 'round', l.round, 'turn', l.turn) order by l.id), '[]')
    from dnd.log l where l.campaign_id = g.id and l.id >= first and (last is null or l.id <= last)));
end $$;
revoke all on function dnd.log_when() from public;
revoke all on function public.dnd_fight(text, jsonb) from public;
grant execute on function public.dnd_fight(text, jsonb) to anon, authenticated;
