import type { DrizzleDB } from '../db/client.js'
import { buildMethodologySection } from './methodology.js'
import { buildAthleteSection } from './athlete.js'
import { buildRecentSection } from './recent.js'
import { buildHistorySection } from './history.js'
import { buildUserDataSection } from './user-data.js'

// ~200k chars ≈ 50k tokens — leaves room for conversation history
const CHAR_BUDGET = 200_000

export async function buildContext(db: DrizzleDB): Promise<string> {
  const methodology = buildMethodologySection()
  const userData = buildUserDataSection()
  const athlete = await buildAthleteSection(db)
  const history = await buildHistorySection(db)

  // Try 6 weeks first, fall back to 4 if over budget
  let recent = await buildRecentSection(db, 6)
  const assembled = [methodology, userData, athlete, recent, history].filter(Boolean).join('\n\n')

  if (assembled.length > CHAR_BUDGET) {
    recent = await buildRecentSection(db, 4)
  }

  return [methodology, userData, athlete, recent, history].filter(Boolean).join('\n\n')
}
