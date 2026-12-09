// src/api/vouchers.ts
import client from './client'

export interface Voucher {
  id: number
  username: string
  password: string | null
  profile: string
  uptime_limit: string | null
  data_limit: string | null
  is_active: boolean
  used_by: string | null
  used_at: string | null
  created_at: string
  sold_price_tzs?: number | null
  sold_at?: string | null
}

export interface GenerateRequest {
  profile: string
  quantity: number
  prefix: string
  uptime_limit: string | null
  data_limit: string | null
}

export interface GeneratedVoucher {
  username: string
  password: string
}

export async function getVouchers(params?: {
  profile?: string
  is_active?: boolean
}): Promise<Voucher[]> {
  const { data } = await client.get<Voucher[]>('/vouchers', { params })
  return data
}

export async function getProfiles(): Promise<string[]> {
  const { data } = await client.get<{ profiles: string[] }>('/vouchers/profiles')
  return data.profiles
}

export async function generateVouchers(req: GenerateRequest): Promise<GeneratedVoucher[]> {
  const { data } = await client.post<GeneratedVoucher[]>('/vouchers/generate', req)
  return data
}

export async function revokeVoucher(username: string): Promise<void> {
  await client.delete(`/vouchers/${encodeURIComponent(username)}`)
}

export async function recordVoucherSale(username: string, amountTzs: number): Promise<void> {
  await client.post(`/vouchers/${encodeURIComponent(username)}/sell`, { amount_tzs: amountTzs })
}
