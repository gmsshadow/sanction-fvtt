/**
 * Content for the core packs: the Blank Core Setup genre, sample Threats, GM tables, macros and a rules reference.
 * Rules text is summarised, with page references to the Sanction Core Rules (2024).
 */
import { stableId, STATS, page, rollTable, esc } from "../lib.mjs";

/* -------------------------------------------- */
/*  Genre: Blank Core Setup                     */
/* -------------------------------------------- */

export const coreGenre = {
  _id: stableId("genre/core"),
  name: "Sanction Core (Blank Setup)",
  type: "genre",
  img: "systems/sanction/assets/sanction-cover-thumb.webp",
  system: {
    identity: {
      pitch: "<p>The plain Sanction core rules: Physical, Mental and Willpower, 3 Hits, D4 plus three Steps to assign, and empty Past, Diversion and Influence tables. Open it in the Genre Builder and make it your own.</p>"
    }
  },
  flags: { sanction: { genreId: "core" } },
  _stats: STATS
};

/* -------------------------------------------- */
/*  Sample Threats (core pp 34-36)              */
/* -------------------------------------------- */

const hr = (rows) => ({ formula: "1d8", rows: rows.map(([min, max, suit, action, effect]) => ({ min, max, suit, action, effect })) });
const p = s => `<p>${s}</p>`;

function npc(name, img, { hits, potency, resistance, rating, description, rows, specials, potencyNote = "" }) {
  return {
    _id: stableId(`npc/${name}`),
    name,
    type: "npc",
    img,
    system: {
      hits: { value: hits, max: hits },
      potency,
      potencyNote,
      resistance,
      rating,
      attacks: 1,
      disposition: { reaction: "Neutral", attitude: "Question", manner: "Proportionate" },
      hitResolution: hr(rows),
      description: p(description),
      specials: specials.map(([n, t]) => `<p><strong>${esc(n)}:</strong> ${t}</p>`).join(""),
      marks: ""
    },
    prototypeToken: { name, actorLink: false, disposition: -1, texture: { src: img } },
    items: [],
    _stats: STATS
  };
}

