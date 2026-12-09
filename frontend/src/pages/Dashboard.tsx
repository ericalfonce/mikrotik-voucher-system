// src/pages/Dashboard.tsx
import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Ticket, Wifi, Users, Layers, Banknote, CalendarDays, ShoppingBag } from 'lucide-react'
import { toast } from 'sonner'
import { getDashboardSummary, type DashboardSummary } from '@/api/dashboard'
import { StatCard } from '@/components/StatCard'
import { Button } from '@/components/ui/button'
import { formatTzs } from '@/lib/currency'

export function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (isInitial = false) => {
    try {
      const data = await getDashboardSummary()
      setSummary(data)
      if (isInitial) {
        setError(null)
        setLoading(false)
      }
    } catch {
      if (isInitial) {
        setError('Failed to load dashboard data')
        setLoading(false)
      } else {
        toast.error('Failed to refresh dashboard data')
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
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Refreshes every 30 seconds</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-lg border bg-card animate-pulse"
              aria-label="Loading"
            />
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Dashboard</h1>
        </div>
        <div className="rounded-md border border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive-foreground">
          {error}
        </div>
      </div>
    )
  }

  const s = summary

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Refreshes every 30 seconds</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Total Vouchers" value={s?.total_vouchers ?? '—'} icon={Ticket} />
        <StatCard label="Active Vouchers" value={s?.active_vouchers ?? '—'} icon={Users} />
        <StatCard label="Active Sessions" value={s?.active_sessions ?? '—'} icon={Wifi} />
        <StatCard label="Profiles" value={s?.profiles_count ?? '—'} icon={Layers} />
        <StatCard label="Revenue" value={formatTzs(s?.revenue_tzs ?? 0)} icon={Banknote} description={`${s?.vouchers_sold ?? 0} vouchers sold`} />
        <StatCard label="This Month" value={formatTzs(s?.month_revenue_tzs ?? 0)} icon={CalendarDays} description={`${s?.month_vouchers_sold ?? 0} sold this month`} />
        <StatCard label="Vouchers Sold" value={s?.vouchers_sold ?? '—'} icon={ShoppingBag} description="Recorded sales" />
      </div>

      <div className="flex gap-3">
        <Button asChild variant="outline">
          <Link to="/vouchers">Manage Vouchers →</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/sessions">View Sessions →</Link>
        </Button>
      </div>
    </div>
  )
}
