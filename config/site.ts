// Absolute URL of the deployment, used by metadata, sitemap and robots.
// Set NEXT_PUBLIC_APP_URL in production; Vercel previews fall back to their
// own URL.
const url =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")

const github = "https://github.com/ascendaiagencyusa-art/safespend"

export const siteConfig = {
  name: "SafeSpend",
  // Full title of the home page, also used on social cards.
  title: "SafeSpend — Your Personal AI Cash-Flow & Purchase Advisor",
  description:
    "Know what you can afford before you buy it. SafeSpend reads your Stripe balance or bank CSV, sets aside taxes and a safety buffer, and tells you if a purchase is safe today, in a few weeks, or not at all.",
  url,
  links: {
    github,
    pricing: "/pricing",
    pro: "/pricing",
    terms: "/terms",
    privacy: "/privacy",
  },
}
