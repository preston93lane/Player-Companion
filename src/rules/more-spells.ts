// Spells that are not in the SRD, as our own short summaries of how they play. Do not paste book text into this file.
import type { Spell } from './data'
export const MORE_SPELLS: Spell[] = [
  { id: 'snillocs-snowball-swarm', name: 'Snilloc’s Snowball Swarm', lv: 2, school: 'evocation', cls: ['sorcerer', 'wizard'], time: 'action', react: '', range: '90 feet', dur: 'instantaneous', conc: false, rit: false, comp: 'VSM', mat: 'a piece of ice or a small chip of white rock', atk: false, save: 'dex', dice: '3d6', dtype: ['cold'],
    text: 'Snowballs burst out from a point you pick within range. Each creature in a 5-foot-radius Sphere around that point makes a Dexterity saving throw. It takes 3d6 Cold damage if it fails, or half as much if it succeeds.', up: 'The damage goes up by 1d6 for each spell slot level above 2.' },
]
