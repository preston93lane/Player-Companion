"""Builds src/live/data/items.json and monsters.json from two open copies of the SRD 5.2.1 (CC-BY-4.0).

  python3 scripts/build_live_data.py <open5e-api> <5e-database>

Same sources as build_rules.py. Only SRD content belongs in these files: the repository is public.
"""
import json, re, sys
O5 = sys.argv[1] + '/data/v2/wizards-of-the-coast/srd-2024/'
DB = sys.argv[2] + '/src/2024/en/5e-SRD-'
o5 = lambda n: json.load(open(O5 + n + '.json'))
db = lambda n: json.load(open(DB + n + '.json'))
short = lambda pk: (pk or '').replace('srd-2024_', '')
rules = json.load(open('src/rules/srd.json'))
WEAPON = {w['id'] for w in rules['weapons']}; ARMOR = {a['id'] for a in rules['armor']}
clean = lambda t: re.sub(r'\n{3,}', '\n\n', (t or '').replace('\r', '')).strip()

KIND = {'adventuring-gear': 'gear', 'tools': 'tool', 'equipment-pack': 'gear', 'mount': 'mount', 'waterborne-vehicle': 'mount', 'land-vehicle': 'mount',
        'ammunition': 'ammo', 'spellcasting-focus': 'gear', 'wondrous-item': 'wondrous'}
PRICE = {'common': 100, 'uncommon': 400, 'rare': 4000, 'very-rare': 40000, 'legendary': 200000, 'artifact': 0}   # SRD magic item values, in GP
VEHICLE = {'Airship', 'Galley', 'Keelboat', 'Longship', 'Rowboat', 'Sailing Ship', 'Warship'}
items, seen = [], set()
def add(x):
    if x['id'] in seen: return
    seen.add(x['id']); items.append({k: v for k, v in x.items() if v not in ('', None, 0, False)})
base = lambda f: next((b for b in (short(f['weapon']), short(f['armor'])) if b in WEAPON | ARMOR), '')
for r in o5('Item'):
    f = r['fields']; pk = short(r['pk'])
    if f['name'] in ('Ioun Stone', 'Potion of Giant Strength', 'Potions of Healing', 'Spell Scroll'): continue
    b = base(f) or (pk if pk in WEAPON | ARMOR else '')
    kind = 'weapon' if b in WEAPON else 'armor' if b in ARMOR else 'gear' if f['category'] == 'weapon' else KIND.get(f['category'], f['category'])
    add({'id': pk, 'name': re.sub(r' \(\d+ GP\)$', '', f['name']), 'kind': kind, 'base': b, 'cp': round(float(f['cost']) * 100), 'wt': float(f['weight'] or 0), 'text': clean(f['desc'])})
