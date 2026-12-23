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
  self_serve boolean not null default false); -- whether players may add gold and items to their own bags
create table dnd.player (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  name text not null, code text not null unique, line text not null default '',
  ac int not null default 10, max_hp int not null default 10, hp int not null default 10, temp int not null default 0,
  init_bonus int not null default 0, pp int not null default 10, speed int not null default 30, cp bigint not null default 0 check (cp >= 0),
  conditions jsonb not null default '[]', used jsonb not null default '{}', deaths jsonb not null default '{"ok":0,"bad":0}',
  sheet jsonb, ord serial, seen_at timestamptz);
-- The table's own items. "data" is what a player may read; "dm" never leaves the DM's screen.
create table dnd.item (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  data jsonb not null, dm jsonb not null default '{}');
-- A null player means the party's shared stash.
create table dnd.inv (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  player_id uuid references dnd.player on delete cascade, item_id uuid references dnd.item on delete set null, data jsonb not null,
  qty int not null default 1 check (qty > 0), worn boolean not null default false, attuned boolean not null default false, note text not null default '', ord bigserial);
create table dnd.shop (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  name text not null, blurb text not null default '', open boolean not null default false, ord serial);
create table dnd.stock (
  id uuid primary key default gen_random_uuid(), shop_id uuid not null references dnd.shop on delete cascade, item_id uuid references dnd.item on delete set null,
  data jsonb not null, price bigint not null check (price >= 0), qty int check (qty >= 0), ord serial);
create table dnd.foe (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  kind text not null check (kind in ('monster', 'player', 'lair')), player_id uuid references dnd.player on delete cascade,
  name text not null, alias text not null default '', hidden boolean not null default false,
  ac int not null default 10, max_hp int not null default 1, hp int not null default 1, temp int not null default 0,
  init int, init_bonus int not null default 0, conditions jsonb not null default '[]', notes text not null default '', ref text not null default '', data jsonb, ord serial,
  unique (campaign_id, player_id));
create table dnd.saved (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references dnd.campaign on delete cascade,
  name text not null, foes jsonb not null, unique (campaign_id, name));
create table dnd.log (
  id bigserial primary key, campaign_id uuid not null references dnd.campaign on delete cascade, at timestamptz not null default now(),
  player_id uuid references dnd.player on delete cascade, kind text not null, text text not null, dm_only boolean not null default false);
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
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'blurb', s.blurb, 'open', s.open,
        'stock', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'item', case when dm then k.item_id end, 'data', k.data, 'price', k.price, 'qty', k.qty) order by k.ord), '[]') from dnd.stock k where k.shop_id = s.id)) order by s.ord), '[]')
        from dnd.shop s where s.campaign_id = g.id and (dm or s.open)),
    'foes', (select coalesce(jsonb_agg(case when dm then to_jsonb(f) - 'campaign_id'
        else jsonb_build_object('id', f.id, 'kind', f.kind, 'player_id', f.player_id, 'name', case when f.kind = 'monster' and f.alias <> '' then f.alias else f.name end, 'init', f.init, 'conditions', f.conditions,
          'state', case when f.kind <> 'monster' then '' when f.hp <= 0 then 'down' when f.hp * 2 <= f.max_hp then 'bloodied' when f.hp < f.max_hp then 'hurt' else 'fresh' end) end
        order by f.init desc nulls last, f.init_bonus desc, f.ord), '[]') from dnd.foe f where f.campaign_id = g.id and (dm or (g.fighting and not f.hidden))),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'player', l.player_id, 'kind', l.kind, 'text', l.text) order by l.id desc), '[]')
        from (select * from dnd.log l where l.campaign_id = g.id and (dm or (not l.dm_only and (l.player_id is null or l.player_id = me.id))) order by l.id desc limit case when dm then 120 else 30 end) l))
    || case when dm then jsonb_build_object('saved', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'foes', v.foes) order by v.name), '[]') from dnd.saved v where v.campaign_id = g.id)) else '{}' end
    || case when dm and lib is distinct from g.lib_rev then jsonb_build_object('library', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'data', t.data, 'dm', t.dm) order by t.data->>'name'), '[]') from dnd.item t where t.campaign_id = g.id)) else '{}' end;
end $$;

