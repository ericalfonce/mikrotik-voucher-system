import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}))
import { toast } from 'sonner'

// Mock dashboard API
vi.mock('@/api/dashboard', () => ({
  getDashboardSummary: vi.fn(),
}))
import { getDashboardSummary } from '@/api/dashboard'

import { Dashboard } from '../Dashboard'

function renderDashboard() {
  return render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  )
}

const mockSummary = {
  total_vouchers: 42,
  active_vouchers: 30,
  active_sessions: 5,
  profiles_count: 3,
}

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows loading skeletons before data arrives', () => {
    // Never resolves during this test
    ;(getDashboardSummary as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(() => {})
    )
    renderDashboard()
    const skeletons = screen.getAllByLabelText('Loading')
    expect(skeletons).toHaveLength(4)
  })

  it('renders all 4 stat cards with correct values after successful fetch', async () => {
    ;(getDashboardSummary as ReturnType<typeof vi.fn>).mockResolvedValue(mockSummary)
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText('Total Vouchers')).toBeInTheDocument()
    })

    expect(screen.getByText('Active Vouchers')).toBeInTheDocument()
    expect(screen.getByText('Active Sessions')).toBeInTheDocument()
    expect(screen.getByText('Profiles')).toBeInTheDocument()

    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByText('30')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('shows error message when initial fetch fails', async () => {
    ;(getDashboardSummary as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Network error')
    )
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText('Failed to load dashboard data')).toBeInTheDocument()
    })
    expect(screen.queryByText('Total Vouchers')).not.toBeInTheDocument()
  })

  it('calls getDashboardSummary on mount', async () => {
    ;(getDashboardSummary as ReturnType<typeof vi.fn>).mockResolvedValue(mockSummary)
    renderDashboard()

    await waitFor(() => {
      expect(getDashboardSummary).toHaveBeenCalledTimes(1)
    })
  })

  it('auto-refreshes every 30 seconds without blocking UI', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    ;(getDashboardSummary as ReturnType<typeof vi.fn>).mockResolvedValue(mockSummary)
    renderDashboard()

    await waitFor(() => {
      expect(getDashboardSummary).toHaveBeenCalledTimes(1)
    })

    // Advance 30s — should trigger a second fetch
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(getDashboardSummary).toHaveBeenCalledTimes(2)

    // Advance another 30s
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    expect(getDashboardSummary).toHaveBeenCalledTimes(3)
  })

  it('shows toast on refresh failure without breaking the UI', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    // First call succeeds, second fails
    ;(getDashboardSummary as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(mockSummary)
      .mockRejectedValueOnce(new Error('timeout'))

    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument()
    })

    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to refresh dashboard data')
    })

    // Existing data still visible
    expect(screen.getByText('42')).toBeInTheDocument()
  })

  it('renders navigation links to vouchers and sessions', async () => {
    ;(getDashboardSummary as ReturnType<typeof vi.fn>).mockResolvedValue(mockSummary)
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText(/Manage Vouchers/)).toBeInTheDocument()
    })
    expect(screen.getByText(/View Sessions/)).toBeInTheDocument()
  })
})
