import 'dotenv/config'
import { createDb, runMigrations } from '../db/client.js'
import { config } from '../config.js'
import { runOAuthFlow } from '../strava/auth.js'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const migrationsFolder = join(__dirname, '../db/migrations')

const db = createDb(config.dbPath)
runMigrations(db, migrationsFolder)

runOAuthFlow(db).catch((err) => {
  console.error('Auth failed:', err.message)
  process.exit(1)
})
