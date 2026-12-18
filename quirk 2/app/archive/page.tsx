'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { ensureSession } from '@/lib/auth'
export default function Archive() {
  const [days, setD] = useState<any[]>([]), [day, setDay] = useState<string | null>(null)
  const [qi, setQi] = useState(1), [h, setH] = useState(1), [hints, setHints] = useState<string[]>([]), [g, setG] = useState(''), [res, setRes] = useState<string | null>(null), [total, setT] = useState(0)
  useEffect(() => { ensureSession().then(() => sb.rpc('quirk_archive')).then(r => setD(r.data ?? [])) }, [])
  const hint = async (d: string, q: number, n: number) => { const r = await sb.rpc('practice_hint', { d, qi: q, h: n }); return r.data as string }
  const start = async (d: string) => { setDay(d); setQi(1); setH(1); setT(0); setRes(null); setHints([await hint(d, 1, 1)]) }
  const guess = async (e: React.FormEvent) => {
    e.preventDefault(); const r = (await sb.rpc('practice_guess', { d: day, qi, h, guess: g })).data; setG('')
    if (r.finished) { setRes(r.answer); if (r.correct) setT(t => t + [100, 80, 60, 40, 20][h - 1]) }
    else { setHints([...hints, await hint(day!, qi, h + 1)]); setH(h + 1) }
  }
  const next = async () => { setQi(qi + 1); setH(1); setRes(null); setHints([await hint(day!, qi + 1, 1)]) }
  if (!day) return <main><h1 className="logo">Archive</h1><p>Practice past puzzles. Practice never counts toward the leaderboard or your streak.</p>
    <table><tbody>{days.map(d => <tr key={d.day}><td>QUIRK #{d.quiz_no}</td><td>{d.day}</td><td align="right"><button onClick={() => start(d.day)}>Practice</button></td></tr>)}</tbody></table></main>
  if (qi > 5) return <main><h1 className="logo">Practice done</h1><p className="pts">{total} / 500 (practice)</p><button className="big" onClick={() => setDay(null)}>Back to archive</button></main>
  return <main><p className="meta"><span>Practice · Question {qi} of 5 · Clue {h}</span><span className="pts">{[100, 80, 60, 40, 20][h - 1]} points</span></p>
    <div className="clues">{hints.map((t, i) => <p key={i} className={'clue' + (i < hints.length - 1 ? ' old' : '')}>{t}</p>)}</div>
    {res ? <><p className="fb">Answer: {res}</p><button className="big" onClick={next}>{qi === 5 ? 'Finish' : 'Next question'}</button></>
      : <form onSubmit={guess}><input value={g} onChange={e => setG(e.target.value)} placeholder="What am I?" autoComplete="off" /><button>Guess</button></form>}</main>
}
