// src/api/dashboard.ts
import client from './client'

export interface DashboardSummary {
  total_vouchers: number
  active_vouchers: number
  active_sessions: number
  profiles_count: number
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await client.get<DashboardSummary>('/dashboard/summary')
  return data
}
