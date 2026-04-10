import { z } from 'zod'

const schema = z.object({
  stravaClientId: z.string().min(1, 'STRAVA_CLIENT_ID is required'),
  stravaClientSecret: z.string().min(1, 'STRAVA_CLIENT_SECRET is required'),
  stravaRedirectPort: z.coerce.number().default(3000),
  geminiApiKey: z.string().min(1, 'GEMINI_API_KEY is required'),
  geminiModel: z.string().default('gemini-2.5-flash-lite'),
  dbPath: z.string().default('./data/runalyzer.db'),
})

export const config = schema.parse({
  stravaClientId: process.env.STRAVA_CLIENT_ID,
  stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
  stravaRedirectPort: process.env.STRAVA_REDIRECT_PORT,
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL,
  dbPath: process.env.DB_PATH,
})
