// Estado exclusivamente visual: não representa status persistido no banco.
export type SendProgress =
  | { stage: 'preparing' }
  | { stage: 'uploading'; loaded: number; total: number | null }
  | { stage: 'copying' }
  | { stage: 'submitting' }
  | { stage: 'persisted'; messageId: string }

export type WithSendProgress = {
  onSendProgress?: (progress: SendProgress) => void
}

export type WithMessageProgress = {
  sendProgress?: SendProgress
}

// Referência de interface; o servidor valida o ID e obtém os metadados reais.
export type StoredDocument = { id: string; name: string; mimeType: string; size: number }
export type WithStoredDocument = { storedDocument?: StoredDocument }
