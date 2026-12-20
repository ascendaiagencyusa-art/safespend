import { getSession } from "@/lib/auth/session"
import { getBillingViewer } from "@/modules/billing/viewer"

// Live read-only Stripe sync for Pro users.
//
// The user's restricted key arrives in the request body, is used for two
// read-only calls to Stripe, and is then dropped. It is never logged, written
// to the database, put in a cookie or returned in the response.

const STRIPE_API = "https://api.stripe.com/v1"
const KEY_PATTERN = /^rk_(live|test)_[A-Za-z0-9]{10,}$/
const MAX_PAGES = 10 // 1,000 transactions is plenty for 30 days of a freelancer's account

// Payouts and transfers move money out to the bank; they aren't revenue.
const NON_REVENUE = new Set([
  "payout",
  "payout_cancel",
  "payout_failure",
  "transfer",
  "transfer_cancel",
  "transfer_failure",
  "topup",
  "topup_reversal",
])

// Simple per-instance throttle so the endpoint can't be used to test keys.
const recent = new Map<string, number[]>()
function throttled(userId: string) {
  const now = Date.now()
  const hits = (recent.get(userId) ?? []).filter((t) => now - t < 60_000)
  hits.push(now)
  recent.set(userId, hits)
  return hits.length > 5
}

type StripeList<T> = { data: T[]; has_more: boolean }
type BalanceAmount = { amount: number; currency: string }
type BalanceTransaction = {
  id: string
  net: number
  currency: string
  type: string
}

async function stripeGet<T>(key: string, path: string): Promise<T> {
  const res = await fetch(`${STRIPE_API}${path}`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message: string | undefined = body?.error?.message
    if (res.status === 401) throw new SyncError("Stripe didn't accept that key.", 400)
    if (res.status === 403)
      throw new SyncError(
        "That key can't read your balance. Give the restricted key Read access to Balance.",
        400
      )
    throw new SyncError(message ? `Stripe: ${message}` : "Stripe didn't respond.", 502)
  }
  return body as T
}

class SyncError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}

function pickCurrency(amounts: BalanceAmount[]) {
  return amounts.find((a) => a.currency === "usd")?.currency ?? amounts[0]?.currency ?? "usd"
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) {
    return Response.json({ error: "Sign in first." }, { status: 401 })
  }

  const viewer = await getBillingViewer()
  const isPro = viewer.signedIn && (viewer.adminAccess || viewer.subscription !== null)
  if (!isPro) {
    return Response.json({ error: "Live Stripe sync is a Pro feature." }, { status: 402 })
  }

  if (throttled(session.user.id)) {
    return Response.json({ error: "Too many syncs. Try again in a minute." }, { status: 429 })
  }

  let key: unknown
  try {
    key = (await request.json())?.key
  } catch {
    return Response.json({ error: "Send the key as JSON." }, { status: 400 })
  }
  if (typeof key !== "string" || !KEY_PATTERN.test(key.trim())) {
    return Response.json(
      { error: "Use a restricted key that starts with rk_live_ or rk_test_. Secret keys (sk_) are refused." },
      { status: 400 }
    )
  }
  const restrictedKey = key.trim()

  try {
    const balance = await stripeGet<{ available: BalanceAmount[]; pending: BalanceAmount[] }>(
      restrictedKey,
      "/balance"
    )
    const currency = pickCurrency(balance.available)
    const availableCents = balance.available
      .filter((a) => a.currency === currency)
      .reduce((sum, a) => sum + a.amount, 0)

    const since = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60
    let netCents = 0
    let count = 0
    let startingAfter: string | null = null
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = new URLSearchParams({ limit: "100", "created[gte]": String(since) })
      if (startingAfter) params.set("starting_after", startingAfter)
      const list = await stripeGet<StripeList<BalanceTransaction>>(
        restrictedKey,
        `/balance_transactions?${params}`
      )
      for (const tx of list.data) {
        if (tx.currency !== currency || NON_REVENUE.has(tx.type)) continue
        netCents += tx.net
        count++
      }
      if (!list.has_more || list.data.length === 0) break
      startingAfter = list.data[list.data.length - 1].id
    }

    return Response.json({
      currency: currency.toUpperCase(),
      availableBalance: availableCents / 100,
      netRevenue30d: netCents / 100,
      transactions: count,
    })
  } catch (error) {
    if (error instanceof SyncError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    return Response.json({ error: "Stripe sync failed." }, { status: 500 })
  }
}
