// Estado exclusivamente visual: não representa status persistido no banco.
export type SendProgress =
  | { stage: 'preparing' }
  | { stage: 'uploading'; loaded: number; total: number | null }
  | { stage: 'submitting' }

export type WithSendProgress = {
  onSendProgress?: (progress: SendProgress) => void
}

export type WithMessageProgress = {
  sendProgress?: SendProgress
}
