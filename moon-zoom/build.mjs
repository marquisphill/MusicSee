// Run after changing anything in this folder: node build.mjs
// 1. Checks every file in objects/ and packs them into library.json, so the page loads one file. Any new object file is picked up by itself.
// 2. Stamps the links between files with a version made from their contents, so a browser never mixes old and new files.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readObject } from './engine/object-format.mjs';
import { MAX_MOON, MAX_ZOOM } from './engine/plan.mjs';

process.chdir(import.meta.dirname);
const read = f => readFileSync(f, 'utf8'), categories = JSON.parse(read('categories.json')), problems = [], seen = new Map(), list = [];
for (const f of readdirSync('objects').filter(f => f.endsWith('.json')).sort()) {
  const { object, errors, warnings } = readObject(read(`objects/${f}`), { describe: true });
  if (!object) { problems.push(`${f}: ${errors.join(' ')}`); continue; }
  for (const w of warnings) console.warn(`Check ${f}: ${w}`);
  if (seen.has(object.id)) problems.push(`${f} has the same id as ${seen.get(object.id)}: "${object.id}"`);
  if (!categories.some(c => c.id === object.category)) problems.push(`${f}: "category" must be one of ${categories.map(c => c.id).join(', ')}.`);
  if (object.id.startsWith('my-')) problems.push(`${f}: ids that start with "my-" are kept for visitors' own objects.`);
  seen.set(object.id, f); list.push([object, JSON.parse(read(`objects/${f}`))]);
}
// The ready-made scenes under Scenes.
const SCENE_KINDS = ['human', 'natural'], scenes = JSON.parse(read('scenes.json')), objects = new Map(list.map(([o]) => [o.id, o]));
if (new Set(scenes.map(s => s.id)).size < scenes.length) problems.push('scenes.json: two scenes have the same id.');
for (const s of scenes) {
  const missing = s.ids.filter(id => !objects.has(id)), found = s.ids.filter(id => objects.has(id)).map(id => objects.get(id)), big = found.filter(o => !o.zoomable).length;
  if (missing.length) problems.push(`scenes.json, ${s.id}: no such object: ${missing.join(', ')}.`);
  if (!s.name || !s.blurb || !SCENE_KINDS.includes(s.kind)) problems.push(`scenes.json, ${s.id}: needs a name, a blurb, and a kind that is one of ${SCENE_KINDS.join(', ')}.`);
  if (new Set(s.ids).size < 8 || new Set(s.ids).size < s.ids.length) problems.push(`scenes.json, ${s.id}: needs at least 8 objects, each one once.`);
  if (big > MAX_MOON || found.length - big > MAX_ZOOM) problems.push(`scenes.json, ${s.id}: too many objects for the Moon.`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
writeFileSync('library.json', `[\n${list.map(([o, raw]) => JSON.stringify({ ...raw, id: o.id })).join(',\n')}\n]\n`);

const code = ['index.html', 'app.js', 'player.js', 'intro.js', 'gloop.js', 'deck.js', 'quick.js', 'wheel.js', 'haptics.js', 'idle.js', 'game.js', 'spin.js', 'render.js', ...readdirSync('engine').map(f => 'engine/' + f)], text = new Map(code.map(f => [f, read(f).replace(/\?v=[0-9a-f]{8}/g, '')]));
const v = createHash('sha256').update([...text.values(), ...['style.css', 'library.json', 'categories.json', 'scenes.json', 'prompt/object-prompt.txt'].map(read)].join('\0')).digest('hex').slice(0, 8);
for (const [f, t] of text) writeFileSync(f, f === 'index.html' ? t.replace(/(href="style\.css|src="app\.js)"/g, `$1?v=${v}"`) : t.replace(/^(import .* from '\.[^']*\.m?js)'/gm, `$1?v=${v}'`));
console.log(`${list.length} objects, ${scenes.length} scenes, version ${v}`);
