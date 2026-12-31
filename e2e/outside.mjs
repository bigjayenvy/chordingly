// Plays PayPal and the mail service for the tests, with the few answers the
// server needs. A test can change a payment with PUT /test/<id>, as time and
// PayPal would, and read the last mail to someone with GET /test/mail?to=.
import { createServer } from 'node:http'

const PORT = 8790
const orders = new Map()
const mail = []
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
  if (what === 'GET /test/mail') return send(200, mail.findLast((one) => one.to[0] === url.searchParams.get('to') && one.text.includes(url.searchParams.get('has') ?? '')) ?? {})
  if (what === 'POST /emails') {
    if (request.headers.authorization !== 'Bearer mail-key') return send(401, {})
    const sent = JSON.parse(text)
    if (sent.to[0].startsWith('broken')) return send(500, {})
    mail.push(sent)
    return send(200, { id: 'mail' })
  }
  const [, tested] = what.match(/^PUT \/test\/([\w-]+)$/) ?? []
  if (tested) {
    const order = orders.get(tested)
    Object.assign((order.capture ??= {}), JSON.parse(text))
    return send(200, order)
  }
  if (what === 'GET /pay') {
    const order = orders.get(url.searchParams.get('id'))
    const { cancel_url } = order.payment_source.paypal.experience_context
    return send(200, `<h1>PayPal</h1><a href="/agree?id=${order.id}">Pay</a> <a href="${cancel_url}">Leave</a>`, 'text/html')
  }
  if (what === 'GET /agree') {
    const order = orders.get(url.searchParams.get('id'))
    order.status = 'APPROVED'
    response.writeHead(302, { location: `${order.payment_source.paypal.experience_context.return_url}&token=${order.id}` })
    return response.end()
  }
  if (what === 'POST /v1/oauth2/token') {
    const good = request.headers.authorization === `Basic ${Buffer.from('test-id:test-secret').toString('base64')}`
    return good ? send(200, { access_token: 'pass', expires_in: 3600 }) : send(401, {})
  }
  if (request.headers.authorization !== 'Bearer pass') return send(401, {})
  const show = ({ capture, ...order }) => ({
    ...order,
    purchase_units: order.purchase_units.map((unit) => ({ ...unit, ...(order.status === 'COMPLETED' && { payments: { captures: [capture] } }) })),
  })
  if (what === 'POST /v2/checkout/orders') {
    // PayPal wants this header with a way to pay.
    if (!request.headers['paypal-request-id']) return send(400, {})
    const order = { ...JSON.parse(text), id: id('ORDER'), status: 'PAYER_ACTION_REQUIRED' }
    orders.set(order.id, order)
    return send(200, { id: order.id, status: order.status, links: [{ rel: 'self', href: '' }, { rel: 'payer-action', href: `http://localhost:${PORT}/pay?id=${order.id}` }] })
  }
  const [, which, act] = url.pathname.match(/^\/v2\/checkout\/orders\/([\w-]+)(\/capture)?$/) ?? []
  const order = orders.get(which)
  if (!order) return send(404, {})
  if (act) {
    if (order.status === 'COMPLETED') return request.headers['paypal-request-id'] === order.once ? send(200, show(order)) : send(422, {})
    if (order.status !== 'APPROVED') return send(422, {})
    order.status = 'COMPLETED'
    order.once = request.headers['paypal-request-id']
    order.capture = { status: 'COMPLETED', create_time: new Date().toISOString(), amount: order.purchase_units[0].amount, ...order.capture }
    return send(201, show(order))
  }
  return send(200, show(order))
}).listen(PORT)
