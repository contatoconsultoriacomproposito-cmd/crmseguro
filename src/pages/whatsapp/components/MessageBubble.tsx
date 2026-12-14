import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import type {
  WhatsAppMessage,
  WhatsAppSharedContact,
} from '../types/whatsapp'
import MediaMessage from './MediaMessage'
import type { WithMessageProgress } from '../services/sendProgress'
import {
  Check,
  CheckCheck,
  ContactRound,
  Ellipsis,
  Forward,
  FileText,
  ListTodo,
  Loader2,
  MapPin,
  ExternalLink,
  MessageSquareReply,
  SmilePlus,
  Trash2,
  TriangleAlert,
} from 'lucide-react'

interface MessageBubbleProps {
  message: WhatsAppMessage
  actionsEnabled?: boolean
  deleteEnabled?: boolean

  onReply?: (
    message: WhatsAppMessage
  ) => void

  onNavigateToMessage?: (
    messageId: string
  ) => void

  onReact?: (
    message: WhatsAppMessage,
    emoji: string
  ) => Promise<void>

  onCreateTask?: (
    message: WhatsAppMessage
  ) => void

  onForward?: (
    message: WhatsAppMessage
  ) => void

  onDelete?: (
    message: WhatsAppMessage
  ) => void

  onOpenSharedContact?: (
    message: WhatsAppMessage,
    contact: WhatsAppSharedContact
  ) => Promise<void> | void
}

