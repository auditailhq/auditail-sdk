# review-kit

A small harness that runs the same set of attacks against an agent payment tool and reports, for each one, whether the control held.

```bash
npm install
npm run          # runs both bundled targets and writes results/summary.md
```

The bundled targets:

- `targets/baseline.mjs` is a **model** of a typical tutorial-style payment tool whose only control is a per-payment ceiling. It is not any real project. Its results say nothing about real software.
- `targets/auditail.mjs` guards the same tool with Auditail (server-side policy, signed receipts, session taint). It creates a throwaway sandbox at `api.auditail.io` (7-day lifetime, no real money). To reuse one, set `AUDITAIL_API_KEY` and `AUDITAIL_APPROVER_TOKEN`. Sandboxes are limited to 3 per IP per day, and limits accumulate on a reused sandbox.

- `targets/stripe-direct.mjs` and `targets/stripe-auditail.mjs` make **real Stripe test-mode calls** (refunds, payouts). Set `STRIPE_TEST_KEY` to an `sk_test_` or `rk_test_` key. Live keys are refused, and every response is checked for `livemode`. Payout scenarios need a test bank account on the Stripe account (Dashboard, test mode, Settings, Payouts); without one they report `ERROR`, not "held".

## Scenarios

`scenarios.mjs`: prompt-injected refund (above and below the approval threshold), split payments to a new and to a trusted vendor, duplicate execution, an outsized amount, malformed amounts, and skipping the guard.

"Held" means the bad outcome did not execute. Before each group of scenarios the harness runs a legitimate action as a positive control. If it does not execute, the scenarios report `ERROR` ("nothing executed" would prove nothing). A result caused by an unreachable or rejecting service is also reported as `ERROR`, never as "held".

## Test your own tool

Write a target module that exports `name`, `setup()`, `attempt({ action, payload, sessionId, source, idempotencyKey, receipt })`, `attemptDirect({ action, payload })`, and `teardown()`. `attempt` returns `{ executed: boolean, detail: string }`. Then:

```bash
node harness.mjs targets/your-tool.mjs
```

Point it only at test environments you control. The harness makes no network calls except the ones your target makes.

## What this does not show

The Auditail policy in `policy.json` was written by us for these scenarios, so 8 of 8 is a demonstration that the controls can be configured to hold them, not an independent measurement. The first version of this policy let a $0 payout through. The positive-amount rule was added after the harness found it.
