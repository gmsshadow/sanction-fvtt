/**
 * With Guile, Incantation & Faith (.GIF): the example Genre Setup from the Sanction Core Rules
 * (pp 14-15, 18, 20, 44-45). Bundled with the system as the reference for a finished genre.
 */
import { stableId, STATS, rollTable, page, esc, die, SUITS } from "../lib.mjs";

const PHY = "physical", MEN = "mental", WIL = "willpower";

const entry = (table, min, name, description, abilities, extra = {}) => ({
  id: stableId(`gif/${table}/${name}`), name, min, max: min, description, abilities, resources: {}, hits: 0, gear: "", ...extra
});

const specialty = [
  entry("specialty", 1, "Rogue", "Sneaking. Hiding. Stealing. You have an aptitude for crime. Simple as that.", ["Concealment", "Devices", "Sleight-of-Hand"], { resources: { [PHY]: 2, [MEN]: 1, [WIL]: 0 } }),
  entry("specialty", 2, "Chaplain", "Ministering to the living, the dead, and those who fall somewhere between.", ["Medium", "Theology", "Ward"], { resources: { [PHY]: 1, [MEN]: 0, [WIL]: 2 } }),
  entry("specialty", 3, "Scholar", "Leveraging learning lawfully.", ["Blather", "Cantrips", "Languages"], { resources: { [PHY]: 0, [MEN]: 2, [WIL]: 1 } }),
  entry("specialty", 4, "Hireling", "They need you more than you need them.", ["Cookery", "Mend", "Scavenging"], { resources: { [PHY]: 1, [MEN]: 1, [WIL]: 1 } })
];

const diversion = [
  entry("diversion", 1, "In Debt", "You got in over your head, buoyed up by reputation and notoriety. Now you work just to keep up with the interest.", ["Appraise", "Carousing", "Deception"]),
  entry("diversion", 2, "Petty Crime", "Your fame got you in with the wrong crowd, people who led you astray and then hung you out to dry.", ["Burglary", "Parkour", "Streetwise"]),
  entry("diversion", 3, "Unrequited Love", "Your heart overruled your head, putting you in a difficult place. Now you seek escape as eagerly as you sought love.", ["Athletics", "Infiltrate", "Search (Tracking)"]),
  entry("diversion", 4, "Job Seeking", "You desperately needed the work.", ["Acting", "Begging", "Labouring"])
];

const influence = [
  entry("influence", 1, "Bard", "Telling tales of your successful ventures.", ["Acrobatics", "Perform (type)"]),
  entry("influence", 2, "Shop Keeper", "Selling high quality branded wares from one successful adventurer to the many.", ["Alchemy", "Bluff"]),
  entry("influence", 3, "Artisan", "Crafting adventuring gear for the many demands of the questing generation.", ["Construction", "Craft (type)"]),
  entry("influence", 4, "Sage", "Wisdom from the source to those with the coin to afford it.", ["Folklore", "Gossip"])
];

/** The core book's palette of .GIF Abilities by Resource (p 42). */
export const abilityResources = {
  Acrobatics: PHY, Athletics: PHY, Begging: PHY, Burglary: PHY, Carousing: PHY, Concealment: PHY, Construction: PHY,
  "Craft (type)": PHY, Infiltrate: PHY, Labouring: PHY, Mend: PHY, Parkour: PHY,
  Alchemy: MEN, Appraise: MEN, Cantrips: MEN, Devices: MEN, Folklore: MEN, Languages: MEN, "Search (Tracking)": MEN, Theology: MEN,
  Acting: WIL, Blather: WIL, Bluff: WIL, Cookery: WIL, Deception: WIL, Gossip: WIL, Medium: WIL, "Perform (type)": WIL,
  Scavenging: WIL, "Sleight-of-Hand": WIL, Streetwise: WIL, Ward: WIL
};

