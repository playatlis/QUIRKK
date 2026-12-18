'use client'
import { useEffect, useState } from 'react'
import { sb } from '@/lib/supabase'
import { ensureSession } from '@/lib/auth'
const blank = { id: null as number | null, category: '', hints: '', answers: '', status: 'draft', sched: '' }
export default function Admin() {
  const [qs, setQs] = useState<any[]>([]), [st, setSt] = useState<any[]>([]), [f, setF] = useState(blank), [msg, setM] = useState(''), [ok, setOk] = useState(true)
  const load = async () => {
    const a = await sb.rpc('admin_questions'); if (a.error) return setOk(false)
    setQs(a.data); setSt((await sb.rpc('admin_stats')).data ?? [])
  }
  useEffect(() => { ensureSession().then(load) }, [])
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const hs = f.hints.split('\n').map(s => s.trim()).filter(Boolean)
    if (hs.length !== 5) return setM('Enter exactly 5 hints, one per line.')
    const r = await sb.rpc('admin_save', { qid: f.id, cat: f.category, hs, ans: f.answers.split(',').map(s => s.trim()).filter(Boolean), st: f.status, sched: f.sched || null })
    if (r.error) return setM(r.error.message)
    setM('Saved'); setF(blank); load()
  }
  if (!ok) return <main><h1 className="logo">Admin</h1><p className="fb no">Admins only.</p></main>
  return <main><h1 className="logo">Admin</h1>
    <h3>{f.id ? `Edit #${f.id}` : 'New question'}</h3>
    <form onSubmit={save} style={{ flexDirection: 'column' }}>
      <input placeholder="Category" value={f.category} onChange={e => setF({ ...f, category: e.target.value })} />
      <textarea rows={6} placeholder="5 hints, one per line (vague to specific)" value={f.hints} onChange={e => setF({ ...f, hints: e.target.value })} />
      <input placeholder="Answers, comma separated (first is canonical)" value={f.answers} onChange={e => setF({ ...f, answers: e.target.value })} />
      <select value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option>draft</option><option>approved</option></select>
      <input type="date" value={f.sched} onChange={e => setF({ ...f, sched: e.target.value })} />
      <button>Save</button></form>
    {f.hints && <div className="clues">{f.hints.split('\n').map((h, i) => <p key={i} className="clue old">{i + 1}. {h}</p>)}</div>}
    <p className="fb">{msg}</p>
    <h3>Questions</h3><table><tbody>{qs.map(q => <tr key={q.id}><td>{q.answers[0]}<br /><small>{q.category} · {q.status}{q.scheduled_for ? ' · ' + q.scheduled_for : ''}</small></td>
      <td align="right"><button onClick={() => setF({ id: q.id, category: q.category, hints: q.hints.join('\n'), answers: q.answers.join(', '), status: q.status, sched: q.scheduled_for ?? '' })}>Edit</button>{' '}
        <button onClick={async () => { if (confirm('Delete?')) { await sb.rpc('admin_delete', { qid: q.id }); load() } }}>Delete</button></td></tr>)}</tbody></table>
    <h3>Daily players</h3><table><tbody>{st.map(s => <tr key={s.day}><td>#{s.quiz_no} {s.day}</td><td>{s.players} players</td><td align="right">avg {s.avg_score ?? 0}</td></tr>)}</tbody></table></main>
}
