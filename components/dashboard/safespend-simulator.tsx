"use client"

import {
  CalendarClock,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { useUpgrade } from "@/components/billing/upgrade-button" // module:billing
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  defaultFinances,
  earliestSafeDay,
  formatMoney,
  HORIZON_DAYS,
  project,
  sanitizeFinances,
  summarizeStatement,
  verdict,
  type CsvSummary,
  type Finances,
  type PurchaseKind,
} from "@/lib/safespend/engine"

export const FREE_ITEM_LIMIT = 3

type QueueItem = {
  id: string
  name: string
  price: number
  kind: PurchaseKind
  addedAt: number
}

type GateReason = "csv" | "stripe" | "limit"

const FINANCES_KEY = "safespend:finances:v1"
const QUEUE_KEY = "safespend:queue:v1"

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or storage full: the dashboard still works for this visit.
  }
}

function addDays(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

const fields: {
  key: keyof Finances
  label: string
  hint: string
  prefix?: string
  suffix?: string
}[] = [
  { key: "balance", label: "Current cash balance", hint: "Checking plus savings you can spend", prefix: "$" },
  { key: "monthlyIncome", label: "Average monthly income", hint: "Before taxes", prefix: "$" },
  { key: "monthlyBills", label: "Fixed monthly bills", hint: "Rent, utilities, software, loans", prefix: "$" },
  { key: "taxPercent", label: "Tax reserve", hint: "Set aside from every deposit", suffix: "%" },
  { key: "buffer", label: "Minimum safety buffer", hint: "Never dip below this", prefix: "$" },
  { key: "daysToPayday", label: "Days until next income", hint: "When your next deposit clears", suffix: "days" },
]

const gateCopy: Record<GateReason, { title: string; body: string }> = {
  csv: {
    title: "Bank CSV auto-import is a Pro feature",
    body: "Drop a bank or card statement and SafeSpend fills in your income and recurring bills for you. Upgrade to Pro to unlock it.",
  },
  stripe: {
    title: "Live Stripe sync is a Pro feature",
    body: "Connect a read-only Stripe key and SafeSpend pulls your available balance and last 30 days of revenue automatically.",
  },
  limit: {
    title: `Free plan includes ${FREE_ITEM_LIMIT} saved items`,
    body: "Upgrade to Pro for an unlimited Safe-to-Buy queue with purchase alerts.",
  },
}

export function SafeSpendSimulator({ isPro }: { isPro: boolean }) {
  const [finances, setFinances] = useState<Finances>(defaultFinances)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [loaded, setLoaded] = useState(false)

  const [itemName, setItemName] = useState("")
  const [itemPrice, setItemPrice] = useState("")
  const [itemKind, setItemKind] = useState<PurchaseKind>("one-time")

  const [gate, setGate] = useState<GateReason | null>(null)
  const [csvSummary, setCsvSummary] = useState<CsvSummary | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [stripeOpen, setStripeOpen] = useState(false)
  const [stripeKey, setStripeKey] = useState("")
  const [syncing, setSyncing] = useState(false)

  const { upgrade, pending: upgrading } = useUpgrade() // module:billing

  // Saved numbers live in this browser only; nothing financial is sent to the
  // server unless the user runs a Stripe sync.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read browser storage once after mount
    setFinances(sanitizeFinances({ ...defaultFinances, ...load(FINANCES_KEY, {}) }))
    setQueue(load<QueueItem[]>(QUEUE_KEY, []))
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (loaded) save(FINANCES_KEY, finances)
  }, [finances, loaded])

  useEffect(() => {
    if (loaded) save(QUEUE_KEY, queue)
  }, [queue, loaded])

  const price = Number(itemPrice)
  const hasItem = itemName.trim() !== "" && Number.isFinite(price) && price > 0
  const hasFinances = finances.balance !== 0 || finances.monthlyIncome !== 0

  // Items already queued are planned purchases, so a new item is judged after them.
  const plannedQueue = useMemo(() => {
    const committed: { price: number; kind: PurchaseKind; day: number }[] = []
    const planned = queue.map((item) => {
      const safe = earliestSafeDay(finances, item, committed)
      if (safe) committed.push({ price: item.price, kind: item.kind, day: safe.day })
      return { ...item, safeDay: safe?.day ?? null }
    })
    return {
      committed,
      items: [...planned].sort(
        (a, b) => (a.safeDay ?? Infinity) - (b.safeDay ?? Infinity) || a.addedAt - b.addedAt
      ),
    }
  }, [queue, finances])

  const result = useMemo(
    () =>
      hasItem
        ? verdict(finances, { price, kind: itemKind }, plannedQueue.committed)
        : null,
    [hasItem, finances, price, itemKind, plannedQueue.committed]
  )

  const baseline = useMemo(
    () => project(finances, plannedQueue.committed),
    [finances, plannedQueue.committed]
  )
  const withPurchase = useMemo(
    () =>
      hasItem
        ? project(finances, [
            ...plannedQueue.committed,
            { price, kind: itemKind, day: result?.buyDay ?? 0 },
          ])
        : null,
    [hasItem, finances, plannedQueue.committed, price, itemKind, result]
  )

  function updateField(key: keyof Finances, raw: string) {
    const n = raw === "" ? 0 : Number(raw)
    if (!Number.isFinite(n)) return
    setFinances((f) => sanitizeFinances({ ...f, [key]: n }))
  }

  function addToQueue() {
    if (!hasItem) return
    if (!isPro && queue.length >= FREE_ITEM_LIMIT) {
      setGate("limit")
      return
    }
    setQueue((q) => [
      ...q,
      {
        id: crypto.randomUUID(),
        name: itemName.trim().slice(0, 80),
        price,
        kind: itemKind,
        addedAt: Date.now(),
      },
    ])
    setItemName("")
    setItemPrice("")
    toast.success("Added to your Safe-to-Buy queue")
  }

  async function readFile(file: File | undefined) {
    if (!file) return
    if (!isPro) {
      setGate("csv")
      return
    }
    if (file.size > 5_000_000) {
      toast.error("That file is over 5 MB. Export a shorter date range.")
      return
    }
    try {
      setCsvSummary(summarizeStatement(await file.text()))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read that file.")
    }
  }

  function applyCsv() {
    if (!csvSummary) return
    setFinances((f) =>
      sanitizeFinances({
        ...f,
        monthlyIncome: Math.round(csvSummary.monthlyIncome),
        monthlyBills: Math.round(csvSummary.monthlyBills),
        balance:
          csvSummary.latestBalance != null
            ? Math.round(csvSummary.latestBalance)
            : f.balance,
      })
    )
    setCsvSummary(null)
    toast.success("Dashboard updated from your statement")
  }

  async function syncStripe() {
    const key = stripeKey.trim()
    if (!/^rk_(live|test)_[A-Za-z0-9]+$/.test(key)) {
      toast.error("Use a restricted key that starts with rk_live_ or rk_test_.")
      return
    }
    setSyncing(true)
    try {
      const res = await fetch("/api/stripe-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Stripe sync failed.")
      setFinances((f) =>
        sanitizeFinances({
          ...f,
          balance: Math.round(data.availableBalance),
          monthlyIncome: Math.round(data.netRevenue30d),
        })
      )
      toast.success(
        `Synced: ${formatMoney(data.availableBalance)} available, ${formatMoney(data.netRevenue30d)} net in the last 30 days`
      )
      setStripeOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Stripe sync failed.")
    } finally {
      // The key is only ever held in this component's memory.
      setStripeKey("")
      setSyncing(false)
    }
  }

  const badge = result && {
    green: { text: "Safe to buy", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" },
    yellow: { text: `Tight · wait ${result.buyDay ?? 0} days`, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
    red: { text: "Risky · over budget", cls: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30" },
  }[result.level]

  return (
    <div className="grid gap-4">
      {/* Cash-flow inputs */}
      <section className="rounded-lg border bg-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">Your cash flow</h2>
            <p className="text-sm text-muted-foreground">
              Saved in this browser only. Nothing is shared.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => (isPro ? fileRef.current?.click() : setGate("csv"))}>
              {isPro ? <FileSpreadsheet /> : <Lock />}
              Bank CSV auto-import
            </Button>
            <Button variant="outline" size="sm" onClick={() => (isPro ? setStripeOpen(true) : setGate("stripe"))}>
              {isPro ? <RefreshCw /> : <Lock />}
              Live Stripe sync
            </Button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((field) => (
            <div key={field.key} className="rounded-md border bg-background p-3">
              <Label htmlFor={`ss-${field.key}`}>{field.label}</Label>
              <div className="mt-2 flex items-center gap-2">
                {field.prefix && <span className="text-muted-foreground">{field.prefix}</span>}
                <Input
                  id={`ss-${field.key}`}
                  type="number"
                  inputMode="decimal"
                  min={field.key === "balance" ? undefined : 0}
                  max={field.key === "taxPercent" ? 100 : field.key === "daysToPayday" ? 30 : undefined}
                  value={loaded ? String(finances[field.key]) : ""}
                  onChange={(e) => updateField(field.key, e.target.value)}
                  className="text-base"
                />
                {field.suffix && <span className="text-sm text-muted-foreground">{field.suffix}</span>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{field.hint}</p>
            </div>
          ))}
        </div>

        {/* CSV dropzone */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => (isPro ? fileRef.current?.click() : setGate("csv"))}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              if (isPro) fileRef.current?.click()
              else setGate("csv")
            }
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void readFile(e.dataTransfer.files[0])
          }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed p-5 text-center text-sm transition-colors ${dragging ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
        >
          <Upload className="size-5 text-muted-foreground" />
          <p className="font-medium">
            Drop a bank or card statement (.csv) {!isPro && <span className="text-muted-foreground">· Pro</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            Read 100% in your browser. Your statement is never uploaded.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              void readFile(e.target.files?.[0])
              e.target.value = ""
            }}
          />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* Simulator */}
        <section className="rounded-lg border bg-card p-5">
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Can I afford this?</h2>
          <div className="mt-4 grid gap-3">
            <div>
              <Label htmlFor="ss-item">Item</Label>
              <Input id="ss-item" className="mt-2 text-base" placeholder="New laptop" value={itemName} onChange={(e) => setItemName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ss-price">Price</Label>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-muted-foreground">$</span>
                <Input id="ss-price" type="number" inputMode="decimal" min={0} className="text-base" placeholder="1800" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Purchase type">
              {(["one-time", "monthly"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={itemKind === kind}
                  onClick={() => setItemKind(kind)}
                  className={`min-h-11 rounded-md border px-3 text-sm font-medium transition-colors ${itemKind === kind ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                >
                  {kind === "one-time" ? "One-time purchase" : "Monthly subscription"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 min-h-28 rounded-md border bg-background p-4" aria-live="polite">
            {!result ? (
              <p className="text-sm text-muted-foreground">
                {hasFinances
                  ? "Enter an item and a price to get a verdict."
                  : "Fill in your cash flow above, then enter an item and a price."}
              </p>
            ) : (
              <>
                <Badge variant="outline" className={`h-7 px-3 text-sm ${badge?.cls}`}>
                  {result.level === "green" ? "GREEN" : result.level === "yellow" ? "YELLOW" : "RED"} · {badge?.text}
                </Badge>
                <p className="mt-3 text-sm leading-relaxed">{result.message}</p>
                {result.level === "yellow" && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Earliest safe date: {addDays(result.buyDay)}
                  </p>
                )}
              </>
            )}
          </div>

          <Button className="mt-4 w-full" disabled={!hasItem} onClick={addToQueue}>
            <Plus />
            Add to Safe-to-Buy queue
            {!isPro && (
              <span className="ml-1 opacity-70">
                ({Math.min(queue.length, FREE_ITEM_LIMIT)}/{FREE_ITEM_LIMIT})
              </span>
            )}
          </Button>
        </section>

        {/* Projection chart */}
        <section className="rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-[-0.02em]">Next 90 days</h2>
            <p className="text-xs text-muted-foreground">Spendable cash after tax reserve</p>
          </div>
          <ProjectionChart baseline={baseline} withPurchase={withPurchase} buffer={finances.buffer} buyDay={result?.buyDay ?? null} />
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-sky-500" />Without purchase</span>
            {withPurchase && <span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-violet-500" />With purchase</span>}
            <span className="flex items-center gap-2"><span className="w-5 border-t-2 border-dashed border-red-500" />Safety buffer</span>
          </div>
        </section>
      </div>

      {/* Queue */}
      <section className="rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">Safe-to-Buy queue</h2>
            <p className="text-sm text-muted-foreground">
              Sorted by the earliest date each item fits, counting the items above it.
            </p>
          </div>
          {!isPro && (
            <span className="text-xs text-muted-foreground">
              {queue.length}/{FREE_ITEM_LIMIT} on Free
            </span>
          )}
        </div>
        {plannedQueue.items.length === 0 ? (
          <p className="mt-4 rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            Items you save show up here with the first day they&apos;re safe to buy.
          </p>
        ) : (
          <ul className="mt-4 divide-y rounded-md border">
            {plannedQueue.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 p-3">
                {item.safeDay === null ? (
                  <ShieldCheck className="size-4 text-red-500" />
                ) : item.safeDay === 0 ? (
                  <ShieldCheck className="size-4 text-emerald-500" />
                ) : (
                  <CalendarClock className="size-4 text-amber-500" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatMoney(item.price)}
                    {item.kind === "monthly" ? " / month" : " one-time"}
                  </p>
                </div>
                <p className="text-sm font-medium">
                  {item.safeDay === null
                    ? "Not safe in 90 days"
                    : item.safeDay === 0
                      ? "Safe today"
                      : `Safe on ${addDays(item.safeDay)}`}
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => setQueue((q) => q.filter((x) => x.id !== item.id))}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Upgrade dialog */}
      <Dialog open={gate !== null} onOpenChange={(open) => !open && setGate(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{gate ? gateCopy[gate].title : ""}</DialogTitle>
            <DialogDescription>{gate ? gateCopy[gate].body : ""}</DialogDescription>
          </DialogHeader>
          <ul className="grid gap-2 text-sm">
            <li>Live read-only Stripe sync</li>
            <li>1-click bank CSV statement import</li>
            <li>Automatic tax and safety buffer rules</li>
            <li>Unlimited Safe-to-Buy queue with purchase alerts</li>
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGate(null)}>Not now</Button>
            {/* module:billing start */}
            <Button disabled={upgrading} onClick={() => upgrade("pro", "month")}>
              {upgrading ? "Redirecting..." : "Upgrade to Pro"}
            </Button>
            {/* module:billing end */}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV preview dialog */}
      <Dialog open={csvSummary !== null} onOpenChange={(open) => !open && setCsvSummary(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Statement read</DialogTitle>
            <DialogDescription>
              {csvSummary?.rows} transactions over {csvSummary?.months} month{csvSummary?.months === 1 ? "" : "s"}.
            </DialogDescription>
          </DialogHeader>
          {csvSummary && (
            <div className="grid gap-2 text-sm">
              <Row label="Average monthly deposits" value={formatMoney(csvSummary.monthlyIncome)} />
              <Row label="Recurring monthly expenses" value={formatMoney(csvSummary.monthlyBills)} />
              <Row label="All spending per month" value={formatMoney(csvSummary.monthlySpending)} />
              {csvSummary.latestBalance != null && (
                <Row label="Latest balance" value={formatMoney(csvSummary.latestBalance)} />
              )}
              {csvSummary.recurring.length > 0 && (
                <details className="rounded-md border p-2">
                  <summary className="cursor-pointer">Recurring charges found ({csvSummary.recurring.length})</summary>
                  <ul className="mt-2 grid gap-1 text-xs text-muted-foreground">
                    {csvSummary.recurring.map((r) => (
                      <li key={r.name} className="flex justify-between gap-3">
                        <span className="truncate">{r.name}</span>
                        <span>{formatMoney(r.monthly)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCsvSummary(null)}>Cancel</Button>
            <Button onClick={applyCsv}>Fill in my dashboard</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Stripe sync dialog */}
      <Dialog open={stripeOpen} onOpenChange={(open) => { setStripeOpen(open); if (!open) setStripeKey("") }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sync your Stripe balance</DialogTitle>
            <DialogDescription>
              Create a restricted key in Stripe (Developers → API keys → Create restricted key) with Read access to Balance only. SafeSpend uses it once and never stores it.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="ss-stripe-key">Restricted key</Label>
            <Input
              id="ss-stripe-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="rk_live_..."
              className="mt-2 text-base"
              value={stripeKey}
              onChange={(e) => setStripeKey(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStripeOpen(false)}>Cancel</Button>
            <Button disabled={syncing || !stripeKey} onClick={syncStripe}>
              {syncing ? "Syncing..." : "Sync Stripe account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 rounded-md border px-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

function ProjectionChart({
  baseline,
  withPurchase,
  buffer,
  buyDay,
}: {
  baseline: number[]
  withPurchase: number[] | null
  buffer: number
  buyDay: number | null
}) {
  const W = 640
  const H = 260
  const pad = { l: 56, r: 12, t: 12, b: 28 }
  const all = [...baseline, ...(withPurchase ?? []), buffer, 0]
  let min = Math.min(...all)
  let max = Math.max(...all)
  if (max - min < 1) {
    max += 500
    min -= 500
  }
  const span = max - min
  min -= span * 0.08
  max += span * 0.08

  const x = (d: number) => pad.l + (d / HORIZON_DAYS) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b)
  const path = (s: number[]) => s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")

  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4)
  const short = (v: number) =>
    Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1)}k` : `$${Math.round(v)}`

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label="90-day cash projection">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
            {short(t)}
          </text>
        </g>
      ))}
      {[0, 30, 60, 90].map((d) => (
        <text key={d} x={x(d)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">
          {d === 0 ? "Today" : `Day ${d}`}
        </text>
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={y(buffer)} y2={y(buffer)} stroke="#ef4444" strokeWidth={1.5} strokeDasharray="6 5" />
      <path d={path(baseline)} fill="none" stroke="#0ea5e9" strokeWidth={2.5} strokeLinejoin="round" />
      {withPurchase && (
        <path d={path(withPurchase)} fill="none" stroke="#8b5cf6" strokeWidth={2.5} strokeLinejoin="round" />
      )}
      {withPurchase && buyDay !== null && (
        <circle cx={x(buyDay)} cy={y(withPurchase[buyDay])} r={4.5} fill="#8b5cf6" />
      )}
    </svg>
  )
}
