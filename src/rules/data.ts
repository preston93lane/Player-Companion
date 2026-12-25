import raw from './srd.json'
import type { Ab } from './meta'
import { BATTLE_MASTER, BATTLE_MASTER_GIST } from './battle-master'
import { GLAMOUR, GLAMOUR_GIST } from './glamour'
import { BOOK_GIST, bookSubs } from './books'
import { MORE_SPELLS } from './more-spells'
import { MORE_FEATS } from './more-feats'
import { MORE_BACKGROUNDS, MORE_SPECIES } from './origins'
export type Feature = { id: string; name: string; levels: number[]; text: string }
export type Row = { cantrips: number; prepared: number; slots: number[]; res: Record<string, number> }
export type ClassData = { name: string; die: number; saves: Ab[]; table: Row[]; features: Feature[]; subclass: { id: string; name: string; text: string; features: Feature[] } }
export type Spell = { id: string; name: string; lv: number; school: string; cls: string[]; time: string; react: string; range: string; dur: string; conc: boolean; rit: boolean; comp: string; mat: string; atk: boolean; save: string; dice: string; dtype: string[]; text: string; up: string }
export type Trait = { id: string; name: string; text: string; level: number }
export type Species = { id: string; name: string; speed: number; traits: Trait[]; lineages: { id: string; name: string; traits: Trait[] }[] }
export type Background = { id: string; name: string; abilities: Ab[]; feat: string; skills: string[]; tool: string }
export type Feat = { id: string; name: string; type: string; text: string }
export type Weapon = { id: string; name: string; martial: boolean; ranged: boolean; dice: string; type: string; props: string[]; mastery: string; two: string; range: string }
export type Armor = { id: string; name: string; kind: string; base: number; str: number }
export type Pick = { id: string; name: string; text: string; level?: number; needs?: string; pre?: string; cost?: string }
export const D = raw as unknown as { classes: Record<string, ClassData>; invocations: Pick[]; metamagic: Pick[]; spells: Spell[]; species: Species[]; backgrounds: Background[]; feats: Feat[]; weapons: Weapon[]; armor: Armor[]; masteries: Record<string, string> }
const sorted = <T extends { name: string }>(l: T[]) => l.sort((a, b) => a.name.localeCompare(b.name))
D.backgrounds = sorted([...D.backgrounds, ...MORE_BACKGROUNDS])
D.species = sorted([...D.species, ...MORE_SPECIES])
D.feats = [...D.feats, ...MORE_FEATS]
D.spells = [...D.spells, ...MORE_SPELLS].sort((a, b) => a.name.localeCompare(b.name))
/** A Soulknife's blade of thought. It can't be bought or picked up, so it is left out of the list of weapons. */
const PSYCHIC_BLADE: Weapon = { id: 'psychic-blade', name: 'Psychic Blade', martial: false, ranged: false, dice: '1d6', type: 'Psychic', props: ['finesse', 'thrown'], mastery: 'Vex', two: '', range: '60/120' }
const index = <T extends { id: string }>(l: T[]) => new Map(l.map(x => [x.id, x]))
export const SPELL = index(D.spells), FEAT = index(D.feats), WEAPON = index([...D.weapons, PSYCHIC_BLADE]), ARMOR = index(D.armor), SPECIES = index(D.species), BACKGROUND = index(D.backgrounds)
export const INVOCATION = index(D.invocations), METAMAGIC = index(D.metamagic)
/** Every subclass that is built in: the one from the SRD, plus our own summaries of others. */
export const subclasses = (classId: string) => [D.classes[classId].subclass, ...({ fighter: [BATTLE_MASTER], bard: [GLAMOUR] }[classId] ?? []), ...bookSubs(classId)]
/** One plain line for each feature of the subclasses we wrote ourselves. */
export const SUB_GIST: Record<string, string> = { ...BATTLE_MASTER_GIST, ...GLAMOUR_GIST, ...BOOK_GIST }
export const TRAIT = index([...D.species.flatMap(s => [...s.traits, ...s.lineages.flatMap(l => l.traits)])])
