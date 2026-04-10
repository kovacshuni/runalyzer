import readline from 'readline'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { config } from '../config.js'
import type { DrizzleDB } from '../db/client.js'
import { buildContext } from '../context/builder.js'
import { syncActivities } from '../strava/sync.js'

type ChatHistory = Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>

export async function startChatLoop(db: DrizzleDB): Promise<void> {
  const genAI = new GoogleGenerativeAI(config.geminiApiKey)

  console.log('Building context from your activity history...')
  let systemPrompt = await buildContext(db)

  const athlete = await db.query.athletes.findFirst()
  const activityCount = await db.query.activities.findMany().then((r) => r.length)

  console.log(`\nWelcome, ${athlete?.firstname ?? 'athlete'}!`)
  console.log(`Context loaded: ${activityCount} activities in history.`)
  console.log(`Model: ${config.geminiModel}`)
  console.log(`\nCommands: "exit" to quit, "sync" to refresh Strava data`)
  console.log('─'.repeat(60))
  console.log()

  const conversationHistory: ChatHistory = []

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  })

  const prompt = (): Promise<string> =>
    new Promise((resolve) => {
      process.stdout.write('You: ')
      rl.once('line', (line) => resolve(line.trim()))
    })

  const makeModel = (system: string) =>
    genAI.getGenerativeModel({
      model: config.geminiModel,
      systemInstruction: system,
    })

  while (true) {
    const input = await prompt()

    if (!input) continue

    if (input.toLowerCase() === 'exit') {
      console.log('\nGood luck with your training!')
      rl.close()
      break
    }

    if (input.toLowerCase() === 'sync') {
      console.log()
      await syncActivities(db)
      console.log('Rebuilding context...')
      systemPrompt = await buildContext(db)
      console.log('Context refreshed.\n')
      continue
    }

    process.stdout.write('\nCoach: ')
    let fullResponse = ''

    try {
      const chat = makeModel(systemPrompt).startChat({ history: conversationHistory })
      const result = await chat.sendMessageStream(input)

      for await (const chunk of result.stream) {
        const text = chunk.text()
        process.stdout.write(text)
        fullResponse += text
      }

      process.stdout.write('\n\n')

      conversationHistory.push({ role: 'user', parts: [{ text: input }] })
      conversationHistory.push({ role: 'model', parts: [{ text: fullResponse }] })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      console.error(`\nError: ${message}\n`)
    }
  }
}
