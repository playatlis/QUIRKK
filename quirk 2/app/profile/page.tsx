'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { ensureSession } from '@/lib/auth'
export default function Profile() {
  const [p, setP] = useState<any>(null), [guest, setGuest] = useState(true)
  useEffect(() => { ensureSession().then(u => { setGuest(!!u?.is_anonymous); sb.rpc('quirk_profile').then(r => setP(r.data)) }) }, [])
  if (!p) return <main><h1 className="logo">Profile</h1></main>
  return <main><h1 className="logo">{p.username ?? 'Guest'}</h1>
    {guest && <p>Playing as a guest. <a className="l" href="/login">Create an account</a> to keep your scores and streak on any device.</p>}
    <div className="stat"><span><b>{p.games}</b>played</span><span><b>{p.avg ?? 0}</b>average</span><span><b>{p.best ?? 0}</b>best</span><span><b>{p.streak}</b>streak ({p.longest} best)</span></div>
    <table><tbody>{p.history.map((h: any) => <tr key={h.day}><td>{h.day}</td><td align="right" className="pts">{h.score}/500</td></tr>)}</tbody></table>
    {!guest && <button className="big" onClick={async () => { await sb.auth.signOut(); location.href = '/' }}>Log out</button>}</main>
}
