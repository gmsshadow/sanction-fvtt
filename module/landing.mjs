/**
 * First-run experience: a landing Scene with the Sanction cover and a welcome dialog for the GM.
 */
import { SYSTEM_ID, SYSTEM_PATH, TEMPLATES } from "./config.mjs";
import { activeGenreItem, setActiveGenre, getGenre } from "./helpers/genre.mjs";

const { DialogV2 } = foundry.applications.api;
const COVER = `${SYSTEM_PATH}/assets/sanction-cover.webp`;
const COVER_SIZE = { width: 1749, height: 1352 };

export async function onReady() {
  if (!game.user.isGM) return;
  // Only the first active GM does first-run work.
  const firstGM = game.users.find(u => u.isGM && u.active);
  if (firstGM && firstGM !== game.user) return;
  if (!game.settings.get(SYSTEM_ID, "landingCreated")) {
    await afterCoreWelcomeScene();
    await createLandingScene();
    await game.settings.set(SYSTEM_ID, "landingCreated", true);
  }
  if (game.settings.get(SYSTEM_ID, "showWelcome")) await showWelcome();
}

/** Create (or refresh) the landing Scene and activate it. */
export async function createLandingScene({ activate = true } = {}) {
  const genre = getGenre();
  const src = genre.identity.landing || COVER;
  const name = activeGenreItem()?.name ?? "Sanction";
  const size = src === COVER ? COVER_SIZE : await imageSize(src);
  const data = {
    name,
    navName: name,
    width: size.width,
    height: size.height,
    padding: 0,
    backgroundColor: genre.identity.colors.primary || "#7f1416",
    grid: { type: CONST.GRID_TYPES.GRIDLESS },
    tokenVision: false,
    initial: { x: size.width / 2, y: size.height / 2, scale: 0.5 },
    flags: { [SYSTEM_ID]: { landing: true } }
  };
  // V14 keeps background art on the Scene's Levels.
  data.levels = [{ name, background: { src } }];
  let scene = game.scenes.find(s => s.getFlag(SYSTEM_ID, "landing"));
  if (scene) {
    const level = scene.levels?.contents?.[0] ?? scene.levels?.[0];
    if (level) await level.update({ background: { src } });
    await scene.update({ name, navName: name, backgroundColor: data.backgroundColor, width: size.width, height: size.height, initial: data.initial });
  } else {
    scene = await Scene.create(data);
  }
  if (activate && scene && !scene.active) {
    // Scene#view refuses to switch while the canvas is still loading (as it can be during the ready hook).
    await canvasIdle();
    await scene.activate();
  }
  return scene;
}

/** Natural size of an image, falling back to the Sanction cover's. */
function imageSize(src) {
  return new Promise(resolve => {
    const img = new Image();
    const done = size => { clearTimeout(timer); resolve(size); };
    const timer = setTimeout(() => done(COVER_SIZE), 10000);
    img.onload = () => done(img.naturalWidth ? { width: img.naturalWidth, height: img.naturalHeight } : COVER_SIZE);
    img.onerror = () => done(COVER_SIZE);
    img.src = src;
  });
}

/**
 * On a brand-new world, core's welcome tour creates and activates its own default Scene during ready.
 * Wait for that to happen so the landing Scene is activated after it rather than being replaced by it.
 */
async function afterCoreWelcomeScene() {
  const tour = game.tours?.get("core.welcome");
  if (tour?.status !== foundry.nue.Tour.STATUS.UNSTARTED) return;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const start = Date.now();
  while (!game.scenes.get("NUEDEFAULTSCENE0") && (Date.now() - start < 10000)) await sleep(200);
  await sleep(2500); // let the tour finish panning to its Scene
}

/** Resolve once the canvas has finished loading its current Scene (or after 15 seconds). */
async function canvasIdle(timeout = 15000) {
  const start = Date.now();
  while (canvas?.loading && (Date.now() - start < timeout)) await new Promise(r => setTimeout(r, 100));
}

export async function showWelcome() {
  const modules = await findModuleGenres();
  const content = await foundry.applications.handlebars.renderTemplate(`${TEMPLATES}/dialog/welcome.hbs`, {
    cover: COVER,
    genre: activeGenreItem()?.name ?? null,
    modules: modules.map(m => m.name)
  });
  const moduleButtons = modules.slice(0, 3).map((m, i) => ({
    action: `module${i}`, icon: "fa-solid fa-book-open", label: game.i18n.format("SANCTION.Welcome.UseGenre", { name: m.short }),
    callback: () => importGenreFromPack(m.genreId, m.pack)
  }));
  return DialogV2.wait({
    window: { title: game.i18n.localize("SANCTION.Welcome.Title"), icon: "fa-solid fa-circle-nodes" },
    classes: ["sanction", "sanction-welcome"],
    position: { width: modules.length ? 760 : 560 },
    content,
    buttons: [
      ...moduleButtons,
      { action: "gif", icon: "fa-solid fa-dungeon", label: game.i18n.localize("SANCTION.Welcome.UseGif"), callback: () => importGenreFromPack("gif") },
      { action: "build", icon: "fa-solid fa-screwdriver-wrench", label: game.i18n.localize("SANCTION.Welcome.Build"), default: true, callback: () => game.sanction.openGenreBuilder() },
      { action: "hide", icon: "fa-solid fa-eye-slash", label: game.i18n.localize("SANCTION.Welcome.DontShow"), callback: () => game.settings.set(SYSTEM_ID, "showWelcome", false) }
    ],
    rejectClose: false
  });
}

/**
 * Import a genre Item from the system's Genre Setups pack, make it active and generate its world content.
 * @param {string} id      The flag id of the genre in the pack (flags.sanction.genreId).
 * @param {string} packId  The compendium holding it: the system's Genre Setups by default, or a genre module's pack.
 */
export async function importGenreFromPack(id, packId = `${SYSTEM_ID}.genres`) {
  const pack = game.packs.get(packId);
  if (!pack) return;
  const index = await pack.getIndex({ fields: ["flags"] });
  const entry = index.find(e => e.flags?.[SYSTEM_ID]?.genreId === id);
  if (!entry) return ui.notifications.warn(`Genre "${id}" not found in ${pack.title}.`);
  let item = game.items.find(i => i.getFlag(SYSTEM_ID, "genreId") === id);
  if (!item) item = await game.items.importFromCompendium(pack, entry._id);
  await setActiveGenre(item.uuid);
  await game.sanction.generateGenreContent(item);
  await createLandingScene();
  ui.notifications.info(game.i18n.format("SANCTION.Genre.Activated", { name: item.name }));
  return item;
}

/**
 * Genre Setups shipped by installed, active modules: any Sanction Item pack from a module that holds a genre Item.
 * @returns {Promise<{pack:string, genreId:string, name:string, short:string}[]>}
 */
export async function findModuleGenres() {
  const out = [];
  for (const pack of game.packs) {
    if (pack.documentName !== "Item" || pack.metadata.packageType !== "module") continue;
    if (pack.metadata.system && pack.metadata.system !== SYSTEM_ID) continue;
    let index;
    try {
      index = await pack.getIndex({ fields: ["type", "flags"] });
    } catch {
      continue;
    }
    for (const e of index) {
      if (e.type !== "genre") continue;
      const genreId = e.flags?.[SYSTEM_ID]?.genreId;
      if (!genreId) continue;
      out.push({ pack: pack.collection, genreId, name: e.name, short: e.name.replace(/\s*\(.*\)\s*$/, "") });
    }
  }
  return out;
}
