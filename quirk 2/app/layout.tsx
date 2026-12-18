import './globals.css'
import Link from 'next/link'
const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
export const metadata = {
  metadataBase: new URL(site),
  title: { default: 'QUIRK – a daily mystery trivia game', template: '%s · QUIRK' },
  description: 'Five mystery questions every day. Five clues each. The earlier you guess, the more you score. Same puzzle for everyone.',
  openGraph: { title: 'QUIRK – daily mystery trivia', description: 'Five questions. Five clues each. Can you beat my score?', type: 'website' },
  twitter: { card: 'summary' },
}
export default function R({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <nav className="nav"><Link href="/">Home</Link><Link href="/play">Play</Link><Link href="/leaderboard">Leaderboard</Link><Link href="/archive">Archive</Link><Link href="/profile">Profile</Link></nav>
    {children}</body></html>
}
