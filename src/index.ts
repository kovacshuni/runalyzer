import 'dotenv/config'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { createDb, runMigrations } from './db/client.js'
import { config } from './config.js'
import { startChatLoop } from './chat/loop.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const migrationsFolder = join(__dirname, 'db/migrations')

const db = createDb(config.dbPath)
runMigrations(db, migrationsFolder)

startChatLoop(db).catch((err) => {
  console.error('Fatal error:', err.message)
  process.exit(1)
})
