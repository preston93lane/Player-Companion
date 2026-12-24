// The Battle Master fighter. It is not in the SRD, so everything here is our own short summary of how it plays.
// The book has the full wording. Do not paste book text into this file.
import type { ClassData } from './data'

export type Maneuver = {
  id: string; name: string; line: string; text: string
  use: 'hit' | 'miss' | 'bonus' | 'reaction' | 'check' | 'turn'   // when you decide to spend the die
  save?: 'str' | 'wis'
  adds?: 'damage' | 'attack'                                      // what the die is added to on the attack screen
}
const m = (id: string, name: string, use: Maneuver['use'], line: string, text: string, more: Partial<Maneuver> = {}): Maneuver => ({ id, name, use, line, text, ...more })
export const MANEUVERS: Maneuver[] = [
  m('ambush', 'Ambush', 'check', 'Add the die to a Stealth check or your initiative.', 'Decide when you roll Dexterity (Stealth) or initiative. You can’t do it while Incapacitated.'),
  m('bait-and-switch', 'Bait and Switch', 'turn', 'Swap places with a friend beside you, and one of you gains the die as Armor Class.', 'On your turn, trade places with a willing creature within 5 feet. It costs you at least 5 feet of movement, and the friend can’t be Incapacitated. Neither of you provokes Opportunity Attacks.\n\n**Armor Class.** Pick yourself or the friend. That one adds the die to AC until your next turn starts.'),
  m('commanders-strike', 'Commander’s Strike', 'turn', 'Give up one of your attacks so a friend can attack right now, with the die added to damage.', 'When you take the Attack action, trade one attack for an order. A willing friend who can see or hear you uses their Reaction to make one attack with a weapon or an Unarmed Strike. If it hits, add the die to its damage.', { adds: 'damage' }),
  m('commanding-presence', 'Commanding Presence', 'check', 'Add the die to Intimidation, Performance or Persuasion.', 'Decide when you make one of those Charisma checks.'),
  m('disarming-attack', 'Disarming Attack', 'hit', 'Extra damage, and they may drop what they are holding.', 'Add the die to the damage. The target makes a Strength save. If it fails, it drops one held object that you choose, and the object lands in its space.', { save: 'str', adds: 'damage' }),
  m('distracting-strike', 'Distracting Strike', 'hit', 'Extra damage, and a friend’s next attack on them has Advantage.', 'Add the die to the damage. The next attack roll against the target by anyone except you has Advantage, if it comes before your next turn starts.', { adds: 'damage' }),
  m('evasive-footwork', 'Evasive Footwork', 'bonus', 'Bonus action: Disengage, and add the die to your Armor Class.', 'You take the Disengage action, and the die is added to your AC until your next turn starts.'),
  m('feinting-attack', 'Feinting Attack', 'bonus', 'Bonus action: Advantage on your next attack, with extra damage if it hits.', 'Pick a creature within 5 feet. Your next attack roll against it this turn has Advantage. If that attack hits, add the die to its damage.', { adds: 'damage' }),
  m('goading-attack', 'Goading Attack', 'hit', 'Extra damage, and they are worse at attacking anyone but you.', 'Add the die to the damage. The target makes a Wisdom save. If it fails, it has Disadvantage on attacks against everyone except you until the end of your next turn.', { save: 'wis', adds: 'damage' }),
  m('lunging-attack', 'Lunging Attack', 'bonus', 'Bonus action: Dash, then hit harder after a straight run.', 'You take the Dash action. If you move at least 5 feet in a straight line right before you hit with a melee attack from the Attack action this turn, add the die to its damage.', { adds: 'damage' }),
  m('maneuvering-attack', 'Maneuvering Attack', 'hit', 'Extra damage, and a friend can move to safety.', 'Add the die to the damage. A willing friend who can see or hear you can use their Reaction to move up to half their Speed. The target can’t make an Opportunity Attack against that move.', { adds: 'damage' }),
  m('menacing-attack', 'Menacing Attack', 'hit', 'Extra damage, and they may be Frightened of you.', 'Add the die to the damage. The target makes a Wisdom save. If it fails, it is Frightened of you until the end of your next turn.', { save: 'wis', adds: 'damage' }),
  m('parry', 'Parry', 'reaction', 'Reaction: take less damage from a melee hit.', 'When a creature damages you with a melee attack, lower the damage by the die plus your Strength or Dexterity modifier, whichever you prefer.'),
  m('precision-attack', 'Precision Attack', 'miss', 'Add the die to an attack roll that missed.', 'Decide after you see the miss. Add the die to the attack roll, which can turn it into a hit.', { adds: 'attack' }),
  m('pushing-attack', 'Pushing Attack', 'hit', 'Extra damage, and you may shove them up to 15 feet.', 'Add the die to the damage. If the target is Large or smaller, it makes a Strength save. If it fails, you push it up to 15 feet straight away from you.', { save: 'str', adds: 'damage' }),
  m('rally', 'Rally', 'bonus', 'Bonus action: give a friend temporary hit points.', 'Pick a friend within 30 feet who can see or hear you. They gain Temporary Hit Points equal to the die plus half your fighter level, rounded down.'),
  m('riposte', 'Riposte', 'reaction', 'Reaction: strike back when a melee attack misses you.', 'Make one melee attack against the creature that missed you, with a weapon or an Unarmed Strike. If it hits, add the die to its damage.', { adds: 'damage' }),
  m('sweeping-attack', 'Sweeping Attack', 'hit', 'The die’s damage goes to a second enemy nearby.', 'Use it when you hit with a melee attack. Pick another creature within 5 feet of the first and within your reach. If your attack roll would also hit it, it takes damage equal to the die, of the same type as the attack.'),
  m('tactical-assessment', 'Tactical Assessment', 'check', 'Add the die to History, Investigation or Insight.', 'Decide when you make one of those checks.'),
  m('trip-attack', 'Trip Attack', 'hit', 'Extra damage, and you may knock them down.', 'Add the die to the damage. If the target is Large or smaller, it makes a Strength save. If it fails, it falls Prone.', { save: 'str', adds: 'damage' }),
]
export const MANEUVER = new Map(MANEUVERS.map(x => [x.id, x]))
/** Suggested first, in this order. */
export const GOOD_MANEUVERS = ['trip-attack', 'precision-attack', 'riposte', 'menacing-attack', 'rally', 'pushing-attack', 'parry', 'goading-attack', 'distracting-strike']
export const NEW_MANEUVERS: Record<number, number> = { 3: 3, 7: 2, 10: 2, 15: 2 }
export const superiority = (level: number) => ({ n: level >= 15 ? 6 : level >= 7 ? 5 : 4, die: level >= 18 ? 12 : level >= 10 ? 10 : 8 })
export const USE_LINE: Record<Maneuver['use'], string> = { hit: 'When you hit', miss: 'When you miss', bonus: 'Bonus action', reaction: 'Reaction', check: 'On a check', turn: 'On your turn' }

