import { lt } from 'drizzle-orm'
import type { DrizzleDB } from '../db/client.js'
import { weeklySummaries } from '../db/schema.js'

function formatDistance(meters: number): string {
  return `${(meters / 1000).toFixed(1)}km`
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}m`
  return `${m}min`
}

function getMonthKey(timestampMs: number): string {
  const d = new Date(timestampMs)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function getWeekLabel(timestampMs: number): string {
  const d = new Date(timestampMs)
  return `${d.getUTCFullYear()}-W${String(getISOWeekNumber(d)).padStart(2, '0')}`
}

function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export async function buildHistorySection(db: DrizzleDB, recentWeeks: number = 6): Promise<string> {
  const cutoff = Date.now() - recentWeeks * 7 * 24 * 60 * 60 * 1000

  const oldSummaries = await db.query.weeklySummaries.findMany({
    where: (ws, { lt: ltFn }) => ltFn(ws.weekStart, cutoff),
    orderBy: (ws, { desc }) => [desc(ws.weekStart)],
  })

  if (oldSummaries.length === 0) {
    return ''
  }

  // Group by month for monthly rollup
  const byMonth = new Map<
    string,
    {
      runs: number
      totalDistance: number
      totalTime: number
      totalElevation: number
      hrSum: number
      hrCount: number
      longRunDist: number
      easyRuns: number
      hardRuns: number
      weekCount: number
    }
  >()

  for (const ws of oldSummaries) {
    const monthKey = getMonthKey(ws.weekStart)
    if (!byMonth.has(monthKey)) {
      byMonth.set(monthKey, {
        runs: 0,
        totalDistance: 0,
        totalTime: 0,
        totalElevation: 0,
        hrSum: 0,
        hrCount: 0,
        longRunDist: 0,
        easyRuns: 0,
        hardRuns: 0,
        weekCount: 0,
      })
    }
    const m = byMonth.get(monthKey)!
    m.runs += ws.runs ?? 0
    m.totalDistance += ws.totalDistance ?? 0
    m.totalTime += ws.totalTime ?? 0
    m.totalElevation += ws.totalElevation ?? 0
    if (ws.avgHeartrate) {
      m.hrSum += ws.avgHeartrate
      m.hrCount++
    }
    m.longRunDist = Math.max(m.longRunDist, ws.longRunDist ?? 0)
    m.easyRuns += ws.easyRuns ?? 0
    m.hardRuns += ws.hardRuns ?? 0
    m.weekCount++
  }

  const lines: string[] = ['## Training History (Older)']
  lines.push(
    '| Month | Runs | Volume | Time | Elevation | Avg HR | Long Run | Easy/Hard |'
  )
  lines.push(
    '|-------|------|--------|------|-----------|--------|----------|-----------|'
  )

  const sortedMonths = Array.from(byMonth.keys()).sort().reverse()
  for (const month of sortedMonths) {
    const m = byMonth.get(month)!
    const avgHr = m.hrCount > 0 ? `${Math.round(m.hrSum / m.hrCount)}bpm` : '-'
    lines.push(
      `| ${month} | ${m.runs} | ${formatDistance(m.totalDistance)} | ${formatTime(m.totalTime)} | +${Math.round(m.totalElevation)}m | ${avgHr} | ${formatDistance(m.longRunDist)} | ${m.easyRuns}/${m.hardRuns} |`
    )
  }

  return lines.join('\n')
}
