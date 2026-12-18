'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { ensureSession } from '@/lib/auth'
export default function LB() {
  const [p, setP] = useState('today'), [rows, setR] = useState<any[]>([])
  useEffect(() => { ensureSession().then(() => sb.rpc('quirk_leaderboard', { period: p })).then(r => setR(r.data ?? [])) }, [p])
  return <main><h1 className="logo">Leaderboard</h1>
    <div className="tabs">{['today', 'week', 'all'].map(x => <button key={x} className={p === x ? 'on' : ''} onClick={() => setP(x)}>{x === 'all' ? 'All time' : x === 'week' ? 'This week' : 'Today'}</button>)}</div>
    {rows.length === 0 ? <p>No scores yet. Be the first.</p> : <table><tbody>{rows.map(r => <tr key={r.rank}><td>{r.rank}</td><td>{r.username}</td><td align="right" className="pts">{r.score}</td></tr>)}</tbody></table>}</main>
}
