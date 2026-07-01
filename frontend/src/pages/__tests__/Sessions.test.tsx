import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}))
import { toast } from 'sonner'

// Mock sessions API
vi.mock('@/api/sessions', () => ({
  getActiveSessions: vi.fn(),
}))
import { getActiveSessions } from '@/api/sessions'

import { Sessions } from '../Sessions'

function renderSessions() {
  return render(
    <MemoryRouter>
      <Sessions />
    </MemoryRouter>
  )
}

const mockSessions = [
  {
    id: 1,
    mac: 'AA:BB:CC:DD:EE:FF',
    ip: '10.0.0.10',
    username: 'user001',
    uptime: '00:15:32',
    idle_time: '00:00:05',
    synced_at: '2026-06-30T10:00:00Z',
  },
  {
    id: 2,
    mac: '11:22:33:44:55:66',
    ip: '10.0.0.11',
    username: null,
    uptime: null,
    idle_time: null,
    synced_at: '2026-06-30T10:00:00Z',
  },
]

describe('Sessions page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows loading skeletons before data arrives', () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(() => {})
    )
    renderSessions()
    const skeletons = screen.getAllByLabelText('Loading')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders session rows after successful fetch', async () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockResolvedValue(mockSessions)
    renderSessions()

    await waitFor(() => {
      expect(screen.getByText('user001')).toBeInTheDocument()
    })

    expect(screen.getByText('AA:BB:CC:DD:EE:FF')).toBeInTheDocument()
    expect(screen.getByText('10.0.0.10')).toBeInTheDocument()
    expect(screen.getByText('00:15:32')).toBeInTheDocument()
  })

  it('shows em-dash for null username and uptime', async () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockResolvedValue(mockSessions)
    renderSessions()

    await waitFor(() => {
      expect(screen.getByText('user001')).toBeInTheDocument()
    })

    // Session 2 has null username, ip null is not the case here but uptime is null
    const dashes = screen.getAllByText('—')
    expect(dashes.length).toBeGreaterThan(0)
  })

  it('shows empty state when no sessions', async () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockResolvedValue([])
    renderSessions()

    await waitFor(() => {
      expect(screen.getByText('No active sessions')).toBeInTheDocument()
    })
  })

  it('shows error message when initial fetch fails', async () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Network error')
    )
    renderSessions()

    await waitFor(() => {
      expect(screen.getByText('Failed to load sessions')).toBeInTheDocument()
    })
    expect(screen.queryByText('No active sessions')).not.toBeInTheDocument()
  })

  it('calls getActiveSessions on mount', async () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockResolvedValue([])
    renderSessions()

    await waitFor(() => {
      expect(getActiveSessions).toHaveBeenCalledTimes(1)
    })
  })

  it('auto-refreshes every 30 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockResolvedValue(mockSessions)
    renderSessions()

    await waitFor(() => {
      expect(getActiveSessions).toHaveBeenCalledTimes(1)
    })

    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(getActiveSessions).toHaveBeenCalledTimes(2)

    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(getActiveSessions).toHaveBeenCalledTimes(3)
  })

  it('shows toast on refresh failure without breaking UI', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    ;(getActiveSessions as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(mockSessions)
      .mockRejectedValueOnce(new Error('timeout'))

    renderSessions()

    await waitFor(() => {
      expect(screen.getByText('user001')).toBeInTheDocument()
    })

    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to refresh sessions — MikroTik may be unreachable'
      )
    })

    // Existing data still visible
    expect(screen.getByText('user001')).toBeInTheDocument()
  })

  it('renders table column headers', async () => {
    ;(getActiveSessions as ReturnType<typeof vi.fn>).mockResolvedValue(mockSessions)
    renderSessions()

    await waitFor(() => {
      expect(screen.getByText('Username')).toBeInTheDocument()
    })
    expect(screen.getByText('MAC Address')).toBeInTheDocument()
    expect(screen.getByText('IP Address')).toBeInTheDocument()
    expect(screen.getByText('Uptime')).toBeInTheDocument()
  })
})
