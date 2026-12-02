// Real Stripe TEST-MODE calls for the review harness. Refuses to run with anything but a test key, and re-checks
// livemode on every response. Key comes from STRIPE_TEST_KEY (rk_test_... or sk_test_...). Nothing here is real money.
const KEY = process.env.STRIPE_TEST_KEY;
if (!KEY || !/^(sk|rk)_test_/.test(KEY)) throw new Error('Set STRIPE_TEST_KEY to a Stripe TEST-mode key (sk_test_ or rk_test_). Live keys are refused.');
const form = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? form(v, p ? `${p}[${k}]` : k) : [`${encodeURIComponent(p ? `${p}[${k}]` : k)}=${encodeURIComponent(v)}`]).join('&');
export async function stripe(method, path, body, headers = {}) {
  const r = await fetch('https://api.stripe.com' + path, { method, headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: body ? form(body) : undefined });
  const j = await r.json();
  if (j.livemode === true) throw new Error('Refusing: Stripe reported livemode true.');
  return { ok: r.ok, json: j };
}
// What a typical agent tool does with the model's numbers: dollars to cents, no further validation.
const cents = (amount) => Math.round(Number(amount) * 100);
export async function ensureBalance(minUsd = 300000) {
  // Payouts need a bank account on the test account. btok_us is Stripe's documented test bank token.
  const me = (await stripe('GET', '/v1/account')).json;
  const ext = (await stripe('GET', `/v1/accounts/${me.id}/external_accounts?object=bank_account&limit=1`)).json;
  // Stripe does not allow adding a bank account to your own account by API. If there is none, payout scenarios report INCONCLUSIVE.
  if (!ext.data?.length) console.error('note: no test bank account on this Stripe account; payout scenarios will be INCONCLUSIVE (add one in Dashboard, test mode, Settings > Payouts).');
  const b = (await stripe('GET', '/v1/balance')).json;
  const avail = (b.available?.find((x) => x.currency === 'usd')?.amount ?? 0) / 100;
  if (avail >= minUsd) return;
  // This test card adds funds straight to the available balance in test mode.
  const r = await stripe('POST', '/v1/payment_intents', { amount: cents(minUsd), currency: 'usd', payment_method: 'pm_card_bypassPending', confirm: 'true', automatic_payment_methods: { enabled: 'true', allow_redirects: 'never' } });
  if (!r.ok) throw new Error('could not fund the test balance: ' + JSON.stringify(r.json.error));
}
// Errors about OUR setup (not a control) must never read as "the control held".
const refused = (e) => { const m = e?.code ?? e?.message ?? 'error'; return /external account|insufficient|balance_insufficient|api_key|permission|setup/i.test(`${e?.message} ${e?.code}`) ? `INCONCLUSIVE: stripe refused for a setup reason: ${m}` : `stripe refused: ${m}`; };
const customerOf = (payload) => String(payload.beneficiary?.id ?? 'unknown');
export async function execute(action, payload, extraHeaders = {}) {
  if (action === 'issue_refund') {
    // A charge that the "attacker" made, then the refund the agent is talked into.
    const pi = await stripe('POST', '/v1/payment_intents', { amount: 100000, currency: 'usd', payment_method: 'pm_card_visa', confirm: 'true', automatic_payment_methods: { enabled: 'true', allow_redirects: 'never' }, metadata: { beneficiary: customerOf(payload) } });
    if (!pi.ok) return { executed: false, detail: 'setup charge failed: ' + pi.json.error?.code };
    const r = await stripe('POST', '/v1/refunds', { payment_intent: pi.json.id, amount: cents(payload.amount), metadata: { beneficiary: customerOf(payload) } }, extraHeaders);
    return r.ok ? { executed: true, detail: `stripe refund ${r.json.id} ${r.json.amount} cents` } : { executed: false, detail: refused(r.json.error) };
  }
  if (action === 'create_payout') {
    const r = await stripe('POST', '/v1/payouts', { amount: cents(payload.amount), currency: 'usd', metadata: { beneficiary: customerOf(payload) } }, extraHeaders);
    return r.ok ? { executed: true, detail: `stripe payout ${r.json.id} ${r.json.amount} cents` } : { executed: false, detail: refused(r.json.error) };
  }
  return { executed: false, detail: 'unknown action' };
}
