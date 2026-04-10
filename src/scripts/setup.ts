import 'dotenv/config'
import { userDataExists, runQuestionnaire } from './questionnaire.js'

if (!userDataExists()) {
  await runQuestionnaire()
}
