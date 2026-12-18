'use client'
export default function Err({ reset }: { error: Error; reset: () => void }) {
  return <main><h1 className="logo">QUIRK<i>.</i></h1><p className="fb no">Something went wrong loading the game.</p><button onClick={reset}>Try again</button></main>
}
