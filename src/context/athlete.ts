import type { DrizzleDB } from '../db/client.js'
import type { StravaBestEffort } from '../strava/types.js'

const DISTANCE_LABELS: Record<number, string> = {
  400: '400m',
  804: '½ Mile',
  1000: '1K',
  1609: '1 Mile',
  3219: '2 Mile',
  5000: '5K',
  10000: '10K',
  15000: '15K',
  16093: '10 Mile',
  21097: 'Half Marathon',
  42195: 'Marathon',
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

export async function buildAthleteSection(db: DrizzleDB): Promise<string> {
  const athlete = await db.query.athletes.findFirst()
  if (!athlete) return ''

  const lines: string[] = ['## Athlete Profile']
  lines.push(`**Name:** ${athlete.firstname} ${athlete.lastname}`)
  if (athlete.city || athlete.country) {
    lines.push(`**Location:** ${[athlete.city, athlete.country].filter(Boolean).join(', ')}`)
  }
  if (athlete.weight) lines.push(`**Weight:** ${athlete.weight}kg`)
  if (athlete.ftp) lines.push(`**FTP:** ${athlete.ftp}W`)

  // Compute PRs from best_efforts JSON in activities
  const allActivities = await db.query.activities.findMany({
    where: (a, { isNotNull }) => isNotNull(a.bestEfforts),
  })

  const prsByDistance = new Map<number, { time: number; date: number; activityName: string }>()

  for (const act of allActivities) {
    if (!act.bestEfforts) continue
    let efforts: StravaBestEffort[] = []
    try {
      efforts = JSON.parse(act.bestEfforts)
    } catch {
      continue
    }
    if (!Array.isArray(efforts)) continue

    for (const effort of efforts) {
      if (effort.pr_rank !== 1) continue
      const dist = Math.round(effort.distance)
      const existing = prsByDistance.get(dist)
      if (!existing || effort.elapsed_time < existing.time) {
        prsByDistance.set(dist, {
          time: effort.elapsed_time,
          date: new Date(effort.start_date).getTime(),
          activityName: act.name ?? '',
        })
      }
    }
  }

  if (prsByDistance.size > 0) {
    lines.push('\n## Personal Records')
    const sortedDistances = Array.from(prsByDistance.keys()).sort((a, b) => a - b)
    for (const dist of sortedDistances) {
      const label = DISTANCE_LABELS[dist] ?? `${(dist / 1000).toFixed(1)}K`
      const pr = prsByDistance.get(dist)!
      const dateStr = new Date(pr.date).toISOString().slice(0, 10)
      lines.push(`- **${label}**: ${formatTime(pr.time)} (${dateStr})`)
    }
  }

  return lines.join('\n')
}
