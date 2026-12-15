import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import type {
  SendMessageData,
  WhatsAppMedia,
  WhatsAppMessage,
} from '../types/whatsapp'

import { useWhatsApp } from './useWhatsApp'
import type { SendProgress, WithSendProgress, WithMessageProgress, WithStoredDocument } from '../services/sendProgress'

const OPTIMISTIC_ID_PREFIX = 'optimistic-'

function getMediaUrl(
  message: WhatsAppMessage
): string {
  const msg = message as any

  return (
    message.media?.url ||
    msg.mediaUrl ||
    msg.media_url ||
    msg.url ||
    ''
  )
}

function deduplicateMessages(
  msgs: WhatsAppMessage[]
): WhatsAppMessage[] {
  const seenIds = new Set<string>()
  const seenProviderIds = new Set<string>()
  const result: WhatsAppMessage[] = []

  for (const msg of msgs) {
    if (!msg?.id) continue
    if (seenIds.has(msg.id)) continue

    const current = msg as any

    const providerId =
      current.providerMessageId ||
      current.provider_message_id ||
      current.zaapId ||
      current.zaap_id ||
      current.messageId ||
      current.message_id

    if (
      providerId &&
      seenProviderIds.has(providerId)
    ) {
      continue
    }

    const currentMediaUrl =
      getMediaUrl(msg)

    const isDuplicateMedia =
      currentMediaUrl &&
      result.some(previousMessage => {
        const previous =
          previousMessage as any

        const previousFromMe =
          previous.fromMe ??
          previous.from_me ??
          previous.isOutgoing

        const currentFromMe =
          current.fromMe ??
          current.from_me ??
          current.isOutgoing

        if (
          previousFromMe !== undefined &&
          currentFromMe !== undefined &&
          previousFromMe !== currentFromMe
        ) {
          return false
        }

        const previousMediaUrl =
          getMediaUrl(previousMessage)

        if (
          !previousMediaUrl ||
          previousMediaUrl !==
            currentMediaUrl
        ) {
          return false
        }

        const previousTime =
          new Date(
            previousMessage.timestamp ||
              previous.created_at ||
              Date.now()
          ).getTime()

        const currentTime =
          new Date(
            msg.timestamp ||
              current.created_at ||
              Date.now()
          ).getTime()

        return (
          Math.abs(
            previousTime - currentTime
          ) < 5000
        )
      })

    if (isDuplicateMedia) continue

    seenIds.add(msg.id)

    if (providerId) {
      seenProviderIds.add(providerId)
    }

    result.push(msg)
  }

  return result
}

function sortMessages(
  messages: WhatsAppMessage[]
): WhatsAppMessage[] {
  return [...messages].sort(
    (a, b) =>
      new Date(a.timestamp).getTime() -
      new Date(b.timestamp).getTime()
  )
}

