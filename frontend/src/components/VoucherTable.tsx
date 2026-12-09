// src/components/VoucherTable.tsx
import { useState } from 'react'
import { Banknote, Copy, Eye, EyeOff, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { type Voucher } from '@/api/vouchers'
import { formatTzs } from '@/lib/currency'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface Props {
  vouchers: Voucher[]
  onRevoke: (username: string) => void
  onSell: (voucher: Voucher) => void
  selectedUsernames: string[]
  onSelectionChange: (usernames: string[]) => void
}

function PasswordCell({ username, password }: { username: string; password: string | null }) {
  const [show, setShow] = useState(false)
  if (!password) return <span className="text-muted-foreground">—</span>
  async function copyCredentials() {
    try {
      await navigator.clipboard.writeText(`${username}\t${password}`)
      toast.success(`Copied credentials for ${username}`)
    } catch {
      toast.error('Could not copy credentials. Check clipboard permissions.')
    }
  }
  return (
    <span className="flex items-center gap-1 font-mono text-xs">
      {show ? password : '••••••••'}
      <button
        aria-label={`Copy credentials for ${username}`}
        title="Copy username and password"
        onClick={() => { void copyCredentials() }}
        className="text-muted-foreground hover:text-foreground"
      >
        <Copy size={12} />
      </button>
      <button
        aria-label={show ? 'Hide password' : 'Show password'}
        onClick={() => setShow((v) => !v)}
        className="text-muted-foreground hover:text-foreground"
      >
        {show ? <EyeOff size={12} /> : <Eye size={12} />}
      </button>
    </span>
  )
}

export function VoucherTable({ vouchers, onRevoke, onSell, selectedUsernames, onSelectionChange }: Props) {
  const activeVouchers = vouchers.filter((v) => v.is_active)
  const allActiveSelected = activeVouchers.length > 0 && activeVouchers.every((v) => selectedUsernames.includes(v.username))

  function toggleVoucher(username: string) {
    onSelectionChange(
      selectedUsernames.includes(username)
        ? selectedUsernames.filter((selected) => selected !== username)
        : [...selectedUsernames, username]
    )
  }

  if (vouchers.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-8 text-center">
        No vouchers found
      </p>
    )
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-10">
            <input
              type="checkbox"
              aria-label="Select all active vouchers"
              checked={allActiveSelected}
              onChange={() => onSelectionChange(allActiveSelected ? [] : activeVouchers.map((v) => v.username))}
            />
          </TableHead>
          <TableHead>Username</TableHead>
          <TableHead>Password</TableHead>
          <TableHead>Profile</TableHead>
          <TableHead>Uptime Limit</TableHead>
          <TableHead>Data Limit</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Sale</TableHead>
          <TableHead>Used By</TableHead>
          <TableHead>Created</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {vouchers.map((v) => (
          <TableRow key={v.id}>
            <TableCell>
              {v.is_active && (
                <input
                  type="checkbox"
                  aria-label={`Select ${v.username}`}
                  checked={selectedUsernames.includes(v.username)}
                  onChange={() => toggleVoucher(v.username)}
                />
              )}
            </TableCell>
            <TableCell className="font-mono text-xs">{v.username}</TableCell>
            <TableCell>
              <PasswordCell username={v.username} password={v.password} />
            </TableCell>
            <TableCell>{v.profile}</TableCell>
            <TableCell>{v.uptime_limit ?? '—'}</TableCell>
            <TableCell>{v.data_limit ?? '—'}</TableCell>
            <TableCell>
              <Badge variant={v.is_active ? 'default' : 'secondary'}>
                {v.is_active ? 'Active' : 'Revoked'}
              </Badge>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {v.sold_price_tzs !== null && v.sold_price_tzs !== undefined
                ? <span className="text-sm">{formatTzs(v.sold_price_tzs)}</span>
                : v.is_active && <Button size="sm" variant="outline" aria-label={`Record sale for ${v.username}`} onClick={() => onSell(v)}><Banknote size={14} /> Record sale</Button>}
            </TableCell>
            <TableCell className="font-mono text-xs">{v.used_by ?? '—'}</TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {new Date(v.created_at).toLocaleDateString()}
            </TableCell>
            <TableCell>
              {v.is_active && (
                <Button
                  size="sm"
                  variant="destructive"
                  aria-label={`Revoke ${v.username}`}
                  onClick={() => onRevoke(v.username)}
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
