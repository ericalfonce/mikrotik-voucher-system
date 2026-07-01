// src/api/sessions.ts
import client from './client'

export interface Session {
  id: number
  mac: string
  ip: string | null
  username: string | null
  uptime: string | null
  idle_time: string | null
  synced_at: string
}

export async function getActiveSessions(): Promise<Session[]> {
  const { data } = await client.get<Session[]>('/sessions/active')
  return data
}
