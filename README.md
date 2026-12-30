# Player companion

A D&D 5.5e (2024 rules) app for one group at the table. The DM runs fights, items, shops and the party from a computer, and players follow along on phones and iPads: hit points, turns, attacks, bags and money, all live. It also builds and levels up characters step by step.

## Working on it

- `npm install`, then `npm run dev`. It starts a practice table in memory and prints its DM code, so nothing you try touches a real campaign.
- `npm test` runs the rules tests and the live table tests. `npm run build` makes the hosted app in `dist/`. `npm run build:preview` makes the character builder alone as one self-contained page in `dist-preview/index.html`.
- `src/rules` holds the rules and has no screens in it. `choices.ts` lists every question a character has to answer at every level, and `engine.ts` works out every number along with the reasons for it.
- House rules of this table, always on: a level gives the full hit die plus Constitution, and nobody prepares spells. A wizard's whole book is ready, and everyone else's chosen spells are.
- `src/ui` holds the screens. `theme.css` is the shared look (colors, type, framed `Section` panels) and `styles.css` is layout for the character screens.
- `src/live` holds the table: `Root.tsx` (joining), `Player.tsx` and what it shows, `Dm.tsx` and its five screens, `api.ts` (staying in step), and `live.css`. `scripts/build_live_data.py` makes its item and monster lists.
- The 3D map (the separate 3d-vtt app on the DM's computer) follows the fight through `dnd_map`, with a key the DM makes under Campaign. That key also lets it send four changes through `dnd_act`: `next`, `back`, `foes` and `area`. `area` says who stands in an area attack, and `aim.ts` picks them on the caster's phone until the turn changes.
- `src/live/scribe.ts` and `DmScribe.tsx` take new items from Session Scribe, a separate page. They arrive packed after `#scribe=` in a link, opened or pasted, wait in the DM's browser, and join the library only when the DM adds them. A player's device drops them.
- `src/live/dice.ts` is how a player's dice look and `toss`, which every roll on both sides goes through. The number is always rolled first, then `dice-shapes.ts` works out a tumble that ends on it and `dice3d.ts` draws it with three.js, loaded only when needed. A player's look is saved with the character in `used.dice`, and the DM's stays in their browser.
- A versatile weapon with the other hand free has a `grip` on its attack, with the damage each way. The player's choice is saved as `used['grip:<item>']`, and `swapped` in `magic.ts` puts it on the bag. A custom weapon with its own dice goes up one die size in two hands.
- A poison or oil that goes on a weapon has `fx.coat` on the item, set under Effects and curse, and Basic Poison is read from its own text (`coatOf` in `magic.ts`). `Coat.tsx` puts it on one weapon, saved as `used['coat:<weapon>']`. A hit clears it, a miss doesn't, and any rest does. An item with several uses counts them in `used['dose:<item>']`.
- `src/live/moves.ts` reads a stat block's own words into attacks, saves, damage, limits and spells, and `DmTurn.tsx` turns those into the buttons on a creature's card in Fight. Lair actions are plain paragraphs in the lair's notes, read the same way. `spent.ts` keeps what a creature has used on the DM’s computer only, and rolls its recharges when its turn starts. `remind.ts` reads its traits and conditions for what the DM should be reminded of: Advantage, things that happen at the start or end of its turn, and what tilts its saves. A save that brings a condition carries it in its name, as in "Web (fail: Restrained)", which is how the player's phone knows to set it.
- `src/live/views.ts` works out which tabs a player sees at once on an iPad or computer: two from 740 px wide, three from 1100 px, never on a phone. Each view is its own scrolling `main`, so code that scrolls a player's screen uses `toTop` from `src/ui/top.ts`. Anything with a `.dock` takes the whole screen until it closes. The Actions view (`Actions.tsx`) has no tab unless the player puts it on screen, and shows the same `Menu` lists as the pop-ups, so a new kind of action goes in `Menu.tsx` once.
- `src/ui/folds.tsx` is how sections close. `Section` and the smaller `Part` take `keep`, the name this device remembers them by; `brief`, the few words a closed one still shows; and `tucked`, for the ones that start closed on a phone. `Tools` puts rarely used buttons behind one on a phone. Never tuck something a player has to act on. Spell levels take their box from `levelBox` in `src/ui/SpellCard.tsx`, which keeps neighboring levels different colors.
- `db/live.sql` is the whole backend, for Supabase. Its public functions, mainly `dnd_state` and `dnd_act`, are the only way in. They work out who is asking from the code, and never send a player anything only the DM should know.
- "What just happened" is `dnd.log`. A trigger notes the round and turn on every line. Clearing it only moves `campaign.log_from`, so recaps, corrections and exports still work. `dnd_fight` hands the DM every line of one fight, and `fight-md.ts` writes it as a Markdown note.
- `DmBackups.tsx` and `dnd_backup` keep and restore whole campaigns. pg_cron makes one each night that something changed, and a trigger makes one before each fight. A new column on `dnd.campaign` has to be named in `dnd.restore`; columns on the other tables are picked up by themselves. If the database is ever lost, set up a new one as below, open the new campaign and restore from a downloaded file.
- `src/ui/print` makes the printed sheet as a PDF. Type sizes are fixed and boxes grow, so nothing shrinks to fit. Its fonts come from `scripts/build_print_fonts.py`. On iPhones and iPads the PDF goes to the share sheet, which can print it.
- `src/ui/Catch.tsx` shows a Reload button when a part fails to load, which happens on pages left open across an update.
- `src/rules/srd.json` is generated by `scripts/build_rules.py` from checkouts of [open5e-api](https://github.com/open5e/open5e-api) and [5e-database](https://github.com/5e-bits/5e-database).

This repository is public. Only SRD rules belong in it, plus our own short summaries of how other options play (`battle-master.ts`, `glamour.ts`, `more-feats.ts` and `more-spells.ts` in `src/rules`). Never paste book text. Anything else from other books, and everything about a campaign, is typed or imported in the app and never committed.

## Putting it online

Merging to the default branch publishes to GitHub Pages (`.github/workflows/pages.yml`), once Settings, Pages, Source is set to GitHub Actions. The database needs `db/live.sql` run once, then `select dnd.new_campaign('Your campaign')`, which shows the DM code that one time. Keep that code out of this repository.

## Credit

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
