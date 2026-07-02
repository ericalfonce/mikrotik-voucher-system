// src/components/GenerateModal.tsx
import { useState, useEffect, type FormEvent } from 'react'
import { Copy, Check } from 'lucide-react'
import { generateVouchers, getProfiles, type GeneratedVoucher } from '@/api/vouchers'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

interface Props {
  open: boolean
  onClose: () => void
  onGenerated: (vouchers: GeneratedVoucher[]) => void
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button onClick={copy} className="text-muted-foreground hover:text-foreground" aria-label="Copy">
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  )
}

export function GenerateModal({ open, onClose, onGenerated }: Props) {
  const [profiles, setProfiles] = useState<string[]>([])
  const [profile, setProfile] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [prefix, setPrefix] = useState('')
  const [uptimeLimit, setUptimeLimit] = useState('')
  const [dataLimit, setDataLimit] = useState('')
  const [loading, setLoading] = useState(false)
  const [generated, setGenerated] = useState<GeneratedVoucher[]>([])

  useEffect(() => {
    if (!open) return
    getProfiles()
      .then(setProfiles)
      .catch(() => toast.error('Failed to load profiles from MikroTik'))
  }, [open])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!profile) { toast.error('Select a profile'); return }
    setLoading(true)
    try {
      const result = await generateVouchers({
        profile,
        quantity,
        prefix,
        uptime_limit: uptimeLimit || null,
        data_limit: dataLimit || null,
      })
      setGenerated(result)
      onGenerated(result)
      toast.success(`Generated ${result.length} vouchers`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Generation failed'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  function handleClose() {
    setGenerated([])
    setProfile('')
    setQuantity(1)
    setPrefix('')
    setUptimeLimit('')
    setDataLimit('')
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Generate Vouchers</DialogTitle>
        </DialogHeader>

        {generated.length === 0 ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label>Profile</Label>
              <Select value={profile} onValueChange={setProfile}>
                <SelectTrigger>
                  <SelectValue placeholder="Select profile…" />
                </SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Quantity (1–200)</Label>
                <Input
                  type="number" min={1} max={200}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Prefix (optional)</Label>
                <Input
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="e.g. VIP-"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Uptime limit</Label>
                <Input
                  value={uptimeLimit}
                  onChange={(e) => setUptimeLimit(e.target.value)}
                  placeholder="e.g. 01:00:00"
                />
              </div>
              <div className="space-y-1">
                <Label>Data limit (bytes)</Label>
                <Input
                  value={dataLimit}
                  onChange={(e) => setDataLimit(e.target.value)}
                  placeholder="e.g. 104857600"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleClose}>Cancel</Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Generating…' : 'Generate'}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{generated.length} vouchers created</p>
            <div className="max-h-64 overflow-y-auto space-y-1 font-mono text-xs">
              {generated.map((v) => (
                <div key={v.username} className="flex items-center gap-3 rounded bg-muted px-3 py-2">
                  <span className="flex-1">{v.username} / {v.password}</span>
                  <CopyButton text={`${v.username} / ${v.password}`} />
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button onClick={handleClose}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
