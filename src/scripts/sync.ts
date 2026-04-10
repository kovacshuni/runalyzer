import 'dotenv/config'
import { createDb, runMigrations } from '../db/client.js'
import { config } from '../config.js'
import { syncActivities } from '../strava/sync.js'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const migrationsFolder = join(__dirname, '../db/migrations')

const db = createDb(config.dbPath)
runMigrations(db, migrationsFolder)

const arg = process.argv[2]
const detailDays = arg ? parseInt(arg, 10) : undefined

if (arg && (isNaN(detailDays!) || detailDays! <= 0)) {
  console.error(`Invalid value: "${arg}". Usage: npm run sync [days]\nExample: npm run sync 365`)
  process.exit(1)
}

syncActivities(db, detailDays).catch((err) => {
  console.error('Sync failed:', err.message)
  process.exit(1)
})