export function useMessages(
  conversationId?: string,
  onMarkedAsRead?: (
    conversationId: string
  ) => void
) {
  const whatsapp = useWhatsApp()
  const mountedRef = useRef(true)

  const [messages, setMessages] =
    useState<WhatsAppMessage[]>([])

  const [error, setError] =
    useState<Error | null>(null)

  const onMarkedAsReadRef =
    useRef(onMarkedAsRead)

  const activeConversationIdRef =
    useRef<string | undefined>(
      conversationId
    )

  activeConversationIdRef.current =
    conversationId

  const optimisticMessagesRef =
    useRef<
      Map<string, WhatsAppMessage>
    >(new Map())

  const objectUrlsRef =
    useRef<Map<string, string>>(
      new Map()
    )

  useEffect(() => {
    onMarkedAsReadRef.current =
      onMarkedAsRead
  }, [onMarkedAsRead])

  const revokeObjectUrl = useCallback(
    (messageId: string) => {
      const objectUrl =
        objectUrlsRef.current.get(
          messageId
        )

      if (!objectUrl) return

      URL.revokeObjectURL(objectUrl)

      objectUrlsRef.current.delete(
        messageId
      )
    },
    []
  )

  const clearOptimisticMessages =
    useCallback(() => {
      for (
        const objectUrl
        of objectUrlsRef.current.values()
      ) {
        URL.revokeObjectURL(objectUrl)
      }

      objectUrlsRef.current.clear()

      optimisticMessagesRef.current.clear()
    }, [])

  const marcarComoLida =
    useCallback(async () => {
      if (!conversationId) return

      try {
        await whatsapp.markAsRead(
          conversationId
        )

        onMarkedAsReadRef.current?.(
          conversationId
        )
      } catch (err) {
        console.error(
          '❌ useMessages → erro ao marcar conversa como lida:',
          err
        )
      }
    }, [
      conversationId,
      whatsapp,
    ])

  const createOptimisticMessage =
    useCallback(
      (
        data: Omit<
          SendMessageData & WithStoredDocument,
          'conversationId'
        >,
        currentConversationId: string
      ): WhatsAppMessage => {
        const messageId =
          `${OPTIMISTIC_ID_PREFIX}` +
          `${Date.now()}-` +
          `${Math.random()
            .toString(36)
            .substring(2, 9)}`

        const messageType =
          data.type || 'text'

        let media:
          | WhatsAppMedia
          | undefined

        if (
          messageType !== 'text' &&
          data.file
        ) {
          const objectUrl =
            URL.createObjectURL(
              data.file
            )

          objectUrlsRef.current.set(
            messageId,
            objectUrl
          )

          media = {
            url: objectUrl,
            type: messageType,
            name:
              data.file.name ||
              undefined,
            size:
              data.file.size ||
              undefined,
          }
        }

        if (data.storedDocument && !media) {
          media = { url: '', type: messageType, name: data.storedDocument.name, size: data.storedDocument.size }
        }
        return {
          id: messageId,
          conversationId:
            currentConversationId,
          direction: 'outbound',
          type: messageType,
          text:
            data.text?.trim() ||
            undefined,
          media,
          timestamp:
            new Date().toISOString(),
          status: 'pending',
        }
      },
      []
    )

  const send = useCallback(
    async (
      data: Omit<
        SendMessageData & WithStoredDocument,
        'conversationId'
      >
    ): Promise<
      WhatsAppMessage | undefined
    > => {
      if (!conversationId || !mountedRef.current || activeConversationIdRef.current !== conversationId) return

      const sendConversationId =
        conversationId

      setError(null)

      const optimisticMessage =
        createOptimisticMessage(
          data,
          sendConversationId
        )

      optimisticMessagesRef.current.set(
        optimisticMessage.id,
        optimisticMessage
      )

      setMessages(current =>
        sortMessages(
          deduplicateMessages([
            ...current,
            optimisticMessage,
          ])
        )
      )

      try {
        const atualizarProgresso = (progress: SendProgress) => {
          if (!mountedRef.current) return
          const atual = optimisticMessagesRef.current.get(optimisticMessage.id)
          if (!atual || atual.status !== 'pending') return
          const atualizado: WhatsAppMessage & WithMessageProgress = {
            ...atual,
            sendProgress: progress,
          }
          optimisticMessagesRef.current.set(optimisticMessage.id, atualizado)
          if (activeConversationIdRef.current === sendConversationId) {
            setMessages(current => activeConversationIdRef.current === sendConversationId
              ? current.map(item => item.id === optimisticMessage.id ? atualizado : item)
              : current)
          }
        }
        const dadosEnvio: SendMessageData & WithSendProgress & WithStoredDocument = {
          ...data,
          conversationId: sendConversationId,
          onSendProgress: (data.file || data.storedDocument) ? atualizarProgresso : undefined,
        }
        const message = await whatsapp.sendMessage(dadosEnvio)

        if (!message) {
          throw new Error(
            'O envio não retornou uma mensagem válida.'
          )
        }

        /**
         * O envio pode ter começado em uma conversa
         * e terminado depois que o usuário abriu outra.
         *
         * O backend continua normalmente, mas o retorno
         * antigo não pode alterar a conversa atualmente
         * exibida.
         */
        if (
          !mountedRef.current || activeConversationIdRef.current !==
          sendConversationId
        ) {
          optimisticMessagesRef.current.delete(
            optimisticMessage.id
          )

          revokeObjectUrl(
            optimisticMessage.id
          )

          return message
        }

        optimisticMessagesRef.current.delete(
          optimisticMessage.id
        )

        revokeObjectUrl(
          optimisticMessage.id
        )

        setMessages(current => {
          if (activeConversationIdRef.current !== sendConversationId) return current
          const withoutOptimistic =
            current.filter(
              currentMessage =>
                currentMessage.id !==
                optimisticMessage.id
            )

          return sortMessages(
            deduplicateMessages([
              ...withoutOptimistic,
              message,
            ])
          )
        })

        return message
      } catch (err) {
        const currentError =
          err instanceof Error
            ? err
            : new Error(
                'Erro ao enviar mensagem'
              )

        if (!mountedRef.current) {
          optimisticMessagesRef.current.delete(optimisticMessage.id)
          revokeObjectUrl(optimisticMessage.id)
          throw currentError
        }
        const failedMessage: WhatsAppMessage = {
          ...optimisticMessage,
          status: 'failed',
        }
        // Falhas de outro chat não alteram o erro ou a timeline visível.
        if (activeConversationIdRef.current !== sendConversationId) {
          revokeObjectUrl(optimisticMessage.id)
          optimisticMessagesRef.current.set(optimisticMessage.id, {
            ...failedMessage,
            media: failedMessage.media ? { ...failedMessage.media, url: '' } : undefined,
          })
          throw currentError
        }
        optimisticMessagesRef.current.set(optimisticMessage.id, failedMessage)
        setMessages(current => activeConversationIdRef.current !== sendConversationId ? current : current.map(
          currentMessage => currentMessage.id === optimisticMessage.id ? failedMessage : currentMessage
        ))
        setError(currentError)

        throw currentError
      }
    },
    [
      conversationId,
      whatsapp,
      createOptimisticMessage,
      revokeObjectUrl,
    ]
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearOptimisticMessages()
    }
  }, [clearOptimisticMessages])

  useEffect(() => {
    // O upload continua em segundo plano. Mantemos apenas previews pendentes
    // (e falhas sem blob) de outras conversas até o resultado do envio.
    for (const [id, message] of optimisticMessagesRef.current) {
      if (message.conversationId !== conversationId && message.status === 'failed') {
        revokeObjectUrl(id)
        if (message.media?.url) optimisticMessagesRef.current.set(id, {
          ...message, media: { ...message.media, url: '' },
        })
      }
    }
    setMessages(sortMessages([...optimisticMessagesRef.current.values()].filter(
      message => message.conversationId === conversationId
    )))
    setError(null)
    if (conversationId) void marcarComoLida()
  }, [conversationId, marcarComoLida, revokeObjectUrl])

  const removerMensagem = useCallback((messageId: string) => {
    optimisticMessagesRef.current.delete(messageId)
    revokeObjectUrl(messageId)
    setMessages(current => current.filter(message => message.id !== messageId))
  }, [revokeObjectUrl])

  return {
    removerMensagem,
    messages: messages.filter(message => message.conversationId === conversationId),
    loading: false,
    error,
    send,
    reload: marcarComoLida,
  }
}