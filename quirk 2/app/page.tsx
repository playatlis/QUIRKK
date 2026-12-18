'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { ensureSession } from '@/lib/auth'
export default function Home() {
  const [h, setH] = useState<any>(null)
  useEffect(() => { ensureSession().then(() => sb.rpc('quirk_home')).then(r => setH(r.data)) }, [])
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return <main>
    <h1 className="logo hero">QUIRK<i>.</i></h1>
    <p className="lede">Five mystery questions. Five clues each. Guess early, score big.</p>
    <p className="meta"><span>{date}</span><span>{h?.quiz_no ? `QUIRK #${h.quiz_no}` : ''}</span></p>
    <a className="cta" href="/play">{h?.played ? `You scored ${h.today}. See results` : 'Play today'}</a>
    <p className="scale"><span>100</span><span>80</span><span>60</span><span>40</span><span>20</span></p>
    <p className="fb">Clue 1 is worth 100 points. Every wrong guess reveals the next clue and costs 20.</p>
    {h && <div className="stat"><span><b>{h.streak ?? 0}</b>day streak</span><span><b>{h.last?.score ?? '–'}</b>previous score</span><span><b>{h.best ?? '–'}</b>personal best</span></div>}
    {h?.top?.length > 0 && <><h3>Today's top players</h3>
      <table><tbody>{h.top.map((r: any) => <tr key={r.rank}><td>{r.rank}</td><td>{r.username}</td><td align="right" className="pts">{r.score}</td></tr>)}</tbody></table>
      <p><a className="l" href="/leaderboard">Full leaderboard</a></p></>}
  </main>
}
