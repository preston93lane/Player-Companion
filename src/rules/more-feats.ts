// Feats that are not in the SRD, as our own short summaries of how they play. Do not paste book text into this file.
import type { Feat } from './data'
export const MORE_FEATS: Feat[] = [
  { id: 'great-weapon-master', name: 'Great Weapon Master', type: 'general', text: 'Needs level 4 and Strength 13. Your Strength goes up by 1.\n\n**Heavy weapons.** When you take the Attack action on your turn and hit with a weapon that has the Heavy property, add your Proficiency Bonus to the damage. A longbow is Heavy, so it counts.\n\n**Hew.** When you score a Critical Hit with a melee weapon, or drop a creature to 0 Hit Points with one, you can attack once more with the same weapon as a Bonus Action.' },
]
export const MORE_FEAT_LINE: Record<string, string> = { 'great-weapon-master': 'Hit harder with heavy weapons, and sometimes attack again. +1 Strength.' }
