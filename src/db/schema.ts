import { sqliteTable, text, integer, real, unique } from 'drizzle-orm/sqlite-core'

export const athletes = sqliteTable('athletes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  stravaId: text('strava_id').unique().notNull(),
  firstname: text('firstname'),
  lastname: text('lastname'),
  city: text('city'),
  country: text('country'),
  sex: text('sex'),
  ftp: integer('ftp'),
  weight: real('weight'),
  createdAt: integer('created_at'),
  updatedAt: integer('updated_at'),
})

export const oauthTokens = sqliteTable('oauth_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  athleteId: text('athlete_id').unique().notNull(),
  accessToken: text('access_token').notNull(),
  refreshToken: text('refresh_token').notNull(),
  expiresAt: integer('expires_at').notNull(),
  scope: text('scope'),
  updatedAt: integer('updated_at'),
})

export const activities = sqliteTable('activities', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  stravaId: text('strava_id').unique().notNull(),
  athleteId: text('athlete_id').notNull(),
  name: text('name'),
  sportType: text('sport_type'),
  startDate: integer('start_date'),
  startDateLocal: integer('start_date_local'),
  timezone: text('timezone'),
  distance: real('distance'),
  movingTime: integer('moving_time'),
  elapsedTime: integer('elapsed_time'),
  totalElevation: real('total_elevation'),
  averageSpeed: real('average_speed'),
  maxSpeed: real('max_speed'),
  averageHeartrate: real('average_heartrate'),
  maxHeartrate: real('max_heartrate'),
  averageCadence: real('average_cadence'),
  sufferScore: integer('suffer_score'),
  perceivedExertion: integer('perceived_exertion'),
  workoutType: integer('workout_type'),
  description: text('description'),
  gearId: text('gear_id'),
  splitsMetric: text('splits_metric'),
  laps: text('laps'),
  bestEfforts: text('best_efforts'),
  prRank: integer('pr_rank'),
  syncedAt: integer('synced_at'),
})

export const weeklySummaries = sqliteTable(
  'weekly_summaries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    athleteId: text('athlete_id').notNull(),
    weekStart: integer('week_start').notNull(),
    runs: integer('runs'),
    totalDistance: real('total_distance'),
    totalTime: integer('total_time'),
    totalElevation: real('total_elevation'),
    avgHeartrate: real('avg_heartrate'),
    longRunDist: real('long_run_dist'),
    easyRuns: integer('easy_runs'),
    hardRuns: integer('hard_runs'),
    createdAt: integer('created_at'),
  },
  (t) => [unique().on(t.athleteId, t.weekStart)]
)

export type Athlete = typeof athletes.$inferSelect
export type NewAthlete = typeof athletes.$inferInsert
export type OauthToken = typeof oauthTokens.$inferSelect
export type NewOauthToken = typeof oauthTokens.$inferInsert
export type Activity = typeof activities.$inferSelect
export type NewActivity = typeof activities.$inferInsert
export type WeeklySummary = typeof weeklySummaries.$inferSelect
export type NewWeeklySummary = typeof weeklySummaries.$inferInsert
