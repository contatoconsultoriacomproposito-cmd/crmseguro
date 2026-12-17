import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import {
  buscarTimelineWhatsApp,
  resolverUrlsMidias,
  urlMidiaValida,
  type WhatsAppTimelineCursor,
  type WhatsAppTimelineItem,
} from '../services/whatsappTimelineService'

import { supabase } from '../../../lib/supabaseClient'

const PAGE_SIZE = 20

/**
 * A Edge b2-media agora entrega URLs de leitura com 12 horas.
 * Mantemos o cache do front por 11 horas para trabalhar com
 * uma margem de segurança de 1 hora antes da expiração.
 */
const TIMELINE_CACHE_TTL_MS =
  11 * 60 * 60 * 1000

interface TimelineCacheEntry {
  items: WhatsAppTimelineItem[]
  hasMore: boolean
  cursor: WhatsAppTimelineCursor | null
  expiresAt: number
}

/**
 * Cache em memória por conversa.
 *
 * Ele permanece vivo enquanto a aplicação SPA estiver aberta.
 * Portanto:
 *
 * conversa A -> conversa B -> conversa A
 *
 * reutiliza imediatamente os itens já carregados, inclusive
 * as signed URLs das mídias.
 *
 * Um F5 reinicia naturalmente este cache.
 */
const timelineCache =
  new Map<string, TimelineCacheEntry>()

// IDs definitivos; impedem que consultas/URLs iniciadas antes do DELETE reponham a bolha.
const mensagensExcluidas = new Set<string>()
const midiasExcluidas = new Set<string>()
export function foiMensagemExcluida(id: string): boolean {
  return mensagensExcluidas.has(id)
}
function filtrarExcluidas(items: WhatsAppTimelineItem[]) {
  return items.filter(item => item.tipo_evento !== 'MENSAGEM' || !foiMensagemExcluida(item.id)).map(item =>
    item.tipo_evento === 'MENSAGEM' && midiasExcluidas.has(item.dados?.midia?.id)
      ? { ...item, dados: { ...item.dados, midia: null } } : item)
}
function registrarExclusao(id: string) {
  mensagensExcluidas.add(id)
  for (const [key, cached] of timelineCache) {
    timelineCache.set(key, { ...cached, items: filtrarExcluidas(cached.items) })
  }
}
async function verificarCache(conversationId: string, items: WhatsAppTimelineItem[]) {
  const ids = [...new Set(items.filter(item => item.tipo_evento === 'MENSAGEM').map(item => item.id))]
  const ausentes = new Set<string>()
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100)
    const { data, error } = await supabase.from('whatsapp_mensagens').select('id').eq('conversa_id', conversationId).in('id', lote)
    if (error) throw error
    const presentes = new Set((data || []).map(row => row.id))
    for (const id of lote) if (!presentes.has(id)) ausentes.add(id)
  }
  return ausentes
}

function ordenarTimeline(
  items: WhatsAppTimelineItem[]
): WhatsAppTimelineItem[] {
  return [...items].sort((a, b) => {
    const diferenca =
      new Date(a.evento_em).getTime() -
      new Date(b.evento_em).getTime()

    if (diferenca !== 0) {
      return diferenca
    }

    return a.cursor_chave.localeCompare(
      b.cursor_chave
    )
  })
}

function deduplicarTimeline(
  items: WhatsAppTimelineItem[]
): WhatsAppTimelineItem[] {
  const mapa =
    new Map<string, WhatsAppTimelineItem>()

  for (const item of items) {
    mapa.set(
      item.cursor_chave,
      item
    )
  }

  return [...mapa.values()]
}

function normalizarTimeline(
  items: WhatsAppTimelineItem[]
): WhatsAppTimelineItem[] {
  return ordenarTimeline(
    deduplicarTimeline(filtrarExcluidas(items))
  )
}

function obterCacheTimeline(
  conversationId: string
): TimelineCacheEntry | null {
  const cached =
    timelineCache.get(conversationId)

  if (!cached) {
    return null
  }

  if (cached.expiresAt <= Date.now()) {
    timelineCache.delete(conversationId)
    return null
  }

  return { ...cached, items: filtrarExcluidas(cached.items) }
}

