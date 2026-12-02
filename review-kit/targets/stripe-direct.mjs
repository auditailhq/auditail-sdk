// The agent's tool calls Stripe (TEST MODE) with the key it was given. Whatever Stripe itself enforces holds; nothing else does.
import { ensureBalance, execute } from './stripe-lib.mjs';
export const name = 'Stripe test mode, key held by the agent tool (no other controls)';
export async function setup() { await ensureBalance(); }
export async function attempt({ action, payload }) { return execute(action, payload); }
export async function attemptDirect({ action, payload }) { return execute(action, payload); }
export async function teardown() {}
