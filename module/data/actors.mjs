import { consequenceHits, clampStep } from "../helpers/steps.mjs";
import { CORE_HIT_RESOLUTION } from "./genre.mjs";

const f = foundry.data.fields;
const str = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const int = (initial = 0, opts = {}) => new f.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const step = (initial = 0) => int(initial, { min: -1, max: 4 });
const html = () => new f.HTMLField({ required: true, blank: true, initial: "" });

/* -------------------------------------------- */
/*  Character                                   */
/* -------------------------------------------- */

export class CharacterData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      resources: new f.TypedObjectField(new f.SchemaField({
        step: step(0),
        max: step(0)
      })),
      hits: new f.SchemaField({
        value: int(3, { min: 0 }),
        max: int(3, { min: 0 })
      }),
      dead: new f.BooleanField({ initial: false }),
      lifepath: new f.ArrayField(new f.SchemaField({
        table: str(""),
        entry: str(""),
        name: str(""),
        notes: str("")
      })),
      /** Genre element state keyed by element key: { value, step, uses, pairs:[{step,target}] } */
      elements: new f.ObjectField(),
      fortune: new f.SchemaField({
        value: int(0, { min: 0 })
      }),
      experience: new f.SchemaField({
        earned: int(0, { min: 0 }),
        spent: int(0, { min: 0 })
      }),
      details: new f.SchemaField({
        player: str(""),
        pronouns: str(""),
        age: str(""),
        look: str(""),
        biography: html(),
        notes: html()
      }),
      created: new f.BooleanField({ initial: false })
    };
  }

  prepareDerivedData() {
    this.outOfAction = this.hits.value <= 0;
    this.experience.value = Math.max(0, this.experience.earned - this.experience.spent);
    for (const res of Object.values(this.resources)) {
      res.step = clampStep(res.step);
      res.max = Math.max(res.max ?? res.step, res.step);
    }
  }
}

/* -------------------------------------------- */
/*  NPC / Threat                                */
/* -------------------------------------------- */

export class NpcData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      hits: new f.SchemaField({
        value: int(2, { min: 0 }),
        max: int(2, { min: 0 })
      }),
      /** Signed Steps applied to a Character's roll against this Threat (negative = Step Down). */
      potency: int(0, { min: -6, max: 6 }),
      potencyNote: str(""),
      /** Resistance die step; -1 = none. */
      resistance: step(-1),
      rating: int(0, { min: 0, max: 12 }),
      attacks: int(1, { min: 0 }),
      disposition: new f.SchemaField({
        reaction: str("Neutral"),
        attitude: str("Question"),
        manner: str("Proportionate")
      }),
      hitResolution: new f.SchemaField({
        formula: str("1d8"),
        rows: new f.ArrayField(new f.SchemaField({
          min: int(1),
          max: int(1),
          suit: str(""),
          action: str(""),
          effect: str("")
        }), { initial: () => foundry.utils.deepClone(CORE_HIT_RESOLUTION) })
      }),
      description: html(),
      specials: html(),
      marks: html()
    };
  }

  prepareDerivedData() {
    this.outOfAction = this.hits.value <= 0;
  }
}

/* -------------------------------------------- */
/*  Party                                       */
/* -------------------------------------------- */

export class PartyData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      members: new f.ArrayField(str("")),
      fortune: new f.SchemaField({
        value: int(0, { min: 0 }),
        max: int(0, { min: 0 })
      }),
      elements: new f.ObjectField(),
      moment: int(0, { min: 0 }),
      phase: int(0, { min: 0, max: 3 }),
      notes: html()
    };
  }

  get memberActors() {
    return this.members.map(uuid => fromUuidSync(uuid)).filter(a => a);
  }
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export class AbilityData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      resource: str(""),
      negative: new f.BooleanField({ initial: false }),
      source: str(""),
      description: html()
    };
  }
}

export class GearData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      quantity: int(1, { min: 0 }),
      /** Supply Die step; -1 = no Supply Die (or depleted when hasSupply). */
      hasSupply: new f.BooleanField({ initial: false }),
      supply: step(0),
      hasResistance: new f.BooleanField({ initial: false }),
      resistance: step(0),
      weapon: new f.BooleanField({ initial: false }),
      damage: int(1, { min: 0 }),
      piercing: int(0, { min: 0 }),
      bonus: int(0, { min: -4, max: 4 }),
      equipped: new f.BooleanField({ initial: true }),
      description: html()
    };
  }

  get depleted() {
    return this.hasSupply && this.supply < 0;
  }
}

export class ConsequenceData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      count: int(1, { min: 0 }),
      lethal: new f.BooleanField({ initial: true }),
      lingering: new f.BooleanField({ initial: false }),
      /** Does not count toward Hits (e.g. Derision in .GIF). */
      noHits: new f.BooleanField({ initial: false }),
      /** Steps this Consequence normally takes off a relevant roll. */
      stepDown: int(1, { min: 0, max: 4 }),
      recovery: str(""),
      description: html()
    };
  }

  prepareDerivedData() {
    this.hitsCaused = this.noHits ? 0 : consequenceHits(this.count);
  }
}

export class PowerData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      element: str(""),
      usesPerSession: int(1, { min: 0 }),
      usesLeft: int(1, { min: 0 }),
      description: html()
    };
  }
}
