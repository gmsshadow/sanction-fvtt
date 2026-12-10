/**
 * The Genre Builder: an 8-step wizard that edits a `genre` Item.
 *   1 Identity, 2 Resources, 3 Harm, 4 Lifepath, 5 Unique elements, 6 Gear, 7 Advancement, 8 Review and generate.
 * It edits a working copy and writes it back on Save, so a half-finished step never breaks a live game.
 */
import { TEMPLATES, SANCTION } from "../config.mjs";
import { setActiveGenre, refreshGenre, activeGenreItem } from "../helpers/genre.mjs";
import { generateGenreContent } from "../helpers/genre-content.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export const BUILDER_STEPS = ["identity", "resources", "harm", "lifepath", "elements", "gear", "advancement", "review"];

/** Blank rows for each list the builder can add to. */
const BLANKS = {
  resources: () => ({ key: "", label: "", abbr: "", description: "" }),
  "harm.consequences": () => ({ name: "", lethal: true, lingering: false, noHits: false, description: "" }),
  "harm.hitResolution.rows": rows => { const n = (rows.at(-1)?.max ?? 0) + 1; return { min: n, max: n, suit: "", action: "", effect: "" }; },
  "lifepath.tables": rows => ({ key: `table${rows.length + 1}`, label: "", suit: "", formula: "1d4", description: "", entries: [] }),
  entries: rows => { const n = (rows.at(-1)?.max ?? 0) + 1; return { id: foundry.utils.randomID(), name: "", min: n, max: n, description: "", abilities: [], resources: {}, hits: 0, gear: "" }; },
  elements: rows => ({
    key: `element${rows.length + 1}`, label: "", type: "pool", scope: "character", description: "", start: 0, min: 0, max: 0,
    refresh: "none", step: 0, target: 3, targetCounter: "", recastFalter: false, abilityGate: "", usesPerSession: 1, formula: "",
    thresholds: [], outcomes: [], pairs: [], pairTarget: 4, pairReset: 3,
    exhaustCounter: "", exhaustCheck: "", exhaustNote: ""
  }),
  thresholds: () => ({ value: 0, effect: "" }),
  outcomes: rows => { const n = (rows.at(-1)?.max ?? 0) + 1; return { min: n, max: n, name: "", description: "" }; },
  pairs: () => ({ name: "", pairName: "", step: 2, note: "" }),
  "gear.tables": () => ({ entry: "", label: "", formula: "1d6", rows: [] }),
  rows: rows => { const n = (rows.at(-1)?.max ?? 0) + 1; return { min: n, max: n, name: "", supply: -1, quantity: 1 }; }
};

