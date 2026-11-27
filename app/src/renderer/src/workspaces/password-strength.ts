import { ZxcvbnFactory, type ZxcvbnResult } from '@zxcvbn-ts/core'
import * as commonLanguage from '@zxcvbn-ts/language-common'
import * as frenchLanguage from '@zxcvbn-ts/language-fr'

const passwordChecker = new ZxcvbnFactory({
  dictionary: { ...commonLanguage.dictionary, ...frenchLanguage.dictionary },
  graphs: commonLanguage.adjacencyGraphs,
  translations: frenchLanguage.translations
})

export interface PasswordFeedback {
  score: ZxcvbnResult['score']
  warning: string | null
  suggestions: string[]
}

export function estimatePasswordStrength(password: string): PasswordFeedback {
  const { score, feedback } = passwordChecker.check(password)
  return {
    score,
    warning: feedback.warning,
    suggestions: feedback.suggestions
  }
}
