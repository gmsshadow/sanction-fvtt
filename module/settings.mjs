import { SYSTEM_ID } from "./config.mjs";

export function registerSettings() {
  game.settings.register(SYSTEM_ID, "activeGenre", {
    name: "SANCTION.Settings.ActiveGenre",
    hint: "SANCTION.Settings.ActiveGenreHint",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(SYSTEM_ID, "welcomeShown", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register(SYSTEM_ID, "landingCreated", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register(SYSTEM_ID, "showWelcome", {
    name: "SANCTION.Settings.ShowWelcome",
    hint: "SANCTION.Settings.ShowWelcomeHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
}
