import { createClient } from '@supabase/supabase-js'
export const maxDuration = 300
export const dynamic = 'force-dynamic'

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'
const TARGET = 60, BATCH = 10, MAX_BATCHES = 3
const norm = (t: string) => t.toLowerCase().trim().replace(/[^a-z0-9 ]/g, '').replace(/^(the|a|an) /, '')
const parse = (t: string) => JSON.parse(t.replace(/```json|```/g, '').trim())

async function claude(prompt: string): Promise<string> {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 6000, messages: [{ role: 'user', content: prompt }] }),
  })
  if (!r.ok) throw new Error('Anthropic ' + r.status)
  const d = await r.json()
  return d.content.map((c: any) => c.text ?? '').join('')
}

const GEN = (n: number, avoid: string[]) => `Write ${n} trivia questions for QUIRK, a daily mystery game. Each has exactly 5 clues that go from vague to specific; the player guesses one thing ("What am I?") and earlier guesses score more.
Rules:
- The answer is a single objectively verifiable thing (person, place, object, concept, species, event, work). Well-known enough to be fair, hard enough to be a challenge.
- Clue 1 is vague but true and fits more than one answer. Each later clue narrows it. Clue 5 makes the answer clear to a well-read player.
- Every clue must be true, and no clue may contradict another. Never put the answer or any distinctive word of it in clues 1-4.
- Mix categories: history, geography, science, nature, inventions, culture, entertainment, food, sport, language.
- List accepted alternatives (common names, spellings, with or without "the") in "answers"; first entry is canonical.
- Do not use any of these answers: ${avoid.join('; ')}
Return ONLY a JSON array: [{"category":"","hints":["","","","",""],"answers":["canonical","alt"]}]`

async function check(q: any): Promise<string[]> {
  const issues: string[] = []
  const h: string[] = q.hints
  // 1. Blind solve: a fresh call sees only the clues. If it can't reach the intended answer, the question is ambiguous or wrong.
  const solve = await claude(`Identify the one thing described by these five clues. Reply with only the answer, 1-5 words.\n${h.map((x, i) => `${i + 1}. ${x}`).join('\n')}`)
  if (!q.answers.some((a: string) => norm(a) === norm(solve.trim()))) issues.push(`blind solver said "${solve.trim().slice(0, 40)}"`)
  // 2. Independent audit with the answer revealed.
  const audit = parse(await claude(`You are a strict trivia fact-checker. Answer: "${q.answers[0]}" (accepted alternatives: ${q.answers.slice(1).join(', ') || 'none'}).
Clues:\n${h.map((x, i) => `${i + 1}. ${x}`).join('\n')}
Check: (a) every clue is factually true of the answer; (b) no clues contradict each other; (c) clues 1-4 do not give the answer away; (d) clue 5 identifies one answer, not several; (e) the alternatives are legitimate and no wrong answer is accepted.
Reply ONLY with JSON: {"pass":true|false,"problems":["..."]}. Fail if you are not highly confident.`))
  if (!audit.pass) issues.push(...(audit.problems ?? ['audit failed']))
  return issues
}

export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('Forbidden', { status: 403 })
  const log: any = {}
  // Guarantee today's challenge exists, whatever happens with AI below.
  const d = await sb.rpc('ensure_daily', { d: new Date().toISOString().slice(0, 10) })
  log.daily = d.error ? d.error.message : 'ok'

  const { data: all } = await sb.from('questions').select('answers,status').order('id', { ascending: false })
  const known = new Set<string>((all ?? []).flatMap(q => q.answers.map(norm)))
  let approved = (all ?? []).filter(q => q.status === 'approved').length
  log.approvedBefore = approved; log.added = 0; log.rejected = 0
  if (!process.env.ANTHROPIC_API_KEY) { log.ai = 'no key'; return Response.json(log) }

  for (let b = 0; b < MAX_BATCHES && approved < TARGET; b++) {
    try {
      const avoid = (all ?? []).slice(0, 400).map(q => q.answers[0])
      const cands: any[] = parse(await claude(GEN(BATCH, avoid)))
      await Promise.all(cands.map(async q => {
        try {
          const okShape = Array.isArray(q.hints) && q.hints.length === 5 && q.hints.every((x: any) => typeof x === 'string' && x.length > 8 && x.length < 260)
            && Array.isArray(q.answers) && q.answers.length > 0 && typeof q.category === 'string'
          if (!okShape) return log.rejected++
          if (q.answers.some((a: string) => known.has(norm(a)))) return log.rejected++ // duplicate
          // Programmatic leak check on clues 1-4.
          const leak = q.hints.slice(0, 4).some((h: string) => q.answers.some((a: string) => norm(a).length > 2 && (' ' + norm(h) + ' ').includes(' ' + norm(a) + ' ')))
          const issues = leak ? ['answer appears in clues 1-4'] : await check(q)
          q.answers.forEach((a: string) => known.add(norm(a)))
          const pass = issues.length === 0
          const ins = await sb.from('questions').insert({ category: q.category, hints: q.hints, answers: q.answers, source: 'ai',
            status: pass ? 'approved' : 'draft', verify_notes: pass ? 'auto-verified' : issues.join('; ') })
          if (ins.error) return log.rejected++
          if (pass) { approved++; log.added++ } else log.rejected++
        } catch { log.rejected++ }
      }))
    } catch (e: any) { log.error = e.message; break }
  }
  log.approvedAfter = approved
  return Response.json(log)
}