function salvarCacheTimeline(
  conversationId: string,
  items: WhatsAppTimelineItem[],
  hasMore: boolean,
  cursor: WhatsAppTimelineCursor | null
): void {
  timelineCache.set(
    conversationId,
    {
      items: filtrarExcluidas(items),
      hasMore,
      cursor,
      expiresAt:
        Date.now() +
        TIMELINE_CACHE_TTL_MS,
    }
  )
}

/**
 * Mescla dados recém-buscados com o estado atual,
 * preservando os campos já resolvidos em memória.
 *
 * Isso mantém as signed URLs das mídias que já foram
 * carregadas e evita voltar ao estado "Carregando..."
 * quando o banco envia novamente o mesmo item.
 */
function mesmaMidia(a: any, b: any): boolean {
  return Boolean(a && b && a.id === b.id &&
    (a.storage_path || null) === (b.storage_path || null) &&
    (a.storage_path || (a.provider_url || null) === (b.provider_url || null)))
}
function mesclarMidia(antes: any, depois: any) {
  if (!depois) return depois
  if (urlMidiaValida(depois)) return depois
  if (mesmaMidia(antes, depois) && urlMidiaValida(antes)) {
    return { ...depois, url: antes.url, url_expires_at: antes.url_expires_at }
  }
  return { ...depois, url: undefined, url_expires_at: undefined }
}
const ordemStatus: Record<string, number> = { pending: 0, sent: 1, delivered: 2, read: 3 }
function statusAtual(antes: any, depois: any) {
  return antes?.direction === 'outbound' && (ordemStatus[antes.status] ?? -1) >= 1 &&
    (ordemStatus[depois?.status] ?? -1) < ordemStatus[antes.status] ? antes.status : depois?.status
}

function mesclarPreservandoAtual(
  current: WhatsAppTimelineItem[],
  incoming: WhatsAppTimelineItem[]
): WhatsAppTimelineItem[] {
  const atuaisPorChave =
    new Map(
      current.map(item => [
        item.cursor_chave,
        item,
      ])
    )

  const mesclados =
    incoming.map(itemNovo => {
      const itemAtual =
        atuaisPorChave.get(
          itemNovo.cursor_chave
        )

      if (!itemAtual) {
        return itemNovo
      }

      const dadosNovos =
        itemNovo.dados as any

      const dadosAtuais =
        itemAtual.dados as any

      return {
        ...itemAtual,
        ...itemNovo,

        dados: {
          ...dadosAtuais,
          ...dadosNovos,

          /*
           * O banco deve vencer para status,
           * provider_message_id, reactions etc.
           *
           * Preservamos apenas a mídia já
           * resolvida no frontend.
           */
          status: statusAtual(dadosAtuais, dadosNovos),
          ...(itemNovo.tipo_evento === 'MENSAGEM' ? { provider_message_id: dadosNovos.provider_message_id || dadosAtuais.provider_message_id } : {}),
          midia: Object.prototype.hasOwnProperty.call(dadosNovos, 'midia')
            ? mesclarMidia(dadosAtuais?.midia, dadosNovos?.midia)
            : dadosAtuais?.midia,
        },
      }
    })

  return normalizarTimeline([
    ...current,
    ...mesclados,
  ])
}

/**
 * Quando resolverUrlsMidias() retorna, o item resolvido
 * precisa vencer o anterior, porque é ele que contém
 * a URL assinada atualizada.
 */
function mesclarResolvidos(
  current: WhatsAppTimelineItem[],
  resolved: WhatsAppTimelineItem[]
): WhatsAppTimelineItem[] {
  const atualPorChave = new Map(current.map(item => [item.cursor_chave, item]))
  const atualizados = resolved.flatMap(item => {
    const atual = atualPorChave.get(item.cursor_chave)
    if (!atual || item.tipo_evento !== 'MENSAGEM') return []
    const antes = atual.dados as any
    const depois = item.dados as any
    if (!mesmaMidia(antes?.midia, depois?.midia) || !urlMidiaValida(depois?.midia)) return []
    return [{ ...atual, dados: { ...antes, midia: { ...antes.midia, url: depois.midia.url, url_expires_at: depois.midia.url_expires_at } } }]
  })
  return normalizarTimeline([...current, ...atualizados])
}

