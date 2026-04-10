import http from 'http'
import { URL } from 'url'
import open from 'open'
import { config } from '../config.js'
import type { DrizzleDB } from '../db/client.js'
import { athletes, oauthTokens } from '../db/schema.js'
import type { StravaTokenResponse } from './types.js'

const STRAVA_AUTH_URL = 'https://www.strava.com/oauth/authorize'
const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token'

export async function runOAuthFlow(db: DrizzleDB): Promise<void> {
  const port = config.stravaRedirectPort
  const redirectUri = `http://localhost:${port}/callback`

  const authUrl = new URL(STRAVA_AUTH_URL)
  authUrl.searchParams.set('client_id', config.stravaClientId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('approval_prompt', 'auto')
  authUrl.searchParams.set('scope', 'read,activity:read_all')

  const code = await waitForAuthCode(authUrl.toString(), port)

  console.log('Exchanging authorization code for tokens...')
  const tokenData = await exchangeCode(code, redirectUri)

  const now = Date.now()
  const athlete = tokenData.athlete

  await db
    .insert(athletes)
    .values({
      stravaId: String(athlete.id),
      firstname: athlete.firstname,
      lastname: athlete.lastname,
      city: athlete.city,
      country: athlete.country,
      sex: athlete.sex,
      ftp: athlete.ftp ?? null,
      weight: athlete.weight ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: athletes.stravaId,
      set: {
        firstname: athlete.firstname,
        lastname: athlete.lastname,
        city: athlete.city,
        country: athlete.country,
        sex: athlete.sex,
        ftp: athlete.ftp ?? null,
        weight: athlete.weight ?? null,
        updatedAt: now,
      },
    })

  await db
    .insert(oauthTokens)
    .values({
      athleteId: String(athlete.id),
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: tokenData.expires_at,
      scope: 'read,activity:read_all',
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: oauthTokens.athleteId,
      set: {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: tokenData.expires_at,
        updatedAt: now,
      },
    })

  console.log(`Authorization successful. Athlete: ${athlete.firstname} ${athlete.lastname}`)
}

function waitForAuthCode(authUrl: string, port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      server.close()
      reject(new Error('Authorization timed out after 60 seconds'))
    }, 60_000)

    const server = http.createServer((req, res) => {
      if (!req.url?.startsWith('/callback')) {
        res.writeHead(404)
        res.end()
        return
      }

      const url = new URL(req.url, `http://localhost:${port}`)
      const code = url.searchParams.get('code')
      const error = url.searchParams.get('error')

      res.writeHead(200, { 'Content-Type': 'text/html' })
      res.end(
        '<html><body><h2>Authorization successful!</h2><p>You can close this tab and return to the terminal.</p></body></html>'
      )

      clearTimeout(timeout)
      server.close()

      if (error) {
        reject(new Error(`Strava authorization error: ${error}`))
      } else if (!code) {
        reject(new Error('No authorization code received'))
      } else {
        resolve(code)
      }
    })

    server.listen(port, () => {
      console.log(`Opening Strava authorization page...`)
      console.log(`If the browser doesn't open, visit:\n${authUrl}\n`)
      open(authUrl).catch(() => {
        console.log(`Could not open browser automatically. Please visit the URL above.`)
      })
      console.log('Waiting for authorization...')
    })

    server.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

async function exchangeCode(code: string, redirectUri: string): Promise<StravaTokenResponse> {
  const res = await fetch(STRAVA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: config.stravaClientId,
      client_secret: config.stravaClientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Token exchange failed (${res.status}): ${body}`)
  }

  return res.json() as Promise<StravaTokenResponse>
}
