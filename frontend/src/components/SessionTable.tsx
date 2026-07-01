// src/components/SessionTable.tsx
import { type Session } from '@/api/sessions'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface Props {
  sessions: Session[]
}

export function SessionTable({ sessions }: Props) {
  if (sessions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-8 text-center">
        No active sessions
      </p>
    )
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Username</TableHead>
          <TableHead>MAC Address</TableHead>
          <TableHead>IP Address</TableHead>
          <TableHead>Uptime</TableHead>
          <TableHead>Idle</TableHead>
          <TableHead>Last Synced</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((s) => (
          <TableRow key={s.id}>
            <TableCell>{s.username ?? '—'}</TableCell>
            <TableCell className="font-mono text-xs">{s.mac}</TableCell>
            <TableCell>{s.ip ?? '—'}</TableCell>
            <TableCell>{s.uptime ?? '—'}</TableCell>
            <TableCell>{s.idle_time ?? '—'}</TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {new Date(s.synced_at).toLocaleTimeString()}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
