import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Handlebars from "handlebars";

const root = path.resolve(import.meta.dirname, "../templates");
const files = fs.readdirSync(root, { recursive: true }).filter(f => f.endsWith(".hbs"));

test("every template parses", () => {
  assert.ok(files.length > 20);
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), "utf8");
    assert.doesNotThrow(() => Handlebars.precompile(src), `template ${f}`);
  }
});

test("every template referenced in code exists", () => {
  const code = fs.readdirSync(path.resolve(root, "../module"), { recursive: true })
    .filter(f => f.endsWith(".mjs"))
    .map(f => fs.readFileSync(path.resolve(root, "../module", f), "utf8")).join("\n");
  const refs = [...code.matchAll(/\$\{TEMPLATES\}\/([\w/-]+\.hbs)/g)].map(m => m[1]);
  const listed = [...code.matchAll(/"((?:actor|item|apps|chat|dialog)\/[\w/-]+)"/g)].map(m => `${m[1]}.hbs`);
  for (const r of [...refs, ...listed]) assert.ok(fs.existsSync(path.join(root, r)), `missing ${r}`);
});

test("multi-part sheet templates have a single root element", () => {
  for (const f of files.filter(f => f.startsWith("actor/") || f.startsWith("item/") || f.startsWith("apps/builder/nav") || f.startsWith("apps/builder/step") || f.startsWith("apps/builder/footer"))) {
    const src = fs.readFileSync(path.join(root, f), "utf8").trim();
    const tag = src.match(/^<(\w+)/)?.[1];
    assert.ok(tag, `${f} starts with an element`);
    assert.ok(src.endsWith(`</${tag}>`), `${f} ends with </${tag}>`);
  }
});
