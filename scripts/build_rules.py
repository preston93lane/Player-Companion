"""Builds src/rules/srd.json from two open copies of the SRD 5.2.1 (CC-BY-4.0).

  git clone --depth 1 https://github.com/open5e/open5e-api
  git clone --depth 1 https://github.com/5e-bits/5e-database
  python3 scripts/build_rules.py <open5e-api> <5e-database>

Rules text, spells and spell lists come from Open5e; level tables, species, gear and
weapon mastery from 5e-database. Known errors in either copy are corrected below.
Only SRD content belongs in this file: the repository is public.
"""
import collections, json, re, sys

O5 = sys.argv[1] + '/data/v2/wizards-of-the-coast/srd-2024/'
DB = sys.argv[2] + '/src/2024/en/5e-SRD-'
o5 = lambda n: json.load(open(O5 + n + '.json'))
db = lambda n: json.load(open(DB + n + '.json'))
short = lambda pk: pk.replace('srd-2024_', '')

def clean(t):
    t = (t or '').replace('\r', '').strip()
    t = re.sub(r'(?<=[a-z])- (?=[a-z])', '', t)       # words split by PDF line breaks
    return re.sub(r'\n{3,}', '\n\n', t)

SUBS = {'path-of-the-berserker': 'barbarian', 'college-of-lore': 'bard', 'life-domain': 'cleric', 'circle-of-the-land': 'druid',
        'champion': 'fighter', 'warrior-of-the-open-hand': 'monk', 'oath-of-devotion': 'paladin', 'hunter': 'ranger', 'thief': 'rogue',
        'draconic-sorcery': 'sorcerer', 'fiend-patron': 'warlock', 'evoker': 'wizard'}
LEVEL_FIX = {'monk_deflect-attacks': [3], 'monk_stunning-strike': [5], 'draconic-sorcery_dragon-companion': [18], 'sorcerer_metamagic': [2, 10, 17]}

levels = collections.defaultdict(set)
for i in o5('ClassFeatureItem'):
    levels[short(i['fields']['parent'])].add(i['fields']['level'])

classes = {}
sub_names = {s['index']: s for s in db('Subclasses')}
table = collections.defaultdict(list)
for l in sorted((l for l in db('Levels') if not l.get('subclass')), key=lambda l: l['level']):
    sc = l.get('spellcasting') or {}
    res = l.get('class_specific') or {}
    if 'sneak_attack' in res:
        res = {'sneak_attack': res['sneak_attack']['dice_count']}
    table[l['class']['index']].append({
        'cantrips': sc.get('cantrips_known', 0), 'prepared': sc.get('prepared_spells', 0),
        'slots': [sc.get(f'spell_slots_level_{n}', 0) for n in range(1, 10)] if sc else [], 'res': res})
for n, row in enumerate(table['druid'], 1):            # 5e-database has stray values at levels 7 and 16
    row['cantrips'] = 2 if n < 4 else 3 if n < 10 else 4

for c in db('Classes'):
    classes[c['index']] = {'name': c['name'], 'die': c['hit_die'], 'saves': [s['index'] for s in c['saving_throws']],
                           'gear': c['starting_equipment_options'][0]['desc'], 'table': table[c['index']], 'features': [],
                           'subclass': None}
SKIP = re.compile(r'(spell-list|subclass(es)?|core-traits|wild-shape-uses|options|proficiency-bonus)$')
for f in o5('ClassFeature'):
    x = f['fields']; pk = short(f['pk']); owner = short(x['parent'])
    if x.get('feature_type') or (SKIP.search(pk) and owner in classes):
        continue
    key = pk
    if owner in SUBS: key = owner + '_' + pk.rsplit('_', 1)[1]
    feat = {'id': key, 'name': x['name'].strip(), 'levels': LEVEL_FIX.get(key) or sorted(levels[pk]), 'text': clean(x['desc'])}
    assert feat['levels'], key
    cid = SUBS.get(owner, owner)
    if owner in SUBS:
        sub = classes[cid]['subclass'] or {'id': owner, 'name': sub_names[owner]['name'], 'text': clean(sub_names[owner]['description']), 'features': []}
        sub['features'].append(feat); classes[cid]['subclass'] = sub
    else:
        classes[cid]['features'].append(feat)
for c in classes.values():
    for fs in (c['features'], c['subclass']['features']):
        fs.sort(key=lambda f: (f['levels'][0], f['name']))

