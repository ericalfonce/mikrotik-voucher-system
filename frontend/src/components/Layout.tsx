// src/components/Layout.tsx
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Ticket, Wifi, LogOut } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'

const nav = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vouchers', label: 'Vouchers', icon: Ticket },
  { to: '/sessions', label: 'Sessions', icon: Wifi },
]

export function Layout() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-56 flex-col border-r border-border bg-card md:flex">
        <div className="px-6 py-5 border-b border-border">
          <span className="font-bold text-sm text-foreground">MikroTik Vouchers</span>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-border">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto p-4 pb-24 sm:p-6 md:pb-6">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-border bg-card/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => cn(
              'flex min-h-16 flex-col items-center justify-center gap-1 text-xs',
              isActive ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            <Icon size={19} />
            {label}
          </NavLink>
        ))}
        <button
          onClick={handleLogout}
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-muted-foreground"
        >
          <LogOut size={19} />
          Logout
        </button>
      </nav>
    </div>
  )
}
