// supabase/functions/iq-create-paystack/index.ts
// Paystack payments for IQ Create projects.
//
//   POST {action:'init', project_id, return_url}  (signed-in client)  -> { authorization_url, reference }
//   POST {action:'verify', reference}             (signed-in client)  -> { status }
//   POST  Paystack webhook (x-paystack-signature header)              -> 200
//
// The amount always comes from the project's saved quote, never from the browser.
// Secrets (set with `supabase secrets set`):
//   IQ_CREATE_PAYSTACK_SECRET_KEY   sk_test_... while testing (sk_live_... only after you approve going live)
//   IQ_CREATE_ALLOWED_ORIGINS       comma-separated site origins allowed as return URLs,
//                                   e.g. https://create.promptiq.com.ng,http://localhost:5173
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// Deploy with JWT verification off (the function checks the user itself, and the webhook has no JWT):
//   supabase functions deploy iq-create-paystack --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'

const PAYSTACK = 'https://api.paystack.co'
const secret = Deno.env.get('IQ_CREATE_PAYSTACK_SECRET_KEY') ?? ''
const mode = secret.startsWith('sk_live_') ? 'live' : 'test'
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const allowedOrigins = (Deno.env.get('IQ_CREATE_ALLOWED_ORIGINS') ?? 'https://create.promptiq.com.ng')
  .split(',').map(s => s.trim()).filter(Boolean)
// Vercel preview deployments of the iqcreate project.
const previewOrigin = /^https:\/\/iqcreate(-[a-z0-9-]+)?-numauser1s-projects\.vercel\.app$/

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && (allowedOrigins.includes(origin) || previewOrigin.test(origin)) ? origin : allowedOrigins[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
})

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } })
}

async function paystackFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${PAYSTACK}${path}`, { ...init, headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body.status === false) throw new Error(body.message || `Paystack error ${res.status}`)
  return body.data
}

async function hmacSha512(key: string, message: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message))
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
}

/** Checks a reference with Paystack and, if it paid the full quote, marks the project paid. */
async function settle(reference: string) {
  const { data: payment } = await admin.from('iq_create_payments').select('*').eq('reference', reference).maybeSingle()
  if (!payment) throw new Error('Unknown payment reference.')
  if (payment.status === 'success') return { status: 'success', project_id: payment.project_id }

  const tx = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`)
  const ok = tx.status === 'success' && tx.currency === 'NGN' && Number(tx.amount) >= Number(payment.amount_kobo)
  const status = ok ? 'success' : (tx.status === 'abandoned' ? 'abandoned' : tx.status === 'failed' ? 'failed' : 'pending')
  await admin.from('iq_create_payments').update({ status, verified_at: new Date().toISOString(), gateway_response: { status: tx.status, amount: tx.amount, currency: tx.currency, channel: tx.channel, paid_at: tx.paid_at, gateway_response: tx.gateway_response } }).eq('id', payment.id)

  if (ok) {
    const paidNaira = Math.round(Number(tx.amount) / 100)
    const { data: project } = await admin.from('iq_create_projects').select('id, paid_at, quote_days').eq('id', payment.project_id).single()
    if (project && !project.paid_at) {
      const due = project.quote_days ? new Date(Date.now() + project.quote_days * 86400000).toISOString().slice(0, 10) : null
      await admin.from('iq_create_projects').update({ status: 'paid', paid_at: new Date().toISOString(), paid_amount_naira: paidNaira, due_date: due }).eq('id', project.id)
    }
  }
  return { status, project_id: payment.project_id }
}

Deno.serve(async req => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin)
  if (!secret) return json({ error: 'Payments are not set up yet. Please contact IQ Create on WhatsApp.' }, 503, origin)

  const raw = await req.text()

  // Paystack webhook
  const signature = req.headers.get('x-paystack-signature')
  if (signature) {
    if ((await hmacSha512(secret, raw)) !== signature) return new Response('bad signature', { status: 401 })
    try {
      const event = JSON.parse(raw)
      if (event.event === 'charge.success' && event.data?.reference) await settle(String(event.data.reference))
    } catch (e) { console.error('webhook', e) }
    return new Response('ok', { status: 200 })
  }

  // Client calls: must be signed in.
  const authHeader = req.headers.get('Authorization') ?? ''
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Please sign in again.' }, 401, origin)

  let body: Record<string, unknown>
  try { body = JSON.parse(raw) } catch { return json({ error: 'Bad request' }, 400, origin) }

  try {
    if (body.action === 'init') {
      const projectId = String(body.project_id ?? '')
      // Read through the user's own client so row-level security proves they own the project.
      const { data: project } = await userClient.from('iq_create_projects').select('id, title, status, quote_naira, paid_at, client_id').eq('id', projectId).maybeSingle()
      if (!project || project.client_id !== user.id) return json({ error: 'Project not found.' }, 404, origin)
      if (project.paid_at) return json({ error: 'This project is already paid.' }, 409, origin)
      if (project.status !== 'quoted' || !project.quote_naira) return json({ error: 'This project does not have a quote to pay yet.' }, 409, origin)

      const returnUrl = String(body.return_url ?? '')
      let callback: string
      try {
        const u = new URL(returnUrl)
        if (!(allowedOrigins.includes(u.origin) || previewOrigin.test(u.origin))) throw new Error()
        callback = u.toString()
      } catch { return json({ error: 'Invalid return address.' }, 400, origin) }

      const amountKobo = Math.round(Number(project.quote_naira) * 100)
      const reference = `iqc_${project.id.slice(0, 8)}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
      const ins = await admin.from('iq_create_payments').insert({ project_id: project.id, reference, amount_kobo: amountKobo, mode })
      if (ins.error) throw ins.error

      const tx = await paystackFetch('/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email: user.email,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          callback_url: callback,
          channels: ['card', 'bank_transfer', 'apple_pay', 'ussd', 'bank'],
          metadata: { project_id: project.id, project_title: project.title, client_id: user.id, cancel_action: callback },
        }),
      })
      return json({ authorization_url: tx.authorization_url, reference, mode }, 200, origin)
    }

    if (body.action === 'verify') {
      const reference = String(body.reference ?? '')
      const { data: payment } = await userClient.from('iq_create_payments').select('reference').eq('reference', reference).maybeSingle()
      if (!payment) return json({ error: 'Payment not found.' }, 404, origin)
      const result = await settle(reference)
      return json({ status: result.status }, 200, origin)
    }

    return json({ error: 'Unknown action' }, 400, origin)
  } catch (e) {
    console.error(e)
    return json({ error: e instanceof Error ? e.message : 'Payment error' }, 500, origin)
  }
})
