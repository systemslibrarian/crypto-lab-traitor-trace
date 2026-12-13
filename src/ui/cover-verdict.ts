import type { DecryptReport } from '../core/broadcast'

const findings = {
  authorized: {
    short: 'decrypted the broadcast',
    detail: 'AUTHORIZED — decryption succeeded for this authorized subscriber',
    icon: '✓',
  },
  lockedOut: {
    short: 'revoked, locked out',
    detail: 'LOCKED OUT — revocation holding for this broadcast. The header scan found no usable entry.',
    icon: '🔒',
  },
  revokedOpen: {
    short: 'revoked, unexpectedly decrypted the broadcast',
    detail: 'BREACH — a revoked subscriber decrypted; the system failed',
    icon: '!',
  },
  revokedEntry: {
    short: 'revoked, found a usable entry without opening the payload',
    detail: 'COVER MISMATCH — this revoked subscriber found a usable entry. The failed opening does not establish revocation.',
    icon: '!',
  },
  missingEntry: {
    short: 'authorized, no usable header entry',
    detail: 'COVER MISMATCH — this authorized subscriber had no usable header entry',
    icon: '!',
  },
  openingFailed: {
    short: 'authorized, opening returned no plaintext',
    detail: 'OPENING FAILED — this authorized subscriber found a usable entry, but no plaintext was returned. The cause is unresolved.',
    icon: '!',
  },
  messageMismatch: {
    short: 'opened a message that differs from the sent text',
    detail: 'MESSAGE MISMATCH — the opened text differs from the sent message',
    icon: '!',
  },
}

export function assessCoverReadback(
  report: Pick<DecryptReport, 'entryIndex' | 'opened' | 'plaintext'>,
  revoked: boolean,
  message: string,
) {
  let result: keyof typeof findings
  if (revoked) {
    if (report.opened) result = 'revokedOpen'
    else result = report.entryIndex === null ? 'lockedOut' : 'revokedEntry'
  } else if (report.entryIndex === null) {
    result = 'missingEntry'
  } else if (!report.opened) {
    result = 'openingFailed'
  } else {
    result = report.plaintext === message ? 'authorized' : 'messageMismatch'
  }
  return { result, ...findings[result] }
}
