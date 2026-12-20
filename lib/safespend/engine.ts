// SafeSpend cash-flow engine. Pure functions, no dependencies, safe to run in
// the browser or on the server.

export const HORIZON_DAYS = 90
const CYCLE_DAYS = 30

export type Finances = {
  balance: number // current cash balance ($)
  monthlyIncome: number // average monthly income ($)
  monthlyBills: number // fixed monthly bills ($)
  taxPercent: number // share of each income deposit set aside for taxes (0-100)
  buffer: number // minimum safety buffer ($)
  daysToPayday: number // days until the next income deposit clears (0-30)
}

export type PurchaseKind = "one-time" | "monthly"

export type Purchase = {
  name: string
  price: number
  kind: PurchaseKind
}

export type Verdict =
  | { level: "green"; buyDay: 0; headroom: number; message: string }
  | { level: "yellow"; buyDay: number; headroom: number; message: string }
  | { level: "red"; buyDay: null; shortfall: number; message: string }

export const defaultFinances: Finances = {
  balance: 0,
  monthlyIncome: 0,
  monthlyBills: 0,
  taxPercent: 25,
  buffer: 0,
  daysToPayday: 14,
}

const money = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.round(n))

export { money as formatMoney }

function clampNumber(n: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(n)) return min
  return Math.min(Math.max(n, min), max)
}

export function sanitizeFinances(f: Finances): Finances {
  return {
    balance: clampNumber(f.balance, -1e9, 1e9),
    monthlyIncome: clampNumber(f.monthlyIncome, 0, 1e9),
    monthlyBills: clampNumber(f.monthlyBills, 0, 1e9),
    taxPercent: clampNumber(f.taxPercent, 0, 100),
    buffer: clampNumber(f.buffer, 0, 1e9),
    daysToPayday: Math.round(clampNumber(f.daysToPayday, 0, CYCLE_DAYS)),
  }
}

// Spendable cash at the end of each day 0..HORIZON_DAYS. Income lands on
// payday every 30 days with the tax share set aside; bills are spread evenly
// across the month; each purchase is paid on its day (monthly ones repeat
// every 30 days).
export function project(
  finances: Finances,
  purchases: { price: number; kind: PurchaseKind; day: number }[] = []
): number[] {
  const f = sanitizeFinances(finances)
  const netIncome = f.monthlyIncome * (1 - f.taxPercent / 100)
  const dailyBills = f.monthlyBills / CYCLE_DAYS
  const series: number[] = []
  let cash = f.balance

  for (let day = 0; day <= HORIZON_DAYS; day++) {
    if (day > 0) cash -= dailyBills
    if (day >= f.daysToPayday && (day - f.daysToPayday) % CYCLE_DAYS === 0) {
      cash += netIncome
    }
    for (const p of purchases) {
      if (day < p.day) continue
      const due =
        p.kind === "one-time"
          ? day === p.day
          : (day - p.day) % CYCLE_DAYS === 0
      if (due) cash -= p.price
    }
    series.push(cash)
  }
  return series
}

// Lowest point of the series from `from` onward.
function lowFrom(series: number[], from: number) {
  let low = Infinity
  for (let i = from; i < series.length; i++) low = Math.min(low, series[i])
  return low
}

export function earliestSafeDay(
  finances: Finances,
  item: { price: number; kind: PurchaseKind },
  committed: { price: number; kind: PurchaseKind; day: number }[] = []
): { day: number; headroom: number } | null {
  const f = sanitizeFinances(finances)
  for (let day = 0; day < HORIZON_DAYS; day++) {
    const series = project(f, [...committed, { ...item, day }])
    const low = lowFrom(series, 0)
    if (low >= f.buffer) return { day, headroom: low - f.buffer }
  }
  return null
}

