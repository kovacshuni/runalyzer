import { readFileSync } from 'fs'
import { userDataExists, USER_DATA_PATH } from '../scripts/questionnaire.js'

export function buildUserDataSection(): string {
  if (!userDataExists()) return ''
  return readFileSync(USER_DATA_PATH, 'utf-8').trim()
}
