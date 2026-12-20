// Everything the pricing page shows: plans, the comparison table and the FAQ.
//
// TODO: after cloning, replace these placeholders with your product's real
// plans and limits. Paid plan keys come from `modules/billing/plans.ts`, so the
// checkout resolves the same names. Prices are never set here: they are read
// from Stripe (see `modules/billing/prices.ts`).

import type { PlanName } from "@/modules/billing/plans"

export type PlanKey = "free" | PlanName

export type Plan = {
  key: PlanKey
  name: string
  description: string
  featuresTitle: string
  features: string[]
  // Shown to signed-out visitors; signed-in ones get a label for their plan.
  cta: { label: string }
  highlighted?: boolean
}

export const contactHref = "mailto:ascendai.agencyusa@gmail.com"

export const plans: Plan[] = [
  {
    key: "free",
    name: "Free",
    description: "See what you can afford, typed in by hand.",
    featuresTitle: "What's included:",
    features: [
      "Manual cash-flow tracking",
      "3 purchase simulations in your queue",
      "90-day cash projection chart",
      "Green, yellow and red buy verdicts",
    ],
    cta: { label: "Start for free" },
  },
  {
    key: "pro",
    name: "Pro",
    description: "Your numbers fill themselves in.",
    featuresTitle: "Everything in Free, plus:",
    features: [
      "Live read-only Stripe sync",
      "1-click bank CSV statement parser",
      "Automatic tax and safety buffer rules",
      "Unlimited wishlist with purchase alerts",
    ],
    cta: { label: "Get SafeSpend Pro" },
    highlighted: true,
  },
  // Business stays defined in modules/billing/plans.ts but is hidden here
  // until it has a Stripe price.
]

export const enterprise = {
  name: "Accountants and bookkeepers",
  description:
    "Manage SafeSpend for several clients and give each one a clear yes or no before they spend. Talk to us about a plan for your practice.",
  features: [
    "Multiple client workspaces",
    "Shared tax and buffer presets",
    "Volume pricing",
    "Onboarding for your team",
  ],
  cta: { label: "Contact us", href: contactHref },
}

// Comparison table. `true` shows a check, `false` a dash, a string as is.
export type ComparisonValue = boolean | string

export type ComparisonColumn = PlanKey | "enterprise"

export const comparison: {
  category: string
  rows: { label: string; values: Record<ComparisonColumn, ComparisonValue> }[]
}[] = [
  {
    category: "Planning",
    rows: [
      {
        label: "Saved purchase simulations",
        values: { free: "3", pro: "Unlimited", business: "Unlimited", enterprise: "Unlimited" },
      },
      {
        label: "90-day cash projection",
        values: { free: true, pro: true, business: true, enterprise: true },
      },
      {
        label: "Buy verdicts with safe dates",
        values: { free: true, pro: true, business: true, enterprise: true },
      },
      {
        label: "Purchase alerts",
        values: { free: false, pro: true, business: true, enterprise: true },
      },
    ],
  },
  {
    category: "Automation",
    rows: [
      {
        label: "Live read-only Stripe sync",
        values: { free: false, pro: true, business: true, enterprise: true },
      },
      {
        label: "Bank CSV statement parser",
        values: { free: false, pro: true, business: true, enterprise: true },
      },
      {
        label: "Automatic tax and buffer rules",
        values: { free: false, pro: true, business: true, enterprise: true },
      },
      {
        label: "Multiple client workspaces",
        values: { free: false, pro: false, business: false, enterprise: true },
      },
    ],
  },
]

export const faqs: { question: string; answer: string }[] = [
  {
    question: "Is my bank statement uploaded anywhere?",
    answer:
      "No. The CSV parser runs entirely in your browser. Your statement never leaves your device.",
  },
  {
    question: "What can SafeSpend do with my Stripe key?",
    answer:
      "Only read. You create a restricted key with Read access to Balance, SafeSpend uses it once to get your available balance and last 30 days of revenue, and never stores it.",
  },
  {
    question: "Is this financial advice?",
    answer:
      "No. SafeSpend is a planning tool that runs math on the numbers you give it. For tax or investment decisions, talk to an accountant or financial advisor.",
  },
  {
    question: "Can I cancel anytime?",
    answer:
      "Yes. Cancel from your billing settings and Pro stays active until the end of the period you paid for.",
  },
  {
    question: "Do you offer refunds?",
    answer:
      "If SafeSpend isn't right for you, contact us within 14 days of a payment and we'll refund it in full.",
  },
  {
    question: "I have another question. How do I reach you?",
    answer:
      "Send us an email and we'll get back to you within one business day.",
  },
]