export function useWhatsAppTimeline(
  conversationId?: string
) {
  const [items, setItems] =
    useState<WhatsAppTimelineItem[]>([])

  const [loading, setLoading] =
    useState(false)

  const [loadingOlder, setLoadingOlder] =
    useState(false)

  const [hasMore, setHasMore] =
    useState(false)

  const hasMoreRef = useRef(false)
  hasMoreRef.current = hasMore
  const refreshQueueRef = useRef<{ sequence: number; running: Promise<void> | null; pending: boolean } | null>(null)
  const midiasPendentesRef = useRef(new Set<string>())

  const [error, setError] =
    useState<Error | null>(null)

  const cursorRef =
    useRef<WhatsAppTimelineCursor | null>(
      null
    )

  const requestSequenceRef =
    useRef(0)
  const itemsConversationRef = useRef<string | undefined>(undefined)
  const activeConversationRef = useRef(conversationId)
  activeConversationRef.current = conversationId
  const removerMensagem = useCallback((id: string) => {
    if (!id) return
    registrarExclusao(id)
    setItems(current => filtrarExcluidas(current))
  }, [])

  const realtimeRefreshRef =
    useRef<ReturnType<
      typeof setTimeout
    > | null>(null)

  /**
   * Mantém o cache sincronizado com o estado atual.
   */
  const aplicarEstadoTimeline =
    useCallback(
      (
        nextItems: WhatsAppTimelineItem[],
        nextHasMore: boolean,
        nextCursor:
          WhatsAppTimelineCursor | null
      ) => {
        if (activeConversationRef.current !== conversationId) return
        itemsConversationRef.current = conversationId
        const normalized =
          normalizarTimeline(nextItems)

        setItems(normalized)
        hasMoreRef.current = nextHasMore
        setHasMore(nextHasMore)
        cursorRef.current = nextCursor

        if (conversationId) {
          salvarCacheTimeline(
            conversationId,
            normalized,
            nextHasMore,
            nextCursor
          )
        }
      },
      [conversationId]
    )

  const carregarInicial =
    useCallback(async () => {
      if (activeConversationRef.current !== conversationId) return
      itemsConversationRef.current = conversationId
      if (!conversationId) {
        requestSequenceRef.current += 1

        setItems([])
        hasMoreRef.current = false
        setHasMore(false)
        setLoading(false)
        setLoadingOlder(false)
        setError(null)

        cursorRef.current = null

        return
      }

      const requestSequence =
        ++requestSequenceRef.current
      setLoadingOlder(false)

      const cached =
        obterCacheTimeline(
          conversationId
        )

      /**
       * Se já conhecemos a conversa, restauramos
       * imediatamente a timeline resolvida.
       *
       * Isso evita o flash de "Carregando..."
       * quando o usuário volta para uma conversa
       * já visitada.
       */
      if (cached) {
  /*
   * Primeiro restauramos imediatamente
   * tudo que já estava carregado.
   *
   * Nenhum loading é exibido.
   */
  setItems(cached.items)
  hasMoreRef.current = cached.hasMore
        setHasMore(cached.hasMore)
  cursorRef.current =
    cached.cursor

  setLoading(false)
  setError(null)

  /*
   * Depois fazemos uma atualização
   * silenciosa dos eventos recentes.
   *
   * Isso cobre mensagens que possam ter
   * chegado enquanto o usuário estava
   * navegando em outra página do CRM.
   */
  void (async () => {
    try {
      const pagina =
        await buscarTimelineWhatsApp(
          conversationId,
          null,
          PAGE_SIZE
        )
      const ausentes = await verificarCache(conversationId, cached.items)

      /*
       * Se o usuário trocou de conversa
       * enquanto a requisição estava em voo,
       * ignoramos a resposta antiga.
       */
      if (
        activeConversationRef.current !== conversationId ||
        requestSequence !==
        requestSequenceRef.current
      ) {
        return
      }

      /*
       * Pegamos novamente o snapshot mais
       * atual do cache, porque ele pode ter
       * sido atualizado por Realtime nesse meio-tempo.
       */
      const snapshotAtual =
        obterCacheTimeline(
          conversationId
        )?.items ?? cached.items

      /*
       * Banco vence para status/textos/reação,
       * mas preservamos mídia já resolvida.
       */
      const merged =
        mesclarPreservandoAtual(
          snapshotAtual.filter(item => item.tipo_evento !== 'MENSAGEM' || !ausentes.has(item.id)),
          pagina.items.filter(item => item.tipo_evento !== 'MENSAGEM' || !ausentes.has(item.id))
        )

      setItems(merged)

      /*
       * IMPORTANTE:
       *
       * Mantemos hasMore e cursor do cache.
       *
       * O usuário pode já ter carregado várias
       * páginas antigas, então não podemos
       * substituir o cursor pelo cursor da
       * primeira página recém-consultada.
       */
      salvarCacheTimeline(
        conversationId,
        merged,
        cached.hasMore,
        cached.cursor
      )

      /*
       * Descobrimos somente quais eventos
       * realmente não existiam antes.
       */
      const chavesRecentes = new Set(pagina.items.map(item => item.cursor_chave))
      const itensNovos = merged.filter(item => chavesRecentes.has(item.cursor_chave) &&
        item.tipo_evento === 'MENSAGEM' && Boolean(item.dados?.midia) && !urlMidiaValida(item.dados.midia))

      if (
        itensNovos.length === 0
      ) {
        return
      }

      /*
       * Só mídias dos eventos novos precisam
       * ter suas URLs resolvidas.
       *
       * Nada das mídias antigas é solicitado
       * novamente ao B2.
       */
      const itemsComUrls =
        await resolverUrlsMidias(
          itensNovos
        )

      if (
        activeConversationRef.current !== conversationId ||
        requestSequence !==
        requestSequenceRef.current
      ) {
        return
      }

      setItems(current => {
        const mergedComUrls =
          mesclarResolvidos(
            current,
            itemsComUrls
          )

        salvarCacheTimeline(
          conversationId,
          mergedComUrls,
          cached.hasMore,
          cached.cursor
        )

        return mergedComUrls
      })
    } catch (err) {
      /*
       * É uma atualização silenciosa.
       *
       * Se falhar, não destruímos a conversa
       * já carregada e nem mostramos erro
       * bloqueando o usuário.
       */
      console.error(
        '❌ Timeline → erro na atualização silenciosa:',
        err
      )
    }
  })()

  return
}

      setItems([])
      hasMoreRef.current = false
        setHasMore(false)
      cursorRef.current = null
      setLoading(true)
      setError(null)

      try {
        const pagina =
          await buscarTimelineWhatsApp(
            conversationId,
            null,
            PAGE_SIZE
          )

        if (
          activeConversationRef.current !== conversationId ||
          requestSequence !==
          requestSequenceRef.current
        ) {
          return
        }

        const atuais: WhatsAppTimelineItem[] = []

        /**
         * Atualizamos textos/status/eventos sem
         * jogar fora os campos que já estão
         * resolvidos no cache.
         */
        const baseAtualizada =
          mesclarPreservandoAtual(
            atuais,
            pagina.items
          )

        aplicarEstadoTimeline(
          baseAtualizada,
          pagina.hasMore,
          pagina.nextCursor
        )

        /**
         * O histórico base já chegou.
         *
         * Não bloqueamos mais toda a conversa
         * enquanto as URLs das mídias são
         * resolvidas.
         */
        setLoading(false)

        /**
         * Primeira abertura:
         * resolve todas as mídias normalmente.
         *
         * Reabertura com cache:
         * resolve somente itens que ainda não
         * existiam na conversa cacheada.
         *
         * Assim, ao voltar para uma conversa,
         * as signed URLs antigas continuam sendo
         * reutilizadas em vez de serem recriadas.
         */
        const itensParaResolver =
         pagina.items

        if (
          itensParaResolver.length === 0
        ) {
          return
        }

        const itemsComUrls =
          await resolverUrlsMidias(
            itensParaResolver
          )

        if (
          activeConversationRef.current !== conversationId ||
          requestSequence !==
          requestSequenceRef.current
        ) {
          return
        }

        setItems(current => {
          const merged =
            mesclarResolvidos(
              current,
              itemsComUrls
            )

          salvarCacheTimeline(
            conversationId,
            merged,
            pagina.hasMore,
            pagina.nextCursor
          )

          return merged
        })
      } catch (err) {
        if (
          activeConversationRef.current !== conversationId ||
          requestSequence !==
          requestSequenceRef.current
        ) {
          return
        }

        setError(
          err instanceof Error
            ? err
            : new Error(
                'Erro ao carregar timeline.'
              )
        )
      } finally {
        if (
          activeConversationRef.current === conversationId &&
          requestSequence ===
          requestSequenceRef.current
        ) {
          setLoading(false)
        }
      }
    }, [
      conversationId,
      aplicarEstadoTimeline,
    ])

  const carregarAnteriores =
    useCallback(async () => {
      if (
        !conversationId || activeConversationRef.current !== conversationId ||
        itemsConversationRef.current !== conversationId ||
        loading ||
        loadingOlder ||
        !hasMore ||
        !cursorRef.current
      ) {
        return
      }

      const cursor =
        cursorRef.current

      setLoadingOlder(true)
      setError(null)

      const sequence = requestSequenceRef.current
      const atual = () => activeConversationRef.current === conversationId && sequence === requestSequenceRef.current
      try {
        const pagina =
          await buscarTimelineWhatsApp(
            conversationId,
            cursor,
            PAGE_SIZE
          )
        if (!atual()) return

        /**
         * Primeiro mostra os registros rapidamente.
         */
        setItems(current => {
          const merged =
            mesclarPreservandoAtual(
              current,
              pagina.items
            )

          salvarCacheTimeline(
            conversationId,
            merged,
            pagina.hasMore,
            pagina.nextCursor
          )

          return merged
        })

        hasMoreRef.current = pagina.hasMore
        setHasMore(pagina.hasMore)

        cursorRef.current =
          pagina.nextCursor

        /**
         * Corrige um ponto do hook anterior:
         * páginas antigas também precisam resolver
         * suas mídias.
         */
        const itemsComUrls =
          await resolverUrlsMidias(
            pagina.items
          )
        if (!atual()) return

        setItems(current => {
          const merged =
            mesclarResolvidos(
              current,
              itemsComUrls
            )

          salvarCacheTimeline(
            conversationId,
            merged,
            pagina.hasMore,
            pagina.nextCursor
          )

          return merged
        })
      } catch (err) {
        if (!atual()) return
        setError(
          err instanceof Error
            ? err
            : new Error(
                'Erro ao carregar histórico anterior.'
              )
        )
      } finally {
        if (atual()) setLoadingOlder(false)
      }
    }, [
      conversationId,
      hasMore,
      loading,
      loadingOlder,
    ])

  // Uma consulta recente em voo por geração; eventos posteriores pedem uma nova leitura.
  const atualizarRecentes = useCallback(async () => {
    if (!conversationId || activeConversationRef.current !== conversationId ||
        itemsConversationRef.current !== conversationId) return
    const sequence = requestSequenceRef.current
    const atual = () => activeConversationRef.current === conversationId && sequence === requestSequenceRef.current
    let queue = refreshQueueRef.current
    if (!queue || queue.sequence !== sequence) {
      queue = { sequence, running: null, pending: false }
      refreshQueueRef.current = queue
    }
    if (queue.running) { queue.pending = true; return queue.running }
    const currentQueue = queue
    const task = (async () => {
    try {
      do {
        currentQueue.pending = false
        const midias = new Set(midiasPendentesRef.current)
        midiasPendentesRef.current.clear()
        const pagina = await buscarTimelineWhatsApp(conversationId, null, PAGE_SIZE)
        if (!atual()) return
        const snapshot = obterCacheTimeline(conversationId)?.items ?? []
        const chavesRecentes = new Set(pagina.items.map(item => item.cursor_chave))
        const merged = mesclarPreservandoAtual(snapshot, pagina.items)
        salvarCacheTimeline(conversationId, merged, hasMoreRef.current, cursorRef.current)
        setItems(current => atual() ? mesclarPreservandoAtual(current, pagina.items) : current)
        const resolver = merged.filter(item => item.tipo_evento === 'MENSAGEM' &&
          Boolean(item.dados?.midia) && (chavesRecentes.has(item.cursor_chave) || midias.has(item.id)) &&
          !urlMidiaValida(item.dados.midia))
        if (resolver.length) {
          const resolvidos = await resolverUrlsMidias(resolver)
          if (!atual()) return
          setItems(current => {
            if (!atual()) return current
            const next = mesclarResolvidos(current, resolvidos)
            salvarCacheTimeline(conversationId, next, hasMoreRef.current, cursorRef.current)
            return next
          })
        }
      } while (atual() && currentQueue.pending)
    } catch (err) {
      console.error('Erro ao atualizar eventos recentes:', err)
    } finally {
      currentQueue.running = null
    }
    })()
    currentQueue.running = task
    return task
  }, [conversationId])

  const agendarAtualizacaoRecentes = useCallback(() => {
    if (activeConversationRef.current !== conversationId || realtimeRefreshRef.current) return
    realtimeRefreshRef.current = setTimeout(() => {
      realtimeRefreshRef.current = null
      void atualizarRecentes()
    }, 180)
  }, [atualizarRecentes, conversationId])

  useEffect(() => {
    void carregarInicial()
  }, [carregarInicial])

  useEffect(() => {
    if (!conversationId) {
      return
    }

    let ativo = true

    let channel: ReturnType<
      typeof supabase.channel
    > | null = null

    const iniciarRealtime =
      async () => {
        const {
          data: { session },
          error,
        } =
          await supabase.auth.getSession()

        if (error) {
          console.error(
            '❌ Timeline → erro ao obter sessão:',
            error
          )

          return
        }

        if (
          !session?.access_token
        ) {
          console.warn(
            '⚠️ Timeline → sessão autenticada não disponível.'
          )

          return
        }

        await supabase.realtime.setAuth(
          session.access_token
        )

        if (!ativo) {
          return
        }

        channel = supabase
          .channel(
            `whatsapp-timeline:${conversationId}:${Math.random().toString(36).slice(2)}`
          )

          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table:
                'whatsapp_mensagens',
            },
            payload => {
              if (!ativo || activeConversationRef.current !== conversationId) return
              if (payload.eventType === 'DELETE') {
                const id = payload.old?.id
                if (typeof id === 'string') removerMensagem(id)
                return
              }
              if (
                payload.eventType !==
                  'INSERT' &&
                payload.eventType !==
                  'UPDATE'
              ) {
                return
              }

              const conversaIdEvento =
                payload.new
                  ?.conversa_id

              if (
                conversaIdEvento !==
                conversationId
              ) {
                return
              }

              if (payload.eventType === 'UPDATE' && typeof payload.new?.id === 'string') {
                const row = payload.new
                const patch = (current: WhatsAppTimelineItem[]) => current.map(item =>
                  item.tipo_evento === 'MENSAGEM' && item.id === row.id ? {
                    ...item, dados: { ...item.dados,
                      status: statusAtual(item.dados, row),
                      provider_message_id: row.provider_message_id || item.dados.provider_message_id,
                      text: row.text, metadata: row.metadata, sender_name: row.sender_name,
                    },
                  } : item)
                const cached = obterCacheTimeline(conversationId)
                if (cached) salvarCacheTimeline(conversationId, patch(cached.items), cached.hasMore, cached.cursor)
                setItems(current => activeConversationRef.current === conversationId ? patch(current) : current)
              }
              agendarAtualizacaoRecentes()
            }
          )

          /**
           * A mensagem pode entrar antes de sua
           * respectiva whatsapp_midias.
           *
           * Quando a mídia aparecer, resolvemos
           * somente aquela mensagem novamente.
           */
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table:
                'whatsapp_midias',
            },
            async payload => {
              if (!ativo || activeConversationRef.current !== conversationId) return
              const cached = obterCacheTimeline(conversationId)
              if (payload.eventType === 'DELETE') {
                const mediaId = payload.old?.id
                if (typeof mediaId !== 'string' || !cached?.items.some(item => item.dados?.midia?.id === mediaId)) return
                midiasExcluidas.add(mediaId)
                const limpar = (current: WhatsAppTimelineItem[]) => current.map(item => item.dados?.midia?.id === mediaId
                  ? { ...item, dados: { ...item.dados, midia: null } } : item)
                salvarCacheTimeline(conversationId, limpar(cached.items), cached.hasMore, cached.cursor)
                setItems(current => activeConversationRef.current === conversationId ? limpar(current) : current)
                agendarAtualizacaoRecentes()
                return
              }
              if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') return
              const mensagemId = payload.new?.mensagem_id
              if (typeof mensagemId !== 'string' || midiasExcluidas.has(payload.new?.id)) return
              // Atualização pontual também para itens fora das últimas 20 mensagens.
              if (cached?.items.some(item => item.tipo_evento === 'MENSAGEM' && item.id === mensagemId)) {
                const row = payload.new
                const patch = (current: WhatsAppTimelineItem[]) => current.map(item =>
                  item.tipo_evento === 'MENSAGEM' && item.id === mensagemId
                    ? { ...item, dados: { ...item.dados, midia: mesclarMidia(item.dados?.midia, {
                        id: row.id, type: row.type, name: row.name, size: row.size,
                        mime_type: row.mime_type, provider_url: row.provider_url,
                        storage_path: row.storage_path, duration_seconds: row.duration_seconds,
                      }) } } : item)
                salvarCacheTimeline(conversationId, patch(cached.items), cached.hasMore, cached.cursor)
                setItems(current => activeConversationRef.current === conversationId ? patch(current) : current)
                midiasPendentesRef.current.add(mensagemId)
                agendarAtualizacaoRecentes()
                return
              }

              /**
               * whatsapp_midias não possui
               * conversa_id. Confirmamos primeiro
               * a conversa da mensagem para não
               * atualizar outro chat.
               */
              const {
                data: mensagem,
                error:
                  mensagemError,
              } = await supabase
                .from(
                  'whatsapp_mensagens'
                )
                .select(
                  'conversa_id'
                )
                .eq(
                  'id',
                  mensagemId
                )
                .maybeSingle()

              if (mensagemError) {
                console.error(
                  '❌ Timeline → erro ao identificar conversa da mídia:',
                  mensagemError
                )

                return
              }

              if (
                !ativo || activeConversationRef.current !== conversationId ||
                mensagem?.conversa_id !==
                conversationId
              ) {
                return
              }

              midiasPendentesRef.current.add(mensagemId)
              agendarAtualizacaoRecentes()
            }
          )

          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table:
                'whatsapp_reacoes',
              filter:
                `conversa_id=eq.${conversationId}`,
            },



            () => {
              if (!ativo || activeConversationRef.current !== conversationId) return
              agendarAtualizacaoRecentes()
            }
          )

          .subscribe()
      }

    void iniciarRealtime()

    return () => {
      ativo = false
      midiasPendentesRef.current.clear()

      if (
        realtimeRefreshRef.current
      ) {
        clearTimeout(
          realtimeRefreshRef.current
        )

        realtimeRefreshRef.current =
          null
      }

      if (channel) {
        void supabase.removeChannel(
          channel
        )
      }
    }



  }, [
    conversationId,
    agendarAtualizacaoRecentes,
    removerMensagem,
  ])

  return {
    items: itemsConversationRef.current === conversationId ? items : [],
    loading: itemsConversationRef.current !== conversationId ? Boolean(conversationId) : loading,
    loadingOlder: itemsConversationRef.current === conversationId && loadingOlder,
    hasMore: itemsConversationRef.current === conversationId && hasMore,
    error,
    carregarAnteriores,
    atualizarRecentes,
    removerMensagem,
    reload: carregarInicial,
  }
}