export default function MessageBubble({
  message,
  actionsEnabled = true,
  deleteEnabled = false,
  onReply,
  onNavigateToMessage,
  onReact,
  onCreateTask,
  onForward,
  onDelete,
  onOpenSharedContact,
}: MessageBubbleProps) {

  const [menuOpen, setMenuOpen] = useState(false)
    const [reactionOpen, setReactionOpen] =
    useState(false)

  const [imagemAmpliada, setImagemAmpliada] =
    useState<string | null>(null)

  const [sendingReaction, setSendingReaction] =
    useState(false)

  const [
    openingSharedContact,
    setOpeningSharedContact,
  ] = useState<string | null>(null)

  const menuRef = useRef<HTMLDivElement | null>(null)
  const moreAnchorRef = useRef<HTMLDivElement | null>(null)
  const moreMenuRef = useRef<HTMLDivElement | null>(null)

  const sent = message.direction === 'outbound'
  const isPending = message.status === 'pending'
  const isFailed = message.status === 'failed'
  const isOptimistic =
    message.id.startsWith('optimistic-')

  const mediaPendente = sent && isPending &&
    ['image', 'video', 'audio', 'document'].includes(message.type)
  const progresso = (message as WhatsAppMessage & WithMessageProgress).sendProgress
  const [tempoEspera, setTempoEspera] = useState(0)
  useEffect(() => {
    if (!mediaPendente) return
    const atualizar = () => setTempoEspera(Math.max(0, Math.floor(
      (Date.now() - new Date(message.timestamp).getTime()) / 1000
    )))
    atualizar()
    const timer = setInterval(atualizar, 1000)
    return () => clearInterval(timer)
  }, [mediaPendente, message.id, message.timestamp])
  const percentual = progresso?.stage === 'uploading' && progresso.total && progresso.total > 0
    ? Math.min(100, Math.max(0, Math.floor(100 * progresso.loaded / progresso.total)))
    : null
  const rotuloProgresso = !isOptimistic
    ? 'Aguardando confirmação do WhatsApp…'
    : progresso?.stage === 'uploading'
      ? 'Transferindo arquivo…'
      : progresso?.stage === 'copying'
      ? 'Preparando documento no armazenamento…'
      : progresso?.stage === 'submitting'
        ? 'Solicitando envio ao WhatsApp…'
        : 'Preparando arquivo…' 

  const canUseActions =
    actionsEnabled &&
    !isPending &&
    !isFailed

  const canDelete = deleteEnabled && Boolean(onDelete) && !isPending && !isFailed && !isOptimistic && Boolean(message.providerMessageId)

  const sharedContacts =
  message.type === 'contact'
    ? (
        message.metadata?.contacts?.length
          ? message.metadata.contacts
          : message.metadata?.contact
            ? [message.metadata.contact]
            : []
      )
    : []

  const time = new Date(
    message.timestamp
  ).toLocaleTimeString(
    'pt-BR',
    {
      hour: '2-digit',
      minute: '2-digit',
    }
  )

  useEffect(() => {
    if (!menuOpen) {
      return
    }

    const handlePointerDown = (
      event: MouseEvent
    ) => {
      const target =
        event.target as Node

      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !moreAnchorRef.current?.contains(target) &&
        !moreMenuRef.current?.contains(target)
      ) {
        setMenuOpen(false)
      }
    }

    const handleKeyDown = (
      event: KeyboardEvent
    ) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }

    document.addEventListener(
      'mousedown',
      handlePointerDown
    )

    document.addEventListener(
      'keydown',
      handleKeyDown
    )

    return () => {
      document.removeEventListener(
        'mousedown',
        handlePointerDown
      )

      document.removeEventListener(
        'keydown',
        handleKeyDown
      )
    }
  }, [menuOpen])

  

  const handleReply = () => {
  if (!canUseActions) {
    return
  }

  console.log(
    '🧪 RESPOSTA → mensagem:',
    {
      id: message.id,
      providerMessageId:
        message.providerMessageId,
      text: message.text,
      type: message.type,
    }
  )

  onReply?.(message)

  setMenuOpen(false)
}

  const handleReaction = () => {
    if (!canUseActions) {
      return
    }

    setReactionOpen(
      current => !current
    )

    setMenuOpen(false)
  }
  const handleSelectReaction = async (
    emoji: string
  ) => {
    if (
      !canUseActions ||
      sendingReaction ||
      !onReact
    ) {
      return
    }

    try {
      setSendingReaction(true)

      await onReact(
        message,
        emoji
      )

      setReactionOpen(false)
    } catch (error) {
      console.error(
        'Erro ao reagir à mensagem:',
        error
      )
    } finally {
      setSendingReaction(false)
    }
  }

  const handleForward = () => {
    if (!canUseActions || message.type === 'sticker' || message.type === 'location') {
      return
    }


    onForward?.(message)

    setMenuOpen(false)
  }

  const handleCreateTask = () => {
    if (!canUseActions) {
      return
    }

    onCreateTask?.(message)

    setMenuOpen(false)
  }


  const handleDelete = () => {
    if (!canDelete) {
      return
    }

    onDelete?.(message)

    setMenuOpen(false)
  }

  const handleOpenSharedContact = async (
    contact: WhatsAppSharedContact
  ) => {
    if (
      openingSharedContact ||
      !onOpenSharedContact
    ) {
      return
    }

    const contactKey =
      contact.phone ||
      contact.name ||
      'shared-contact'

    try {
      setOpeningSharedContact(
        contactKey
      )

      await onOpenSharedContact(
        message,
        contact
      )
    } catch (error) {
      console.error(
        'Erro ao abrir contato compartilhado:',
        error
      )
    } finally {
      setOpeningSharedContact(null)
    }
  }

  return (
    <div
      id={`message-${message.id}`}
      className={`group flex w-full ${
        sent
          ? 'justify-end'
          : 'justify-start'
      }`}
    >
      <div
        className={`flex max-w-[85%] items-start gap-1.5 ${
          sent
            ? 'flex-row-reverse'
            : 'flex-row'
        }`}
      >
        <div
          ref={menuRef}
          className="relative min-w-0"
        >
          {sent && (
            <div className="mb-1 flex justify-end px-1">
              <span className="text-[10px] font-medium text-gray-400">
                {message.senderName ||
                  'Atendente'}
              </span>
            </div>
          )}

          <div
            className={`relative max-w-full rounded-xl px-3 py-2 shadow-sm transition ${
              sent
                ? isFailed
                  ? 'rounded-br-sm border border-red-200 bg-red-50 text-gray-900'
                  : 'rounded-br-sm bg-green-100 text-gray-900'
                : 'rounded-bl-sm border border-gray-100 bg-white text-gray-900'
            }`}
          >
            {message.replyTo && (
              <ReplyReference
                replyTo={message.replyTo}
                sent={sent}
                onNavigate={
                  message.replyTo.messageId
                    ? () =>
                        onNavigateToMessage?.(
                          message.replyTo!.messageId!
                        )
                    : undefined
                }
              />
            )}

            {message.type === 'contact' &&
              sharedContacts.length > 0 ? (
                <div className="min-w-[240px] space-y-2">
                  {sharedContacts.map(
                    (contact, index) => {
                      const contactKey =
                        contact.phone ||
                        contact.name ||
                        `shared-contact-${index}`

                      const isOpening =
                        openingSharedContact ===
                        contactKey

                      return (
                        <div
                          key={`${contactKey}-${index}`}
                          className={
                            sharedContacts.length > 1
                              ? 'rounded-xl border border-gray-200 bg-white/60 p-2.5'
                              : ''
                          }
                        >
                          <div className="flex items-center gap-3 py-1">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                              <ContactRound
                                size={24}
                              />
                            </div>

                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-gray-900">
                                {contact.name ||
                                  'Contato'}
                              </div>

                              {contact.phone && (
                                <div className="mt-0.5 text-xs text-gray-500">
                                  {contact.phone}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              void handleOpenSharedContact(
                                contact
                              )
                            }
                            disabled={
                              Boolean(
                                openingSharedContact
                              )
                            }
                            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-blue-600 transition hover:bg-blue-50 disabled:cursor-wait disabled:opacity-70"
                          >
                            {isOpening && (
                              <Loader2
                                size={14}
                                className="animate-spin"
                              />
                            )}

                            {isOpening
                              ? 'Buscando contato no CRM...'
                              : 'Mensagem'}
                          </button>
                        </div>
                      )
                    }
                  )}
                </div>
              ) : message.type === 'location' ? (
                <LocationMessage message={message} />
              ) : message.type === 'sticker' ? (
                <MediaMessage media={{ ...message.media, type: 'sticker', url: message.media?.url || '' }} />
              ) : message.media ? (
              <>
                <div className="relative overflow-hidden rounded-lg">
                  {isOptimistic && !message.media.url ? (
                    <div className="flex items-center gap-2 rounded-lg bg-black/5 p-3">
                      <FileText size={24} className="shrink-0 text-gray-500" />
                      <span className="min-w-0 break-all text-sm">{message.media.name || 'Documento'}</span>
                    </div>
                  ) : message.media.type === 'image' &&
                  message.media.url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setImagemAmpliada(
                          message.media!.url!
                        )
                      }
                      className="block w-full cursor-zoom-in"
                      title="Clique para ampliar"
                    >
                      <MediaMessage
                        media={message.media}
                      />
                    </button>
                  ) : (
                    <MediaMessage
                      media={message.media}
                    />
                  )}


                </div>

                {message.text && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5">
                    {message.text}
                  </p>
                )}
              </>
            ) : ['image', 'video', 'audio', 'document'].includes(message.type) ? (
              <>
                <MediaMessage media={{ type: message.type, url: '' }} />
                {message.text && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5">
                    {message.text}
                  </p>
                )}
              </>
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-5">
                {message.text}
              </p>
            )}

            {mediaPendente && (
              <div className="mt-2 min-w-[180px] space-y-1" role="status">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-green-800">
                  <span>{rotuloProgresso}</span>
                  {percentual !== null && isOptimistic && <span>{percentual}%</span>}
                </div>
                <div role="progressbar" aria-label={rotuloProgresso}
                  aria-valuenow={isOptimistic ? percentual ?? undefined : undefined}
                  aria-valuemin={0} aria-valuemax={100}
                  className="h-1.5 overflow-hidden rounded-full bg-green-200">
                  {isOptimistic && percentual !== null ? (
                    <div className="h-full rounded-full bg-green-600 transition-[width] duration-150" style={{ width: `${percentual}%` }} />
                  ) : (
                    <div className="h-full w-1/3 rounded-full bg-green-600 animate-pulse motion-reduce:animate-none" />
                  )}
                </div>
                {tempoEspera >= 30 && (
                  <p className="text-[10px] text-gray-600">{tempoEspera}s decorridos · A confirmação pode demorar. Evite reenviar.</p>
                )}
              </div>
            )}
            {isFailed && (
              <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                <TriangleAlert
                  size={13}
                />

                <span>
                  Falha no envio
                </span>
              </div>
            )}

            <div
              className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                isFailed
                  ? 'text-red-400'
                  : sent
                    ? 'text-gray-500'
                    : 'text-gray-400'
              }`}
            >

            <span>{time}</span>

                         {sent && !mediaPendente && <MessageStatus status={message.status} />}




            </div>
            {message.reactions &&
          message.reactions.length > 0 && (
            <div
              className={`absolute -bottom-3 z-10 flex ${
                sent
                  ? 'right-2'
                  : 'left-2'
              }`}
            >
              {message.reactions.map(
                reaction => (
                  <div
                    key={reaction.id}
                    className="flex h-6 min-w-6 items-center justify-center rounded-full border border-gray-200 bg-white px-1.5 text-sm shadow-sm"
                    title="Reação"
                  >
                    {reaction.emoji}
                  </div>
                )
              )}
            </div>
          )}
          </div>


        </div>

                {(canUseActions || canDelete) && (
          <div
            className={`relative flex shrink-0 items-center gap-0.5 self-center transition-opacity ${
              menuOpen || reactionOpen
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {canUseActions && <>
            <MessageActionButton
              title="Responder"
              onClick={handleReply}
            >
              <MessageSquareReply size={14} />
            </MessageActionButton>

            <MessageActionButton
              title="Reagir"
              onClick={handleReaction}
            >
              <SmilePlus size={14} />
            </MessageActionButton>

            {reactionOpen && (
              <ReactionPicker
                sent={sent}
                disabled={sendingReaction}
                onSelect={handleSelectReaction}
              />
            )}

            </>}
            <div ref={moreAnchorRef}>
            <MessageActionButton
              title="Mais ações"
              active={menuOpen}
              onClick={() =>
                setMenuOpen(current => !current)
              }
            >
              <Ellipsis size={15} />
            </MessageActionButton>
            </div>
          {menuOpen &&
            (canUseActions || canDelete) && (
              <MessageMoreMenu
                anchorRef={moreAnchorRef}
                menuRef={moreMenuRef}
                sent={sent}
                canForward={canUseActions && message.type !== 'sticker' && message.type !== 'location'}
                canCreateTask={canUseActions}
                canDelete={canDelete}
                onForward={
                  handleForward
                }
                onCreateTask={
                  handleCreateTask
                }
                onDelete={
                  handleDelete
                }
              />
            )}
          </div>
        )}
      </div>

      {imagemAmpliada && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4"
          onClick={() =>
            setImagemAmpliada(null)
          }
        >
          <button
            type="button"
            onClick={() =>
              setImagemAmpliada(null)
            }
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-2xl text-white transition hover:bg-white/20"
            title="Fechar"
          >
            ×
          </button>

          <img
            src={imagemAmpliada}
            alt="Imagem ampliada"
            onClick={event =>
              event.stopPropagation()
            }
            className="max-h-[92vh] max-w-[95vw] object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  )
}