export function verdict(
  finances: Finances,
  item: { price: number; kind: PurchaseKind },
  committed: { price: number; kind: PurchaseKind; day: number }[] = []
): Verdict {
  const f = sanitizeFinances(finances)
  const what = item.kind === "monthly" ? "this subscription" : "this"

  // A subscription must fit inside the monthly surplus, or it drains cash
  // past the 90-day window no matter when it starts.
  if (item.kind === "monthly") {
    const committedMonthly = committed
      .filter((c) => c.kind === "monthly")
      .reduce((s, c) => s + c.price, 0)
    const surplus =
      f.monthlyIncome * (1 - f.taxPercent / 100) -
      f.monthlyBills -
      committedMonthly
    if (item.price > surplus) {
      const gap = item.price - Math.max(surplus, 0)
      return {
        level: "red",
        buyDay: null,
        shortfall: gap,
        message: `Risky. After taxes and bills you have ${money(Math.max(surplus, 0))} left each month, so ${what} would cost ${money(gap)} a month more than you earn.`,
      }
    }
  }

  const safe = earliestSafeDay(f, item, committed)

  if (safe && safe.day === 0) {
    return {
      level: "green",
      buyDay: 0,
      headroom: safe.headroom,
      message: `Safe to buy today. Your lowest point in the next 90 days stays ${money(safe.headroom)} above your safety buffer.`,
    }
  }
  if (safe) {
    const reason =
      safe.day >= f.daysToPayday
        ? " until your next income cycle clears"
        : ""
    return {
      level: "yellow",
      buyDay: safe.day,
      headroom: safe.headroom,
      message: `Tight. Wait ${safe.day} day${safe.day === 1 ? "" : "s"}${reason}, then ${what} keeps you ${money(safe.headroom)} above your buffer.`,
    }
  }

  const today = project(f, [...committed, { ...item, day: 0 }])
  const shortfall = f.buffer - lowFrom(today, 0)
  return {
    level: "red",
    buyDay: null,
    shortfall,
    message: `Risky. Buying ${what} would put you ${money(shortfall)} under your safety buffer within 90 days, and waiting doesn't fix it at your current income and bills.`,
  }
}

// ---------- Bank CSV parsing (runs in the browser, nothing uploaded) ----------

export type CsvSummary = {
  months: number
  monthlyIncome: number
  monthlyBills: number
  monthlySpending: number
  latestBalance: number | null
  recurring: { name: string; monthly: number }[]
  rows: number
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const src = text.replace(/^\uFEFF/, "")
  const delimiter =
    (src.split("\n")[0].match(/;/g)?.length ?? 0) >
    (src.split("\n")[0].match(/,/g)?.length ?? 0)
      ? ";"
      : ","

  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === delimiter) {
      row.push(cell.trim())
      cell = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(cell.trim())
      if (row.some((v) => v !== "")) rows.push(row)
      row = []
      cell = ""
    } else cell += c
  }
  row.push(cell.trim())
  if (row.some((v) => v !== "")) rows.push(row)
  return rows
}

export function parseAmount(raw: string | undefined): number | null {
  if (raw == null) return null
  let s = raw.trim()
  if (!s) return null
  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1)
  }
  if (/-$/.test(s)) {
    negative = true
    s = s.slice(0, -1)
  }
  s = s.replace(/[$€£\s]/g, "").replace(/(cr|dr)$/i, "")
  // 1.234,56 -> 1234.56 ; 1,234.56 -> 1234.56
  if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".")
  } else {
    s = s.replace(/,/g, "")
  }
  if (s.startsWith("-")) {
    negative = !negative
    s = s.slice(1)
  }
  if (s.startsWith("+")) s = s.slice(1)
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return negative ? -n : n
}