const f = (id: string, name: string, level: number, text: string) => ({ id: `battle-master_${id}`, name, levels: [level], text })
export const BATTLE_MASTER: ClassData['subclass'] = {
  id: 'battle-master', name: 'Battle Master', text: 'A fighter who wins by thinking ahead. You have a small pool of dice to spend on tricks: knock someone down, turn a miss into a hit, or strike back when an enemy misses.',
  features: [
    f('combat-superiority', 'Combat Superiority', 3, 'You know maneuvers, and each one costs a Superiority Die. Every die comes back after a short or long rest.\n\n**One at a time.** Only one maneuver can go on each attack.\n\n**Saves.** When a maneuver asks for a save, the DC is 8 plus your Proficiency Bonus plus your Strength or Dexterity modifier, whichever you prefer.\n\n**As you level up.** You learn two more maneuvers at levels 7, 10 and 15, and can swap one old maneuver each time. You have four dice, then five at level 7 and six at level 15.'),
    f('student-of-war', 'Student of War', 3, 'You are trained with one kind of artisan’s tools, and in one more skill from the fighter list.'),
    f('know-your-enemy', 'Know Your Enemy', 7, 'As a Bonus Action, pick a creature you can see within 30 feet. You learn whether it has any Immunities, Resistances or Vulnerabilities, and what they are.\n\nYou can do this once per long rest. You can also spend a Superiority Die to get the use back.'),
    f('improved-combat-superiority', 'Improved Combat Superiority', 10, 'Your Superiority Dice are now d10s.'),
    f('relentless', 'Relentless', 15, 'Once a turn when you use a maneuver, you can roll a d8 and use that instead of spending a Superiority Die.'),
    f('ultimate-combat-superiority', 'Ultimate Combat Superiority', 18, 'Your Superiority Dice are now d12s.'),
  ],
}
export const BATTLE_MASTER_GIST: Record<string, string> = {
  'battle-master_combat-superiority': 'Spend special dice on maneuvers, such as tripping a foe or striking back.',
  'battle-master_student-of-war': 'One more skill, and one kind of artisan’s tools.',
  'battle-master_know-your-enemy': 'Bonus action: learn what a creature resists and what hurts it most.',
  'battle-master_improved-combat-superiority': 'Your superiority dice become d10s.',
  'battle-master_relentless': 'Once a turn, a free d8 instead of spending a die.',
  'battle-master_ultimate-combat-superiority': 'Your superiority dice become d12s.',
}
/** Whether a DM's note, such as "Menace" or "Push", is about this maneuver. */
export function isManeuver(note: string, name: string) {
  const flat = (t: string) => t.toLowerCase().replace(/[^a-z ]/g, '').trim(), n = flat(note), m = flat(name)
  return n === m || n.length > 3 && m.startsWith(n.replace(/e$/, ''))
}