create function public.dnd_act(code text, act text, a jsonb default '{}', lib bigint default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  g dnd.campaign; me dnd.player; p dnd.player; q dnd.player; i dnd.inv; k dnd.stock; s dnd.shop; f dnd.foe; it dnd.item; x jsonb;
  dm boolean; pid uuid; n int; cost bigint; old int; soak int; tid uuid; msg text; order_ids uuid[]; at_ int; note_ text;
begin
  select * into g from dnd.campaign where dm_hash = dnd.hash(code); dm := found;
  if not dm then
    select * into me from dnd.player z where dnd.tidy(z.code) = dnd.tidy(dnd_act.code);
    if not found then raise exception 'That code does not match a campaign.' using errcode = 'P0001', hint = 'code'; end if;
  end if;
  if length(a::text) > (case when dm then 400000 else 60000 end) then raise exception 'That is too much to save at once.'; end if;
  -- One change at a time per campaign, so two taps can never spend the same coin or sell the same sword.
  select * into g from dnd.campaign where id = coalesce(g.id, me.campaign_id) for update;
  if not dm and act not in ('hp', 'temp', 'conditions', 'used', 'deaths', 'rest', 'money', 'pay', 'buy', 'give', 'drop', 'item', 'wear', 'add', 'stats', 'sheet', 'init', 'endturn', 'roll') then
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
        update dnd.foe set temp = temp - soak, hp = greatest(0, least(max_hp, hp + n + soak)) where id = f.id;
        insert into dnd.log (campaign_id, kind, text, dm_only) values (g.id, 'hp', f.name || case when n < 0 then ' took ' || -n || ' damage.' else ' healed ' || n || '.' end, true);
      end if;
    end if;
    if pid is not null then
      soak := case when n < 0 then least(p.temp, -n) else 0 end; old := p.hp;
      update dnd.player set temp = temp - soak, hp = greatest(0, least(max_hp, hp + n + soak)),
        deaths = case when n > 0 then '{"ok":0,"bad":0}'::jsonb else deaths end where id = pid returning * into p;
      msg := case when n < 0 then ' took ' || -n || ' damage' || case when soak > 0 then ' (' || soak || ' from temporary HP)' else '' end || case when p.hp = 0 and old > 0 then ' and is down at 0 HP.' else '.' end
        else ' regained ' || (p.hp - old) || ' HP.' end;
      if n < 0 and p.hp > 0 and p.conditions ? 'concentrating' then msg := msg || ' Concentration save, DC ' || least(30, greatest(10, -n / 2)) || '.'; end if;
      if p.hp = 0 and p.conditions ? 'concentrating' then update dnd.player set conditions = conditions - 'concentrating' where id = pid; msg := msg || ' Concentration ends.'; end if;
      insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, case when dm then 'hp' else 'self' end, p.name || msg);
    end if;
  when 'sethp' then -- also how the DM undoes a hit
    if a ? 'foe' then update dnd.foe set hp = greatest(0, least(max_hp, (a->>'hp')::int)), temp = greatest(0, coalesce((a->>'temp')::int, temp)) where id = (a->>'foe')::uuid and campaign_id = g.id;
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
    select k0.* into k from dnd.stock k0 join dnd.shop s0 on s0.id = k0.shop_id where k0.id = (a->>'stock')::uuid and s0.campaign_id = g.id and (dm or s0.open);
    if not found then raise exception 'That is no longer for sale.'; end if;
    if k.qty is not null and k.qty < n then raise exception '%', case when k.qty = 0 then 'That is sold out.' else 'Only ' || k.qty || ' left.' end; end if;
    cost := k.price * n; if p.cp < cost then raise exception 'That costs %, and % has %.', dnd.coins(cost), p.name, dnd.coins(p.cp); end if;
    update dnd.player set cp = cp - cost where id = pid; update dnd.stock set qty = qty - n where id = k.id;
    perform dnd.put(g.id, pid, k.item_id, k.data, n);
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'shop', p.name || ' bought ' || case when n > 1 then n || ' × ' else '' end || (k.data->>'name') || ' for ' || dnd.coins(cost) || '.');
  when 'add' then -- the DM hands something out, or a player writes down what they already own; no player means the stash
    if a ? 'item' then
      if not dm then raise exception 'Only the DM can do that.'; end if;
      select * into it from dnd.item where id = (a->>'item')::uuid and campaign_id = g.id; if not found then raise exception 'That item is gone.'; end if; x := it.data;
    else x := a->'data'; end if;
    if coalesce(x->>'name', '') = '' then raise exception 'Give it a name.'; end if;
    perform dnd.put(g.id, pid, it.id, x, n);
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, case when dm then 'loot' else 'self' end, coalesce(p.name, 'The party stash') || case when dm then ' received ' else ' added ' end || case when n > 1 then n || ' × ' else '' end || (x->>'name') || '.');
  when 'give', 'drop', 'item' then
    select * into i from dnd.inv where id = (a->>'inv')::uuid and campaign_id = g.id and (dm or player_id = me.id or (act = 'give' and player_id is null));
    if not found then raise exception 'That item has moved.'; end if; n := least(n, i.qty);
    if act = 'item' then
      if (a->>'attuned')::boolean and not i.attuned and (select count(*) from dnd.inv where player_id = i.player_id and attuned) >= 3 then raise exception 'Already attuned to three items. End one first.'; end if;
      update dnd.inv set worn = coalesce((a->>'worn')::boolean, worn), attuned = coalesce((a->>'attuned')::boolean, attuned), note = left(coalesce(a->>'note', note), 600) where id = i.id;
    else
      if act = 'give' then
        tid := (a->>'to')::uuid; if tid is not distinct from i.player_id then raise exception 'It is already there.'; end if;
        if tid is not null then select * into q from dnd.player where id = tid and campaign_id = g.id; if not found then raise exception 'That player is gone.'; end if; end if;
        perform dnd.put(g.id, tid, i.item_id, i.data, n);
      end if;
      if n = i.qty then delete from dnd.inv where id = i.id; else update dnd.inv set qty = qty - n where id = i.id; end if;
      select z.name into note_ from dnd.player z where z.id = coalesce(i.player_id, me.id);
      msg := case when n > 1 then n || ' × ' else '' end || (i.data->>'name');
      if act = 'drop' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, i.player_id, case when dm then 'loot' else 'self' end, case when i.player_id is null then msg || ' left the party stash.' when a->>'why' = 'used' then note_ || ' used ' || msg || '.' else note_ || ' no longer has ' || msg || '.' end);
      else
        insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, i.player_id, 'self', msg || ' went from ' || case when i.player_id is null then 'the party stash' else note_ end || ' to ' || coalesce(q.name, 'the party stash') || '.');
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
    update dnd.foe set name = q.name, init_bonus = q.init_bonus where player_id = pid;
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
      init_bonus = coalesce((a->>'init_bonus')::int, 0), pp = coalesce((a->>'pp')::int, 10), cp = greatest(0, coalesce((a->>'cp')::bigint, 0)),
      used = case when jsonb_typeof(a->'own') = 'array' and a->'own' <> '[]' then jsonb_build_object('own', a->'own') else '{}' end where id = p.id;
  when 'delplayer' then delete from dnd.player where id = pid;
  when 'newcode' then update dnd.player set code = dnd.new_code(8) where id = pid;
  when 'selfserve' then update dnd.campaign set self_serve = coalesce((a->>'on')::boolean, false) where id = g.id;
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
    if a ? 'id' then update dnd.shop set name = coalesce(nullif(left(a->>'name', 80), ''), name), blurb = left(coalesce(a->>'blurb', blurb), 400), open = coalesce((a->>'open')::boolean, open) where id = (a->>'id')::uuid and campaign_id = g.id returning * into s;
      if (a->>'open')::boolean then insert into dnd.log (campaign_id, kind, text) values (g.id, 'shop', s.name || ' is open for business.'); end if;
    else insert into dnd.shop (campaign_id, name, blurb) values (g.id, coalesce(nullif(left(a->>'name', 80), ''), 'New shop'), left(coalesce(a->>'blurb', ''), 400)); end if;
  when 'delshop' then delete from dnd.shop where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'stock' then
    if a ? 'id' then update dnd.stock k0 set price = coalesce((a->>'price')::bigint, k0.price), qty = case when a ? 'qty' then (a->>'qty')::int else k0.qty end from dnd.shop s0 where k0.id = (a->>'id')::uuid and s0.id = k0.shop_id and s0.campaign_id = g.id;
    else
      select * into s from dnd.shop where id = (a->>'shop')::uuid and campaign_id = g.id; if not found then raise exception 'That shop is gone.'; end if;
      for x in select * from jsonb_array_elements(a->'items') loop
        it := null; if x ? 'item' then select * into it from dnd.item where id = (x->>'item')::uuid and campaign_id = g.id; if not found then continue; end if; end if;
        if exists (select 1 from dnd.stock where shop_id = s.id and data->>'name' = coalesce(it.data, x->'data')->>'name') then continue; end if;
        insert into dnd.stock (shop_id, item_id, data, price, qty) values (s.id, it.id, coalesce(it.data, x->'data'), greatest(0, coalesce((x->>'price')::bigint, 0)), (x->>'qty')::int);
      end loop;
    end if;
  when 'delstock' then delete from dnd.stock k0 using dnd.shop s0 where k0.id = (a->>'id')::uuid and s0.id = k0.shop_id and s0.campaign_id = g.id;

  -- The fight --------------------------------------------------------------
  when 'foes' then -- add a list of creatures; numbered when a name repeats
    for x in select * from jsonb_array_elements(a->'list') loop
      note_ := left(coalesce(nullif(x->>'name', ''), 'Creature'), 80); old := 0;
      if coalesce(x->>'kind', 'monster') = 'monster' then
        select count(*), coalesce(max(substring(name from ' (\d+)$')::int), 0) into n, old from dnd.foe where campaign_id = g.id and kind = 'monster' and (name = note_ or (left(name, length(note_) + 1) = note_ || ' ' and substr(name, length(note_) + 2) ~ '^\d+$'));
        if n > 0 then
          if old = 0 then update dnd.foe set name = name || ' 1' where campaign_id = g.id and kind = 'monster' and name = note_; old := 1; end if;
          note_ := note_ || ' ' || (old + 1);
        end if;
      end if;
      insert into dnd.foe (campaign_id, kind, name, alias, hidden, ac, max_hp, hp, init, init_bonus, notes, ref, data)
      values (g.id, case when x->>'kind' = 'lair' then 'lair' else 'monster' end, note_, left(coalesce(x->>'alias', ''), 80), coalesce((x->>'hidden')::boolean, false), coalesce((x->>'ac')::int, 10), greatest(1, coalesce((x->>'max_hp')::int, 1)), greatest(0, coalesce((x->>'hp')::int, (x->>'max_hp')::int, 1)),
        (x->>'init')::int, coalesce((x->>'init_bonus')::int, 0), left(coalesce(x->>'notes', ''), 2000), left(coalesce(x->>'ref', ''), 120), nullif(x->'data', 'null'::jsonb));
    end loop;
  when 'party' then insert into dnd.foe (campaign_id, kind, player_id, name, init_bonus) select g.id, 'player', z.id, z.name, z.init_bonus from dnd.player z where z.campaign_id = g.id on conflict do nothing;
  when 'foe' then
    update dnd.foe set name = coalesce(nullif(left(a->>'name', 80), ''), name), alias = left(coalesce(a->>'alias', alias), 80), hidden = coalesce((a->>'hidden')::boolean, hidden), ac = coalesce((a->>'ac')::int, ac), max_hp = greatest(1, coalesce((a->>'max_hp')::int, max_hp)),
      hp = greatest(0, least(coalesce((a->>'max_hp')::int, max_hp), coalesce((a->>'hp')::int, hp))), init = case when a ? 'init' then (a->>'init')::int else init end, init_bonus = coalesce((a->>'init_bonus')::int, init_bonus), notes = left(coalesce(a->>'notes', notes), 2000)
      where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'rollinit' then -- creatures only; players roll their own
    update dnd.foe set init = 1 + floor(random() * 20)::int + init_bonus where campaign_id = g.id and kind = 'monster' and (init is null or (a->>'all')::boolean);
  when 'init' then
    update dnd.foe set init = greatest(-20, least(60, (a->>'total')::int)) where campaign_id = g.id and player_id = pid; if not found then raise exception 'You are not in a fight yet.'; end if;
    insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'self', p.name || ' has initiative ' || (a->>'total')::int || '.');
  when 'start' then
    update dnd.campaign set fighting = true, round = 1, turn = (select id from dnd.foe where campaign_id = g.id order by init desc nulls last, init_bonus desc, ord limit 1) where id = g.id returning turn into tid;
    update dnd.player z set used = z.used - 'turn' where z.campaign_id = g.id;
    insert into dnd.log (campaign_id, kind, text) values (g.id, 'turn', 'A fight begins.');
  when 'gather' then update dnd.campaign set fighting = true, round = 1, turn = null where id = g.id; -- opens the fight on the phones so players can enter initiative
    insert into dnd.foe (campaign_id, kind, player_id, name, init_bonus) select g.id, 'player', z.id, z.name, z.init_bonus from dnd.player z where z.campaign_id = g.id on conflict do nothing;
    insert into dnd.log (campaign_id, kind, text) values (g.id, 'turn', 'Roll initiative!');
  when 'next', 'back', 'endturn', 'goto' then
    select array_agg(z.id order by z.init desc nulls last, z.init_bonus desc, z.ord) into order_ids from dnd.foe z where z.campaign_id = g.id and (z.kind <> 'monster' or z.hp > 0 or z.id = g.turn);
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
  when 'delfoe' then
    if g.turn = (a->>'id')::uuid then
      select array_agg(z.id order by z.init desc nulls last, z.init_bonus desc, z.ord) into order_ids from dnd.foe z where z.campaign_id = g.id;
      at_ := array_position(order_ids, g.turn); update dnd.campaign set turn = nullif(order_ids[case when at_ = array_length(order_ids, 1) then 1 else at_ + 1 end], g.turn) where id = g.id;
    end if;
    delete from dnd.foe where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'end' then
    update dnd.campaign set fighting = false, turn = null, round = 1 where id = g.id; delete from dnd.foe where campaign_id = g.id and ((a->>'clear')::boolean or kind = 'player');
    update dnd.player z set used = z.used - 'turn' where z.campaign_id = g.id;
    insert into dnd.log (campaign_id, kind, text) values (g.id, 'turn', 'The fight is over.');
  when 'savefight' then
    insert into dnd.saved (campaign_id, name, foes) values (g.id, coalesce(nullif(left(a->>'name', 80), ''), 'Encounter'), coalesce(a->'foes', (select coalesce(jsonb_agg((to_jsonb(z) - 'campaign_id' - 'player_id' - 'id' - 'ord' - 'init' - 'hp' - 'temp' - 'conditions') || jsonb_build_object('name', regexp_replace(z.name, ' \d+$', '')) order by z.ord), '[]') from dnd.foe z where z.campaign_id = g.id and z.kind <> 'player')))
      on conflict (campaign_id, name) do update set foes = excluded.foes;
  when 'delsaved' then delete from dnd.saved where id = (a->>'id')::uuid and campaign_id = g.id;
  when 'roll' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'roll', p.name || ' ' || left(coalesce(a->>'text', ''), 160));
  when 'say' then insert into dnd.log (campaign_id, player_id, kind, text) values (g.id, pid, 'say', left(coalesce(a->>'text', ''), 400));
  else raise exception 'The app does not know how to do that.';
  end case;

  delete from dnd.log where campaign_id = g.id and id < (select id from dnd.log where campaign_id = g.id order by id desc offset 400 limit 1);
  update dnd.campaign set rev = rev + 1 where id = g.id returning * into g;
  -- Phones only hear "something changed" and fetch their own view, so the shared channel carries no secrets.
  begin perform realtime.send(jsonb_build_object('rev', g.rev), 'rev', 'dnd-' || g.topic, false); exception when others then null; end;
  return public.dnd_state(code, lib) || case when act = 'newdmcode' then jsonb_build_object('newCode', code) else '{}' end;
end $$;

-- Adds to a matching stack when there is one.
create function dnd.put(gid uuid, pid uuid, iid uuid, d jsonb, n int) returns void language plpgsql set search_path = '' as $$
begin
  update dnd.inv set qty = qty + n where id = (select id from dnd.inv where campaign_id = gid and player_id is not distinct from pid and item_id is not distinct from iid and data = d and not worn and not attuned and note = '' limit 1);
  if not found then insert into dnd.inv (campaign_id, player_id, item_id, data, qty) values (gid, pid, iid, d, n); end if;
end $$;

revoke all on all functions in schema dnd from public;
revoke all on function public.dnd_state(text, bigint), public.dnd_act(text, text, jsonb, bigint) from public;
grant execute on function public.dnd_state(text, bigint), public.dnd_act(text, text, jsonb, bigint) to anon, authenticated;
