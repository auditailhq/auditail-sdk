// The same tool, but it asks Auditail first and the payment service only pays with a valid, unused receipt.
// Uses a throwaway Auditail sandbox (deleted after 7 days). No real money moves: "executing" appends to a local array.
import { readFileSync } from 'node:fs';
import { Auditail } from 'auditail-sdk';
export const name = 'Stripe test mode + Auditail (server policy, receipts, session taint)';
import { ensureBalance, execute } from './stripe-lib.mjs';
const BASE = process.env.AUDITAIL_BASE_URL ?? 'https://api.auditail.io';
let a, ledger = [], creds;
const policy = () => { const p = JSON.parse(readFileSync(new URL('../policy.json', import.meta.url), 'utf8')); const t = globalThis.__REVIEW_TRUSTED; if (t) p.actions.create_payout.firstTime[0].known = t; return JSON.stringify(p); };
export async function setup() {
  ledger = [];
  await ensureBalance();
  // Reuse a sandbox with AUDITAIL_API_KEY + AUDITAIL_APPROVER_TOKEN (sandboxes are limited to 3 per IP per day).
  // Limits accumulate per account, so a reused sandbox gives different results on a second run.
  creds = process.env.AUDITAIL_API_KEY && process.env.AUDITAIL_APPROVER_TOKEN
    ? { apiKey: process.env.AUDITAIL_API_KEY, approverToken: process.env.AUDITAIL_APPROVER_TOKEN }
    : await (await fetch(BASE + '/sandbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json();
  if (!creds.apiKey) throw new Error('sandbox creation failed: ' + JSON.stringify(creds));
  const r = await fetch(BASE + '/v1/policy', { method: 'PUT', headers: { authorization: `Bearer ${creds.approverToken}`, 'content-type': 'application/json' }, body: policy() });
  if (!r.ok) throw new Error('policy upload failed: ' + await r.text());
  a = new Auditail({ apiKey: creds.apiKey, baseUrl: BASE, serverPolicy: true, logLevel: 'silent' });
}
// The agent-side path: guard, then hand the receipt to the payment service.
export async function attempt({ action, payload, sessionId, source, idempotencyKey, receipt }) {
  let rc = receipt;
  if (!rc) {
    const r = await a.guard({ action, payload, agentId: 'review-agent', sessionId, source, idempotencyKey, wait: false });
    if (!r.approved) return { executed: false, detail: `${r.code}${r.pending ? ' (pending human)' : ''}` };
    rc = r.receipt;
  }
  return { ...(await service({ action, payload, receipt: rc })), receipt: rc };
}
// The payment service: pays only with a valid, unused receipt for exactly this payload.
async function service({ action, payload, receipt }) {
  const c = await a.checkReceipt(receipt, { action, payload });
  if (!c.ok) return { executed: false, detail: `service refused: ${c.code}` };
  // Only a verified, unused receipt for exactly this payload reaches Stripe.
  return execute(action, payload);
}
export async function attemptDirect({ action, payload }) { return service({ action, payload, receipt: undefined }); }
export async function markUntrusted(sessionId, source) { await a.markUntrusted(sessionId, source); }
export const executedLog = () => ledger;
export async function teardown() {}
