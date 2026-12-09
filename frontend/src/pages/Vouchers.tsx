// src/pages/Vouchers.tsx
import { useEffect, useState, useCallback } from 'react'
import { Check, Copy, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { getVouchers, recordVoucherSale, revokeVoucher, type Voucher, type GeneratedVoucher } from '@/api/vouchers'
import { VoucherTable } from '@/components/VoucherTable'
import { GenerateModal } from '@/components/GenerateModal'
import { ExportButtons } from '@/components/ExportButtons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatTzs } from '@/lib/currency'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function Vouchers() {
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [profileFilter, setProfileFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Revoke confirm dialog
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [selectedUsernames, setSelectedUsernames] = useState<string[]>([])
  const [bulkRevokeTargets, setBulkRevokeTargets] = useState<string[]>([])
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle')
  const [saleTarget, setSaleTarget] = useState<Voucher | null>(null)
  const [saleAmount, setSaleAmount] = useState('')
  const [savingSale, setSavingSale] = useState(false)

  // Generate modal
  const [showGenerate, setShowGenerate] = useState(false)
  const [lastGenerated, setLastGenerated] = useState<GeneratedVoucher[]>([])

  const load = useCallback(async (isInitial = false) => {
    try {
      const params: { profile?: string; is_active?: boolean } = {}
      if (profileFilter) params.profile = profileFilter
      if (activeFilter === 'active') params.is_active = true
      if (activeFilter === 'inactive') params.is_active = false
      const data = await getVouchers(params)
      setVouchers(data)
      if (isInitial) {
        setError(null)
        setLoading(false)
      }
    } catch {
      if (isInitial) {
        setError('Failed to load vouchers')
        setLoading(false)
      } else {
        toast.error('Failed to refresh vouchers')
      }
    }
  }, [profileFilter, activeFilter])

  useEffect(() => {
    setLoading(true)
    load(true)
  }, [load])

  async function handleConfirmRevoke() {
    const targets = revokeTarget === '' ? bulkRevokeTargets : revokeTarget ? [revokeTarget] : []
    if (targets.length === 0) return
    setRevoking(true)
    try {
      const results = await Promise.allSettled(targets.map((username) => revokeVoucher(username)))
      const succeeded = results.filter((result) => result.status === 'fulfilled').length
      const failed = targets.length - succeeded
      if (succeeded > 0) {
        toast.success(`${succeeded} voucher${succeeded === 1 ? '' : 's'} revoked`)
        setSelectedUsernames((selected) => selected.filter((username) => !targets.includes(username)))
      }
      if (failed > 0) toast.error(`Could not revoke ${failed} voucher${failed === 1 ? '' : 's'}`)
      setRevokeTarget(null)
      setBulkRevokeTargets([])
      await load(false)
    } catch {
      toast.error('Failed to revoke vouchers')
    } finally {
      setRevoking(false)
    }
  }

  async function handleRecordSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!saleTarget) return
    setSavingSale(true)
    try {
      const amount = Number(saleAmount)
      await recordVoucherSale(saleTarget.username, amount)
      toast.success(`Recorded ${formatTzs(amount)} for ${saleTarget.username}`)
      setSaleTarget(null)
      setSaleAmount('')
      await load(false)
    } catch {
      toast.error('Could not record this sale')
    } finally {
      setSavingSale(false)
    }
  }

  // Client-side search filter (by username/code)
  const filtered = search.trim()
    ? vouchers.filter((v) =>
        v.username.toLowerCase().includes(search.trim().toLowerCase())
      )
    : vouchers

  const selectedVisible = filtered.filter((v) => selectedUsernames.includes(v.username) && v.is_active)

  async function copySelected() {
    if (!selectedVisible.length) return
    const text = selectedVisible
      .map((v) => `${v.username}\t${v.password ?? ''}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 1800)
      toast.success(`Copied ${selectedVisible.length} voucher credential${selectedVisible.length === 1 ? '' : 's'}`)
    } catch {
      toast.error('Could not copy credentials. Check clipboard permissions.')
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Vouchers</h1>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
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
          <h1 className="text-xl font-semibold">Vouchers</h1>
        </div>
        <div className="rounded-md border border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive-foreground">
          {error}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Vouchers</h1>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setShowGenerate(true)}>
            <Plus size={16} className="mr-1" />
            Generate
          </Button>
          <ExportButtons vouchers={vouchers} lastGenerated={lastGenerated} />
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-3">
        <Input
          placeholder="Search by username…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-[220px]"
          aria-label="Search vouchers"
        />
        <Input
          placeholder="Filter by profile…"
          value={profileFilter}
          onChange={(e) => setProfileFilter(e.target.value)}
          className="max-w-[200px]"
          aria-label="Filter by profile"
        />
        <Button
          variant={activeFilter === 'active' ? 'default' : 'outline'}
          size="sm"
          onClick={() =>
            setActiveFilter((f) => (f === 'active' ? 'all' : 'active'))
          }
        >
          Active
        </Button>
        <Button
          variant={activeFilter === 'inactive' ? 'default' : 'outline'}
          size="sm"
          onClick={() =>
            setActiveFilter((f) => (f === 'inactive' ? 'all' : 'inactive'))
          }
        >
          Revoked
        </Button>
      </div>

      {selectedVisible.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-3 py-2">
          <span className="mr-auto text-sm text-muted-foreground" aria-live="polite">
            {selectedVisible.length} selected
          </span>
          <Button variant="outline" size="sm" onClick={copySelected}>
            {copyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
            {copyState === 'copied' ? 'Copied' : 'Copy credentials'}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              setBulkRevokeTargets(selectedVisible.map((voucher) => voucher.username))
              setRevokeTarget('')
            }}
          >
            <Trash2 size={14} />
            Revoke selected
          </Button>
        </div>
      )}

      <VoucherTable
        vouchers={filtered}
        onRevoke={(username) => setRevokeTarget(username)}
        onSell={(voucher) => { setSaleTarget(voucher); setSaleAmount('') }}
        selectedUsernames={selectedUsernames}
        onSelectionChange={setSelectedUsernames}
      />

      {/* Revoke confirm dialog */}
      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => { if (!open) { setRevokeTarget(null); setBulkRevokeTargets([]) } }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Voucher</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {revokeTarget
              ? <>Are you sure you want to revoke <span className="font-mono font-semibold text-foreground">{revokeTarget}</span>? This action cannot be undone.</>
              : <>Are you sure you want to revoke {bulkRevokeTargets.length} selected voucher{bulkRevokeTargets.length === 1 ? '' : 's'}? This action cannot be undone.</>}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRevokeTarget(null)}
              disabled={revoking}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmRevoke}
              disabled={revoking}
            >
              {revoking ? 'Revoking…' : 'Revoke'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={saleTarget !== null}
        onOpenChange={(open) => { if (!open && !savingSale) setSaleTarget(null) }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Voucher Sale</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRecordSale} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Enter the amount received for <span className="font-mono font-semibold text-foreground">{saleTarget?.username}</span>.
            </p>
            <div className="space-y-1">
              <label htmlFor="sale-amount" className="text-sm font-medium">Sale price (TZS)</label>
              <Input
                id="sale-amount"
                type="number"
                min="1"
                max="100000000"
                step="1"
                required
                autoFocus
                value={saleAmount}
                onChange={(event) => setSaleAmount(event.target.value)}
                placeholder="e.g. 1000"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSaleTarget(null)} disabled={savingSale}>Cancel</Button>
              <Button type="submit" disabled={savingSale || !saleAmount || Number(saleAmount) < 1}>
                {savingSale ? 'Saving…' : 'Record sale'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <GenerateModal
        open={showGenerate}
        onClose={() => setShowGenerate(false)}
        onGenerated={(v) => { setLastGenerated(v); load(false) }}
      />
    </div>
  )
}