export const coreNpcs = [
  npc("Dog, Guard", "icons/svg/pawprint.svg", {
    hits: 2, potency: 0, resistance: -1, rating: 1,
    description: "A dog expects fewer breaks and asks fewer questions than a guard, but it can be distracted with food or swayed with affection.",
    rows: [
      [1, 2, "hearts", "Tail Off", "If already hurt, Make Distance and escape; otherwise snaps and bites."],
      [3, 4, "clubs", "Hang Dog", "Immobile until a PHY CH or help; inflicts another Immobile each Moment without help."],
      [5, 6, "diamonds", "Dirty Dog", "Bleeding. On a 6 the wound is infected: after 24 hours [d6: 1-3] Feverish or [4-6] Nauseated, repeating daily unless a Step Down PHY CH succeeds."],
      [7, 8, "spades", "Fierce Bite", "1 Hit"]
    ],
    specials: [["Tracking", "A powerful sense of smell: Potency 2 in Challenges to avoid it."]]
  }),
  npc("Guard (Beat Cop)", "icons/svg/cowled.svg", {
    hits: 3, potency: 0, resistance: -1, rating: 2,
    description: "Low-paid, moderately trained fodder employed to patrol and observe anything worth protecting.",
    rows: [
      [1, 2, "hearts", "By the Book", "Make Distance. PHY CH, F: Step Down next action; E: no further effect."],
      [3, 4, "clubs", "Stationary Cabinet", "Blocks the way with furniture. Step Down PHY CH, F: the Guard gets another action or attack; E: Make Distance."],
      [5, 6, "diamonds", "Paying the Bills", "1 Hit. If outnumbered more than 2 to 1, Make Distance or Network."],
      [7, 8, "spades", "Conflict Resolution", "If Reaction is 7+, tries to talk things down; otherwise threatens retribution and inflicts 1 Hit."]
    ],
    specials: [["Network", "Spends an Action on a short, innocent-seeming call for back-up, which arrives in 1d4+2 Moments."]]
  }),
  npc("Spider, Giant", "icons/svg/net.svg", {
    hits: 4, potency: -1, resistance: 0, rating: 3,
    description: "Monstrous scavengers whose spinnerets make silk to trap, store, climb and build.",
    rows: [
      [1, 2, "hearts", "Climb", "Until its next Moment, actions against the spider are Stepped Down 1."],
      [3, 4, "clubs", "Catch & Throw", "PHY CH, F: 1 Hit plus Restrained; E: Restrained."],
      [5, 6, "diamonds", "Impale", "1 Hit"],
      [7, 8, "spades", "Poison Bite", "1 Hit, Bleeding, and Greater Venom (Poison hazard)."]
    ],
    specials: [
      ["Catch & Throw", "Webs a character and hurls them, bound, at a hard surface. Restrained constricts breathing; the only action is to struggle free (PHY CH)."],
      ["Bind", "Three Restrained = Immobile: the character can no longer act. Each further pair of Restrained = 1 Hit from crushing."]
    ]
  }),
  npc("Chunk, Gooey", "icons/svg/acid.svg", {
    hits: 5, potency: -1, resistance: -1, rating: 4,
    description: "Near-transparent organisms that dissolve organic debris with powerful acids, stretching to fill any space.",
    rows: [
      [1, 2, "hearts", "Melt", "Oozes across [1] flesh, [2] weapon, [3] armour or [4] gear: Corroded."],
      [3, 4, "clubs", "Bludgeon", "Crushed and Corroded."],
      [5, 6, "diamonds", "Carve", "1 Hit, plus Crushed and Corroded."],
      [7, 8, "spades", "Engulf", "2 Hits. PHY CH, F: trapped and dissolving, 1 Hit a Moment then -1 Physical a Moment; E: Corroded. Step Down PHY CH to escape."]
    ],
    specials: [
      ["Insensate", "Immune to burning, cold, disease, charm and drowning."],
      ["Ooze", "Squeezes through tight spaces at half walking speed; Potency 2 in Challenges to spot it if hidden."],
      ["Corrode", "Three Corroded destroys gear, reduces weapon damage by 1 Hit and Steps Down armour Resistance. A fifth destroys weapons and armour."]
    ]
  }),
  npc("Statue, Animated", "icons/svg/statue.svg", {
    hits: 6, potency: -1, resistance: 2, rating: 5,
    description: "Timeless guardians given momentary purpose by enchantment, untroubled by empathy or doubt.",
    rows: [
      [1, 2, "hearts", "Immovable", "Stops moving. Attacks against it are Stepped Down 1 until its next Moment."],
      [3, 4, "clubs", "Maul", "1 Hit. PHY CH, F: knocked back D4+1 metres; E: only 1 metre."],
      [5, 6, "diamonds", "Slam", "2 Hits, plus Crushed if the defence roll was odd."],
      [7, 8, "spades", "Stomp", "2 Hits. PHY CH, F: knocked prone and Crushed; E: knocked prone."]
    ],
    specials: [
      ["Insensate", "Immune to burning, cold, disease, charm, drowning and similar mortal weaknesses."],
      ["Unyielding", "Non-magical weapons that strike it, and armour that stops its blows, gain Dulled. A third Dulled reduces weapon damage by 1 Hit or Steps Down armour Resistance; a fifth breaks the item."]
    ]
  }),
  npc("Vampire", "icons/svg/blood.svg", {
    hits: 7, potency: -2, resistance: 1, rating: 6,
    description: "Aristocratic immortals sustained by the blood of the living.",
    rows: [
      [1, 2, "hearts", "Charmed", "Potency 3 WILL CH, F: defends the Vampire or consents to Feeding next turn; cannot act against it until harmed."],
      [3, 4, "clubs", "Feeding", "1 Hit, then Take a Chance: [1-2] 2x Bleeding; [3-4] 1x Bleeding."],
      [5, 6, "diamonds", "Onslaught", "2 Hits, plus 2x Bleeding."],
      [7, 8, "spades", "Shadow Rend", "2 Hits, plus 1D3+1 Bleeding. Becomes mist and cannot be attacked until its next Moment."]
    ],
    specials: [
      ["Mist Form", "Changing to or from mist takes an action. Squeezes through tight spaces; Potency 4 in Challenges to spot if hidden."],
      ["Haste", "Takes 4 Actions a Moment, up to 2 of them attacks."]
    ]
  })
];
for (const n of coreNpcs) n.system.attacks = n.name === "Vampire" ? 2 : 1;

/* -------------------------------------------- */
/*  GM tools tables                             */
/* -------------------------------------------- */

const DISPOSITION = [
  { min: 1, max: 1, reaction: "Hostile", attitude: "Overwhelm", manner: "Hustling" },
  { min: 2, max: 3, reaction: "Inhospitable", attitude: "Mislead", manner: "Challenging" },
  { min: 4, max: 7, reaction: "Neutral", attitude: "Question", manner: "Proportionate" },
  { min: 8, max: 9, reaction: "Amiable", attitude: "Inform", manner: "Calculating" },
  { min: 10, max: 10, reaction: "Friendly", attitude: "Trade", manner: "Scrutinising" }
];
const SYMPTOMS = ["Burning Up", "Tired", "Queasy", "Coughing", "Congested", "Bowel Issue", "Aching", "Swellings"];

