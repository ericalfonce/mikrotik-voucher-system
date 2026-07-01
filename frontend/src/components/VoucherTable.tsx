// src/components/VoucherTable.tsx
import { useState } from 'react'
import { Eye, EyeOff, Trash2 } from 'lucide-react'
import { type Voucher } from '@/api/vouchers'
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
}

function PasswordCell({ password }: { password: string | null }) {
  const [show, setShow] = useState(false)
  if (!password) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex items-center gap-1 font-mono text-xs">
      {show ? password : '••••••••'}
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

export function VoucherTable({ vouchers, onRevoke }: Props) {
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
          <TableHead>Username</TableHead>
          <TableHead>Password</TableHead>
          <TableHead>Profile</TableHead>
          <TableHead>Uptime Limit</TableHead>
          <TableHead>Data Limit</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Used By</TableHead>
          <TableHead>Created</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {vouchers.map((v) => (
          <TableRow key={v.id}>
            <TableCell className="font-mono text-xs">{v.username}</TableCell>
            <TableCell>
              <PasswordCell password={v.password} />
            </TableCell>
            <TableCell>{v.profile}</TableCell>
            <TableCell>{v.uptime_limit ?? '—'}</TableCell>
            <TableCell>{v.data_limit ?? '—'}</TableCell>
            <TableCell>
              <Badge variant={v.is_active ? 'default' : 'secondary'}>
                {v.is_active ? 'Active' : 'Revoked'}
              </Badge>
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
