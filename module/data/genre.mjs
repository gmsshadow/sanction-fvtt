/**
 * The Genre Setup data model. Everything a genre changes lives here; the core rules stay in code.
 * A Genre Setup is a `genre` Item, edited with the Genre Builder.
 */
const f = foundry.data.fields;

/** Core defaults from the Sanction Core Rules. */
export const CORE_RESOURCES = [
  { key: "physical", label: "Physical", abbr: "PHY", description: "Concerns of the body: force, endurance, coordination, speed, shrugging off toxins and sickness." },
  { key: "mental", label: "Mental", abbr: "MEN", description: "Structured knowledge, clarity of thought, memory, cause and effect, lore and puzzles." },
  { key: "willpower", label: "Willpower", abbr: "WIL", description: "Strength of persona, gut instinct, perception and resistance to influence, madness or the uncanny." }
];

export const CORE_HIT_RESOLUTION = [
  { min: 1, max: 2, suit: "hearts", action: "Back Off", effect: "Make Distance" },
  { min: 3, max: 4, suit: "clubs", action: "Jab", effect: "Bruised" },
  { min: 5, max: 6, suit: "diamonds", action: "Graze", effect: "Bloody" },
  { min: 7, max: 8, suit: "spades", action: "Strike", effect: "1 Hit" }
];

export const CORE_CONSEQUENCES = [
  { name: "Bleeding", lethal: true, lingering: false, noHits: false, description: "" },
  { name: "Bruised", lethal: true, lingering: false, noHits: false, description: "" },
  { name: "Bloody", lethal: true, lingering: false, noHits: false, description: "" },
  { name: "Crushed", lethal: true, lingering: true, noHits: false, description: "Lingers until treated properly." },
  { name: "Burnt", lethal: true, lingering: false, noHits: false, description: "" },
  { name: "Dazed", lethal: false, lingering: false, noHits: false, description: "Non-lethal." },
  { name: "Restrained", lethal: false, lingering: false, noHits: false, description: "Non-lethal." },
  { name: "Fallen", lethal: false, lingering: false, noHits: true, description: "A Moment to get back up ends it." }
];

const str = (initial = "", opts = {}) => new f.StringField({ required: true, blank: true, initial, ...opts });
const int = (initial = 0, opts = {}) => new f.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const bool = (initial = false) => new f.BooleanField({ initial });
const step = (initial = 0) => int(initial, { min: -1, max: 4 });

/** A row of a d-something table. */
const tableRow = (extra = {}) => new f.SchemaField({
  min: int(1),
  max: int(1),
  ...extra
});

