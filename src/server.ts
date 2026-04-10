import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { existsSync } from 'fs'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { createDb, runMigrations } from './db/client.js'
import { config } from './config.js'
import { buildContext } from './context/builder.js'
import { syncActivities } from './strava/sync.js'

type ChatHistory = Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>

const __dirname = dirname(fileURLToPath(import.meta.url))
const migrationsFolder = join(__dirname, 'db/migrations')

const db = createDb(config.dbPath)
runMigrations(db, migrationsFolder)

console.log('Building context from activity history...')
let systemPrompt = await buildContext(db).catch((err) => {
  console.warn('Could not build context (run `npm run auth` and `npm run sync` first):', err.message)
  return ''
})
console.log('Context ready.')

const genAI = new GoogleGenerativeAI(config.geminiApiKey)

const app = express()
app.use(cors())
app.use(express.json())

// Serve built React app
const webDistPath = join(__dirname, '../dist/web')
if (existsSync(webDistPath)) {
  app.use(express.static(webDistPath))
}

app.get('/api/status', async (_req, res) => {
  const athlete = await db.query.athletes.findFirst()
  const activityCount = await db.query.activities.findMany().then((r) => r.length)
  res.json({
    athlete: athlete ? { firstname: athlete.firstname, lastname: athlete.lastname } : null,
    activityCount,
    model: config.geminiModel,
  })
})

app.post('/api/sync', async (_req, res) => {
  try {
    await syncActivities(db)
    systemPrompt = await buildContext(db)
    const activityCount = await db.query.activities.findMany().then((r) => r.length)
    res.json({ ok: true, activityCount })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    res.status(500).json({ ok: false, error: message })
  }
})

app.post('/api/chat', async (req, res) => {
  const { message, history = [] } = req.body as { message: string; history: ChatHistory }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  try {
    const model = genAI.getGenerativeModel({
      model: config.geminiModel,
      systemInstruction: systemPrompt,
    })
    const chat = model.startChat({ history })
    const result = await chat.sendMessageStream(message)

    for await (const chunk of result.stream) {
      const text = chunk.text()
      res.write(`data: ${JSON.stringify({ text })}\n\n`)
    }
    res.write('data: [DONE]\n\n')
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    res.write(`data: ${JSON.stringify({ error: message })}\n\n`)
  }

  res.end()
})

const vitePort = process.env.VITE_PORT ?? 5173

// SPA fallback
app.get('*path', (_req, res) => {
  const indexPath = join(webDistPath, 'index.html')
  if (existsSync(indexPath)) {
    res.sendFile(indexPath)
  } else {
    // In dev, redirect to the Vite dev server
    res.redirect(`http://localhost:${vitePort}`)
  }
})

const port = process.env.PORT ?? 3001
app.listen(port, () => {
  const hasBuilt = existsSync(join(webDistPath, 'index.html'))
  const uiUrl = hasBuilt ? `http://localhost:${port}` : `http://localhost:${vitePort}`
  console.log(`\nRunalyzer web UI → ${uiUrl}`)
})