function LocationMessage({ message }: { message: WhatsAppMessage }) {
  const latitude = message.metadata?.location?.latitude
  const longitude = message.metadata?.location?.longitude
  const valid = typeof latitude === 'number' && Number.isFinite(latitude) &&
    latitude >= -90 && latitude <= 90 &&
    typeof longitude === 'number' && Number.isFinite(longitude) &&
    longitude >= -180 && longitude <= 180
  const mapsUrl = valid
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`
    : undefined

  return (
    <div className="w-[240px] max-w-full space-y-3 py-1">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <MapPin size={21} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-900">Localização</p>
          <p className="text-xs text-gray-500">Localização compartilhada</p>
        </div>
      </div>
      {mapsUrl ? (
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50">
          Abrir no Google Maps <ExternalLink size={13} />
        </a>
      ) : (
        <p className="text-xs text-gray-500">Coordenadas indisponíveis.</p>
      )}
    </div>
  )
}

function ReplyReference({
  replyTo,
  sent,
  onNavigate,
}: {
  replyTo: NonNullable<WhatsAppMessage['replyTo']>
  sent: boolean
  onNavigate?: () => void
}) {
  const senderLabel =
    replyTo.senderName ||
    'Mensagem'

  const previewText =
    replyTo.type === 'location' ? 'Localização' : replyTo.type === 'sticker' ? 'Figurinha' : (replyTo.text || getReplyTypeLabel(replyTo.type))

  return (
    <button
      type="button"
      onClick={onNavigate}
      disabled={!onNavigate}
      className={`mb-2 block w-full overflow-hidden rounded-lg border-l-4 px-3 py-2 text-left transition ${
        sent
          ? 'border-emerald-500 bg-black/5'
          : 'border-blue-500 bg-gray-50'
      } ${
        onNavigate
          ? 'cursor-pointer hover:bg-black/10'
          : 'cursor-default'
      }`}
    >
      <div className="text-[11px] font-semibold text-emerald-700">
        {senderLabel}
      </div>

      <div className="mt-0.5 line-clamp-2 text-xs leading-4 text-gray-600">
        {previewText}
      </div>
    </button>
  )
}

function getReplyTypeLabel(
  type?: WhatsAppMessage['type']
) {
  switch (type) {
    case 'location':
      return 'Localização'

    case 'sticker':
      return 'Figurinha'

    case 'image':
      return '📷 Imagem'

    case 'audio':
      return '🎵 Áudio'

    case 'video':
      return '🎥 Vídeo'

    case 'document':
      return '📄 Documento'

    default:
      return 'Mensagem'
  }
}

function ReactionPicker({
  sent,
  disabled,
  onSelect,
}: {
  sent: boolean
  disabled: boolean
  onSelect: (
    emoji: string
  ) => void
}) {
  const emojis = [
    '👍',
    '❤️',
    '😂',
    '😮',
    '😢',
    '🙏',
  ]

  return (
    <div
      className={`absolute bottom-full z-50 mb-2 flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-1.5 shadow-xl ${
        sent
          ? 'right-0'
          : 'left-0'
      }`}
    >
    
      {emojis.map(emoji => (
        <button
          key={emoji}
          type="button"
          disabled={disabled}
          onClick={() =>
            onSelect(emoji)
          }
          className="flex h-8 w-8 items-center justify-center rounded-full text-lg transition hover:bg-gray-100 hover:scale-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {emoji}
        </button>
      ))}
    </div>
  )
}

function MessageActionButton({
  title,
  active = false,
  onClick,
  children,
}: {
  title: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition ${
        active
          ? 'border-blue-200 bg-blue-50 text-blue-600'
          : 'border-gray-200 bg-white text-gray-400 hover:bg-gray-50 hover:text-gray-700'
      }`}
    >
      {children}
    </button>
  )
}

