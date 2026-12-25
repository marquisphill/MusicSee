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
const { show } = JSON.parse(read('scene-default.json')), get = id => list.find(([o]) => o.id === id)?.[0];
for (const [key, ids] of Object.entries({ show })) {
  for (const id of ids) if (!get(id)) problems.push(`"${key}" in scene-default.json lists "${id}", which has no object file.`);
  const zoom = ids.filter(id => get(id)?.zoomable).length;
  if (zoom > MAX_ZOOM || ids.length - zoom > MAX_MOON) problems.push(`"${key}" in scene-default.json has too many objects: ${ids.length - zoom} on the Moon (limit ${MAX_MOON}), ${zoom} in the zoom (limit ${MAX_ZOOM}).`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
writeFileSync('library.json', `[\n${list.map(([o, raw]) => JSON.stringify({ ...raw, id: o.id })).join(',\n')}\n]\n`);

const code = ['index.html', 'app.js', 'player.js', 'intro.js', 'gloop.js', 'deck.js', 'render.js', ...readdirSync('engine').map(f => 'engine/' + f)], text = new Map(code.map(f => [f, read(f).replace(/\?v=[0-9a-f]{8}/g, '')]));
const v = createHash('sha256').update([...text.values(), ...['style.css', 'library.json', 'scene-default.json', 'categories.json', 'prompt/object-prompt.txt'].map(read)].join('\0')).digest('hex').slice(0, 8);
for (const [f, t] of text) writeFileSync(f, f === 'index.html' ? t.replace(/(href="style\.css|src="app\.js)"/g, `$1?v=${v}"`) : t.replace(/^(import .* from '\.[^']*\.m?js)'/gm, `$1?v=${v}'`));
console.log(`${list.length} objects, version ${v}`);
