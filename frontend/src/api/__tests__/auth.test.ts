import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../client', () => ({
  default: {
    post: vi.fn(),
  },
}))

import client from '../client'
import { login } from '../auth'

describe('login', () => {
  beforeEach(() => vi.clearAllMocks())

  it('posts credentials and returns token', async () => {
    (client.post as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { access_token: 'abc123', token_type: 'bearer' },
    })

    const result = await login('admin', 'pass')

    expect(client.post).toHaveBeenCalledWith('/auth/login', {
      username: 'admin',
      password: 'pass',
    })
    expect(result).toEqual({ access_token: 'abc123', token_type: 'bearer' })
  })
})