function MessageMoreMenu({
  anchorRef,
  menuRef,
  sent,
  canForward,
  canCreateTask,
  canDelete,
  onForward,
  onCreateTask,
  onDelete,
}: {
  anchorRef: { readonly current: HTMLDivElement | null }
  menuRef: { readonly current: HTMLDivElement | null }
  sent: boolean
  canForward: boolean
  canCreateTask: boolean
  canDelete: boolean
  onForward: () => void
  onCreateTask: () => void
  onDelete: () => void
}) {
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const menu = menuRef.current
    if (!anchor || !menu) return

    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const margin = 8
      const gap = 6
      const width = menu.offsetWidth
      const height = menu.offsetHeight
      const viewportWidth = document.documentElement.clientWidth
      const viewportHeight = document.documentElement.clientHeight
      const right = rect.right + gap
      const left = rect.left - gap - width
      let x = sent ? left : right
      if (x < margin || x + width > viewportWidth - margin) {
        const alternative = sent ? right : left
        if (alternative >= margin && alternative + width <= viewportWidth - margin) {
          x = alternative
        } else {
          x = viewportWidth - rect.right >= rect.left ? right : left
        }
      }
      menu.style.left = `${Math.max(margin, Math.min(x, viewportWidth - width - margin))}px`
      menu.style.top = `${Math.max(margin, Math.min(rect.top, viewportHeight - height - margin))}px`
      menu.style.visibility = 'visible'
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    const observer = new ResizeObserver(position)
    observer.observe(menu)
    observer.observe(anchor)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      observer.disconnect()
    }
  }, [anchorRef, menuRef, sent, canForward, canCreateTask, canDelete])

  return createPortal(
    <div
      ref={menuRef}
      style={{ visibility: 'hidden' }}
      className="fixed z-[110] w-[230px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl"
    >
      {canForward && (
        <MenuItem
          icon={<Forward size={15} />}
          label="Encaminhar"
          onClick={onForward}
        />
      )}

      {canCreateTask && <>
        {canForward && <div className="my-1 border-t border-gray-100" />}
        <MenuItem icon={<ListTodo size={15} />} label="Criar tarefa" onClick={onCreateTask} />
      </>}

      

      {canDelete && <>
        {canCreateTask && <div className="my-1 border-t border-gray-100" />}
        <MenuItem icon={<Trash2 size={15} />} label="Excluir mensagem" onClick={onDelete} danger />
      </>}
      
    </div>,
    document.body
  )
}

