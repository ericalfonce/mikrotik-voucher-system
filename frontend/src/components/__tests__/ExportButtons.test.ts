import { describe, it, expect } from 'vitest'
import { buildCsvContent } from '../ExportButtons'

describe('buildCsvContent', () => {
  it('produces header row + one data row', () => {
    const vouchers = [{
      id: 1, username: 'ABC123', password: 'pass1234', profile: '1hour',
      uptime_limit: '01:00:00', data_limit: null, is_active: true,
      used_by: null, used_at: null, created_at: '2026-06-30T10:00:00Z',
    }]
    const csv = buildCsvContent(vouchers)
    const lines = csv.split('\n')
    expect(lines[0]).toBe('username,password,profile,uptime_limit,data_limit,is_active,used_by,created_at')
    expect(lines[1]).toContain('ABC123')
    expect(lines[1]).toContain('pass1234')
    expect(lines[1]).toContain('1hour')
  })

  it('handles null fields as empty string', () => {
    const vouchers = [{
      id: 1, username: 'X', password: null, profile: 'default',
      uptime_limit: null, data_limit: null, is_active: false,
      used_by: null, used_at: null, created_at: '2026-06-30T10:00:00Z',
    }]
    const csv = buildCsvContent(vouchers)
    expect(csv).toContain('X,,default')
  })
})
