// Plays PayPal and the mail service for the tests, with the few answers the
// server needs. A test can change a subscription with PUT /test/<id>, as time and
// payments would, and read the last mail to someone with GET /test/mail?to=.
import { createServer } from 'node:http'

const PORT = 8790
const subscriptions = new Map()
const plans = new Map()
const made = new Map()
const mail = new Map()
let count = 0
const id = (start) => `${start}${String(++count).padStart(4, '0')}${Date.now().toString(36).toUpperCase()}`

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`)
  let text = ''
  for await (const part of request) text += part
  const send = (status, body, type = 'application/json') => {
    response.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*' })
    response.end(type === 'application/json' ? JSON.stringify(body) : body)
  }
  const what = `${request.method} ${url.pathname}`
  if (what === 'GET /') return send(200, {})
  if (what === 'GET /test/mail') return send(200, mail.get(url.searchParams.get('to')) ?? {})
  if (what === 'POST /emails') {
    if (request.headers.authorization !== 'Bearer mail-key') return send(401, {})
    const sent = JSON.parse(text)
    if (sent.to[0].startsWith('broken')) return send(500, {})
    mail.set(sent.to[0], sent)
    return send(200, { id: 'mail' })
  }
  if (what === 'GET /test/plans') return send(200, [...plans.values()])
  const [, tested] = what.match(/^PUT \/test\/([\w-]+)$/) ?? []
  if (tested) {
    subscriptions.set(tested, { ...subscriptions.get(tested), ...JSON.parse(text) })
    return send(200, subscriptions.get(tested))
  }
  if (what === 'GET /approve') {
    const subscription = subscriptions.get(url.searchParams.get('id'))
    const { return_url, cancel_url } = subscription.back
    return send(200, `<h1>PayPal</h1><a href="/agree?id=${subscription.id}">Agree</a> <a href="${cancel_url}">Leave</a><!--${return_url}-->`, 'text/html')
  }
  if (what === 'GET /agree') {
    const subscription = subscriptions.get(url.searchParams.get('id'))
    const now = Date.now()
    subscriptions.set(subscription.id, {
      ...subscription,
      status: 'ACTIVE',
      start_time: new Date(now).toISOString(),
      billing_info: { next_billing_time: new Date(now + 7 * 864e5).toISOString() },
    })
    response.writeHead(302, { location: `${subscription.back.return_url}&subscription_id=${subscription.id}` })
    return response.end()
  }
  if (what === 'POST /v1/oauth2/token') {
    const good = request.headers.authorization === `Basic ${Buffer.from('test-id:test-secret').toString('base64')}`
    return good ? send(200, { access_token: 'pass', expires_in: 3600 }) : send(401, {})
  }
  if (request.headers.authorization !== 'Bearer pass') return send(401, {})
  const once = request.headers['paypal-request-id']
  if (once && made.has(once)) return send(200, made.get(once))
  const body = text ? JSON.parse(text) : {}
  if (what === 'POST /v1/catalogs/products') {
    made.set(once, { id: id('PROD-') })
    return send(201, made.get(once))
  }
  if (what === 'POST /v1/billing/plans') {
    const plan = { ...body, id: id('P-') }
    plans.set(plan.id, plan)
    made.set(once, plan)
    return send(201, plan)
  }
  if (what === 'POST /v1/billing/subscriptions') {
    if (!plans.has(body.plan_id)) return send(422, {})
    const subscription = { id: id('I-'), status: 'APPROVAL_PENDING', plan_id: body.plan_id, custom_id: body.custom_id, back: body.application_context }
    subscriptions.set(subscription.id, subscription)
    return send(201, { id: subscription.id, links: [{ rel: 'approve', href: `http://localhost:${PORT}/approve?id=${subscription.id}` }] })
  }
  const [, which, act] = url.pathname.match(/^\/v1\/billing\/subscriptions\/([\w-]+)(\/cancel)?$/) ?? []
  const subscription = subscriptions.get(which)
  if (!subscription) return send(404, {})
  if (act) {
    const { next_billing_time: _, ...info } = subscription.billing_info ?? {}
    subscriptions.set(which, { ...subscription, status: 'CANCELLED', billing_info: info })
    response.writeHead(204)
    return response.end()
  }
  return send(200, subscription)
}).listen(PORT)
