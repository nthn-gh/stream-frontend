import { jsPDF } from 'jspdf'
import logoUrl from '@/assets/brand/stream-mark.png'
import { chartLabels, type ProgressReport, type Series, type Table } from './model'

const ink = '#152C40'
const muted = '#455D73'
const blue = '#096F9F'
const teal = '#0F766E'
const line = '#D6E2E9'
const tint = '#F1F7FA'
const left = 17
const right = 193
const width = right - left
const top = 36
const bottom = 271
const leading = 4.6

// Design in millimetres, independent of viewport, scroll position, theme and chart animation.
export async function createReportPdf(report: ProgressReport) {
  const logo = new Image()
  logo.src = logoUrl
  await logo.decode()
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true })
  doc.setProperties({
    title: 'STREAM | Patient progress report',
    subject: 'Confidential · Therapist review',
  })
  doc.setLanguage('en-US')
  let y = top
  function style(size: number, bold = false) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
  }

  // PDF base fonts cover Western European text. For other scripts, preserve
  // the browser's glyph shaping on that line instead of emitting broken text.
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const native = (text: string) => !/[^\x20-\x7e\u00a0-\u00ff–—‘’“”•…]/u.test(text)
  function text(
    value: string,
    x: number,
    baseline: number,
    size = 10,
    color = ink,
    bold = false,
    max = right - x,
  ) {
    if (!value) return
    style(size, bold)
    if (native(value)) {
      doc.setTextColor(color).text(value, x, baseline, {
        horizontalScale: Math.min(1, max / (doc.getTextWidth(value) || 1)),
      })
      return
    }
    const font = (bold ? 'bold ' : '') + '48px sans-serif'
    ctx.font = font
    canvas.width = Math.ceil(ctx.measureText(value).width) + 6
    canvas.height = 76
    ctx.font = font
    ctx.fillStyle = color
    ctx.fillText(value, 2, 54)
    const scale = (size * 25.4) / 72 / 48
    doc.addImage(
      canvas,
      'PNG',
      x,
      baseline - scale * 54,
      Math.min(max, canvas.width * scale),
      canvas.height * scale,
    )
  }
  function wrap(value: string, room: number, size = 9.5, bold = false): string[] {
    style(size, bold)
    return value
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .flatMap((paragraph) => {
        if (!paragraph) return ['']
        if (native(paragraph)) return doc.splitTextToSize(paragraph, room * 0.98) as string[]
        ctx.font = (bold ? 'bold ' : '') + '48px sans-serif'
        const limit = (room * 72 * 48) / (size * 25.4) - 6
        const lines: string[] = []
        let current = ''
        for (const char of paragraph) {
          if (current && ctx.measureText(current + char).width > limit) {
            lines.push(current)
            current = ''
          }
          current += char
        }
        return [...lines, current]
      })
  }
  function rule(at: number, x = left, w = width) {
    doc
      .setDrawColor(line)
      .setLineWidth(0.25)
      .line(x, at, x + w, at)
  }
  function newPage() {
    doc.addPage()
    y = top
  }
  function reserve(space: number) {
    if (y + space > bottom) newPage()
  }
  function heading(title: string, description = '', following = 10) {
    const titles = wrap(title, width, 13, true)
    const lines = description ? wrap(description, width, 9.5) : []
    reserve(titles.length * 6 + lines.length * leading + following + 5)
    for (const titleLine of titles) {
      reserve(6)
      text(titleLine, left, y + 4.5, 13, blue, true)
      y += 6
    }
    for (const part of lines) {
      reserve(leading)
      text(part, left, y + 3.5, 9.5, muted)
      y += leading
    }
    y += 3
  }

  // Each block shares its label with the first line and can flow onto a new sheet.
  function columns(items: { label: string; value: string; note?: string }[], count: number) {
    const cell = width / count
    const gap = 4
    const size = count === 2 ? 10 : 12
    for (let i = 0; i < items.length; i += count) {
      const group = items.slice(i, i + count).map((entry) => ({
        ...entry,
        values: wrap(entry.value, cell - 2 * gap, size, true),
        notes: entry.note ? wrap(entry.note, cell - 2 * gap, 9) : [],
      }))
      const lines = Math.max(...group.map((item) => item.values.length + item.notes.length))
      if (lines * 5 + 10 <= bottom - top) reserve(lines * 5 + 10)
      let offset = 0
      while (offset < lines) {
        reserve(15)
        const take = Math.min(lines - offset, Math.floor((bottom - y - 10) / 5))
        if (count === 4)
          doc.setFillColor(tint).roundedRect(left, y, width, 10 + take * 5, 2, 2, 'F')
        group.forEach((item, index) => {
          const x = left + cell * index + gap
          text(item.label, x, y + 4.5, 9, muted)
          const body = [...item.values, ...item.notes]
          body.slice(offset, offset + take).forEach((part, j) => {
            const value = offset + j < item.values.length
            text(
              part,
              x,
              y + 10 + 5 * j,
              value ? size : 9,
              value ? ink : muted,
              value,
              cell - 2 * gap,
            )
          })
        })
        offset += take
        y += 10 + 5 * take
        if (count === 2) rule(y)
      }
    }
    y += 5
  }

  function plot(series: Series, x: number, at: number, w: number) {
    const values = series.points.map((point) => point.value)
    const labels = chartLabels(series)
    const color = series.unit ? blue : teal
    const high = Math.max(1, ...values)
    const limit = high <= 4 ? Math.ceil(high) : Math.ceil(high / 4) * 4
    const ticks = Math.min(4, limit)
    const h = 30
    const start = x + 11
    const span = w - 17
    const baseline = at + h
    for (let tick = 0; tick <= ticks; tick++) {
      const level = baseline - (tick * h) / ticks
      rule(level, start, span)
      text(String((limit * tick) / ticks) + series.unit, x, level + 1, 8, muted, false, 10)
    }
    const px = (i: number) => start + (span * (i + 0.5)) / values.length
    const py = (value: number) => baseline - (value * h) / limit
    const every = Math.ceil(values.length / 5)
    values.forEach((value, i) => {
      doc.setDrawColor(color).setFillColor(color).setLineWidth(0.6)
      if (series.unit) {
        if (i) doc.line(px(i - 1), py(values[i - 1]!), px(i), py(value))
        if (values.length < 55) doc.circle(px(i), py(value), 0.85, 'F')
      } else if (value) {
        const bar = Math.min(10, (span / values.length) * 0.66)
        doc.rect(px(i) - bar / 2, py(value), bar, baseline - py(value), 'F')
      }
      if (!series.unit && values.length <= 14) {
        style(8, true)
        const label = String(value)
        const room = span / values.length - 0.5
        text(
          label,
          px(i) - Math.min(room, doc.getTextWidth(label)) / 2,
          py(value) - 1.3,
          8,
          ink,
          true,
          room,
        )
      }
      if (i % every === 0 || (i === values.length - 1 && i % every >= every * 0.75)) {
        text(labels[i]!, px(i) - 4.5, baseline + 5, 8, muted, false, 11)
      }
    })
  }

  function charts() {
    const w = (width - 10) / 2
    const descriptions = report.charts.map((s) => wrap(s.description, w, 9))
    const head = 12 + leading * Math.max(...descriptions.map((d) => d.length))
    reserve(head + 42)
    report.charts.forEach((s, i) => {
      const x = left + i * (w + 10)
      text(s.title, x, y + 4, 11, blue, true)
      descriptions[i]!.forEach((part, j) => text(part, x, y + 9 + leading * j, 9, muted, false, w))
      if (s.points.length) plot(s, x, y + head, w)
      else wrap(s.empty, w, 10).forEach((part, j) => text(part, x, y + head + 8 + j * 5, 10, muted))
    })
    y += head + 43
  }

  function table(section: Table) {
    const widths = section.widths.map((n) => (width * n) / 100)
    const cells = (row: string[], header = false) =>
      row.map((value, i) => wrap(value, widths[i]! - 4, header ? 9 : 9.5, header))
    const labels = cells(section.columns, true)
    const height = (row: string[][]) => Math.max(...row.map((column) => column.length))
    const headHeight = height(labels) * leading + 5
    function draw(row: string[][], offset: number, take: number, header: boolean) {
      const h = leading * take + 5
      if (header) doc.setFillColor(tint).rect(left, y, width, h, 'F')
      let x = left
      row.forEach((column, i) => {
        column.slice(offset, offset + take).forEach((part, j) => {
          text(
            part,
            x + 2,
            y + 5.5 + j * leading,
            header ? 9 : 9.5,
            header ? blue : ink,
            header,
            widths[i]! - 4,
          )
        })
        x += widths[i]!
      })
      y += h
      rule(y)
    }
    if (!section.rows.length) {
      heading(section.title, [section.description, section.empty].filter(Boolean).join(' '), 0)
      y += 3
      return
    }
    const firstHeight = height(cells(section.rows[0]!)) * leading + 5
    heading(
      section.title,
      section.description,
      headHeight + Math.min(firstHeight, bottom - top - headHeight - 32),
    )
    draw(labels, 0, height(labels), true)
    function repeatHeader() {
      newPage()
      text('Continued · ' + section.title, left, y + 4, 11, blue, true)
      y += 8
      draw(labels, 0, height(labels), true)
    }
    for (const row of section.rows) {
      const parts = cells(row)
      const lines = height(parts)
      // Keep a row intact whenever it fits on a fresh sheet. Long notes may span pages.
      if (
        row !== section.rows[0] &&
        lines * leading + 5 > bottom - y &&
        lines * leading + 5 <= bottom - top - headHeight - 8
      )
        repeatHeader()
      let offset = 0
      while (offset < lines) {
        const take = Math.min(lines - offset, Math.floor((bottom - y - 5) / leading))
        if (take < 1) {
          repeatHeader()
          continue
        }
        draw(parts, offset, take, false)
        offset += take
      }
    }
    y += 6
  }

  text('PATIENT SUMMARY', left, y + 3, 9, teal, true)
  y += 6
  for (const part of wrap(report.patient.name, width, 18, true)) {
    reserve(9)
    text(part, left, y + 6, 18, ink, true)
    y += 8
  }
  text('Reporting period · ' + report.period + '   /   ' + report.zone, left, y + 4, 10, muted)
  y += 8
  rule(y)
  columns(report.fields, 2)
  heading('Progress summary', '', 26)
  columns(report.metrics, 4)
  charts()
  const weeks = report.charts[0]!.points
  if (weeks.length > 14) {
    table({
      title: 'Weekly totals',
      description: report.charts[0]!.description,
      columns: ['Starting', 'Completed sessions'],
      widths: [50, 50],
      rows: weeks.map(({ date, value }) => [date, String(value)]),
      empty: '',
    })
  }
  for (const section of report.tables) table(section)
  heading(
    'Exercise plans',
    report.plans.length ? report.planInfo : 'No plans recorded for this period.',
    // Group short plans with the review instead of leaving a signature on its own page.
    report.plans.length ? 118 : 51,
  )
  for (const plan of report.plans) table(plan)

  heading('Therapist review', 'Progress toward goals and next steps', 35)
  const lines = Math.min(10, Math.floor((bottom - y - 16) / 9))
  for (let i = 0; i < lines; i++) rule(y + 6 + 9 * i)
  y += 9 * lines + 10
  rule(y, left, 108)
  rule(y, left + 118, 58)
  text('Therapist signature', left, y + 5, 9, muted)
  text('Date', left + 118, y + 5, 9, muted)

  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page++) {
    doc.setPage(page)
    doc.addImage(logo, 'PNG', left, 10, 11, 11, 'stream')
    text('STREAM', left + 14, 17.8, 15, blue, true)
    text('Patient progress report', 105, 17.5, 14, ink, true)
    text('DRAFT', 181, 17.5, 9, teal, true)
    doc.setLineWidth(0.6).setDrawColor(blue).line(left, 23, right, 23)
    text(report.patient.name, left, 29, 9.5, ink, true, 92)
    text(report.period, 123, 29, 9.5, muted)
    rule(277)
    doc.addImage(logo, 'PNG', left, 280, 6, 6, 'stream')
    text('STREAM', left + 8, 284, 8.5, blue, true)
    text('Confidential · Contains personal health information', 44, 284, 8.5, muted)
    text('Ref ' + report.reference, 131, 284, 8.5, muted)
    text('Page ' + page + ' of ' + total, 169, 284, 8.5, ink, true)
  }
  return doc
}
