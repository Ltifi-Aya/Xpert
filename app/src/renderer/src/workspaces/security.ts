export type LinkVerdict = 'safe' | 'caution' | 'dangerous'

export interface LinkAssessment {
  verdict: LinkVerdict
  host: string | null
  reasons: string[]
}

const shortenerHosts = [
  'bit.ly',
  't.co',
  'tinyurl.com',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'cutt.ly',
  'rb.gy',
  'rebrand.ly',
  'shorturl.at'
]

const trustedBrandDomains = [
  'microsoft.com',
  'google.com',
  'zoom.us',
  'webex.com',
  'paypal.com',
  'amazon.com',
  'apple.com',
  'outlook.com'
]

const brandNames = ['microsoft', 'google', 'zoom', 'webex', 'paypal', 'amazon', 'apple', 'outlook']

function isWithin(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`)
}

function editDistance(left: string, right: string): number {
  const row = Array.from({ length: right.length + 1 }, (_value, index) => index)
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let previous = row[0]
    row[0] = leftIndex
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const current = row[rightIndex]
      row[rightIndex] = Math.min(
        row[rightIndex] + 1,
        row[rightIndex - 1] + 1,
        previous + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      )
      previous = current
    }
  }
  return row[right.length]
}

function resemblesKnownBrand(hostname: string): boolean {
  if (trustedBrandDomains.some((domain) => isWithin(hostname, domain))) {
    return false
  }
  const labels = hostname.split(/[.-]/)
  return labels.some((label) =>
    brandNames.some((brand) => {
      const threshold = brand.length >= 8 ? 2 : 1
      return label.length >= 4 && editDistance(label, brand) <= threshold
    })
  )
}

function isIpLiteral(hostname: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || /^\[.*:.*\]$/.test(hostname)
}

export function assessLink(value: string): LinkAssessment {
  const raw = value.trim()
  if (!raw) {
    return { verdict: 'caution', host: null, reasons: ['Aucune adresse n’a été saisie.'] }
  }

  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`
  let url: URL
  try {
    url = new URL(candidate)
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
      throw new Error('Unsupported or missing web host')
    }
  } catch {
    return {
      verdict: 'caution',
      host: null,
      reasons: ['L’adresse ne peut pas être interprétée comme une adresse web valide.']
    }
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
  const reasons: string[] = []
  let dangerous = false
  const containsNonAscii = Array.from(raw).some(
    (character) => (character.codePointAt(0) ?? 0) > 0x7f
  )
  if (url.protocol !== 'https:') {
    reasons.push('Cette adresse n’utilise pas HTTPS.')
  }
  if (isIpLiteral(hostname)) {
    reasons.push('L’adresse utilise une adresse IP au lieu d’un nom de domaine habituel.')
    dangerous = true
  }
  if (containsNonAscii || hostname.includes('xn--')) {
    reasons.push('L’adresse contient des caractères qui peuvent masquer le vrai nom du site.')
    dangerous = true
  }
  if (url.username || url.password) {
    reasons.push(
      'Des informations placées avant le nom du site peuvent rendre cette adresse trompeuse.'
    )
    dangerous = true
  }
  if (resemblesKnownBrand(hostname)) {
    reasons.push('Le domaine ressemble à un service connu sans être un de ses domaines habituels.')
    dangerous = true
  }
  if (shortenerHosts.some((host) => isWithin(hostname, host))) {
    reasons.push('Un raccourcisseur masque la destination finale du lien.')
  }

  return {
    verdict: dangerous ? 'dangerous' : reasons.length > 0 ? 'caution' : 'safe',
    host: hostname,
    reasons
  }
}
