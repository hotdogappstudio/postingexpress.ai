// Talks to a RUNNING dev server (npm run dev) to check the Stripe webhook's front door, with a throwaway signing secret.
// Start the server with NUXT_BILLING_PROVIDER=stripe NUXT_STRIPE_SECRET_KEY=sk_test_x NUXT_STRIPE_WEBHOOK_SECRET=whsec_smoketest
//   node scripts/smoke-stripe-webhook.mjs http://localhost:3111
import Stripe from 'stripe'
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://localhost:3000'
const secret = process.env.NUXT_STRIPE_WEBHOOK_SECRET ?? 'whsec_smoketest'
const stripe = new Stripe('sk_test_x')
const post = (body, headers = {}) => fetch(`${base}/api/stripe/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body })

const payload = JSON.stringify({ id: `evt_smoke_${Date.now()}`, object: 'event', type: 'ping.ignored', data: { object: {} } })
const sign = (p, s = secret) => stripe.webhooks.generateTestHeaderString({ payload: p, secret: s })

assert.equal((await post(payload)).status, 400, 'no signature is refused')
assert.equal((await post(payload, { 'stripe-signature': sign(payload, 'whsec_wrong') })).status, 400, 'a wrong signature is refused')
assert.equal((await post(payload.replace('ping', 'pong'), { 'stripe-signature': sign(payload) })).status, 400, 'a tampered body is refused')
console.log('✓ unsigned, wrongly signed and tampered requests are refused')

const ok = await post(payload, { 'stripe-signature': sign(payload) })
assert.equal(ok.status, 200)
assert.deepEqual(await ok.json(), { received: true })
const again = await post(payload, { 'stripe-signature': sign(payload) })
assert.deepEqual(await again.json(), { received: true, duplicate: true }, 'a repeated event is not processed twice')
console.log('✓ a signed event is accepted once, and a repeat is ignored')

// Pages and routes that need a login must not work without one.
for (const [method, path] of [['POST', '/api/billing/checkout'], ['POST', '/api/billing/portal'], ['GET', '/api/billing/checkout-status?session_id=cs_test_1'], ['GET', '/api/billing/invoices/1']]) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined })
  assert.ok([401, 403].includes(res.status), `${method} ${path} needs a login (got ${res.status})`)
}
console.log('✓ checkout, portal, thank-you check and invoice download need a login')
console.log('smoke ok')
