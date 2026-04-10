import { eq } from 'drizzle-orm'
import { config } from '../config.js'
import type { DrizzleDB } from '../db/client.js'
import { oauthTokens } from '../db/schema.js'
import type {
  StravaActivityDetail,
  StravaActivitySummary,
  StravaAthlete,
  StravaRefreshResponse,
} from './types.js'

const STRAVA_API_BASE = 'https://www.strava.com/api/v3'
const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token'

async function getValidAccessToken(db: DrizzleDB): Promise<string> {
  const token = await db.query.oauthTokens.findFirst()
  if (!token) {
    throw new Error('No stored tokens. Run `npm run auth` first.')
  }

  const nowSeconds = Math.floor(Date.now() / 1000)
  const fiveMinutesBuffer = 300

  if (token.expiresAt > nowSeconds + fiveMinutesBuffer) {
    return token.accessToken
  }

  const res = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: config.stravaClientId,
      client_secret: config.stravaClientSecret,
      grant_type: 'refresh_token',
      refresh_token: token.refreshToken,
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Token refresh failed (${res.status}): ${body}`)
  }

  const refreshed = (await res.json()) as StravaRefreshResponse

  await db
    .update(oauthTokens)
    .set({
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token,
      expiresAt: refreshed.expires_at,
      updatedAt: Date.now(),
    })
    .where(eq(oauthTokens.id, token.id))

  return refreshed.access_token
}

async function stravaFetch<T>(db: DrizzleDB, path: string, params?: Record<string, string | number>): Promise<T> {
  const accessToken = await getValidAccessToken(db)
  const url = new URL(`${STRAVA_API_BASE}${path}`)
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value))
    }
  }

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Strava API error ${res.status} on ${path}: ${body}`)
  }

  return res.json() as Promise<T>
}

export function createStravaClient(db: DrizzleDB) {
  return {
    getAthlete(): Promise<StravaAthlete> {
      return stravaFetch<StravaAthlete>(db, '/athlete')
    },

    getActivities(page: number, perPage: number, after?: number, before?: number): Promise<StravaActivitySummary[]> {
      const params: Record<string, string | number> = { page, per_page: perPage }
      if (after !== undefined) params.after = after
      if (before !== undefined) params.before = before
      return stravaFetch<StravaActivitySummary[]>(db, '/athlete/activities', params)
    },

    getActivity(id: number): Promise<StravaActivityDetail> {
      return stravaFetch<StravaActivityDetail>(db, `/activities/${id}`)
    },
  }
}
