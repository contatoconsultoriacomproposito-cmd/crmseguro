import { supabase } from '../../../lib/supabaseClient'

export interface WhatsAppTimelineCursor {
  evento_em: string
  cursor_chave: string
}

export type WhatsAppTimelineTipoEvento =
  | 'MENSAGEM'
  | 'LIGACAO'

export interface WhatsAppTimelineItem {
  id: string
  tipo_evento: WhatsAppTimelineTipoEvento
  evento_em: string
  cursor_chave: string
  dados: Record<string, any>
}

export interface WhatsAppTimelinePage {
  items: WhatsAppTimelineItem[]
  hasMore: boolean
  nextCursor: WhatsAppTimelineCursor | null
}

interface RpcTimelineResponse {
  items?: WhatsAppTimelineItem[]
  has_more?: boolean
  next_cursor?: WhatsAppTimelineCursor | null
}

interface B2ReadBatchResponse {
  success?: boolean
  files?: Array<{
    storagePath: string
    readUrl: string
  }>
  error?: string
}

// Cada assinatura tem validade própria; o TTL da conversa não a renova.
export function validadeUrlMidia(url: string): number {
  try {
    const parsed = new URL(url)
    const stamp = parsed.searchParams.get('X-Amz-Date')
    const seconds = Number(parsed.searchParams.get('X-Amz-Expires'))
    if (stamp && /^\d{8}T\d{6}Z$/.test(stamp) && Number.isFinite(seconds) && seconds > 0) {
      const start = Date.parse(`${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}T${stamp.slice(9,11)}:${stamp.slice(11,13)}:${stamp.slice(13,15)}Z`)
      if (Number.isFinite(start)) return start + seconds * 1000 - 60_000
    }
  } catch { /* URL não AWS: margem conservadora. */ }
  return Date.now() + 45 * 60_000
}

export function urlMidiaValida(midia: any): boolean {
  if (!midia?.url) return false
  return !midia.storage_path || (typeof midia.url_expires_at === 'number' && midia.url_expires_at > Date.now())
}

type Assinatura = { url: string; expiresAt: number }
// Compartilha somente requisições em voo, sem criar um segundo cache de longa duração.
// Os pedidos feitos por vários players no mesmo frame são agrupados.
const emVoo = new Map<string, Promise<Assinatura | null>>()
const pendentes = new Map<string, (value: Assinatura | null) => void>()
let timer: ReturnType<typeof setTimeout> | null = null
async function processarAssinaturas() {
  timer = null
  const lote = [...pendentes.entries()]
  pendentes.clear()
  for (let i = 0; i < lote.length; i += 20) {
    const parte = lote.slice(i, i + 20)
    const urls = new Map<string, string>()
    try {
      const { data, error } = await supabase.functions.invoke('b2-media', {
        body: { action: 'create-read-batch', storagePaths: parte.map(([path]) => path) },
      })
      const resposta = data as B2ReadBatchResponse | null
      if (!error && resposta && resposta.success !== false && !resposta.error) {
        for (const file of resposta.files || []) if (file.storagePath && file.readUrl) urls.set(file.storagePath, file.readUrl)
      }
    } catch { /* Erro de leitura: player permite nova tentativa explícita. */ }
    for (const [path, resolve] of parte) {
      const url = urls.get(path)
      emVoo.delete(path)
      resolve(url ? { url, expiresAt: validadeUrlMidia(url) } : null)
    }
  }
}

export function assinarMidia(storagePath: string): Promise<Assinatura | null> {
  if (!storagePath.trim()) return Promise.resolve(null)
  const existente = emVoo.get(storagePath)
  if (existente) return existente
  const promise = new Promise<Assinatura | null>(resolve => pendentes.set(storagePath, resolve))
  emVoo.set(storagePath, promise)
  if (timer === null) timer = setTimeout(() => { void processarAssinaturas() }, 20)
  return promise
}

export async function resolverUrlsMidias(items: WhatsAppTimelineItem[]): Promise<WhatsAppTimelineItem[]> {
  return Promise.all(items.map(async item => {
    const midia = item.tipo_evento === 'MENSAGEM' ? item.dados?.midia : null
    if (!midia) return item
    if (urlMidiaValida(midia)) return item
    const storagePath = typeof midia.storage_path === 'string' ? midia.storage_path.trim() : ''
    // Uma mídia catalogada no B2 não deve cair para uma URL antiga da DAPI.
    const assinatura = storagePath ? await assinarMidia(storagePath) : null
    const providerUrl = typeof midia.provider_url === 'string' && /^https:\/\//i.test(midia.provider_url) && !/\.enc(?:[?#]|$)/i.test(midia.provider_url) ? midia.provider_url : ''
    const url = storagePath ? assinatura?.url || '' : providerUrl
    return { ...item, dados: { ...item.dados, midia: { ...midia, url, url_expires_at: assinatura?.expiresAt } } }
  }))
}

export async function buscarTimelineWhatsApp(
  conversaId: string,
  cursor: WhatsAppTimelineCursor | null = null,
  limite = 20
): Promise<WhatsAppTimelinePage> {
  if (!conversaId) {
    throw new Error('ID da conversa não informado.')
  }

  

  const { data, error } = await supabase.rpc(
    'whatsapp_buscar_timeline',
    {
      p_conversa_id: conversaId,
      p_limite: limite,
      p_cursor_em:
        cursor?.evento_em ?? null,
      p_cursor_chave:
        cursor?.cursor_chave ?? null,
    }
  )

  

  if (error) {
    console.error(
      '❌ buscarTimelineWhatsApp:',
      error
    )

    throw error
  }

  const response =
    (data ?? {}) as RpcTimelineResponse

  const items =
    Array.isArray(response.items)
      ? response.items
      : []


  return {
    items,
    hasMore:
      response.has_more === true,
    nextCursor:
      response.next_cursor ?? null,
  }
}