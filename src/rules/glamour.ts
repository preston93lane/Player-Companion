// The College of Glamour bard. It is not in the SRD, so this is our own short summary of how it plays. Do not paste book text into this file.
import type { ClassData } from './data'
const f = (id: string, name: string, level: number, text: string) => ({ id: `college-of-glamour_${id}`, name, levels: [level], text })
export const GLAMOUR: ClassData['subclass'] = {
  id: 'college-of-glamour', name: 'College of Glamour', text: 'A bard with a touch of fey magic. You charm the people in front of you and lift your friends out of trouble.',
  features: [
    f('beguiling-magic', 'Beguiling Magic', 3, 'You always have Charm Person and Mirror Image ready.\n\n**Beguile.** Right after you cast an Enchantment or Illusion spell with a spell slot, pick a creature you can see within 60 feet. It makes a Wisdom save against your spell save DC. If it fails, it is Charmed or Frightened by you, your choice, for 1 minute. It saves again at the end of each of its turns.\n\n**Uses.** Once per long rest. You can also spend a use of Bardic Inspiration to get it back.'),
    f('mantle-of-inspiration', 'Mantle of Inspiration', 3, 'As a Bonus Action, spend a use of Bardic Inspiration and roll the die. Pick other creatures within 60 feet, up to your Charisma modifier. Each gains Temporary Hit Points equal to twice the roll.\n\n**Move.** Each of them can then use their Reaction to move up to their Speed without provoking Opportunity Attacks.'),
    f('mantle-of-majesty', 'Mantle of Majesty', 6, 'You always have Command ready.\n\n**Majesty.** As a Bonus Action, cast Command without a spell slot and take on an unearthly look for 1 minute, or until your Concentration ends. While it lasts, you can cast Command as a Bonus Action without a slot. Creatures you have Charmed fail their save against it.\n\n**Uses.** Once per long rest. You can also spend a spell slot of level 3 or higher to get it back.'),
    f('unbreakable-majesty', 'Unbreakable Majesty', 14, 'As a Bonus Action, become majestic for 1 minute, or until you are Incapacitated. The first time each turn that a creature hits you with an attack roll, it makes a Charisma save against your spell save DC. If it fails, the attack misses.\n\n**Uses.** Once per short or long rest.'),
  ],
}
export const GLAMOUR_GIST: Record<string, string> = {
  'college-of-glamour_beguiling-magic': 'Charm or frighten someone right after an enchantment or illusion spell.',
  'college-of-glamour_mantle-of-inspiration': 'Bonus action: give friends temporary hit points and a free move.',
  'college-of-glamour_mantle-of-majesty': 'Bonus action: cast Command for free, again and again, for a minute.',
  'college-of-glamour_unbreakable-majesty': 'Bonus action: for a minute, attackers may miss just because it’s you.',
}
export const GLAMOUR_SPELLS: [number, string][] = [[3, 'charm-person'], [3, 'mirror-image'], [6, 'command']]