export const coreTables = [
  rollTable("table/reaction", "Disposition: Reaction", "1d10", DISPOSITION, r => ({ name: r.reaction }), { description: "Fight or flight (core p 31)." }),
  rollTable("table/attitude", "Disposition: Attitude", "1d10", DISPOSITION, r => ({ name: r.attitude }), { description: "Deny or share (core p 31)." }),
  rollTable("table/manner", "Disposition: Manner", "1d10", DISPOSITION, r => ({ name: r.manner }), { description: "How they go about things (core p 31)." }),
  rollTable("table/symptoms", "Disease Symptoms", "1d8", SYMPTOMS.map((s, i) => ({ min: i + 1, max: i + 1, s })), r => ({ name: r.s }), { description: "Roll twice for a new disease (core p 38)." }),
  rollTable("table/hit-resolution", "Default Hit Resolution", "1d8", [
    { min: 1, max: 2, a: "♥ Back Off", e: "Make Distance" },
    { min: 3, max: 4, a: "♣ Jab", e: "Bruised" },
    { min: 5, max: 6, a: "♦ Graze", e: "Bloody" },
    { min: 7, max: 8, a: "♠ Strike", e: "1 Hit" }
  ], r => ({ name: r.a, description: r.e }), { description: "For an average humanoid opponent (core p 26)." })
];

/* -------------------------------------------- */
/*  Macros                                      */
/* -------------------------------------------- */

const macro = (name, img, command) => ({
  _id: stableId(`macro/${name}`), name, type: "script", img, command, scope: "global", author: null, _stats: STATS
});

const speakerActor = "const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character ?? null;";

export const coreMacros = [
  macro("Take a Chance", "icons/svg/coins.svg", `${speakerActor}\ngame.sanction.takeAChance(actor);`),
  macro("Roll Disposition", "icons/svg/eye.svg", "const actor = canvas.tokens?.controlled[0]?.actor ?? null;\ngame.sanction.rollDisposition(actor);"),
  macro("Hazard: Disease", "icons/svg/poison.svg", "game.sanction.rollHazard('disease');"),
  macro("Hazard: Source of Ignition", "icons/svg/fire.svg", "game.sanction.rollHazard('ignition');"),
  macro("Hazard: Burst of Flame", "icons/svg/explosion.svg", "game.sanction.rollHazard('burst');"),
  macro("Challenge (selected token)", "icons/svg/d20-highlight.svg", `${speakerActor}\nif (!actor) return ui.notifications.warn("Select a token or assign a character.");\ngame.sanction.rollChallenge(actor);`),
  macro("Open Genre Builder", "icons/svg/book.svg", "game.sanction.openGenreBuilder();"),
  macro("Welcome and Landing Scene", "icons/svg/house.svg", "await game.sanction.createLandingScene();\ngame.sanction.showWelcome();")
];

/* -------------------------------------------- */
/*  Rules reference journal                     */
/* -------------------------------------------- */

