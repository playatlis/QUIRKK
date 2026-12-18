import { sb } from './supabase'
export async function ensureSession() {
  const { data } = await sb.auth.getSession()
  if (!data.session) await sb.auth.signInAnonymously()
  return (await sb.auth.getUser()).data.user
}