export class GenreData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      identity: new f.SchemaField({
        pitch: new f.HTMLField({ required: true, blank: true, initial: "" }),
        cover: str(""),
        landing: str(""),
        colors: new f.SchemaField({
          primary: str("#7f1416"),
          accent: str("#90e7e4"),
          ink: str("#231a1a"),
          paper: str("#fbf8f6")
        }),
        terms: new f.SchemaField({
          character: str("Character"),
          characters: str("Characters"),
          gm: str("GM"),
          ability: str("Ability"),
          abilities: str("Abilities"),
          gear: str("Gear"),
          hits: str("Hits"),
          consequences: str("Consequences"),
          party: str("Party"),
          lifepath: str("Lifepath")
        })
      }),

      resources: new f.ArrayField(new f.SchemaField({
        key: str(""),
        label: str(""),
        abbr: str(""),
        description: str("")
      }), { initial: () => foundry.utils.deepClone(CORE_RESOURCES) }),

      creation: new f.SchemaField({
        /** points: assign Steps; lifepath: a Lifepath entry sets the dice; hybrid: base + Step Ups from Lifepath entries. */
        method: str("points", { choices: ["points", "lifepath", "hybrid"] }),
        baseStep: step(0),
        points: int(3, { min: 0 }),
        maxStep: step(3),
        resourceTable: str(""),
        abilityPicks: int(3, { min: 0 }),
        allowRandom: bool(true)
      }),

      harm: new f.SchemaField({
        hits: int(3, { min: 1 }),
        hitsCap: int(2, { min: 0 }),
        resistance: bool(true),
        falterConsequence: str(""),
        consequences: new f.ArrayField(new f.SchemaField({
          name: str(""),
          lethal: bool(true),
          lingering: bool(false),
          noHits: bool(false),
          description: str("")
        }), { initial: () => foundry.utils.deepClone(CORE_CONSEQUENCES) }),
        hitResolution: new f.SchemaField({
          formula: str("1d8"),
          rows: new f.ArrayField(tableRow({
            suit: str(""),
            action: str(""),
            effect: str("")
          }), { initial: () => foundry.utils.deepClone(CORE_HIT_RESOLUTION) })
        })
      }),

      lifepath: new f.SchemaField({
        tables: new f.ArrayField(new f.SchemaField({
          key: str(""),
          label: str(""),
          suit: str(""),
          formula: str("1d4"),
          description: str(""),
          entries: new f.ArrayField(new f.SchemaField({
            id: str(""),
            name: str(""),
            min: int(1),
            max: int(1),
            description: str(""),
            abilities: new f.ArrayField(str("")),
            resources: new f.ObjectField(),
            hits: int(0),
            gear: str("")
          }))
        }), {
          initial: () => [
            { key: "past", label: "Past", suit: "clubs", formula: "1d4", description: "An occupation or pursuit that occupied the character before the game.", entries: [] },
            { key: "diversion", label: "Diversion", suit: "hearts", formula: "1d4", description: "What brought the character to their present predicament.", entries: [] },
            { key: "influence", label: "Influence", suit: "diamonds", formula: "1d4", description: "Something the character aspires to.", entries: [] }
          ]
        }),
        /** Optional: the Resource an Ability usually goes with, by Ability name. */
        abilityResources: new f.ObjectField(),
        /** Optional: a set of Abilities a character may only hold a few of (e.g. Shades' supernatural Abilities, max 1). */
        restricted: new f.SchemaField({
          label: str(""),
          max: int(0, { min: 0 }),
          abilities: new f.ArrayField(str(""))
        })
      }),

      elements: new f.ArrayField(new f.SchemaField({
        key: str(""),
        label: str(""),
        /** pool | counter | trackDie | powerList | pairedTest */
        type: str("pool", { choices: ["pool", "counter", "trackDie", "powerList", "pairedTest"] }),
        /** character | party (a Team resource) */
        scope: str("character", { choices: ["character", "party"] }),
        description: str(""),
        start: int(0),
        min: int(0),
        max: int(0),
        refresh: str("none", { choices: ["none", "session", "adventure"] }),
        step: step(0),
        target: int(3),
        targetCounter: str(""),
        recastFalter: bool(false),
        abilityGate: str(""),
        usesPerSession: int(1, { min: 0 }),
        formula: str(""),
        thresholds: new f.ArrayField(new f.SchemaField({ value: int(0), effect: str("") })),
        outcomes: new f.ArrayField(tableRow({ name: str(""), description: str("") })),
        pairs: new f.ArrayField(new f.SchemaField({
          name: str(""),
          pairName: str(""),
          step: step(2),
          note: str("")
        })),
        pairTarget: int(4),
        pairReset: int(3),
        /** Track die: when it falls below D4, add 1 to this counter and, if it was already above 0, roll exhaustCheck under it. */
        exhaustCounter: str(""),
        exhaustCheck: str(""),
        exhaustNote: str("")
      })),

      gear: new f.SchemaField({
        tableKey: str(""),
        tables: new f.ArrayField(new f.SchemaField({
          entry: str(""),
          label: str(""),
          formula: str("1d6"),
          rows: new f.ArrayField(tableRow({
            name: str(""),
            supply: step(-1),
            quantity: int(1, { min: 0 })
          }))
        })),
        common: str("")
      }),

      advancement: new f.SchemaField({
        name: str("Experience"),
        abbr: str("EP"),
        award: int(1, { min: 0 }),
        abilityCost: int(3, { min: 0 }),
        resourceCost: int(5, { min: 0 }),
        hitsMultiplier: int(1, { min: 1 }),
        fortuneCost: int(1, { min: 0 }),
        fortuneAmount: int(2, { min: 0 })
      }),

      fortune: new f.SchemaField({
        enabled: bool(true),
        name: str("Fortune"),
        mode: str("pool", { choices: ["pool", "tally"] }),
        tally: int(2, { min: 0 }),
        max: int(0, { min: 0 }),
        refresh: str("adventure", { choices: ["session", "adventure"] })
      }),

      hazards: new f.HTMLField({ required: true, blank: true, initial: "" })
    };
  }

  /* -------------------------------------------- */

  /** Map of resource key to its definition. */
  get resourceMap() {
    return Object.fromEntries(this.resources.map(r => [r.key, r]));
  }

  /** Element definitions for a scope. */
  elementsFor(scope = "character") {
    return this.elements.filter(e => e.scope === scope);
  }

  /** Find a lifepath entry by id across all tables. */
  findEntry(entryId) {
    for (const table of this.lifepath.tables) {
      const entry = table.entries.find(e => e.id === entryId);
      if (entry) return { table, entry };
    }
    return null;
  }

  /** Every Ability named anywhere in the Lifepath, deduplicated. */
  get allAbilities() {
    const set = new Map();
    for (const table of this.lifepath.tables) {
      for (const entry of table.entries) {
        for (const a of entry.abilities) if (a && !set.has(a)) set.set(a, { name: a, table: table.label, entry: entry.name });
      }
    }
    return [...set.values()];
  }

  /** Is this Ability one of the genre's restricted set? */
  isRestricted(name) {
    const r = this.lifepath.restricted;
    if (!r?.max || !r.abilities.length) return false;
    const n = String(name ?? "").trim().toLowerCase();
    return r.abilities.some(a => a.trim().toLowerCase() === n);
  }

  /** How many restricted Abilities are in a list of names. */
  restrictedCount(names) {
    let n = 0;
    for (const name of names) if (this.isRestricted(name)) n += 1;
    return n;
  }

  /** Suggested Consequence definition by name, case-insensitive. */
  consequence(name) {
    const n = String(name ?? "").trim().toLowerCase();
    return this.harm.consequences.find(c => c.name.toLowerCase() === n) ?? null;
  }
}
