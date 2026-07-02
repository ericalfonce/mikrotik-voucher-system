// src/components/ExportButtons.tsx
import jsPDF from 'jspdf'
import { FileDown, FileText } from 'lucide-react'
import type { Voucher, GeneratedVoucher } from '@/api/vouchers'
import { Button } from '@/components/ui/button'

export function buildCsvContent(vouchers: Voucher[]): string {
  const header = 'username,password,profile,uptime_limit,data_limit,is_active,used_by,created_at'
  const rows = vouchers.map((v) =>
    [
      v.username,
      v.password ?? '',
      v.profile,
      v.uptime_limit ?? '',
      v.data_limit ?? '',
      v.is_active,
      v.used_by ?? '',
      v.created_at,
    ].join(',')
  )
  return [header, ...rows].join('\n')
}

function downloadCsv(vouchers: Voucher[]) {
  const content = buildCsvContent(vouchers)
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `vouchers-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function downloadPdf(vouchers: (Voucher | GeneratedVoucher)[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const cardW = (pageW - 30) / 2
  const cardH = 40
  const cols = 2
  const rows = 2
  const perPage = cols * rows
  const marginX = 10
  const marginY = 15
  const gapX = 10
  const gapY = 10

  vouchers.forEach((v, i) => {
    if (i > 0 && i % perPage === 0) doc.addPage()
    const pos = i % perPage
    const col = pos % cols
    const row = Math.floor(pos / cols)
    const x = marginX + col * (cardW + gapX)
    const y = marginY + row * (cardH + gapY)

    doc.setDrawColor(100)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, y, cardW, cardH, 2, 2)

    doc.setFontSize(10)
    doc.setFont('courier', 'bold')
    doc.text('username:', x + 4, y + 10)
    doc.setFontSize(14)
    doc.text(v.username, x + 4, y + 18)

    doc.setFontSize(10)
    doc.setFont('courier', 'bold')
    doc.text('password:', x + 4, y + 27)
    doc.setFontSize(14)
    doc.text('password' in v && v.password ? v.password : '—', x + 4, y + 35)

    if ('profile' in v) {
      doc.setFontSize(7)
      doc.setFont('helvetica', 'normal')
      doc.text(v.profile, x + cardW - 4, y + cardH - 4, { align: 'right' })
    }
  })

  doc.save(`vouchers-${new Date().toISOString().slice(0, 10)}.pdf`)
}

interface Props {
  vouchers: Voucher[]
  lastGenerated: GeneratedVoucher[]
}

export function ExportButtons({ vouchers, lastGenerated }: Props) {
  const pdfSource = lastGenerated.length > 0 ? lastGenerated : vouchers

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => downloadPdf(pdfSource)}
        disabled={pdfSource.length === 0}
        title={lastGenerated.length > 0 ? 'PDF of last batch' : 'PDF of all vouchers'}
      >
        <FileText size={14} className="mr-1" />
        PDF
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => downloadCsv(vouchers)}
        disabled={vouchers.length === 0}
      >
        <FileDown size={14} className="mr-1" />
        CSV
      </Button>
    </>
  )
}
