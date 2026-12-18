'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'

type S = { done: boolean; quiz_no: number; qidx?: number; hint_no?: number; hints?: string[]; points?: number; scores: number[]; total?: number }
type Fb = { ok: boolean; text: string; points: number } | null

export default function Home() {
  const [s, setS] = useState<S | null>(null)
  const [g, setG] = useState(''), [busy, setBusy] = useState(false)
  const [fb, setFb] = useState<Fb>(null), [reveal, setReveal] = useState<string | null>(null)
  const [home, setHome] = useState<any>(null), [err, setErr] = useState(''), [lb, setLb] = useState<any[]>([]), [shake, setShake] = useState(false)

  const load = async () => {
    const { data, error } = await sb.rpc('quirk_state')
    if (error) return setErr(error.message)
    setS(data); setFb(null); setReveal(null)
    if (data.done) sb.rpc('quirk_home').then(r => setHome(r.data))
    sb.rpc('quirk_leaderboard', { period: 'today' }).then(r => setLb(r.data ?? []))
  }
  useEffect(() => { (async () => {
    const { data } = await sb.auth.getSession()
    if (!data.session) { const r = await sb.auth.signInAnonymously(); if (r.error) return setErr(r.error.message) }
    load()
  })() }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy || !g.trim()) return
    setBusy(true)
    const { data, error } = await sb.rpc('quirk_guess', { guess: g })
    setBusy(false); setG('')
    if (error) return setErr(error.message)
    if (data.correct) { setFb({ ok: true, text: 'Correct', points: data.points }); setReveal(data.answer) }
    else if (data.finished) { setFb({ ok: false, text: 'Out of clues', points: 0 }); setReveal(data.answer) }
    else { setShake(true); setTimeout(() => setShake(false), 500); load() }
  }

  const share = () => {
    const t = s?.total ?? 0, stars = '🌟'.repeat(Math.round(t / 100)) + '☆'.repeat(5 - Math.round(t / 100))
    const txt = `QUIRK #${s!.quiz_no}\nToday's Score: ${t}/500\n${stars}\nCan you beat me? ${location.origin}`
    navigator.clipboard?.writeText(txt); alert('Result copied')
  }

  if (err) return <main><h1 className="logo">QUIRK<i>.</i></h1><p className="fb no">{err}</p></main>
  if (!s) return <main><h1 className="logo">QUIRK<i>.</i></h1></main>

  return <main>
    <h1 className="logo">QUIRK<i>.</i></h1>
    {s.done ? <>
      <p className="meta"><span>QUIRK #{s.quiz_no}</span><span className="pts">{s.total ?? s.scores.reduce((a, b) => a + b, 0)} / 500</span></p>
      {home && <div className="stat"><span><b>#{home.rank}</b>today</span><span><b>{home.best}</b>personal best</span><span><b>{home.streak}</b>day streak</span></div>}
      <table><tbody>{s.scores.map((v, i) => <tr key={i}><td>Question {i + 1}</td><td>{v > 0 ? `Solved on clue ${(120 - v) / 20}` : 'Missed'}</td><td align="right" className="pts">{v}</td></tr>)}</tbody></table>
      <button className="big" onClick={share}>Share result</button>
      <h3>Today's leaderboard</h3>
      <table><tbody>{lb.map(r => <tr key={r.rank}><td>{r.rank}</td><td>{r.username}</td><td align="right">{r.score}</td></tr>)}</tbody></table>
      <p className="fb">New questions at midnight UTC.</p>
    </> : <>
      <p className="meta"><span>Question {s.qidx} of 5 · Clue {s.hint_no} of 5</span><span className="pts">{s.points} points</span></p>
      <div className={'clues ' + (shake ? 'shake' : '')}>
        {s.hints!.map((h, i) => <p key={i} className={'clue' + (i < s.hints!.length - 1 ? ' old' : '')}>{h}</p>)}
      </div>
      {fb ? <>
        {!fb.ok && <div className="boom" />}
        <p className={'fb ' + (fb.ok ? 'ok' : 'no')}>{fb.ok ? `+${fb.points} · ${reveal}` : `The answer was ${reveal}`}</p>
        <button className="big" onClick={load}>{s.qidx === 5 ? 'See results' : 'Next question'}</button>
      </> : <form onSubmit={submit}>
        <input value={g} onChange={e => setG(e.target.value)} placeholder="What am I?" autoFocus autoComplete="off" />
        <button disabled={busy}>Guess</button>
      </form>}
    </>}
  </main>
}