const J = "journal/rules";
const rulesPages = [
  ["Using this system", `
<p>Sanction ships the core rules as code and leaves everything a setting changes to a <strong>Genre Setup</strong>. The GM picks or builds one, and every sheet, dialog and chat card follows it.</p>
<ol>
<li><strong>Choose a genre.</strong> The welcome dialog can import the bundled .GIF example. Genre modules add others to the <em>Genre Setups</em> compendium. Or build your own: Items directory, <em>Genre Builder</em>.</li>
<li><strong>Build it.</strong> Eight steps: Identity, Resources, Harm, Lifepath, Unique elements, Gear, Advancement, Review. <em>Generate and activate</em> creates the Abilities, RollTables and a Genre Guide journal.</li>
<li><strong>Make characters.</strong> Create a Character actor and press <em>Create</em> on its sheet to walk through the Lifepath, Resources, Abilities, gear and Hits.</li>
<li><strong>Make a Party.</strong> Actors directory, <em>Party</em>. Drag characters onto it. It holds the shared Fortune Pool, team resources and the Moment tracker.</li>
<li><strong>Play.</strong> Click a Resource die (or an Ability chip) to open the Challenge dialog. Target a Threat token first to include its Potency.</li>
</ol>
<p>The padlock in a sheet header switches between play mode and edit mode.</p>`],
  ["Challenges and Steps", `
<p>When success is in doubt the GM states the Consequence of a Falter, names the Resource, and lists any Step Ups or Step Downs (core pp 8-10). The player rolls the Resource die after those Steps.</p>
<ul><li><strong>3 or more:</strong> success.</li><li><strong>1 or 2:</strong> the Challenge Falters and the stated Consequence applies.</li></ul>
<p>Dice run D4, D6, D8, D10, D12. A Step Up moves one size up, a Step Down one size down. Abilities usually give a Step Up, prevent a Step Down, or make a Challenge possible at all.</p>
<p>In the Challenge dialog, tick the Abilities, gear and Consequences that apply. A target's Potency is added automatically; the GM's other Steps go in <em>Other Steps</em>.</p>`],
  ["Call to Fail and Take a Chance", `
<p><strong>Call to Fail</strong> (core p 11): if the die is Stepped Down below D4 but the GM still allows the attempt, there is no roll. The GM states the unavoidable cost; the player takes the pain or drops out. The dialog turns into a Call to Fail card with both buttons.</p>
<p><strong>Take a Chance</strong> (core p 5): a pure 50/50, rolled as a D6 needing 4 or more. Use the button on the character sheet or the macro.</p>`],
  ["Consequences and Hits", `
<p>Damage removes Hits; everything else is a named Consequence (core pp 12, 27). Like-named Consequences stack, and the 3rd, 5th and 7th of a name each cost a Hit. The sheet shows each stack as pips, with the Hit pips ringed.</p>
<p>Non-lethal Consequences that would cost a Hit call for a Take a Chance instead: a Falter leaves the target Subdued until they are down to 2 or fewer. Lingering Consequences survive a night's rest until treated.</p>
<p>At 0 Hits a character is <strong>Out of Action</strong>. Further harm Steps Down a Resource of the player's choice for each Hit; a Resource below D4 means death (core p 28).</p>`],
  ["Threats and Moments", `
<p>Fights run in Moments (core pp 23-28), each with four steps: Set the Scene; State Goals (GM first, then players); Resolve Actions (players first); Confirm Outcomes. Only players roll. The Party sheet tracks the Moment and posts each step to chat.</p>
<p>A Threat's <strong>Potency</strong> Steps a character's roll against it. On a successful attack a character deals base damage, usually 1 Hit. When a character Falters an attack, or fails to defend, the Threat rolls its <strong>Hit Resolution</strong> table; the chat card offers that roll and an Apply button.</p>
<p><strong>Resistance</strong>: a protected target rolls its Resistance die after a hit; a Falter lets the harm through. Armour piercing Steps it Down, and below D4 it gives no defence.</p>
<p><strong>Evasion</strong>: instead of attacking, a character may Step Up to avoid harm from one or two opponents this Moment.</p>`],
  ["Recovery", `
<ul>
<li><strong>Consequences:</strong> up to 20 minutes each, sometimes needing equipment.</li>
<li><strong>Hits:</strong> one per 2 hours of rest; a full 8 hours restores all Hits and Consequences (lingering ones excepted).</li>
<li><strong>Resources:</strong> between adventures, with medical attention. Use <em>Restore Resources</em> in edit mode.</li>
</ul>`],
  ["Supply Dice", `
<p>Consumable gear has a Supply Die (core pp 20-21). Roll it in the first pause after use. A 1 or 2 Steps it Down; a Falter on D4 empties it until replenished. Click the gear name on the sheet to roll. Finding or buying more usually Steps it Up once.</p>`],
  ["Disposition, Experience and Fortune", `
<p><strong>Disposition</strong> (core p 31): 1d10 each for Reaction, Attitude and Manner. Roll it from an NPC sheet or the macro.</p>
<p><strong>Experience</strong> (core p 32): 1 point a session. 3 points buys an Ability, points equal to current Hits buy a Hit, 5 points Step Up a Resource. The Notes tab has the buttons.</p>
<p><strong>Fortune</strong> (core pp 43-45): re-roll any one die. Either a shared Pool (one token per person at the table, GM included) on the Party sheet, or a personal Tally (usually 2). It refreshes between adventures. A Challenge card's <em>Spend Fortune</em> button re-rolls it.</p>`],
  ["Hazards", `
<p>Hazards are inanimate Threats (core pp 37-39).</p>
<ul>
<li><strong>Falling:</strong> 2 m or more needs a Physical Challenge. Falter: 1 Hit plus 1 per further 2 m; else 0 plus 1 per further 2 m. Then Fallen until a Moment is spent getting up.</li>
<li><strong>Disease:</strong> D6 (Falter: nasty), 1d8 twice for symptoms, 3d6 (doubled if nasty) with a D10 for days or hours. Use the macro.</li>
<li><strong>Poison:</strong> a Physical Challenge; the outcome depends on Alcohol, Lesser or Greater toxin.</li>
<li><strong>Burning:</strong> ignition on a D6 Falter; bursts of flame give 1 or 2 Burnt; trapped in fire escalates each Moment.</li>
</ul>`]
];

export const coreJournal = [{
  _id: stableId(J),
  name: "Sanction Rules Reference",
  pages: rulesPages.map(([name, content], i) => page(J, name, content.trim(), (i + 1) * 100000)),
  _stats: STATS
}];
