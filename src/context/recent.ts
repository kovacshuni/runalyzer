import { and, gte } from 'drizzle-orm'
import type { DrizzleDB } from '../db/client.js'
import { activities } from '../db/schema.js'
import type { StravaSplit } from '../strava/types.js'

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatPace(metersPerSecond: number): string {
  if (!metersPerSecond || metersPerSecond === 0) return 'N/A'
  const secsPerKm = 1000 / metersPerSecond
  return `${formatTime(Math.round(secsPerKm))}/km`
}

function hrZone(hr: number): string {
  if (hr < 0.60 * 200) return 'Z1'
  if (hr < 0.71 * 200) return 'Z2'
  if (hr < 0.81 * 200) return 'Z3'
  if (hr < 0.91 * 200) return 'Z4'
  return 'Z5'
}

export async function buildRecentSection(db: DrizzleDB, weeks: number = 6): Promise<string> {
  const cutoff = Date.now() - weeks * 7 * 24 * 60 * 60 * 1000

  const recentActivities = await db.query.activities.findMany({
    where: (a, { and: andFn, gte: gteFn }) => andFn(gteFn(a.startDate, cutoff)),
    orderBy: (a, { desc }) => [desc(a.startDate)],
  })

  if (recentActivities.length === 0) {
    return `## Recent Training (Last ${weeks} Weeks)\n\nNo activities found in this period.`
  }

  const lines: string[] = [`## Recent Training (Last ${weeks} Weeks)`]
  lines.push(`${recentActivities.length} runs in this period.\n`)

  for (const act of recentActivities) {
    const date = act.startDateLocal ? new Date(act.startDateLocal).toISOString().slice(0, 10) : 'Unknown date'
    const distKm = ((act.distance ?? 0) / 1000).toFixed(2)
    const duration = formatTime(act.movingTime ?? 0)
    const pace = formatPace(act.averageSpeed ?? 0)
    const hr = act.averageHeartrate ? `${Math.round(act.averageHeartrate)}bpm` : 'no HR'
    const zone = act.averageHeartrate ? hrZone(act.averageHeartrate) : ''
    const elev = act.totalElevation ? `+${Math.round(act.totalElevation)}m` : ''
    const workoutTypeLabel =
      act.workoutType === 1 ? ' [RACE]' : act.workoutType === 2 ? ' [LONG RUN]' : act.workoutType === 3 ? ' [WORKOUT]' : ''

    lines.push(
      `### ${date} — ${act.name ?? 'Run'}${workoutTypeLabel}`
    )
    lines.push(
      `${distKm}km | ${duration} | ${pace} | ${hr}${zone ? ` (${zone})` : ''}${elev ? ` | ${elev} elevation` : ''}`
    )

    if (act.description) lines.push(`_Notes: ${act.description}_`)

    // Include km splits (trimmed — skip sub-split details)
    if (act.splitsMetric) {
      try {
        const splits: StravaSplit[] = JSON.parse(act.splitsMetric)
        if (Array.isArray(splits) && splits.length > 0) {
          const splitLine = splits
            .map((s) => {
              const splitPace = formatPace(s.average_speed)
              const splitHr = s.average_heartrate ? ` ${Math.round(s.average_heartrate)}bpm` : ''
              return `km${s.split}:${splitPace}${splitHr}`
            })
            .join(' | ')
          lines.push(`_Splits: ${splitLine}_`)
        }
      } catch {
        // ignore malformed JSON
      }
    }

    lines.push('')
  }

  return lines.join('\n')
}
