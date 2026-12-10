export const SYSTEM_ID = "sanction";
export const SYSTEM_PATH = `systems/${SYSTEM_ID}`;
export const TEMPLATES = `${SYSTEM_PATH}/templates`;

export const SANCTION = {
  steps: [
    { value: -1, label: "—" },
    { value: 0, label: "D4" },
    { value: 1, label: "D6" },
    { value: 2, label: "D8" },
    { value: 3, label: "D10" },
    { value: 4, label: "D12" }
  ],

  suits: {
    "": "",
    hearts: "♥",
    clubs: "♣",
    diamonds: "♦",
    spades: "♠"
  },

  /** Disposition (core p 31): 1d10 for Reaction, Attitude, Manner. */
  disposition: [
    { min: 1, max: 1, reaction: "Hostile", attitude: "Overwhelm", manner: "Hustling" },
    { min: 2, max: 3, reaction: "Inhospitable", attitude: "Mislead", manner: "Challenging" },
    { min: 4, max: 7, reaction: "Neutral", attitude: "Question", manner: "Proportionate" },
    { min: 8, max: 9, reaction: "Amiable", attitude: "Inform", manner: "Calculating" },
    { min: 10, max: 10, reaction: "Friendly", attitude: "Trade", manner: "Scrutinising" }
  ],

  /** Average Antagonist Table (core p 47). Potency is signed Steps applied to the Character. */
  aat: [
    { rating: 1, hr: [0, 0, 0.5, 0.5], hits: 2, res: -1, spc: 0, pot: 1 },
    { rating: 2, hr: [0, 0.5, 0.5, 1], hits: 3, res: -1, spc: 0, pot: 0 },
    { rating: 3, hr: [0.5, 0.5, 1, 1], hits: 4, res: 0, spc: 1, pot: 0 },
    { rating: 4, hr: [0.5, 1, 1, 2], hits: 5, res: 0, spc: 1, pot: -1 },
    { rating: 5, hr: [1, 1, 2, 2], hits: 6, res: 1, spc: 2, pot: -1 },
    { rating: 6, hr: [1, 2, 2, 3], hits: 7, res: 1, spc: 2, pot: -2 },
    { rating: 7, hr: [2, 2, 3, 3], hits: 8, res: 2, spc: 3, pot: -2 },
    { rating: 8, hr: [2, 3, 3, 4], hits: 9, res: 2, spc: 3, pot: -3 },
    { rating: 9, hr: [3, 3, 4, 4], hits: 10, res: 3, spc: 4, pot: -3 },
    { rating: 10, hr: [3, 4, 4, 5], hits: 11, res: 3, spc: 4, pot: -4 },
    { rating: 11, hr: [4, 4, 5, 5], hits: 12, res: 4, spc: 5, pot: -4 },
    { rating: 12, hr: [4, 5, 5, 5], hits: 13, res: 4, spc: 5, pot: -5 }
  ],

  /** Disease symptoms (core p 38). */
  diseaseSymptoms: ["Burning Up", "Tired", "Queasy", "Coughing", "Congested", "Bowel Issue", "Aching", "Swellings"],

  elementTypes: {
    pool: "SANCTION.Element.Type.pool",
    counter: "SANCTION.Element.Type.counter",
    trackDie: "SANCTION.Element.Type.trackDie",
    powerList: "SANCTION.Element.Type.powerList",
    pairedTest: "SANCTION.Element.Type.pairedTest"
  },

  creationMethods: {
    points: "SANCTION.Creation.Method.points",
    lifepath: "SANCTION.Creation.Method.lifepath",
    hybrid: "SANCTION.Creation.Method.hybrid"
  }
};
