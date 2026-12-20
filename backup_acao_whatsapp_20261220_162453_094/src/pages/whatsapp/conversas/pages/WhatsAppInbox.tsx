import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  Loader2,
  MessageCirclePlus,
  PanelRightClose,
  PanelRightOpen,
  ShieldAlert,
} from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { toast } from 'sonner'

import ConversationList from '../../components/ConversationList'
import ChatWindow from '../../components/ChatWindow'
import ContactPanel from '../../components/ContactPanel'
import NewConversationModal from '../../components/NewConversationModal'
import { useConversations } from '../../hooks/useConversations'
import { useWhatsApp } from '../../hooks/useWhatsApp'
import { usePermissoes } from '../../hooks/usePermissoes'
  

import type {
  WhatsAppKanbanStage,
  WhatsAppMessage,
  WhatsAppSharedContact,
} from '../../types/whatsapp'

export default function WhatsAppInbox() {
  const location = useLocation()

  const conversationIdFromNavigation =
    (
      location.state as {
        conversationId?: string
      } | null
    )?.conversationId

  const {
    conversations,
    loading,
    error,
    reload,
    markAsRead,
    ramalNotifications,
    reconhecerRamal,
    updateConversationKanban,
    updateConversationContact,
  } = useConversations()

  const whatsapp = useWhatsApp()
  const {
    escopo,
    loading: loadingPermissoes,
  } = usePermissoes()

  const escopoRead =
    escopo(
      'atendimento.conversas',
      'read'
    )

  const escopoStart =
    escopo(
      'atendimento.conversas',
      'start'
    )

  const podeVisualizarConversas =
    escopoRead !== 'none'

  const podeIniciarConversa =
    escopoStart !== 'none'

  const [selectedId, setSelectedId] =
    useState<string>()
  const selectionIntentRef = useRef(0)

  // Mantém a lista visível na primeira abertura do celular,
  // mesmo quando há uma conversa pré-selecionada no desktop.
  const [mobileChatOpen, setMobileChatOpen] = useState(false)

  const [
    newConversationOpen,
    setNewConversationOpen,
  ] = useState(false)

  const [
    newConversationInitialData,
    setNewConversationInitialData,
  ] = useState<{
    name?: string
    phone?: string
    instanceId?: string
  }>({})

  const kanbanSelectionAppliedRef =
    useRef(false)

  const [
    contactPanelOpen,
    setContactPanelOpen,
  ] = useState(true)

  const [
    mobileContactPanelOpen,
    setMobileContactPanelOpen,
  ] = useState(false)

  const [
    agendaRefreshKey,
    setAgendaRefreshKey,
  ] = useState(0)

  const handleAgendaChanged =
    useCallback(() => {
      setAgendaRefreshKey(
        current => current + 1
      )
    }, [])

  const selectedConversation =
    conversations.find(
      conversation =>
        conversation.id === selectedId
    )

  const handleSelectConversation =
    useCallback(
      (
        selectedConversationId: string
      ) => {
        selectionIntentRef.current += 1
        setSelectedId(
          selectedConversationId
        )
        setMobileChatOpen(true)
        void reconhecerRamal(selectedConversationId)

        setMobileContactPanelOpen(false)
      },
      [reconhecerRamal]
    )

  useEffect(() => {
    if (selectedId && ramalNotifications.some(notification => notification.conversa_id === selectedId)) {
      void reconhecerRamal(selectedId)
    }
  }, [selectedId, ramalNotifications, reconhecerRamal])

  const handleBackToConversations =
    useCallback(() => {
      selectionIntentRef.current += 1
      setSelectedId(undefined)
      setMobileChatOpen(false)
      setMobileContactPanelOpen(false)
    }, [])

  const handleMarkedAsRead =
    useCallback(
      (
        selectedConversationId: string
      ) => {
        markAsRead(
          selectedConversationId
        )
      },
      [markAsRead]
    )

  const toggleContactPanel =
    useCallback(() => {
      setContactPanelOpen(
        current => !current
      )
    }, [])

  const handleConversationCreated = useCallback(
    async (conversationId: string) => {
      const intent = ++selectionIntentRef.current
      try {
        const updatedConversations = await reload()
        if (intent !== selectionIntentRef.current) return
        if (!updatedConversations.some(conversation => conversation.id === conversationId)) {
          toast.warning('A conversa foi registrada, mas ainda não apareceu na lista. Atualize a lista antes de tentar novamente.')
          return
        }
        setSelectedId(conversationId)
        setMobileChatOpen(true)
        setMobileContactPanelOpen(false)
        setContactPanelOpen(true)
      } catch (err) {
        console.error('Inbox: falha ao atualizar lista após criar conversa', err)
        toast.warning('Conversa registrada. Não foi possível atualizar a lista agora; não cadastre novamente.')
      }
    },
    [reload]
  )

  const handleOpenSharedContact = useCallback(
    async (
      _message: WhatsAppMessage,
      sharedContact: WhatsAppSharedContact
    ) => {
      const phone =
        sharedContact.phone

      if (!phone) {
        console.error(
          '❌ Contato compartilhado sem telefone.'
        )
        return
      }

    if (!selectedConversation?.instanceId) {
      console.error(
        '❌ Conversa atual sem instância vinculada.'
      )
      return
    }

    if (!podeIniciarConversa) {
      return
    }

    try {
      const conversationId =
        await whatsapp.findActiveConversationByPhone(
          phone,
          selectedConversation.instanceId
        )

      

      if (conversationId) {
        setSelectedId(conversationId)
        setMobileChatOpen(true)
        setMobileContactPanelOpen(false)
        setContactPanelOpen(true)
        return
      }

      /*
      * Não existe conversa ativa deste número
      * nesta instância.
      *
      * Agora verificamos se o contato já existe
      * na base global da corretora.
      */
      const existingContact =
        await whatsapp.findContactByPhone(
          phone
        )

      

      setNewConversationInitialData({
        name:
          existingContact?.name ||
          sharedContact.name ||
          '',
        phone:
          existingContact?.phone ||
          phone,
        instanceId:
          selectedConversation.instanceId,
      })

      setNewConversationOpen(true)


    } catch (error) {
      console.error(
        '❌ Erro ao localizar conversa do contato compartilhado:',
        error
      )
    }
  },
  [
    whatsapp,
    selectedConversation,
    podeIniciarConversa,
  ]
)


  const handleConversationStatusChanged =
    useCallback(async () => {
      await reload()
      setSelectedId(undefined)
      setMobileChatOpen(false)
      setMobileContactPanelOpen(false)
      setContactPanelOpen(true)
    }, [reload])

  const handleChangeKanbanStage = useCallback(
  async (
    conversationId: string,
    targetStage: WhatsAppKanbanStage
  ) => {
    const currentConversation =
      conversations.find(
        conversation =>
          conversation.id === conversationId
      )

    if (!currentConversation) {
      return
    }

    if (
      currentConversation.etapaKanban ===
      targetStage
    ) {
      return
    }

    const previousStage =
      currentConversation.etapaKanban

    const previousPosition =
      currentConversation.posicaoKanban

    const targetPositions =
      conversations
        .filter(
          conversation =>
            conversation.id !== conversationId &&
            Boolean(
              conversation.contact.clienteId
            ) &&
            conversation.contact.classificacao ===
              'LEAD' &&
            conversation.etapaKanban ===
              targetStage
        )
        .map(
          conversation =>
            conversation.posicaoKanban
        )
        .filter(
          position =>
            Number.isFinite(position)
        )

    const nextPosition =
      targetPositions.length > 0
        ? Math.min(...targetPositions) - 1
        : 0

    updateConversationKanban(
      conversationId,
      targetStage,
      nextPosition
    )

    try {
      await whatsapp.updateKanbanPosition(
        conversationId,
        targetStage,
        nextPosition
      )
    } catch (error) {
      console.error(
        '❌ Erro ao alterar etapa do cliente:',
        error
      )

      updateConversationKanban(
        conversationId,
        previousStage,
        previousPosition
      )

      throw error
    }
  },
  [
    conversations,
    updateConversationKanban,
    whatsapp,
  ]
)

  useEffect(() => {
    if (
      kanbanSelectionAppliedRef.current
    ) {
      return
    }

    if (conversations.length === 0) {
      return
    }

    if (conversationIdFromNavigation) {
      const conversationExists =
        conversations.some(
          conversation =>
            conversation.id ===
            conversationIdFromNavigation
        )

      if (!conversationExists) {
        return
      }

      kanbanSelectionAppliedRef.current =
        true

      setSelectedId(
        conversationIdFromNavigation
      )
      setMobileChatOpen(true)

      setMobileContactPanelOpen(false)

      return
    }

    kanbanSelectionAppliedRef.current =
      true

    setSelectedId(
      conversations[0].id
    )
    // A seleção inicial alimenta o desktop; no celular exibimos a lista.
    setMobileChatOpen(false)

    setMobileContactPanelOpen(false)
  }, [
    conversationIdFromNavigation,
    conversations,
  ])

  if (loadingPermissoes) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <Loader2
            size={20}
            className="animate-spin"
          />
          Carregando permissões...
        </div>
      </div>
    )
  }

  if (!podeVisualizarConversas) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert
            size={34}
            className="mx-auto mb-4 text-slate-400"
          />
          <h1 className="text-lg font-semibold text-slate-900">
            Acesso restrito
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Seu usuário não possui permissão para visualizar as conversas do atendimento.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-slate-100 pt-[72px] lg:p-3 2xl:p-4">
        <div className="relative flex h-full min-h-0 w-full overflow-hidden bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-sm">
          <section
            className={`h-full min-h-0 min-w-0 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex lg:w-[300px] xl:w-[320px] ${
              mobileChatOpen
                ? 'hidden'
                : 'flex w-full'
            }`}
          >
            {podeIniciarConversa && (
              <div className="shrink-0 border-b border-slate-100 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setNewConversationInitialData({})
                    setNewConversationOpen(true)
                  }}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700"
                >
                  <MessageCirclePlus
                    size={17}
                  />
                  Novo contato
                </button>
              </div>
            )}

            <div className="min-h-0 flex-1">
              <ConversationList
                conversations={
                  conversations
                }
                onStartBirthdayConversation={podeIniciarConversa ? (name, phone) => {
                  setNewConversationInitialData({ name, phone })
                  setNewConversationOpen(true)
                } : undefined}
                ramalNotifications={ramalNotifications}
                selectedId={selectedId}
                loading={loading}
                error={error}
                onRetry={() => { void reload().catch(err => console.error('Inbox: nova tentativa falhou', err)) }}
                agendaRefreshKey={
                  agendaRefreshKey
                }
                onSelect={
                  handleSelectConversation
                }
              />
            </div>
          </section>

          <section
            className={`relative h-full min-h-0 min-w-0 flex-1 ${
              mobileChatOpen && selectedConversation
                ? 'flex'
                : 'hidden lg:flex'
            }`}
          >
            <ChatWindow
              conversation={
                selectedConversation
              }
              onBack={
                handleBackToConversations
              }
              onMarkedAsRead={
                handleMarkedAsRead
              }
              onOpenContactPanel={() =>
                setMobileContactPanelOpen(
                  true
                )
              }
              onConversationStatusChanged={
                handleConversationStatusChanged
              }
              onOpenSharedContact={
                handleOpenSharedContact
              }
              onAgendaChanged={
                handleAgendaChanged
              }
            />

            {selectedConversation && (
              <ContactPanelToggle
                open={contactPanelOpen}
                onClick={
                  toggleContactPanel
                }
              />
            )}

            {selectedConversation &&
              mobileContactPanelOpen && (
                <div className="absolute inset-0 z-40 min-h-0 overflow-hidden bg-white 2xl:hidden">
                  <ContactPanel
                    conversation={
                      selectedConversation
                    }
                    onChangeKanbanStage={
                      handleChangeKanbanStage
                    }
                    onContactUpdate={
                      updateConversationContact
                    }
                    onClose={() =>
                      setMobileContactPanelOpen(
                        false
                      )
                    }
                  />
                </div>
              )}
          </section>

          <div
            className={`hidden h-full min-h-0 shrink-0 overflow-hidden border-l border-slate-200 bg-white transition-[width] duration-200 2xl:block ${
              selectedConversation &&
              contactPanelOpen
                ? 'w-[400px]'
                : 'w-0 border-l-0'
            }`}
          >
            <div className="h-full w-[400px]">
              <ContactPanel
                conversation={
                  selectedConversation
                }
                onChangeKanbanStage={
                  handleChangeKanbanStage
                }
                onContactUpdate={
                  updateConversationContact
                }
              />
            </div>
          </div>
        </div>
      </div>

      {podeIniciarConversa && (
      <NewConversationModal
        open={newConversationOpen}
        accessScope={
          escopoStart === 'tenant'
            ? 'tenant'
            : 'assigned'
        }
        onClose={() =>
          setNewConversationOpen(false)
        }
        initialName={
          newConversationInitialData.name
        }
        initialPhone={
          newConversationInitialData.phone
        }
        initialInstanceId={
          newConversationInitialData.instanceId
        }
        findContactByPhone={(phone) =>
          whatsapp.findContactByPhone(phone)
        }
        onStartConversation={(data) =>
          whatsapp.startConversation(data)
        }
        onCreated={
          handleConversationCreated
        }
      />
      )}
    </>
  )
}

function ContactPanelToggle({
  open,
  onClick,
}: {
  open: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={
        open
          ? 'Ocultar informações do cliente'
          : 'Mostrar informações do cliente'
      }
      className="absolute right-2 top-[84px] z-20 hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-800 2xl:flex"
    >
      {open ? (
        <PanelRightClose size={16} />
      ) : (
        <PanelRightOpen size={16} />
      )}
    </button>
  )
}