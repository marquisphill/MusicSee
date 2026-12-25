// Your Debt is the one built-in object a visitor can change: $1 bills worth any amount, in one stack from the ground and laid side by side from above.
export const DEBT_ID = 'your-debt', DEBT_START = 105_444, DEBT_MAX = 999_999_999;
export const BILL = 0.0043 * 0.0254; // metres thick, from the 0.0043 inches of a US banknote

export const dollars = n => '$' + n.toLocaleString('en-US');
/** "$12,500", "12500.75" or "12 500" as whole dollars, or null when it isn't an amount from $1 to the limit. */
export function readDollars(text) {
  const s = String(text).replace(/[$,\s]/g, ''), n = Math.round(Number(s));
  return /^\d+(\.\d*)?$/.test(s) && n >= 1 && n <= DEBT_MAX ? n : null;
}
const tall = m => { const [v, u] = m >= 1000 ? [m / 1000, 'km'] : m >= 1 ? [m, 'm'] : m >= .01 ? [m * 100, 'cm'] : [m * 1000, 'mm']; return `${+v.toPrecision(4)} ${u}`; };
/** How to lay `count` bills side by side, as close to a square as they go. A full rectangle comes first: some bills are left for a last row only when there is no way to avoid it. */
export function layFlat(count, { width, depth }) {
  const best = Math.max(1, Math.round(Math.sqrt(count * depth / width)));
  let cols = Math.min(best, count);
  for (let i = 0; i <= best * .2; i++) { const c = [best - i, best + i].find(c => c > 0 && count % c === 0); if (c) { cols = c; break; } }
  const rows = Math.ceil(count / cols);
  return { cols, rows, last: count - (rows - 1) * cols, width: cols * width, depth: rows * depth };
}
const area = m2 => { const [v, u] = m2 >= 1e6 ? [m2 / 1e6, 'km²'] : m2 >= 1 ? [m2, 'm²'] : [m2 * 1e4, 'cm²']; return `${(+v.toPrecision(4)).toLocaleString('en-US')} ${u}`; };
/** The stack for an amount. `base` is the object from objects/your-debt.json, cleaned by readObject. */
export function makeDebt(base, amount) {
  const count = amount, height = count * BILL, { width } = base.size_m, x = -width / 2, side = [];
  const rect = (y, h, fill, more) => side.push({ type: 'rect', x, y, width, height: h, radius: 0, fill, ...more });
  // A line every `step` bills, with a darker one at each round number. The first gives a line for every 20 bills, darker at every 100.
  const lines = (step, most, more) => { const dark = step === 20 ? 5 : 10; for (let i = 1; i <= most && i * step < count; i++) rect(i * step * BILL, step * BILL * .055, i % dark ? '#bac8ae' : '#748d6b', more); };
  rect(0, height, '#d9e2ca');
  const step = [20, 100, 1000, 10_000, 100_000, 1e6, 1e7].find(s => count / s <= 120);
  lines(step, 120);
  if (step > 20) lines(20, 60, { min_px_per_m: 700 }); // up close, the bottom of a tall stack
  rect(0, height, '#b5c5aa', { width: width * .015 }); rect(0, height, '#8fa28a', { x: width * .485, width: width * .015 });
  // From above: the outline of all the bills, with the first row at the top. `bills` tells the drawing where each one lies.
  const flat = layFlat(count, base.size_m), { cols, rows, last } = flat, r = flat.width / 2, t = flat.depth / 2, low = base.size_m.depth - t, mid = last * width - r;
  const outline = last === cols ? [[-r, -t], [r, -t], [r, t], [-r, t]] : [[-r, -t], [mid, -t], [mid, low], [r, low], [r, t], [-r, t]];
  const covers = area(count * width * base.size_m.depth), size = [flat.width, flat.depth].map(tall).join(' × '), n = v => v.toLocaleString('en-US');
  const bills = `${count.toLocaleString('en-US')} x $1 ${count === 1 ? 'bill' : 'bills'}`;
  return { ...base, name: `Your Debt: ${dollars(amount)}`, subtitle: bills, size_m: { ...base.size_m, height }, side,
    top: [{ type: 'polygon', points: outline, holes: [], fill: '#c3d0b6' }], zoom_anchor_y_m: 0, flat: { ...flat, count, covers, bill: { width, depth: base.size_m.depth, face: base.top } },
    sources: base.sources.filter(s => amount === DEBT_START || !s.title.startsWith('Experian')),
    description: {
      summary: amount === DEBT_START ? 'The average total debt of US consumers in 2025, as one stack of $1 bills. From above, the same bills lie side by side.' : 'The amount you typed in, as one stack of $1 bills. From above, the same bills lie side by side.',
      math: [
        { title: 'Amount', text: amount === DEBT_START ? `${dollars(amount)} is the average total debt in Experian's 2025 review.` : `${dollars(amount)}, the amount you typed in.` },
        { title: 'Bills', text: `${dollars(amount)} ÷ $1 = ${count.toLocaleString('en-US')} ${count === 1 ? 'bill' : 'bills'}.` },
        { title: 'One bill', text: '6.14 × 2.61 × 0.0043 inches. The thickness is 0.0043 × 25.4 = 0.10922 mm.' },
        { title: 'Height', text: `${count.toLocaleString('en-US')} × 0.10922 mm = ${tall(height)}.` },
        { title: 'Laid flat', text: `${n(cols)} across × ${n(rows)} down${last < cols ? `, with ${n(last)} in the last row` : ''}: ${size}. One bill covers 0.155956 × 0.066294 m, so all of them cover ${covers}.` },
      ],
      guesses: [
        { title: 'Air', text: 'None is counted. Used bills are wrinkled, so a real stack would be a little taller.' },
        { title: 'Drawing', text: 'The face of the bill is simplified.' },
      ],
    } };
}
