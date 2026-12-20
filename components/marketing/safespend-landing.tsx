import {
  ArrowRight,
  CalendarClock,
  FileSpreadsheet,
  LineChart,
  Lock,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { siteConfig } from "@/config/site"
import { cn } from "@/lib/utils"

const verdicts = [
  {
    item: "MacBook Pro",
    price: "$2,399 one-time",
    level: "Safe to buy",
    note: "You stay $1,412 above your buffer for 90 days.",
    cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  {
    item: "Camera upgrade",
    price: "$1,850 one-time",
    level: "Wait 22 days",
    note: "Buy after your next client payment clears.",
    cls: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  {
    item: "Coworking desk",
    price: "$450 / month",
    level: "Over budget",
    note: "It costs $120 a month more than you have left after taxes and bills.",
    cls: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  },
]

const steps = [
  {
    icon: RefreshCw,
    title: "Connect or drop in your numbers",
    body: "Sync a read-only Stripe key, drop a bank CSV, or type your balance, income and bills.",
  },
  {
    icon: PiggyBank,
    title: "Set your taxes and safety buffer",
    body: "SafeSpend sets aside your tax share from every deposit and never lets you plan below your buffer.",
  },
  {
    icon: ShieldCheck,
    title: "Ask before you buy",
    body: "Enter any purchase or subscription and get green, yellow or red, with the exact date it becomes safe.",
  },
]

const features = [
  {
    icon: LineChart,
    title: "90-day cash projection",
    body: "See your cash with and without the purchase, day by day, against your safety line.",
  },
  {
    icon: RefreshCw,
    title: "Live read-only Stripe sync",
    body: "Pull your available balance and last 30 days of revenue in one click. The key is used once and never stored.",
  },
  {
    icon: FileSpreadsheet,
    title: "1-click bank CSV import",
    body: "Drop a statement and SafeSpend finds your average deposits and recurring bills. It runs in your browser.",
  },
  {
    icon: CalendarClock,
    title: "Safe-to-Buy queue",
    body: "Save your wishlist and SafeSpend lines it up by the earliest date each item fits, one after another.",
  },
]

export function SafeSpendLanding() {
  return (
    <>
      {/* Hero */}
      <section className="border-b">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:py-24">
          <div>
            <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
              For freelancers, creators and side hustlers
            </p>
            <h1 className="mt-4 font-display text-4xl font-medium tracking-[-0.03em] text-balance sm:text-5xl sm:leading-[1.08]">
              Know what you can afford before you buy it.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Irregular income makes every big purchase a guess. SafeSpend reads
              your Stripe balance or bank statement, sets aside your taxes and a
              safety buffer, and tells you if it&apos;s safe to buy today, in a few
              weeks, or not at all.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/register"
                className={cn(buttonVariants({ size: "lg" }), "px-5")}
              >
                Check a purchase free
                <ArrowRight />
              </Link>
              <Link
                href={siteConfig.links.pricing}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "px-5")}
              >
                See pricing
              </Link>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="size-4" />
              Read-only access. Your statements never leave your browser.
            </p>
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-label="Example verdicts">
            <p className="mb-3 text-sm font-medium text-muted-foreground">
              Can I afford this?
            </p>
            <ul className="grid gap-3">
              {verdicts.map((v) => (
                <li key={v.item} className="rounded-lg border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{v.item}</p>
                      <p className="text-sm text-muted-foreground">{v.price}</p>
                    </div>
                    <span className={cn("rounded-full border px-3 py-1 text-sm font-medium", v.cls)}>
                      {v.level}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{v.note}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Example results</p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-b bg-muted/30">
        <div className="mx-auto w-full max-w-6xl px-4 py-16">
          <h2 className="font-display text-3xl font-medium tracking-[-0.02em]">
            A clear answer in under a minute
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-lg border bg-card p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <s.icon className="size-5 text-muted-foreground" />
                </div>
                <h3 className="mt-4 font-medium">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section className="border-b">
        <div className="mx-auto w-full max-w-6xl px-4 py-16">
          <h2 className="font-display text-3xl font-medium tracking-[-0.02em]">
            Built for money that doesn&apos;t arrive on the 1st
          </h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Paychecks are predictable. Client payments, payouts and launches
            aren&apos;t. SafeSpend plans around when your money actually clears.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {features.map((f) => (
              <div key={f.title} className="rounded-lg border bg-card p-5">
                <f.icon className="size-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="mt-3 font-medium">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="border-b bg-muted/30">
        <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-16 md:grid-cols-2">
          <div className="rounded-lg border bg-card p-6">
            <p className="text-sm text-muted-foreground">Free</p>
            <p className="mt-1 font-display text-4xl font-medium">$0</p>
            <p className="mt-3 text-sm text-muted-foreground">
              Manual tracking, 3 purchase simulations and the 90-day projection.
            </p>
          </div>
          <div className="rounded-lg border-2 border-emerald-500/50 bg-card p-6">
            <p className="text-sm text-muted-foreground">Pro</p>
            <p className="mt-1 font-display text-4xl font-medium">
              $9<span className="text-base text-muted-foreground"> / month</span>
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              Live Stripe sync, bank CSV import, automatic tax and buffer rules,
              and an unlimited wishlist with purchase alerts.
            </p>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section>
        <div className="mx-auto w-full max-w-6xl px-4 py-20 text-center">
          <h2 className="mx-auto max-w-2xl font-display text-3xl font-medium tracking-[-0.02em] text-balance sm:text-4xl">
            Stop guessing. Ask SafeSpend before your next big purchase.
          </h2>
          <Link
            href="/register"
            className={cn(buttonVariants({ size: "lg" }), "mt-8 px-6")}
          >
            Start free
            <ArrowRight />
          </Link>
          <p className="mt-4 text-xs text-muted-foreground">
            SafeSpend is a planning tool, not financial or tax advice.
          </p>
        </div>
      </section>
    </>
  )
}
