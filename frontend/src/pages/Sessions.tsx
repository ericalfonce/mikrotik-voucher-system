// src/pages/Sessions.tsx
import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { getActiveSessions, type Session } from '@/api/sessions'
import { SessionTable } from '@/components/SessionTable'

export function Sessions() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (isInitial = false) => {
    try {
      const data = await getActiveSessions()
      setSessions(data)
      if (isInitial) {
        setError(null)
        setLoading(false)
      }
    } catch {
      if (isInitial) {
        setError('Failed to load sessions')
        setLoading(false)
      } else {
        toast.error('Failed to refresh sessions — MikroTik may be unreachable')
      }
    }
  }, [])

  useEffect(() => {
    load(true)
    const id = setInterval(() => load(false), 30_000)
    return () => clearInterval(id)
  }, [load])

  if (loading) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Active Sessions</h1>
          <p className="text-sm text-muted-foreground">
            Live from MikroTik · refreshes every 30s
          </p>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-12 rounded-lg border bg-card animate-pulse"
              aria-label="Loading"
            />
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Active Sessions</h1>
        </div>
        <div className="rounded-md border border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive-foreground">
          {error}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Active Sessions</h1>
        <p className="text-sm text-muted-foreground">
          Live from MikroTik · refreshes every 30s
        </p>
      </div>
      <SessionTable sessions={sessions} />
    </div>
  )
}