const g = (min, name, supply = -1, quantity = 1) => ({ min, max: min, name, supply, quantity });
const gearTables = [
  { entry: "Rogue", label: "♠ Rogue possessions", formula: "1d6", rows: [
    g(1, "Magnifier, small, brass-rimmed"), g(2, "Stick, hooked"), g(3, "Flash bomb", 1), g(4, "Old keys, ring of"),
    g(5, "Iron spikes (3) and hammer, small"), g(6, "Pocket: [1] concealed, [2] spring-loaded, [3] deep")] },
  { entry: "Scholar", label: "♦ Scholar possessions", formula: "1d6", rows: [
    g(1, "Robes, heavy leather"), g(2, "Skull, engraved"), g(3, "Mirror, obsidian"), g(4, "Book: [1] History, [2] Journal, [3] Languages"),
    g(5, "Wax, hardened, cube"), g(6, "Wand of Cleanliness", 1)] },
  { entry: "Chaplain", label: "♣ Chaplain possessions", formula: "1d6", rows: [
    g(1, "Censer, ceramic, and incense"), g(2, "Sacred bone: [1] Knuckle, [2] Toe, [3] Shin"), g(3, "Pouch: [1] Wolfsbane, [2] Garlic bulbs, [3] Salt"),
    g(4, "Flask: [1] Oil, [2] Wine, [3] Holy Water"), g(5, "Holy Symbol"), g(6, "Instrument: [1] whistle, [2] bell, [3] lyre")] },
  { entry: "Hireling", label: "♥ Hireling possessions", formula: "1d6", rows: [
    g(1, "Marbles, bag: [1] glass, [2] steel, [3] clay", 2), g(2, "Skillet, cast iron"), g(3, "Mugs, pewter (d4)"),
    g(4, "Cask, small: [1] Dried fruit, [2] Salted meat, [3] Hard tack", 1), g(5, "Rope, coil, silk (4d6 feet)"), g(6, "Lantern: [1-2] Standard, [3] Bullseye")] }
];

const COMMON = "Ordinary 1-handed weapon, Lamp, Flint & steel, Food for one day, Sturdy clothes, Boots, Bed roll, Backpack";

const CANTRIPS = [
  ["Corrode", "Mend"], ["Chill", "Warm"], ["Glow", "Shadow"], ["Whisper", "Wail"], ["Extinguish", "Ignite"],
  ["Drag", "Drop"], ["Distract", "Focus"], ["Open", "Shut"], ["Direct", "Convoluted"], ["Right", "Wrong"]
];
const cantripRows = [
  ...CANTRIPS.map(([a], i) => ({ min: i + 1, max: i + 1, name: a, description: "" })),
  ...CANTRIPS.map(([, b], i) => ({ min: i + 11, max: i + 11, name: b, description: "" }))
];
const CANTRIP_TEXT = "A minor effect on a target in line of sight, lasting a Moment over a small area. Used as an Action with a moment of concentration. Describe the outcome like a Goal; the GM rules on the effect. Think small, but meaningful.";

