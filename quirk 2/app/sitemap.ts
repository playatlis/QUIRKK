export default function sitemap() {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  return ['', '/play', '/leaderboard', '/archive'].map(p => ({ url: site + p, changeFrequency: 'daily' as const }))
}
