export type TrustedActionResult<T> = { ok: true; value: T } | { ok: false; message: string }

export type TrustedContact = {
  id: string
  email: string
  createdAt: string
}

export type TrustedInvitation = {
  id: string
  code: string
  expiresAt: string
}

export type TrustedServiceInfo = {
  origin: string
  signalingUrl: string
  localOnly: boolean
}

export type TrustedEvent =
  | {
      type: 'help_request'
      requestId: string
      deviceLabel: string
      expiresAt: string
    }
  | {
      type: 'request_accepted'
      requestId: string
      caregiverEmail: string
    }
  | {
      type: 'session_ready'
      requestId: string
      code: string
      caregiverEmail: string
    }
  | {
      type: 'cancelled' | 'expired' | 'request_session_ready'
      requestId: string
    }
  | {
      type: 'error'
      code: string
      message: string
      requestId?: string
    }