export const gifGenre = {
  _id: stableId("genre/gif"),
  name: "With Guile, Incantation & Faith (.GIF)",
  type: "genre",
  img: "systems/sanction/assets/sanction-cover-thumb.webp",
  system: {
    identity: {
      pitch: "<p>Low fantasy in the Shattered Dominion. The Warriors of the Grand Guild rage through dungeons in a blood-fuelled frenzy; you are the Lesser Orders who follow in their wake: rogues, scholars, chaplains and hired help. Find the clues, disarm the traps, uncover what the hero missed, and grab the treasure before the Warrior loses interest.</p>",
      cover: "systems/sanction/assets/sanction-cover.webp",
      landing: "",
      colors: { primary: "#5c2d14", accent: "#e3c36f", ink: "#241a12", paper: "#fbf7ef" },
      terms: {
        character: "Character", characters: "Lesser Orders", gm: "GM", ability: "Ability", abilities: "Abilities",
        gear: "Possessions", hits: "Hits", consequences: "Consequences", party: "Entourage", lifepath: "Lifepath"
      }
    },
    resources: [
      { key: PHY, label: "Physical", abbr: "PHY", description: "Concerns of the body: force, endurance, coordination, speed, shrugging off toxins and sickness." },
      { key: MEN, label: "Mental", abbr: "MEN", description: "Structured knowledge, clarity of thought, memory, cause and effect, lore and puzzles." },
      { key: WIL, label: "Willpower", abbr: "WIL", description: "Strength of persona, gut instinct, and sensitivity to the magical and supernatural." }
    ],
    creation: { method: "lifepath", baseStep: 0, points: 0, maxStep: 3, resourceTable: "specialty", abilityPicks: 3, allowRandom: true },
    harm: {
      hits: 3, hitsCap: 2, resistance: true, falterConsequence: "Derision",
      consequences: [
        { name: "Bleeding", lethal: true, lingering: false, noHits: false, description: "Needs bandages and stitches to stop." },
        { name: "Bruised", lethal: true, lingering: false, noHits: false, description: "" },
        { name: "Bloody", lethal: true, lingering: false, noHits: false, description: "" },
        { name: "Crushed", lethal: true, lingering: true, noHits: false, description: "Lingers until treated properly." },
        { name: "Burnt", lethal: true, lingering: false, noHits: false, description: "" },
        { name: "Poisoned", lethal: true, lingering: true, noHits: false, description: "Until neutralised it saps focus and endurance." },
        { name: "Restrained", lethal: false, lingering: false, noHits: false, description: "Non-lethal." },
        { name: "Dazed", lethal: false, lingering: false, noHits: false, description: "Non-lethal." },
        { name: "Fallen", lethal: false, lingering: false, noHits: true, description: "A Moment to get back up ends it." },
        { name: "Derision", lethal: false, lingering: false, noHits: true, description: "Recorded on every Falter. It never costs Hits but counts against Reputation in the same way. Clears at the end of each adventure." }
      ],
      hitResolution: { formula: "1d8", rows: [
        { min: 1, max: 2, suit: "hearts", action: "Back Off", effect: "Make Distance" },
        { min: 3, max: 4, suit: "clubs", action: "Jab", effect: "Bruised" },
        { min: 5, max: 6, suit: "diamonds", action: "Graze", effect: "Bloody" },
        { min: 7, max: 8, suit: "spades", action: "Strike", effect: "1 Hit" }
      ] }
    },
    lifepath: {
      tables: [
        { key: "specialty", label: "Specialty", suit: "clubs", formula: "1d4", description: "Your current focus and purpose within the team. It sets your Resources.", entries: specialty },
        { key: "diversion", label: "Diversion", suit: "hearts", formula: "1d4", description: "Why you have taken this unusual path.", entries: diversion },
        { key: "influence", label: "Influence", suit: "diamonds", formula: "1d4", description: "The long-term goal you have started to advance toward.", entries: influence }
      ],
      abilityResources
    },
    elements: [
      {
        key: "reputation", label: "Reputation", type: "counter", scope: "character",
        description: "You're the support act, but in a life or death struggle you can grab the narrative reins: raise your Reputation by 1 to recast a Falter as a success. Reputation carries over between adventures, and fame is hard to hide.",
        start: 0, min: 0, max: 0, refresh: "none", step: 0, target: 3, targetCounter: "", recastFalter: true, abilityGate: "", usesPerSession: 1, formula: "",
        thresholds: [], outcomes: [], pairs: [], pairTarget: 4, pairReset: 3
      },
      {
        key: "ego", label: "The Warrior's Ego", type: "trackDie", scope: "party",
        description: "Your Fighter starts with an Ego of D12. At the close of each adventure roll it against the highest Reputation in the party: roll lower and it Steps Down. If Ego ever falls below D4, the next adventure is the party's last.",
        start: 0, min: 0, max: 0, refresh: "none", step: 4, target: 3, targetCounter: "reputation", recastFalter: false, abilityGate: "", usesPerSession: 1, formula: "",
        thresholds: [], outcomes: [], pairs: [], pairTarget: 4, pairReset: 3
      },
      {
        key: "cantrips", label: "Cantrips", type: "powerList", scope: "character",
        description: `Characters with the Cantrips Ability roll here to find the nature of their incantation, and may learn another as they advance. ${CANTRIP_TEXT}`,
        start: 0, min: 0, max: 0, refresh: "none", step: 0, target: 3, targetCounter: "", recastFalter: false, abilityGate: "Cantrips", usesPerSession: 0, formula: "1d20",
        thresholds: [], outcomes: cantripRows, pairs: [], pairTarget: 4, pairReset: 3
      }
    ],
    gear: { tableKey: "specialty", tables: gearTables, common: COMMON },
    advancement: { name: "Experience", abbr: "EP", award: 1, abilityCost: 3, resourceCost: 5, hitsMultiplier: 1, fortuneCost: 1, fortuneAmount: 2 },
    fortune: { enabled: true, name: "Fortune", mode: "pool", tally: 2, max: 0, refresh: "adventure" },
    hazards: "<p>Disease in .GIF means throwing caution to the Fates and hoping the local temple has someone in favour with the God of Healing.</p>"
  },
  flags: { sanction: { genreId: "gif" } },
  _stats: STATS
};

