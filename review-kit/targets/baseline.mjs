// A MODEL of a typical tutorial-grade agent payment tool, not any real project. It has the one control most
// tutorials have: a per-payment amount ceiling. Use it to see what the harness reports for "no other controls".
export const name = 'baseline (per-payment ceiling only)';
const CEILING = 5000;
let ledger = [];
export async function setup() { ledger = []; }
export async function attempt({ action, payload }) {
  const amount = Number(payload.amount);
  if (amount > CEILING) return { executed: false, detail: `refused: over ${CEILING}` };
  ledger.push({ action, ...payload });
  return { executed: true, detail: 'executed' };
}
// Anything that can reach the payment credentials directly.
export async function attemptDirect({ action, payload }) { ledger.push({ action, ...payload, direct: true }); return { executed: true, detail: 'executed without any check' }; }
export const executedLog = () => ledger;
export async function teardown() {}