for r in o5('MagicItem'):
    f = r['fields']; b = base(f); plus = re.search(r'\(\+(\d)\)|\+(\d)$', f['name'])
    m = re.search(r'(?:gain|have) a \+(\d) bonus to (?:Armor Class|AC)\b', f['desc']) or re.search(r'\+(\d) bonus to attack rolls and damage rolls made with th', f['desc'])
    n = int(plus[1] or plus[2]) if plus else int(m[1]) if m and b else 0
    once = f['category'] == 'potion'
    both = re.search(r'\+(\d) bonus to (?:Armor Class|AC) and saving throws', f['desc'])
    plain = not b and re.search(r'\+(\d) bonus to (?:Armor Class|AC)', f['desc'])
    add({'id': short(r['pk']), 'name': f['name'], 'kind': {'wondrous-item': 'wondrous'}.get(f['category'], f['category']), 'base': b, 'bonus': n if b else 0,
         'ac': int((both or plain)[1]) if not b and (both or plain) else 0, 'saves': int(both[1]) if both else 0,
         'rarity': f['rarity'].replace('-', ' '), 'att': bool(f['requires_attunement']), 'cp': PRICE.get(f['rarity'], 0) * 100 // (2 if once else 1), 'text': clean(f['desc'])})
# Things the first copy files under one heading, or leaves out.
text = {m['index']: re.sub(r'^[^\n]*\n\s*', '', m['desc']) for m in db('Magic-Items')}
for n, (rar, dice) in {'Greater': ('uncommon', '4d4 + 4'), 'Superior': ('rare', '8d4 + 8'), 'Supreme': ('very rare', '10d4 + 20')}.items():
    add({'id': f'potion-of-healing-{n.lower()}', 'name': f'Potion of Healing ({n.lower()})', 'kind': 'potion', 'rarity': rar, 'cp': {'Greater': 20000, 'Superior': 200000, 'Supreme': 2000000}[n],
         'text': f'As a Bonus Action, you can drink it or administer it to another creature within 5 feet of yourself. The creature that drinks the magical red fluid in this vial regains {dice} Hit Points.'})
SCROLL = [('cantrip', 13, 5, 'common', 3000), ('level 1', 13, 5, 'common', 5000), ('level 2', 13, 5, 'uncommon', 20000), ('level 3', 15, 7, 'uncommon', 30000), ('level 4', 15, 7, 'rare', 200000), ('level 5', 17, 9, 'rare', 300000),
          ('level 6', 17, 9, 'very rare', 2000000), ('level 7', 18, 10, 'very rare', 2500000), ('level 8', 18, 10, 'very rare', 3000000), ('level 9', 19, 11, 'legendary', 10000000)]
for lv, dc, hit, rar, cp in SCROLL:
    add({'id': 'spell-scroll-' + lv.replace(' ', '-'), 'name': f'Spell Scroll ({lv})', 'kind': 'scroll', 'rarity': rar, 'cp': cp,
         'text': f'Bears one {lv} spell. If the spell is on your class\'s spell list, you can read the scroll and cast it without Material components. Its save DC is {dc} and its attack bonus is +{hit}. The scroll then crumbles to dust.'})
for i, n in (('ammunition-1', 1), ('ammunition-2', 2), ('ammunition-3', 3)):
    add({'id': i, 'name': f'Ammunition (+{n})', 'kind': 'ammo', 'rarity': ['uncommon', 'rare', 'very rare'][n - 1], 'cp': [2000, 20000, 200000][n - 1], 'text': f'You have a +{n} bonus to attack rolls and damage rolls made with this piece of magic ammunition. Once it hits a target, it is no longer magical.'})
for i in db('Magic-Items'):   # whole entries the first copy skips
    if i['index'] in ('ammunition-of-slaying', 'spell-scroll', 'potions-of-healing', 'potion-of-giant-strength', 'belt-of-giant-strength') or re.match(r'(ammunition|armor|weapon|shield)(-\d)?$', i['index']): continue
    if i['name'].lower() in {x['name'].lower() for x in items} or 'aries' in i['rarity']['name'] or 'or ' in i['rarity']['name']: continue
    k = i['equipment_category']['index']
    if k in ('weapons', 'weapon', 'armor') and any(i['name'].lower() in x['name'].lower() for x in items): continue
    add({'id': i['index'], 'name': i['name'], 'kind': {'wondrous-items': 'wondrous', 'weapons': 'weapon'}.get(k, k.rstrip('s')), 'rarity': i['rarity']['name'].lower(), 'att': bool(i.get('attunement')),
         'cp': PRICE.get(i['rarity']['name'].lower().replace(' ', '-'), 0) * 100, 'text': clean(re.sub(r'^[^\n]*\n\s*', '', i['desc']))})
# The copies leave these without a base weapon or armor. Where the rules allow several, this is a common choice; a DM can make their own version.
BASE = {'Animated Shield': ('shield', 0), 'Arrow-Catching Shield': ('shield', 0), 'Shield of Missile Attraction': ('shield', 0), 'Spellguard Shield': ('shield', 0), 'Dragon Scale Mail': ('scale-mail', 1),
        'Glamoured Studded Leather': ('studded-leather-armor', 1), 'Demon Armor': ('plate-armor', 1), 'Armor of Invulnerability': ('plate-armor', 0), 'Dagger of Venom': ('dagger', 1), 'Dancing Sword': ('longsword', 0),
        'Defender': ('longsword', 3), 'Berserker Axe': ('battleaxe', 1), 'Dragon Slayer': ('longsword', 1), 'Dwarven Thrower': ('warhammer', 3), 'Holy Avenger': ('longsword', 3), 'Javelin of Lightning': ('javelin', 0),
        'Mace of Disruption': ('mace', 0), 'Mace of Smiting': ('mace', 1), 'Mace of Terror': ('mace', 0), 'Scimitar of Speed': ('scimitar', 2), 'Sun Blade': ('longsword', 2), 'Trident of Fish Command': ('trident', 0),
        'Vicious Weapon': ('longsword', 0), 'Vorpal Sword': ('greatsword', 3)}
ALWAYS_AC = {'Cloak of Protection', 'Ring of Protection', 'Staff of Power', 'Bracers of Defense'}
for x in items:
    if x['name'] in BASE:
        b, n = BASE[x['name']]; assert b in WEAPON | ARMOR; x['base'] = b
        if n: x['bonus'] = n
    if x['name'] not in ALWAYS_AC: x.pop('ac', None); x.pop('saves', None)
    if x['name'] == 'Scarab of Protection': x['ac'] = 1
    if x['name'] == 'Robe of the Archmagi': x['ac'], x['bare'] = 5, True        # 15 plus Dexterity instead of 10
    if x['name'] == 'Bracers of Defense': x['bare'] = True        # only without armor or a shield
    if x['name'] == 'Potion of Healing': x['rarity'] = 'common'
    if x.get('base') in WEAPON and x.get('rarity'):               # extra dice a player can add to a hit with one tap
        m = re.search(r'extra (\d+d\d+) ?(\w+)? damage', x['text'], re.I)
        if m: x['more'] = m[1] + (f' {m[2].lower()}' if m[2] else '')
    w = re.match(r'^An? [^.]*\.$', x['text'])
    if w and x['kind'] in ('weapon', 'armor') and x['name'].lower() in x['text'].lower(): del x['text']   # "A longsword." says nothing
items.sort(key=lambda x: x['name'])
json.dump(items, open('src/live/data/items.json', 'w'), ensure_ascii=False, separators=(',', ':'))

acts, traits = {}, {}
for a in sorted(o5('CreatureAction'), key=lambda a: a['fields'].get('order_in_statblock') or 0):
    f = a['fields']; acts.setdefault(f['parent'], {}).setdefault(f['action_type'], []).append([f['name'], clean(f['desc'])])
for t in o5('CreatureTrait'): traits.setdefault(t['fields']['parent'], []).append([t['fields']['name'], clean(t['fields']['desc'])])
AB = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma']
# Open5e's copy leaves out every vulnerability and most resistances to bludgeoning, piercing and slashing, so both copies are joined.
straight = lambda n: n.replace('’', "'").replace(', Vampire Form', '')
HARM = {straight(m['name']): m for m in db('Monsters')}
def harm(name, k, text):
    more = HARM.get(name, {}).get('damage_' + k, [])
    return ', '.join(sorted({x for x in text.lower().split(', ') if x} | set(more)))
out = []
for c in o5('Creature'):
    f = c['fields']; a = acts.get(c['pk'], {})
    cap = lambda s: s[:1].upper() + s[1:]
    speed = ', '.join(([f"{f['walk']} ft."] if f.get('walk') else []) + [f"{k} {f[k]} ft." for k in ('burrow', 'climb', 'fly', 'swim') if f.get(k)]) or '30 ft.'
    m = {'id': short(c['pk']), 'name': f['name'], 'size': cap(f['size']), 'type': short(f['type']), 'align': f['alignment'], 'ac': f['armor_class'], 'hp': f['hit_points'], 'hd': f['hit_dice'].replace(' ', ''), 'speed': speed,
         'cr': float(f['challenge_rating']), 'init': f['initiative_bonus'] if f['initiative_bonus'] is not None else (f['ability_score_dexterity'] - 10) // 2, 'ab': [f['ability_score_' + x] for x in AB],
         'save': {x[:3]: f['saving_throw_' + x] for x in AB if f['saving_throw_' + x] is not None and f['saving_throw_' + x] != (f['ability_score_' + x] - 10) // 2},
         'skill': {cap(k[12:].replace('_', ' ')): v for k, v in f.items() if k.startswith('skill_bonus_') and v is not None},
         'vuln': harm(f['name'], 'vulnerabilities', f['damage_vulnerabilities_display']), 'res': harm(f['name'], 'resistances', f['damage_resistances_display']), 'imm': ', '.join(x for x in (harm(f['name'], 'immunities', f['damage_immunities_display']), f['condition_immunities_display']) if x),
         'sense': ', '.join([f"{n} {f[k]} ft." for n, k in (('blindsight', 'blindsight_range'), ('darkvision', 'darkvision_range'), ('tremorsense', 'tremorsense_range'), ('truesight', 'truesight_range')) if f.get(k)] + [f"passive Perception {f['passive_perception']}"]),
         'lang': f['languages_desc'], 'traits': traits.get(c['pk']), 'actions': a.get('ACTION'), 'bonus': a.get('BONUS_ACTION'), 'reactions': a.get('REACTION'), 'legendary': a.get('LEGENDARY_ACTION')}
    out.append({k: v for k, v in m.items() if v not in ('', None, {}, [])})
out.sort(key=lambda m: m['name'])
json.dump(out, open('src/live/data/monsters.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(items), 'items,', len(out), 'monsters')