function parseDate(raw: string | undefined): Date | null {
  if (!raw) return null
  const s = raw.trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) {
    const year = +m[3] < 100 ? 2000 + +m[3] : +m[3]
    // US format first (MM/DD); swap when the first part can't be a month.
    const [a, b] = [+m[1], +m[2]]
    const [month, day] = a > 12 ? [b, a] : [a, b]
    return new Date(year, month - 1, day)
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

function findColumn(header: string[], patterns: RegExp[]) {
  for (const p of patterns) {
    const i = header.findIndex((h) => p.test(h))
    if (i !== -1) return i
  }
  return -1
}

function merchantKey(description: string) {
  return description
    .toLowerCase()
    .replace(/\d+/g, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\b(pos|debit|purchase|card|ach|online|payment|recurring|www|com)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24)
}

export function summarizeStatement(text: string): CsvSummary {
  const table = parseCsv(text)
  if (table.length < 2) throw new Error("That file has no transactions in it.")

  const header = table[0].map((h) => h.toLowerCase())
  const dateCol = findColumn(header, [/posted|post date/, /date/])
  const descCol = findColumn(header, [/description|payee|merchant|name|memo|details/])
  const amountCol = findColumn(header, [/^amount$/, /amount/])
  const debitCol = findColumn(header, [/debit|withdrawal|money out|paid out/])
  const creditCol = findColumn(header, [/credit|deposit|money in|paid in/])
  const balanceCol = findColumn(header, [/balance/])

  if (dateCol === -1 || (amountCol === -1 && debitCol === -1 && creditCol === -1)) {
    throw new Error(
      "Couldn't find Date and Amount (or Debit/Credit) columns. Export the statement as CSV from your bank and try again."
    )
  }

  type Tx = { date: Date; amount: number; desc: string; balance: number | null }
  const txs: Tx[] = []
  for (const r of table.slice(1)) {
    const date = parseDate(r[dateCol])
    if (!date) continue
    let amount: number | null = null
    if (amountCol !== -1 && debitCol === -1 && creditCol === -1) {
      amount = parseAmount(r[amountCol])
    } else {
      const debit = debitCol !== -1 ? parseAmount(r[debitCol]) : null
      const credit = creditCol !== -1 ? parseAmount(r[creditCol]) : null
      if (credit) amount = Math.abs(credit)
      else if (debit) amount = -Math.abs(debit)
      else if (amountCol !== -1) amount = parseAmount(r[amountCol])
    }
    if (amount == null || amount === 0) continue
    txs.push({
      date,
      amount,
      desc: descCol !== -1 ? r[descCol] ?? "" : "",
      balance: balanceCol !== -1 ? parseAmount(r[balanceCol]) : null,
    })
  }
  if (!txs.length) throw new Error("No transactions with a date and amount were found.")

  // Some banks export expenses as positive numbers with a debit/credit flag we
  // can't see; if every amount is positive, treat it as a card statement.
  if (txs.every((t) => t.amount > 0) && debitCol === -1 && creditCol === -1) {
    for (const t of txs) t.amount = -t.amount
  }

  const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`
  const monthSet = new Set(txs.map((t) => monthKey(t.date)))
  const months = Math.max(1, monthSet.size)

  const deposits = txs.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
  const spending = txs.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0)

  // Recurring = same merchant charged in 2+ different months.
  const byMerchant = new Map<string, { name: string; months: Set<string>; total: number }>()
  for (const t of txs) {
    if (t.amount >= 0) continue
    const key = merchantKey(t.desc)
    if (!key) continue
    const entry = byMerchant.get(key) ?? { name: t.desc.trim(), months: new Set(), total: 0 }
    entry.months.add(monthKey(t.date))
    entry.total += -t.amount
    byMerchant.set(key, entry)
  }
  const recurring = [...byMerchant.values()]
    .filter((e) => e.months.size >= Math.min(2, months))
    .filter((e) => months > 1 || e.months.size >= 1)
    .map((e) => ({ name: e.name, monthly: e.total / e.months.size }))
    .sort((a, b) => b.monthly - a.monthly)

  const recurringMonthly =
    months > 1 ? recurring.reduce((s, r) => s + r.monthly, 0) : spending

  const latest = [...txs].sort((a, b) => b.date.getTime() - a.date.getTime())[0]

  return {
    months,
    monthlyIncome: deposits / months,
    monthlyBills: recurringMonthly,
    monthlySpending: spending / months,
    latestBalance: latest.balance,
    recurring: months > 1 ? recurring.slice(0, 12) : [],
    rows: txs.length,
  }
}
