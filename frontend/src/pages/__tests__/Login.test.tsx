import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

// Mock useNavigate
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mockNavigate }
})

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}))

import { toast } from 'sonner'

// Mock AuthContext
const mockLogin = vi.fn()
let mockToken: string | null = null

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ login: mockLogin, token: mockToken, logout: vi.fn() }),
}))

import { Login } from '../Login'

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Login />
    </MemoryRouter>
  )
}

describe('Login page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockToken = null
    mockLogin.mockReset()
  })

  it('renders username and password fields and submit button', () => {
    renderLogin()
    expect(screen.getByLabelText(/username/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('renders the app title', () => {
    renderLogin()
    expect(screen.getByText('MikroTik Voucher Manager')).toBeInTheDocument()
  })

  it('navigates to /dashboard on successful login', async () => {
    mockLogin.mockResolvedValue(undefined)
    renderLogin()

    await userEvent.type(screen.getByLabelText(/username/i), 'admin')
    await userEvent.type(screen.getByLabelText(/password/i), 'secret')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('admin', 'secret')
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard')
    })
  })

  it('shows toast error on failed login', async () => {
    mockLogin.mockRejectedValue(new Error('401 Unauthorized'))
    renderLogin()

    await userEvent.type(screen.getByLabelText(/username/i), 'admin')
    await userEvent.type(screen.getByLabelText(/password/i), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Invalid credentials')
    })
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('disables submit button while loading', async () => {
    // login resolves slowly
    mockLogin.mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 200))
    )
    renderLogin()

    await userEvent.type(screen.getByLabelText(/username/i), 'admin')
    await userEvent.type(screen.getByLabelText(/password/i), 'pass')

    const btn = screen.getByRole('button', { name: /sign in/i })
    await userEvent.click(btn)

    // Immediately after click the button should be disabled and show loading text
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled()
  })

  it('redirects to /dashboard when already authenticated', () => {
    mockToken = 'existing-token'
    renderLogin()
    // Navigate component will render — no form shown
    expect(screen.queryByLabelText(/username/i)).not.toBeInTheDocument()
  })
})