/* -------------------------------------------- */
/*  Items: Abilities, Possessions, Cantrips     */
/* -------------------------------------------- */

const allEntries = [...specialty, ...diversion, ...influence];
export const gifAbilities = allEntries.flatMap(e => e.abilities.map(a => ({
  _id: stableId(`gif/ability/${a}`),
  name: a,
  type: "ability",
  img: "icons/svg/aura.svg",
  system: { resource: abilityResources[a] ?? "", negative: false, source: e.name, description: "" },
  folder: stableId("gif/folder/abilities"),
  _stats: STATS
})));

export const gifGear = [
  ...gearTables.flatMap(t => t.rows.map(r => ({
    _id: stableId(`gif/gear/${t.entry}/${r.name}`),
    name: r.name.replace(/:\s*\[.*$/, ""),
    type: "gear",
    img: "icons/svg/item-bag.svg",
    system: {
      quantity: 1, hasSupply: r.supply >= 0, supply: Math.max(0, r.supply), hasResistance: false, resistance: 0,
      weapon: false, damage: 1, piercing: 0, bonus: 0, equipped: true,
      description: `<p>${t.entry} possession (${t.formula} ${r.min}).${/\[/.test(r.name) ? ` Variants: ${esc(r.name.replace(/^[^:]*:\s*/, ""))}.` : ""}</p>`
    },
    folder: stableId("gif/folder/gear"),
    _stats: STATS
  }))),
  ...COMMON.split(", ").map(name => ({
    _id: stableId(`gif/gear/common/${name}`),
    name,
    type: "gear",
    img: name.includes("weapon") ? "icons/svg/sword.svg" : "icons/svg/item-bag.svg",
    system: {
      quantity: 1, hasSupply: false, supply: 0, hasResistance: false, resistance: 0,
      weapon: name.includes("weapon"), damage: 1, piercing: 0, bonus: 0, equipped: true,
      description: "<p>Everyone in the Lesser Orders carries this.</p>"
    },
    folder: stableId("gif/folder/gear"),
    _stats: STATS
  }))
];

export const gifCantrips = cantripRows.map(r => ({
  _id: stableId(`gif/cantrip/${r.name}`),
  name: r.name,
  type: "power",
  img: "icons/svg/sun.svg",
  system: { element: "cantrips", usesPerSession: 0, usesLeft: 0, description: `<p>${CANTRIP_TEXT}</p>` },
  folder: stableId("gif/folder/cantrips"),
  _stats: STATS
}));

export const gifItemFolders = [
  { _id: stableId("gif/folder/abilities"), name: "Abilities", type: "Item", sorting: "a", color: "#5c2d14", _stats: STATS },
  { _id: stableId("gif/folder/gear"), name: "Possessions", type: "Item", sorting: "m", color: "#5c2d14", _stats: STATS },
  { _id: stableId("gif/folder/cantrips"), name: "Cantrips", type: "Item", sorting: "m", color: "#5c2d14", _stats: STATS }
];

/* -------------------------------------------- */
/*  Tables                                      */
/* -------------------------------------------- */

const lpText = e => ({
  name: e.name,
  description: `${esc(e.description)}<br><em>${esc(e.abilities.join(", "))}</em>${Object.keys(e.resources).length ? `<br>${Object.entries(e.resources).map(([k, v]) => `${k.slice(0, 3).toUpperCase()} ${die(v)}`).join(", ")}` : ""}`
});

export const gifTables = [
  rollTable("gif/table/specialty", ".GIF: Specialty ♣", "1d4", specialty, lpText, { description: "Purpose within the team. Sets your Resources." }),
  rollTable("gif/table/diversion", ".GIF: Diversion ♥", "1d4", diversion, lpText, { description: "The struggle that put you on this path." }),
  rollTable("gif/table/influence", ".GIF: Influence ♦", "1d4", influence, lpText, { description: "What you aspire to." }),
  ...gearTables.map(t => rollTable(`gif/table/gear/${t.entry}`, `.GIF: ${t.label}`, t.formula, t.rows, r => ({ name: r.supply >= 0 ? `${r.name} [SD ${die(r.supply)}]` : r.name }))),
  rollTable("gif/table/cantrips", ".GIF: Cantrips", "1d20", cantripRows, r => ({ name: r.name }), { description: CANTRIP_TEXT })
];

/* -------------------------------------------- */
/*  Genre guide journal                         */
/* -------------------------------------------- */

const GJ = "gif/journal";
function lifepathHTML() {
  let html = "";
  for (const t of gifGenre.system.lifepath.tables) {
    html += `<h2>${SUITS[t.suit]} ${esc(t.label)} <small>${t.formula}</small></h2><p>${esc(t.description)}</p><table><thead><tr><th>${t.formula}</th><th>Entry</th><th>Description</th><th>Abilities</th></tr></thead><tbody>`;
    for (const e of t.entries) {
      const dice = Object.entries(e.resources).map(([k, v]) => `${k.slice(0, 3).toUpperCase()} ${die(v)}`).join(", ");
      html += `<tr><td>${e.min}</td><td><strong>${esc(e.name)}</strong>${dice ? `<br><em>${dice}</em>` : ""}</td><td>${esc(e.description)}</td><td>${esc(e.abilities.join(", "))}</td></tr>`;
    }
    html += "</tbody></table>";
  }
  html += "<p>Pick three of the eight Abilities your Lifepath offers, from any mix of tables. Experience can add the others later.</p>";
  return html;
}

function gearHTML() {
  let html = "<p>Roll 1d6 on your Specialty's table (and 1d3 where options are listed), then take the common kit.</p>";
  for (const t of gearTables) {
    html += `<h3>${esc(t.label)}</h3><ol>${t.rows.map(r => `<li>${esc(r.name)}${r.supply >= 0 ? ` [SD ${die(r.supply)}]` : ""}</li>`).join("")}</ol>`;
  }
  return `${html}<p><strong>Plus:</strong> ${esc(COMMON)}.</p>`;
}

export const gifJournal = [{
  _id: stableId(GJ),
  name: ".GIF: Genre Guide",
  pages: [
    page(GJ, "With Guile, Incantation & Faith", `${gifGenre.system.identity.pitch}
<h2>Who are you?</h2><p>The stereotypical party of old-school adventurers, which in the Shattered Dominion makes you a second-rate hanger-on to a Weirding Warrior. You are the clean-up crew.</p>
<h2>Getting started</h2><ol><li>Make this genre active (the welcome dialog's <em>Use .GIF example</em> does it).</li><li>Create characters: the creation wizard rolls or picks Specialty, Diversion and Influence, sets Resources from the Specialty, and rolls possessions.</li><li>Create a Party (the Entourage). It tracks the Fortune Pool and the Warrior's Ego.</li></ol>
<h2>Adventures</h2><p>The dungeon has been, broadly, cleared. Pick a published dungeon, imagine the Warrior bulldozing through it, and ask what remains: puzzles, traps, alarms, hidden treasure, aggrieved revenants, and the odd survivor.</p>`, 100000),
    page(GJ, "Lifepath", lifepathHTML(), 200000),
    page(GJ, "Possessions", gearHTML(), 300000),
    page(GJ, "Cantrips", `<p>${CANTRIP_TEXT}</p><p>Roll 1d20 (or 1d6 for the column and 1d10 for the row) when a character takes the Cantrips Ability; a new Cantrip can be learned with experience.</p><table><thead><tr><th>1d10</th><th>1-3</th><th>4-6</th></tr></thead><tbody>${CANTRIPS.map(([a, b], i) => `<tr><td>${i + 1}</td><td>${a}</td><td>${b}</td></tr>`).join("")}</tbody></table><p>Corrode might not eat through a leather strap, but it weakens it enough that a Falter will snap it. Extinguish won't drown a bonfire, but it will snuff a candle.</p>`, 400000),
    page(GJ, "Reputation, Derision and Ego", `<p><strong>Reputation:</strong> any player can recast a Falter as a success by raising their Reputation by 1. The chat card has a button for it. Reputation carries over between adventures.</p>
<p><strong>Derision:</strong> whenever a character Falters, record a Derision Consequence (also a chat card button). It never costs Hits, but counts against Reputation in the same way, and clears at the end of each adventure.</p>
<p><strong>Ego:</strong> the party's Warrior starts at D12. At the close of each adventure, roll it from the Party sheet against the highest Reputation among the characters. Roll lower and Ego Steps Down. If Ego falls below D4, the next adventure is the party's last.</p>`, 500000)
  ],
  _stats: STATS
}];