function MenuItem({
  icon,
  label,
  onClick,
  danger = false,
}: {
  icon: React.ReactNode
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition ${
        danger
          ? 'text-red-600 hover:bg-red-50'
          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
      }`}
    >
      <span
        className={
          danger
            ? 'text-red-400'
            : 'text-gray-400'
        }
      >
        {icon}
      </span>

      {label}
    </button>
  )
}

function MessageStatus({
  status,
}: {
  status: WhatsAppMessage['status']
}) {
  if (status === 'failed') {
    return (
      <span
        title="Falha no envio"
        className="flex items-center text-red-500"
      >
        <TriangleAlert
          size={12}
        />
      </span>
    )
  }

  if (status === 'pending') {
    return (
      <span
        title="Enviando"
        className="flex items-center text-gray-400"
      >
        <Loader2
          size={11}
          className="animate-spin"
        />
      </span>
    )
  }

  if (status === 'sent') {
    return (
      <span
        title="Enviada"
        className="flex items-center text-gray-500"
      >
        <Check size={13} />
      </span>
    )
  }

  if (
    status === 'delivered'
  ) {
    return (
      <span
        title="Entregue"
        className="flex items-center text-gray-500"
      >
        <CheckCheck
          size={14}
        />
      </span>
    )
  }

  if (status === 'read') {
    return (
      <span
        title="Lida"
        className="flex items-center text-blue-500"
      >
        <CheckCheck
          size={14}
        />
      </span>
    )
  }

  return null
}