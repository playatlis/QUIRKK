'use client'
import { useState } from 'react'
import { sb } from '@/lib/supabase'
import { ensureSession } from '@/lib/auth'
export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('up'), [email, setE] = useState(''), [pw, setP] = useState(''), [name, setN] = useState(''), [msg, setM] = useState('')
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setM('')
    if (mode === 'in') {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw })
      return error ? setM(error.message) : (location.href = '/profile')
    }
    const u = await ensureSession()
    // A guest upgrades in place, so today's progress and streak carry over.
    const r = u?.is_anonymous ? await sb.auth.updateUser({ email, password: pw }) : await sb.auth.signUp({ email, password: pw })
    if (r.error) return setM(r.error.message)
    const n = await sb.rpc('set_username', { n: name })
    if (n.error) return setM(/unique|duplicate/i.test(n.error.message) ? 'That username is taken.' : 'Usernames are 3–20 letters, numbers or underscores.')
    setM('Saved. If email confirmation is on, check your inbox, then log in.')
  }
  return <main><h1 className="logo">QUIRK<i>.</i></h1>
    <div className="tabs"><button className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>Create account</button><button className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Log in</button></div>
    <form onSubmit={go} style={{ flexDirection: 'column' }}>
      {mode === 'up' && <input placeholder="Username" value={name} onChange={e => setN(e.target.value)} />}
      <input type="email" placeholder="Email" value={email} onChange={e => setE(e.target.value)} />
      <input type="password" placeholder="Password (8+ characters)" minLength={8} value={pw} onChange={e => setP(e.target.value)} />
      <button>{mode === 'up' ? 'Create account' : 'Log in'}</button></form>
    {msg && <p className="fb no">{msg}</p>}</main>
}
