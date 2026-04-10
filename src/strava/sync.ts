import { eq, and, gte, lte, sql } from 'drizzle-orm'
import type { DrizzleDB } from '../db/client.js'
import { activities, athletes, weeklySummaries } from '../db/schema.js'
import { createStravaClient } from './client.js'
import type { StravaActivitySummary } from './types.js'

const RUN_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun', 'Treadmill'])

const DEFAULT_DETAIL_DAYS = 60

export async function syncActivities(db: DrizzleDB, detailDays: number = DEFAULT_DETAIL_DAYS): Promise<void> {
  const client = createStravaClient(db)

  const athlete = await db.query.athletes.findFirst()
  if (!athlete) {
    throw new Error('No athlete found. Run `npm run auth` first.')
  }

  console.log(`Syncing activities for ${athlete.firstname} ${athlete.lastname} (full detail for last ${detailDays} days)...`)

  // Fetch all activities in pages of 200
  let page = 1
  let totalFetched = 0
  let totalNew = 0
  const detailCutoff = Math.floor(Date.now() / 1000) - detailDays * 86400

  while (true) {
    const batch = await client.getActivities(page, 200)
    if (batch.length === 0) break

    const runs = batch.filter((a) => RUN_TYPES.has(a.sport_type))
    totalFetched += runs.length

    for (const summary of runs) {
      const stravaId = String(summary.id)
      const existing = await db.query.activities.findFirst({
        where: (a, { eq }) => eq(a.stravaId, stravaId),
      })

      const startEpoch = new Date(summary.start_date).getTime()
      const startLocalEpoch = new Date(summary.start_date_local).getTime()
      const startSeconds = Math.floor(startEpoch / 1000)

      // Fetch full detail for recent activities or if not yet synced
      let splitsMetric: string | null = null
      let laps: string | null = null
      let bestEfforts: string | null = null

      if (!existing || (startSeconds >= detailCutoff && !existing.splitsMetric)) {
        try {
          const detail = await client.getActivity(summary.id)
          splitsMetric = JSON.stringify(detail.splits_metric ?? null)
          laps = JSON.stringify(detail.laps ?? null)
          bestEfforts = JSON.stringify(detail.best_efforts ?? null)
        } catch (err) {
          console.warn(`  Could not fetch detail for activity ${summary.id}: ${err}`)
        }
      } else if (existing) {
        splitsMetric = existing.splitsMetric
        laps = existing.laps
        bestEfforts = existing.bestEfforts
      }

      const row = {
        stravaId,
        athleteId: String(summary.athlete.id),
        name: summary.name,
        sportType: summary.sport_type,
        startDate: startEpoch,
        startDateLocal: startLocalEpoch,
        timezone: summary.timezone,
        distance: summary.distance,
        movingTime: summary.moving_time,
        elapsedTime: summary.elapsed_time,
        totalElevation: summary.total_elevation_gain,
        averageSpeed: summary.average_speed,
        maxSpeed: summary.max_speed,
        averageHeartrate: summary.average_heartrate ?? null,
        maxHeartrate: summary.max_heartrate ?? null,
        averageCadence: summary.average_cadence ?? null,
        sufferScore: summary.suffer_score ?? null,
        perceivedExertion: summary.perceived_exertion ?? null,
        workoutType: summary.workout_type ?? null,
        description: summary.description ?? null,
        gearId: summary.gear_id ?? null,
        splitsMetric,
        laps,
        bestEfforts,
        prRank: summary.pr_count > 0 ? 1 : null,
        syncedAt: Date.now(),
      }

      if (existing) {
        await db.update(activities).set(row).where(eq(activities.stravaId, stravaId))
      } else {
        await db.insert(activities).values(row)
        totalNew++
      }
    }

    process.stdout.write(`  Fetched page ${page} (${totalFetched} runs total)\r`)
    page++

    if (batch.length < 200) break
  }

  console.log(`\nSync complete: ${totalFetched} total runs, ${totalNew} new.`)
  console.log('Rebuilding weekly summaries...')
  await rebuildWeeklySummaries(db, athlete.stravaId)
  console.log('Done.')
}

async function rebuildWeeklySummaries(db: DrizzleDB, athleteId: string): Promise<void> {
  // Delete summaries for the current and previous 2 weeks (they may have changed)
  const now = Date.now()
  const twoWeeksAgo = now - 14 * 86400 * 1000
  const mondayOfTwoWeeksAgo = getMondayMs(twoWeeksAgo)

  await db
    .delete(weeklySummaries)
    .where(
      and(
        eq(weeklySummaries.athleteId, athleteId),
        gte(weeklySummaries.weekStart, mondayOfTwoWeeksAgo)
      )
    )

  // Get all activities grouped by week
  const allActivities = await db.query.activities.findMany({
    where: (a, { eq: eqFn }) => eqFn(a.athleteId, athleteId),
  })

  // Group by week
  const byWeek = new Map<number, typeof allActivities>()
  for (const act of allActivities) {
    if (!act.startDateLocal) continue
    const monday = getMondayMs(act.startDateLocal)
    if (!byWeek.has(monday)) byWeek.set(monday, [])
    byWeek.get(monday)!.push(act)
  }

  // Upsert weekly summaries
  for (const [weekStart, acts] of byWeek) {
    const totalDistance = acts.reduce((s, a) => s + (a.distance ?? 0), 0)
    const totalTime = acts.reduce((s, a) => s + (a.movingTime ?? 0), 0)
    const totalElev = acts.reduce((s, a) => s + (a.totalElevation ?? 0), 0)
    const longRunDist = Math.max(...acts.map((a) => a.distance ?? 0))
    const hrsWithData = acts.filter((a) => a.averageHeartrate)
    const avgHr =
      hrsWithData.length > 0
        ? hrsWithData.reduce((s, a) => s + (a.averageHeartrate ?? 0), 0) / hrsWithData.length
        : null

    // Easy = avg HR < 75% of typical max (use 160bpm as conservative estimate if no data)
    // Hard = avg HR >= 75% of typical max
    const EASY_HR_THRESHOLD = 145
    const easyRuns = acts.filter((a) => !a.averageHeartrate || (a.averageHeartrate ?? 0) < EASY_HR_THRESHOLD).length
    const hardRuns = acts.filter((a) => (a.averageHeartrate ?? 0) >= EASY_HR_THRESHOLD).length

    await db
      .insert(weeklySummaries)
      .values({
        athleteId,
        weekStart,
        runs: acts.length,
        totalDistance,
        totalTime,
        totalElevation: totalElev,
        avgHeartrate: avgHr,
        longRunDist,
        easyRuns,
        hardRuns,
        createdAt: Date.now(),
      })
      .onConflictDoUpdate({
        target: [weeklySummaries.athleteId, weeklySummaries.weekStart],
        set: {
          runs: acts.length,
          totalDistance,
          totalTime,
          totalElevation: totalElev,
          avgHeartrate: avgHr,
          longRunDist,
          easyRuns,
          hardRuns,
          createdAt: Date.now(),
        },
      })
  }
}

function getMondayMs(timestampMs: number): number {
  const d = new Date(timestampMs)
  const day = d.getUTCDay() // 0=Sun, 1=Mon, ...
  const diff = (day === 0 ? -6 : 1 - day) // days to subtract to get to Monday
  d.setUTCDate(d.getUTCDate() + diff)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime()
}
