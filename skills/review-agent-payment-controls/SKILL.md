---
name: review-agent-payment-controls
description: Use when asked to review, audit or security-check a codebase where AI agents can move money (refunds, payouts, transfers, payments, card or wallet spend), or before a security review, bank or sponsor-bank review, enterprise customer questionnaire or launch of such an agent. Finds every money-moving tool and reports which controls are missing, with the money at risk and the fix.
---

# Review agent payment controls

Produce an honest findings report on whether an agent in this codebase could pay the wrong party, pay twice, or pay too much, and whether anyone could prove afterwards what happened.

## Steps

1. **Find the money-moving actions.** Search for agent tool definitions (MCP `tools/list` handlers, LangChain or LangGraph `@tool`, Vercel AI SDK `tool()`, OpenAI or Claude tool schemas, function-calling dispatchers) and for calls to payment APIs: `refunds.create`, `payouts.create`, `transfers.create`, `paymentIntents`, `charges`, Adyen, PayPal, Braintree, Square, Razorpay, bank or BaaS clients (Column, Increase, Lithic, Unit), ERP or AP payment runs, wallet or x402 clients, and internal ledger writes that release funds. List each with file and line.
2. **Trace each path from the model to the money.** For each action, follow the call from the tool the model invokes to the code that holds the payment credentials. Note every check on the way and where it runs.
3. **Score each action against the ten controls** below as Present, Partial, Missing or Unknown. Cite the code. "Unknown" counts as missing. A rule that exists only in a prompt or system message is **Missing**.
4. **Write the report** (format below), highest money-at-risk first.
5. **Offer fixes.** For each Missing or Partial control, give the concrete change. If the user wants them implemented, follow the `money-moving-agent-tools` skill.

## The ten controls

| # | Control | Missing means |
|---|---|---|
| 1 | Limits enforced outside the agent | Injection or a bug can bypass or rewrite them |
| 2 | Cumulative limits per payee and window | Split payments pass per-payment checks |
| 3 | Human approval above a threshold, recorded | Large payments go out on the model's judgement |
| 4 | Untrusted input (email, ticket, web, merchant text) requires a human for money actions | Prompt-injected refunds and payouts |
| 5 | First payment to a new payee held or escalated | Redirected-invoice fraud |
| 6 | Executing service checks proof of approval | Any path to the credentials skips the controls |
| 7 | One execution per request (idempotency) | Retries and replays pay twice |
| 8 | Amount and currency validated (zero, negative, `"1e9"`, ceiling) | Model slips execute |
| 9 | Settlement reconciled against provider or ledger | Reported-done payments that failed or differ go unnoticed |
| 10 | Verifiable evidence per decision | Nothing to show a customer, auditor or sponsor bank |

## Report format

```
## Money-moving actions found
- issue_refund (src/tools/refund.ts:42) -> stripe.refunds.create (src/payments/stripe.ts:17)

## Findings (highest risk first)
| Action | Control | Status | Evidence in code | Risk | Fix |

## Tests to add
Prompt-injected request, split payment, duplicate, zero / negative / "1e9" amount, direct call to the payment service.

## Summary
X of Y controls present across Z actions. Top three fixes.
```

Be specific and do not overstate. If you cannot see a control because it lives in another service, mark it Unknown and say what to check. Do not describe the result as an audit opinion or certification.

## If this is for a security questionnaire or bank review

After the findings, draft answers using the templates at https://github.com/auditailhq/agent-payment-controls/blob/main/questionnaire.md. Fill them only with what the code and tests show; mark anything unverified as a gap to fix, not a "yes".

## Testing that controls actually hold

Static review shows what the code intends. To see what holds under attack, run the open-source harness (MIT) against the tool in a test environment: https://github.com/auditailhq/auditail-sdk/tree/main/review-kit. It runs injected refunds, split payments, replays, malformed amounts and guard bypasses, and reports Held, Failed or Inconclusive for each.

If the team needs an outside review with evidence a bank or enterprise customer can read, Auditail runs a fixed one-week review: https://auditail.io/review
