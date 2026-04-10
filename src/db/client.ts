import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { mkdirSync } from 'fs'
import { dirname } from 'path'
import * as schema from './schema.js'

export type DrizzleDB = ReturnType<typeof createDb>

export function createDb(dbPath: string) {
  mkdirSync(dirname(dbPath), { recursive: true })
  const sqlite = new Database(dbPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle(sqlite, { schema })
  return db
}

export function runMigrations(db: DrizzleDB, migrationsFolder: string) {
  migrate(db, { migrationsFolder })
}
