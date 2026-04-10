import 'dotenv/config'
import { config } from '../config.js'

const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models?key=${config.geminiApiKey}`
)

if (!res.ok) {
  console.error(`API error ${res.status}: ${await res.text()}`)
  process.exit(1)
}

const { models } = await res.json() as { models: Array<{ name: string; supportedGenerationMethods: string[] }> }

const generative = models.filter((m) => m.supportedGenerationMethods.includes('generateContent'))

if (generative.length === 0) {
  console.log('No models supporting generateContent found for this API key.')
} else {
  console.log('Models available for your API key:\n')
  for (const m of generative) {
    console.log(`  ${m.name.replace('models/', '')}`)
  }
}