export class GenreBuilder extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(item, options = {}) {
    super(options);
    this.item = item;
    this.data = item.system.toObject();
    this.step = 0;
    this.dirty = false;
  }

  static DEFAULT_OPTIONS = {
    id: "sanction-genre-builder-{id}",
    tag: "form",
    classes: ["sanction", "genre-builder"],
    window: { icon: "fa-solid fa-screwdriver-wrench", resizable: true },
    position: { width: 980, height: 760 },
    form: { submitOnChange: false, closeOnSubmit: false },
    actions: {
      goto: GenreBuilder.#onGoto,
      next: GenreBuilder.#onNext,
      prev: GenreBuilder.#onPrev,
      add: GenreBuilder.#onAdd,
      remove: GenreBuilder.#onRemove,
      move: GenreBuilder.#onMove,
      save: GenreBuilder.#onSave,
      generate: GenreBuilder.#onGenerate,
      exportJSON: GenreBuilder.#onExport,
      importJSON: GenreBuilder.#onImport,
      pickImage: GenreBuilder.#onPickImage,
      resetCore: GenreBuilder.#onResetCore
    }
  };

  static PARTS = {
    nav: { template: `${TEMPLATES}/apps/builder/nav.hbs` },
    step: { template: `${TEMPLATES}/apps/builder/step.hbs`, scrollable: [".builder-step"] },
    footer: { template: `${TEMPLATES}/apps/builder/footer.hbs` }
  };

  get title() {
    return game.i18n.format("SANCTION.Builder.Title", { name: this.item.name });
  }

  get stepId() {
    return BUILDER_STEPS[this.step];
  }

  async _prepareContext() {
    const d = this.data;
    const resourceKeys = d.resources.map(r => r.key).filter(Boolean);
    const stepOptions = SANCTION.steps.map(s => ({ value: s.value, label: s.value < 0 ? "—" : s.label }));
    const counters = d.elements.filter(e => e.type === "counter" || e.type === "pool");
    return {
      item: this.item,
      d,
      steps: BUILDER_STEPS.map((id, i) => ({ id, n: i + 1, label: game.i18n.localize(`SANCTION.Builder.Step.${id}`), active: i === this.step, done: i < this.step })),
      stepId: this.stepId,
      stepPartial: `${TEMPLATES}/apps/builder/${this.stepId}.hbs`,
      stepTitle: game.i18n.localize(`SANCTION.Builder.Step.${this.stepId}`),
      stepHint: game.i18n.localize(`SANCTION.Builder.Hint.${this.stepId}`),
      isFirst: this.step === 0,
      isLast: this.step === BUILDER_STEPS.length - 1,
      dirty: this.dirty,
      isActive: activeGenreItem()?.uuid === this.item.uuid,
      stepOptions,
      stepOptionsNoNone: stepOptions.filter(s => s.value >= 0),
      suitOptions: Object.entries(SANCTION.suits).map(([key, label]) => ({ key, label: label || "—" })),
      methodOptions: Object.entries(SANCTION.creationMethods).map(([key, label]) => ({ key, label: game.i18n.localize(label) })),
      typeOptions: Object.entries(SANCTION.elementTypes).map(([key, label]) => ({ key, label: game.i18n.localize(label) })),
      refreshOptions: ["none", "session", "adventure"].map(k => ({ key: k, label: game.i18n.localize(`SANCTION.Refresh.Option.${k}`) })),
      scopeOptions: ["character", "party"].map(k => ({ key: k, label: game.i18n.localize(`SANCTION.Element.Scope.${k}`) })),
      counterOptions: [{ key: "", label: "—" }, ...counters.map(c => ({ key: c.key, label: c.label || c.key }))],
      tableOptions: [{ key: "", label: "—" }, ...d.lifepath.tables.map(t => ({ key: t.key, label: t.label || t.key }))],
      resourceKeys,
      resourceDefs: d.resources,
      hybrid: d.creation.method === "hybrid",
      lifepathSets: d.creation.method !== "points",
      gearEntryOptions: this.#gearEntryOptions(),
      review: this.#review()
    };
  }

  #gearEntryOptions() {
    const table = this.data.lifepath.tables.find(t => t.key === this.data.gear.tableKey);
    return [{ key: "", label: "—" }, ...(table?.entries ?? []).map(e => ({ key: e.name, label: e.name }))];
  }

  /** Checks and a summary shown on the Review step. */
  #review() {
    const d = this.data;
    const problems = [];
    const keys = d.resources.map(r => r.key);
    if (!d.resources.length) problems.push(game.i18n.localize("SANCTION.Builder.Check.NoResources"));
    if (new Set(keys).size !== keys.length || keys.some(k => !k)) problems.push(game.i18n.localize("SANCTION.Builder.Check.ResourceKeys"));
    for (const t of d.lifepath.tables) {
      if (!t.entries.length) problems.push(game.i18n.format("SANCTION.Builder.Check.EmptyTable", { table: t.label || t.key }));
      const faces = Number(String(t.formula).match(/d(\d+)/i)?.[1] ?? 0);
      for (let n = 1; n <= faces; n++) {
        if (!t.entries.some(e => n >= e.min && n <= e.max)) {
          problems.push(game.i18n.format("SANCTION.Builder.Check.Gap", { table: t.label || t.key, n }));
          break;
        }
      }
      if (d.creation.method !== "points" && t.key === d.creation.resourceTable) {
        for (const e of t.entries) {
          if (keys.some(k => e.resources?.[k] === undefined || e.resources?.[k] === "")) {
            problems.push(game.i18n.format("SANCTION.Builder.Check.EntryResources", { entry: e.name || "?" }));
            break;
          }
        }
      }
    }
    if (d.creation.method !== "points" && !d.creation.resourceTable) problems.push(game.i18n.localize("SANCTION.Builder.Check.ResourceTable"));
    const ekeys = d.elements.map(e => e.key);
    if (new Set(ekeys).size !== ekeys.length || ekeys.some(k => !k)) problems.push(game.i18n.localize("SANCTION.Builder.Check.ElementKeys"));
    const abilities = new Set();
    for (const t of d.lifepath.tables) for (const e of t.entries) for (const a of e.abilities) abilities.add(a);
    return {
      problems,
      stats: [
        { label: game.i18n.localize("SANCTION.Resources"), value: d.resources.map(r => r.label).join(", ") },
        { label: game.i18n.localize("SANCTION.Builder.Step.lifepath"), value: d.lifepath.tables.map(t => `${t.label} (${t.entries.length})`).join(", ") },
        { label: game.i18n.localize("SANCTION.Abilities"), value: abilities.size },
        { label: game.i18n.localize("SANCTION.Builder.Step.elements"), value: d.elements.map(e => e.label).join(", ") || "—" },
        { label: game.i18n.localize("SANCTION.Builder.Step.gear"), value: d.gear.tables.length },
        { label: d.identity.terms.hits, value: d.harm.hits },
        { label: d.fortune.name, value: d.fortune.enabled ? game.i18n.localize(`SANCTION.Fortune.Mode.${d.fortune.mode}`) : "—" }
      ]
    };
  }

  /* -------------------------------------------- */
  /*  Editing                                     */
  /* -------------------------------------------- */

  /** Write each changed input straight into the working copy. */
  _onChangeForm(formConfig, event) {
    const el = event.target;
    if (!el?.name) return;
    let value;
    if (el.type === "checkbox") value = el.checked;
    else if (el.type === "number" || el.dataset.dtype === "Number") value = el.value === "" ? 0 : Number(el.value);
    else if (el.dataset.dtype === "List") value = el.value.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    else value = el.value;
    if (el.dataset.key) value = slugify(value);
    if (el.dataset.dtype === "StepOrBlank") {
      // Resource dice on a Lifepath entry: blank removes it.
      if (el.value === "") {
        const parent = el.name.split(".").slice(0, -1).join(".");
        const key = el.name.split(".").at(-1);
        const obj = foundry.utils.getProperty(this.data, parent) ?? {};
        delete obj[key];
        foundry.utils.setProperty(this.data, parent, obj);
        this.#markDirty();
        return;
      }
      value = Number(el.value);
    }
    foundry.utils.setProperty(this.data, el.name, value);
    // Keep a resource key in step with its label until the GM sets one by hand.
    if (/^resources\.\d+\.label$/.test(el.name) || /^elements\.\d+\.label$/.test(el.name)) {
      const base = el.name.replace(/\.label$/, "");
      const row = foundry.utils.getProperty(this.data, base);
      if (row && (!row.key || row._autoKey)) {
        row.key = slugify(value);
        row._autoKey = true;
      }
    }
    this.#markDirty();
    if (el.dataset.rerender !== undefined) this.render({ parts: ["step"] });
  }

  /**
   * Rich-text editors only fire "change" when their own Save is used, so copy any unsaved
   * editor text into the working copy before the step is re-rendered, saved or closed.
   */
  #flushEditors() {
    for (const el of this.element?.querySelectorAll("prose-mirror[name]") ?? []) {
      const value = el.value;
      if (value === el._value) continue;
      el._setValue(value);
      foundry.utils.setProperty(this.data, el.name, value);
      this.#markDirty();
    }
  }

  /** @override */
  async _preRender(context, options) {
    this.#flushEditors();
    return super._preRender(context, options);
  }

  #markDirty() {
    if (this.dirty) return;
    this.dirty = true;
    this.element?.classList.add("dirty");
  }

  /** Path from a button's data-path, with {i} style indices already in the template. */
  static #list(target) {
    const path = target.dataset.path;
    return { path, list: foundry.utils.getProperty(this.data, path) };
  }

  static #onGoto(event, target) {
    this.step = Number(target.dataset.step);
    this.render();
  }

  static #onNext() {
    this.step = Math.min(BUILDER_STEPS.length - 1, this.step + 1);
    this.render();
  }

  static #onPrev() {
    this.step = Math.max(0, this.step - 1);
    this.render();
  }

  static #onAdd(event, target) {
    const { path, list } = GenreBuilder.#list.call(this, target);
    if (!Array.isArray(list)) return;
    const kind = target.dataset.kind ?? path;
    const make = BLANKS[kind] ?? BLANKS[path.split(".").at(-1)];
    list.push(make ? make(list) : {});
    this.#markDirty();
    this.render({ parts: ["step"] });
  }

  static #onRemove(event, target) {
    const { list } = GenreBuilder.#list.call(this, target);
    if (!Array.isArray(list)) return;
    list.splice(Number(target.dataset.index), 1);
    this.#markDirty();
    this.render({ parts: ["step"] });
  }

  static #onMove(event, target) {
    const { list } = GenreBuilder.#list.call(this, target);
    const i = Number(target.dataset.index);
    const j = i + Number(target.dataset.dir);
    if (!Array.isArray(list) || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.#markDirty();
    this.render({ parts: ["step"] });
  }

  static #onPickImage(event, target) {
    const path = target.dataset.path;
    const fp = new foundry.applications.apps.FilePicker.implementation({
      type: "image",
      current: foundry.utils.getProperty(this.data, path),
      callback: src => {
        foundry.utils.setProperty(this.data, path, src);
        this.#markDirty();
        this.render({ parts: ["step"] });
      }
    });
    return fp.browse();
  }

  static async #onResetCore() {
    const ok = await DialogV2.confirm({
      window: { title: game.i18n.localize("SANCTION.Builder.ResetCore") },
      content: `<p>${game.i18n.localize("SANCTION.Builder.ResetCoreHint")}</p>`
    });
    if (!ok) return;
    const Model = CONFIG.Item.dataModels.genre;
    this.data = new Model({}, {}).toObject();
    this.#markDirty();
    this.render();
  }

  /** Strip helper flags and write the working copy back to the Item. */
  async save() {
    this.#flushEditors();
    const clean = foundry.utils.deepClone(this.data);
    for (const r of clean.resources) delete r._autoKey;
    for (const e of clean.elements) delete e._autoKey;
    for (const t of clean.lifepath.tables) for (const e of t.entries) if (!e.id) e.id = foundry.utils.randomID();
    await this.item.update({ system: clean }, { diff: false, recursive: false });
    this.data = this.item.system.toObject();
    this.dirty = false;
    this.element?.classList.remove("dirty");
    refreshGenre();
    ui.notifications.info(game.i18n.format("SANCTION.Builder.Saved", { name: this.item.name }));
  }

  static async #onSave() {
    await this.save();
    this.render();
  }

  static async #onGenerate() {
    if (this.dirty) await this.save();
    await generateGenreContent(this.item);
    await setActiveGenre(this.item.uuid);
    ui.notifications.info(game.i18n.format("SANCTION.Builder.Generated", { name: this.item.name }));
    this.render();
  }

  static async #onExport() {
    if (this.dirty) await this.save();
    const data = this.item.toCompendium(null, { clearOwnership: true, clearFolder: true, keepId: true });
    data.flags ??= {};
    data.flags.sanction = { exportedWith: game.system.version, exportedAt: new Date().toISOString() };
    const filename = `sanction-genre-${slugify(this.item.name)}.json`;
    foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", filename);
  }

  static async #onImport() {
    const content = `<div class="form-group"><input type="file" name="file" accept=".json,application/json"></div><p class="hint">${game.i18n.localize("SANCTION.Builder.ImportHint")}</p>`;
    const file = await DialogV2.prompt({
      window: { title: game.i18n.localize("SANCTION.Builder.Import") },
      content,
      ok: { callback: (e, b) => b.form.elements.file.files[0] },
      rejectClose: false
    });
    if (!file) return;
    const json = JSON.parse(await foundry.utils.readTextFromFile(file));
    const system = json.system ?? json;
    const Model = CONFIG.Item.dataModels.genre;
    this.data = new Model(system, {}).toObject();
    this.#markDirty();
    this.render();
  }

  async close(options = {}) {
    this.#flushEditors();
    if (this.dirty && !options.force) {
      const choice = await DialogV2.wait({
        window: { title: game.i18n.localize("SANCTION.Builder.Unsaved") },
        content: `<p>${game.i18n.localize("SANCTION.Builder.UnsavedHint")}</p>`,
        buttons: [
          { action: "save", label: game.i18n.localize("SANCTION.Builder.Save"), default: true },
          { action: "discard", label: game.i18n.localize("SANCTION.Builder.Discard") },
          { action: "cancel", label: game.i18n.localize("Cancel") }
        ],
        rejectClose: false
      });
      if (!choice || choice === "cancel") return this;
      if (choice === "save") await this.save();
    }
    return super.close(options);
  }
}

export function slugify(text) {
  return String(text ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase()) || "key";
}
