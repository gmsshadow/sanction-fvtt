# Sanction for Foundry VTT

A Foundry VTT game system for **Sanction**, the universal rules for challenge-driven games by Paul Baldowski / Just Crunch Games.

Sanction is modular, so this system ships the core mechanics as code and puts everything a setting changes into a **Genre Setup** that the GM builds in a step-by-step wizard. The core book's own example, *With Guile, Incantation & Faith* (.GIF), is bundled as a finished genre. Other genres ship as separate compendium modules.

- Foundry VTT **V14** (minimum 14, verified 14.371)
- ApplicationV2 and TypeDataModel throughout; no ApplicationV1 sheets
- Look based on the Sanction cover: oxblood, cyan line art, white geometric capitals and the three-dot ring. A genre can re-colour it.

## Install

**From a release (once published):** in Foundry's *Install System* dialog, paste
`https://github.com/gmsshadow/sanction-fvtt/releases/latest/download/system.json](https://raw.githubusercontent.com/gmsshadow/sanction-fvtt/refs/heads/main/system.json`

**From the repository:** clone it into `Data/systems/sanction`. The built compendium packs are committed, so it runs as-is.

## Getting started

1. Create a world with the Sanction system. The first time a GM loads it, a **landing scene** with the Sanction cover is created and activated, and a **welcome dialog** offers to set up the .GIF example or open the Genre Builder.
2. **Genre Builder** (Items directory footer, or the macro). Eight steps:
   1. *Identity*: pitch, cover and landing images, colours, and renamed terms (Character to Agent, Hits to Wounds…)
   2. *Resources*: names and descriptions, and how they are set (assign Steps, set by a Lifepath entry, or a Lifepath base plus Step Ups)
   3. *Harm*: starting Hits, Hits cap, suggested Consequences (lethal, lingering, no-Hits), default Hit Resolution, a Consequence recorded on every Falter
   4. *Lifepath*: any number of tables, any die size, entries with Abilities, Resource dice or Step Ups, extra Hits and gear
   5. *Unique elements*: the building blocks below
   6. *Gear*: random tables per Lifepath entry and common kit, with Supply Dice
   7. *Advancement*: what experience is called and costs, and Fortune (Pool or Tally)
   8. *Review*: checks for gaps, then **Generate and activate** creates the Abilities, RollTables and a Genre Guide journal and makes the genre active
3. Create a **Character** and press *Create* on its sheet: Lifepath (choose or Leave it to Luck), Resources, Abilities, gear, Hits and details.
4. Create a **Party** (Actors directory footer) and drag characters onto it. It holds the Fortune Pool, team resources and the Moment tracker.

### Unique element building blocks

| Block | What it is | Examples |
|---|---|---|
| Pool | Spendable tokens with start, maximum and refresh | Luck (Order 666), Ha'penny (Shades) |
| Counter track | A number with effects at thresholds; can let players recast a Falter as a success | Burn Track (The Agency), Taint, Reputation (.GIF) |
| Track die | A die rolled like a Challenge that Steps Down on a Falter, with an optional outcome table (looked up by the roll, or by its own roll such as `1@die`, the die before it Stepped Down), or rolled against the party's highest counter. Falling below D4 can add to a counter and roll a check against it | Unravelling (Dee), Decorum and lapses (Shades), Ego (.GIF) |
| Power list | Powers rolled from a table, used a set number of times a session, optionally gated by an Ability | Favours (Dee), Cantrips (.GIF), Psionics |
| Paired dice test | A die rolled to beat a rising target that resets and Steps the die Down | Virtue and Sin (Order 666) |

Any block can belong to the **Party** instead of each character (a *Team resource*).

The Lifepath step can also name **restricted Abilities**: a set a character may hold only a few of, enforced at creation and when learning with experience (Shades allows one supernatural Ability).

## Playing

- **Challenge:** click a Resource die or an Ability chip. The dialog lists Abilities, gear and Consequences as Step toggles, adds a targeted Threat's Potency, and previews the final die. Below D4 it becomes a **Call to Fail** card (take the pain or drop out).
- **Chat cards:** Spend Fortune (re-roll), Record the stated Consequence, Recast a Falter (.GIF Reputation), Record Derision, Hit Resolution from the target Threat, Apply harm, Roll Resistance.
- **Consequences** stack by name; the 3rd, 5th and 7th each cost a Hit automatically. Non-lethal stacks call for a Take a Chance to see if the target is Subdued. At 0 Hits a character is Out of Action and further harm Steps Down a Resource of the player's choice; below D4 is death.
- **Recovery:** take a break (one Consequence), 2 hours' sleep (one Hit), full night (everything but lingering Consequences), restore Resources between adventures.
- **Threats:** NPC sheet with Hits, Potency, Resistance, a Hit Resolution table you can edit and roll, Specials, Disposition (3d10) and the Average Antagonist Table.
- **Moments:** the Party sheet steps through Set the Scene, State Goals, Resolve Actions and Confirm Outcomes. In the combat tracker, characters sort ahead of NPCs.
- **Macros** compendium: Take a Chance, Disposition, Disease, ignition and flame hazards, Challenge for the selected token, Genre Builder, landing scene.

## Genre modules

Each genre other than .GIF is its own module (so it can be sold separately). In the Genre Builder, **Export JSON**, then:

```bash
node tools/genre-to-module.mjs sanction-genre-my-genre.json ../my-genre-module
```

That writes a `module.json` that depends on this system and a compiled `genres` pack. Put the module in its own repository, add NPCs or journals to `packs/_source`, and rebuild with the Foundry CLI.

When a genre module is active, the welcome dialog offers it alongside .GIF (`game.sanction.findModuleGenres()` lists them, `game.sanction.importGenreFromPack(genreId, packId)` imports one). Generating its content reuses any Ability Items the module ships, so their descriptions carry over. See [sanction-fvtt-shades](https://github.com/gmsshadow/sanction-fvtt-shades) for a complete genre module.

## Development

```bash
npm install
npm run build:packs     # regenerate packs/_source from tools/pack-data and compile LevelDB
npm test                # unit tests: Step maths, schemas, templates, pack data
npm run lint:syntax     # parse every module file
```

Pack content lives in `tools/pack-data/*.mjs`; `packs/_source` is generated from it. Publishing a GitHub release runs `.github/workflows/release.yml`, which builds the packs and attaches `system.json` and `sanction.zip`.

## Credits

Sanction and .GIF © Paul Baldowski / Just Crunch Games. The Dee Sanction Foundry system by Chris Sharp was a reference for patterns only. This is an unofficial fan implementation. See `LICENSE.md`.
