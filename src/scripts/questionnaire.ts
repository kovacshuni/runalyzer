import readline from 'readline'
import { writeFileSync, existsSync } from 'fs'
import { join } from 'path'

export const USER_DATA_PATH = join(process.cwd(), 'user_data.md')

export function userDataExists(): boolean {
  return existsSync(USER_DATA_PATH)
}

const EXPERIENCE_LABELS: Record<number, string> = {
  1:  'Total beginner — just starting out',
  2:  'Beginner — running a few times a week',
  3:  'Beginner-intermediate — running consistently for under a year',
  4:  'Intermediate — 1–2 years, completed a few races',
  5:  'Intermediate — 2–3 years, training with a plan',
  6:  'Intermediate-advanced — 3+ years, chasing PRs',
  7:  'Advanced — competitive age-grouper, strong aerobic base',
  8:  'Advanced — high mileage, podium contender in local races',
  9:  'Semi-elite — formerly or currently competing seriously',
  10: 'Elite / professional runner',
}

function createRL() {
  return readline.createInterface({ input: process.stdin, output: process.stdout })
}

function ask(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, (a) => resolve(a.trim())))
}

async function pickOption(rl: readline.Interface, prompt: string, options: string[]): Promise<number> {
  console.log(`\n${prompt}`)
  options.forEach((o, i) => console.log(`  ${i + 1}. ${o}`))
  while (true) {
    const raw = await ask(rl, `Enter choice (1–${options.length}): `)
    const n = parseInt(raw, 10)
    if (n >= 1 && n <= options.length) return n
    console.log(`  Please enter a number between 1 and ${options.length}.`)
  }
}

async function pickNumber(rl: readline.Interface, prompt: string, min: number, max: number): Promise<number> {
  while (true) {
    const raw = await ask(rl, `${prompt} (${min}–${max}): `)
    const n = parseInt(raw, 10)
    if (!isNaN(n) && n >= min && n <= max) return n
    console.log(`  Please enter a number between ${min} and ${max}.`)
  }
}

export async function runQuestionnaire(): Promise<void> {
  console.log('\n' + '─'.repeat(60))
  console.log('  Welcome to Runalyzer — quick setup (one time only)')
  console.log('─'.repeat(60))
  console.log("  Tell us a bit about yourself so your coach can give\n  more personalised advice.\n")

  const rl = createRL()

  const sexChoice = await pickOption(rl, 'Sex:', [
    'Male',
    'Female',
    'Non-binary / Other',
    'Prefer not to say',
  ])
  const sexLabels = ['Male', 'Female', 'Non-binary / Other', 'Prefer not to say']
  const sex = sexLabels[sexChoice - 1]

  const unitsChoice = await pickOption(rl, 'Preferred units:', [
    'Metric (km, kg)',
    'Imperial (miles, lbs)',
  ])
  const units = unitsChoice === 1 ? 'Metric (km, kg)' : 'Imperial (miles, lbs)'

  console.log('\nMax heart rate:')
  console.log('  Your highest recorded or estimated heart rate in beats per minute.')
  console.log('  If unsure, use the formula: 220 − your age.')
  const maxHR = await pickNumber(rl, '  Max HR', 100, 250)

  console.log('\nRunning experience (1–10):')
  Object.entries(EXPERIENCE_LABELS).forEach(([k, v]) => console.log(`  ${k.padStart(2)}. ${v}`))
  const experience = await pickNumber(rl, '  Your level', 1, 10)

  rl.close()

  const md = `# Athlete Profile

- **Sex:** ${sex}
- **Units:** ${units}
- **Max heart rate:** ${maxHR} bpm
- **Running experience:** ${experience}/10 — ${EXPERIENCE_LABELS[experience]}
`

  writeFileSync(USER_DATA_PATH, md, 'utf-8')

  console.log('\n✓ Profile saved to user_data.md (you can edit it any time).')
  console.log('─'.repeat(60) + '\n')
}