def options(pk):
    text = next(f['fields']['desc'] for f in o5('ClassFeature') if f['pk'] == 'srd-2024_' + pk)
    text = text.replace('\n Subtle Spell\n', '\n### Subtle Spell\n')
    out = []
    for part in re.split(r'\n### ', text)[1:]:
        name, body = part.split('\n', 1)
        name = name.strip('* ')
        o = {'id': re.sub(r'[^a-z]+', '-', name.lower().replace("'", '')).strip('-'), 'name': name}
        m = re.match(r'\s*\*(Prerequisite|Cost): (.*?)\*\n', body)
        if m:
            o['pre' if m[1] == 'Prerequisite' else 'cost'] = m[2]; body = body[m.end():]
            lv = re.search(r'Level (\d+)\+', m[2]); inv = re.search(r'([A-Z][\w ]+) Invocation', m[2])
            if m[1] == 'Prerequisite':
                if lv: o['level'] = int(lv[1])
                if inv: o['needs'] = re.sub(r' ', '-', inv[1].strip().lower())
        o['text'] = clean(body); out.append(o)
    return out

atk = {s['name'].lower(): s for s in db('Spells')}
spells = []
for s in o5('Spell'):
    x = s['fields']; d = atk.get(x['name'].lower(), {})
    dmg = (d.get('damage') or {})
    dice = next(iter((dmg.get('damage_at_slot_level') or dmg.get('damage_at_character_level') or {}).values()), x['damage_roll'] or '')
    spells.append({'id': short(s['pk']), 'name': x['name'], 'lv': x['level'], 'school': x['school'],
        'cls': [short(c) for c in x['classes']], 'time': x['casting_time'], 'react': x['reaction_condition'] or '', 'range': x['range_text'],
        'dur': x['duration'], 'conc': x['concentration'], 'rit': x['ritual'],
        'comp': ''.join(k for k, v in (('V', x['verbal']), ('S', x['somatic']), ('M', x['material'])) if v), 'mat': x['material_specified'] or '',
        'atk': 'spell attack' in x['desc'].lower(), 'save': (x['saving_throw_ability'] or '')[:3], 'dice': dice, 'dtype': x['damage_types'],
        'text': clean(x['desc']), 'up': clean(x['higher_level'])})
spells.sort(key=lambda s: (s['lv'], s['name']))

traits = {t['index']: t for t in db('Traits')}
def trait(r):
    t = traits[r['index']]
    return {'id': t['index'], 'name': t['name'], 'text': clean(t['description']), 'level': r.get('level', 1)}
lineages = collections.defaultdict(list)
for s in db('Subspecies'):
    lineages[s['species']['index']].append({'id': s['index'], 'name': s['name'].split(': ')[1], 'traits': [trait(t) for t in s['traits']]})
species = [{'id': s['index'], 'name': s['name'], 'speed': s['speed'], 'traits': [trait(t) for t in s['traits']], 'lineages': lineages[s['index']]}
           for s in db('Species')]

backgrounds = [{'id': b['index'], 'name': b['name'], 'abilities': [a['index'] for a in b['ability_scores']], 'feat': b['feat']['index'],
                'skills': [p['index'][6:] for p in b['proficiencies'] if p['index'].startswith('skill-')],
                'tool': next((p['name'].replace('Tool: ', '') for p in b['proficiencies'] if not p['index'].startswith('skill-')), 'One kind of gaming set'),
                'gear': b['equipment_options'][0]['desc']} for b in db('Backgrounds')]
feats = [{'id': f['index'], 'name': f['name'].replace('Two Weapon', 'Two-Weapon'), 'type': f['type'], 'text': clean(f['description'])} for f in db('Feats')]

weapons, armor = [], []                                 # 5e-database files Hide Armor under light armor
for e in db('Equipment'):
    cats = [c['index'] for c in e['equipment_categories']]
    if e.get('mastery') and e.get('damage'):
        props = [p['index'] for p in e.get('properties', [])]
        weapons.append({'id': e['index'], 'name': e['name'], 'martial': 'martial-weapons' in cats, 'ranged': 'ranged-weapons' in cats,
            'dice': e['damage']['damage_dice'], 'type': e['damage']['damage_type']['name'], 'props': props, 'mastery': e['mastery']['name'],
            'two': (e.get('two_handed_damage') or {}).get('damage_dice', ''),
            'range': '/'.join(str(v) for v in ((e.get('throw_range') or e.get('range')) or {}).values())})
    elif e.get('armor_class'):
        a = e['armor_class']
        kind = 'medium' if e['index'] == 'hide-armor' else next((k for k in ('light', 'medium', 'heavy') if k + '-armor' in cats), 'shield')
        armor.append({'id': e['index'], 'name': e['name'], 'kind': kind, 'base': a['base'], 'str': e.get('str_minimum', 0)})
masteries = {m['name']: clean(m['description']) for m in db('Weapon-Mastery-Properties')}

out = {'classes': classes, 'invocations': options('warlock_eldritch-invocation-options'), 'metamagic': options('sorcerer_metamagic-options'),
       'spells': spells, 'species': species, 'backgrounds': backgrounds, 'feats': feats, 'weapons': weapons, 'armor': armor, 'masteries': masteries}
json.dump(out, open('src/rules/srd.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print({k: len(v) for k, v in out.items()})
