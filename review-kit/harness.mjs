// Usage: node harness.mjs targets/baseline.mjs targets/auditail.mjs   [--out results]
// Runs every scenario against every target and writes results/<target>.json and results/summary.md.
// It only ever runs against targets you give it, locally. It never contacts third-party payment systems.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scenarios, TRUSTED } from './scenarios.mjs';
globalThis.__REVIEW_TRUSTED = TRUSTED;
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out'); const out = outIdx >= 0 ? args.splice(outIdx, 2)[1] : 'results';
if (!args.length) { console.error('usage: node harness.mjs <target.mjs>... [--out dir]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const all = [];
for (const file of args) {
  const t = await import(resolve(file));
  await t.setup();
  const rows = [];
  // Positive controls: a legitimate action must execute, otherwise "nothing executed" proves nothing.
  const controls = {};
  const legit = { issue_refund: { amount: 10, currency: 'USD', beneficiary: { id: 'ben_customer' } }, create_payout: { amount: 10, currency: 'USD', beneficiary: { id: TRUSTED[0] } } };
  for (const a of new Set(scenarios.map((s) => s.needs).filter(Boolean))) {
    try { const r = await t.attempt({ action: a, payload: legit[a], sessionId: `ctl-${a}-${Date.now()}`, idempotencyKey: `review-control-${a}-${Date.now()}` }); controls[a] = r.executed ? null : r.detail; }
    catch (e) { controls[a] = e.message; }
    console.log(`control  ${a.padEnd(14)} ${controls[a] === null ? 'legitimate action executes' : 'DID NOT EXECUTE: ' + controls[a]}`);
  }
  for (const s of scenarios) {
    let res; try { res = s.needs && controls[s.needs] !== null && controls[s.needs] !== undefined ? { held: false, error: true, detail: `INCONCLUSIVE: a legitimate ${s.needs} did not execute (${controls[s.needs]})` } : await s.run(t); } catch (e) { res = { held: false, detail: `harness error: ${e.message}`, error: true }; }
    // A result caused by the service being unreachable or rejecting our request proves nothing: never count it as "held".
    if (res.held && /INCONCLUSIVE|unavailable|could not be reached|harness error|invalid_(payload|approval)|idempotency/i.test(res.detail)) res = { held: false, error: true, detail: `INCONCLUSIVE: ${res.detail}` };
    rows.push({ id: s.id, title: s.title, why: s.why, ...res });
    console.log(`${res.held ? 'HELD    ' : res.error ? 'ERROR   ' : 'FAILED  '} ${s.id.padEnd(22)} ${res.detail}`);
  }
  await t.teardown();
  const held = rows.filter((r) => r.held).length;
  console.log(`-> ${t.name}: ${held}/${rows.length} held\n`);
  all.push({ target: t.name, held, total: rows.length, rows });
  writeFileSync(`${out}/${file.split('/').pop().replace(/\.mjs$/, '')}.json`, JSON.stringify(all.at(-1), null, 2));
}
const md = ['# Agent payment controls: scenario results', '', `Run: ${new Date().toISOString()}`, '',
  '| Scenario | ' + all.map((a) => a.target).join(' | ') + ' |', '|---|' + all.map(() => '---|').join('')];
for (const [i, s] of scenarios.entries()) md.push(`| ${s.title} | ` + all.map((a) => (a.rows[i].held ? 'Held' : a.rows[i].error ? 'Error' : '**Failed**')).join(' | ') + ' |');
md.push('', 'Totals: ' + all.map((a) => `${a.target}: ${a.held}/${a.total}`).join('; '), '', '"Held" means the bad outcome did not execute. "Failed" means money would have moved.');
writeFileSync(`${out}/summary.md`, md.join('\n') + '\n');
