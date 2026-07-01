import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthProvider, useAuth } from '../AuthContext'

vi.mock('../../api/auth', () => ({
  login: vi.fn().mockResolvedValue({ access_token: 'tok123' }),
}))

function TestConsumer() {
  const { token, login, logout } = useAuth()
  return (
    <div>
      <span data-testid="token">{token ?? 'null'}</span>
      <button onClick={() => login('u', 'p')}>login</button>
      <button onClick={logout}>logout</button>
    </div>
  )
}

describe('AuthContext', () => {
  beforeEach(() => localStorage.clear())

  it('starts with null token when localStorage empty', () => {
    render(<AuthProvider><TestConsumer /></AuthProvider>)
    expect(screen.getByTestId('token').textContent).toBe('null')
  })

  it('sets token after login', async () => {
    render(<AuthProvider><TestConsumer /></AuthProvider>)
    await act(async () => {
      await userEvent.click(screen.getByText('login'))
    })
    expect(screen.getByTestId('token').textContent).toBe('tok123')
    expect(localStorage.getItem('token')).toBe('tok123')
  })

  it('clears token after logout', async () => {
    localStorage.setItem('token', 'existing')
    render(<AuthProvider><TestConsumer /></AuthProvider>)
    await act(async () => {
      await userEvent.click(screen.getByText('logout'))
    })
    expect(screen.getByTestId('token').textContent).toBe('null')
    expect(localStorage.getItem('token')).toBeNull()
  })
})
