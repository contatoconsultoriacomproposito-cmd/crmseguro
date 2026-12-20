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
import { useLocation, useNavigate } from 'react-router-dom'
import { formatarTelefone, normalizarTelefoneWhatsApp } from '../../clientes/utils/clienteFormatters'
import { getBrazilPhoneVariants, normalizeWhatsAppPhone } from '../../utils/whatsappPhone'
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
  const navigate = useNavigate()
  const clienteWhatsApp = (location.state as {
    clienteWhatsApp?: {
      nome: string
      telefone?: string
      clienteId: string
      tipo: 'PF' | 'PJ'
      contatoId?: string
    }
  } | null)?.clienteWhatsApp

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

  // Entrada pela Central de Clientes. Consulta uma lista atual e autorizada,
  // sem criar um segundo fluxo de contatos ou confiar em uma conversa em cache.
  useEffect(() => {
    if (!clienteWhatsApp || loadingPermissoes || !podeVisualizarConversas) return
    let cancelado = false
    const intent = ++selectionIntentRef.current
    kanbanSelectionAppliedRef.current = true
    setSelectedId(undefined)
    setMobileChatOpen(false)
    const resolver = async () => {
      try {
        const lista = await reload()
        if (cancelado || intent !== selectionIntentRef.current) return
        const numero = normalizarTelefoneWhatsApp(clienteWhatsApp.telefone)
        // O provider já conhece os formatos com DDI, nono dígito e WhatsApp ID.
        // Uma conversa encerrada acessível também pode ser consultada, sem reabri-la.
        const porCliente = (item: (typeof lista)[number]) =>
          item.contact.clienteId === clienteWhatsApp.clienteId &&
          item.contact.clienteTipo === (clienteWhatsApp.tipo === 'PF' ? 'PESSOA' : 'EMPRESA')
        const preferir = (itens: typeof lista) =>
          itens.find(item => item.status !== 'encerrada') ?? itens[0]

        let conversa: (typeof lista)[number] | undefined
        let contatoExistente: Awaited<ReturnType<typeof whatsapp.findContactByPhone>> = null

        if (numero) {
          const exatas = lista.filter(item => normalizarTelefoneWhatsApp(item.contact.phone) === numero)
          conversa = preferir(exatas.filter(porCliente)) ??
            preferir(exatas.filter(item => item.contact.id === clienteWhatsApp.contatoId))

          if (!conversa && new Set(exatas.map(item => item.contact.id)).size === 1) {
            conversa = preferir(exatas)
          }

          if (!conversa) {
            const variantes = new Set(getBrazilPhoneVariants(normalizeWhatsAppPhone(formatarTelefone(numero))))
            let telefonesIgnorados = 0
            const correspondentes = lista.filter(item => {
              // O Inbox pode conter IDs/telefones que o normalizador brasileiro rejeita.
              // Uma identidade não relacionada não pode abortar a busca do cliente.
              try {
                const telefone = normalizeWhatsAppPhone(item.contact.phone)
                return !!telefone && getBrazilPhoneVariants(telefone).some(variante => variantes.has(variante))
              } catch {
                telefonesIgnorados += 1
                return false
              }
            })
            if (telefonesIgnorados > 0) {
              console.info('[ClienteWhatsApp] Telefones incompatíveis ignorados na busca por variantes:', telefonesIgnorados)
            }
            const vinculadas = correspondentes.filter(porCliente)
            conversa = preferir(vinculadas.filter(item => item.contact.id === clienteWhatsApp.contatoId)) ??
              (new Set(vinculadas.map(item => item.contact.id)).size === 1 ? preferir(vinculadas) : undefined) ??
              preferir(correspondentes.filter(item => item.contact.id === clienteWhatsApp.contatoId)) ??
              (new Set(correspondentes.map(item => item.contact.id)).size === 1 ? preferir(correspondentes) : undefined)

            if (!conversa) {
              // A busca oficial também resolve contatos sincronizados pelo whatsapp_id.
              contatoExistente = await whatsapp.findContactByPhone(formatarTelefone(numero))
              if (cancelado || intent !== selectionIntentRef.current) return
              if (contatoExistente && !contatoExistente.excluded) {
                conversa = preferir(lista.filter(item => item.contact.id === contatoExistente?.id))
              } else if (!contatoExistente && new Set(correspondentes.map(item => item.contact.id)).size === 1) {
                conversa = preferir(correspondentes)
              }

              // Se existem identidades distintas para as variantes e nenhuma foi confirmada
              // pela busca oficial, não escolher automaticamente uma delas.
              if (!conversa && new Set([...exatas, ...correspondentes].map(item => item.contact.id)).size > 1) {
                toast.warning('Há mais de um contato associado às variantes deste número. Confira os contatos antes de iniciar a conversa.')
                navigate(location.pathname + location.search, { replace: true, state: null })
                return
              }
            }
          }
        } else {
          const vinculadas = lista.filter(porCliente)
          conversa = preferir(vinculadas.filter(item => item.contact.id === clienteWhatsApp.contatoId)) ??
            preferir(vinculadas) ??
            preferir(lista.filter(item => !!clienteWhatsApp.contatoId && item.contact.id === clienteWhatsApp.contatoId))
        }

        if (!conversa && contatoExistente?.excluded) {
          toast.warning('Este número pertence a um contato excluído. Reative-o antes de iniciar uma conversa.')
          navigate(location.pathname + location.search, { replace: true, state: null })
          return
        }
        console.info('[ClienteWhatsApp] Resultado da busca', {
          conversasAcessiveis: lista.length,
          contatoLocalizado: !!contatoExistente || !!conversa,
          destino: conversa ? (conversa.status === 'encerrada' ? 'historico' : 'conversa') : 'nova_conversa',
        })
        if (conversa) {
          setSelectedId(conversa.id)
          setMobileChatOpen(true)
          setMobileContactPanelOpen(false)
          setContactPanelOpen(true)
          // Mantém o mesmo comportamento de seleção das conversas do Inbox.
          void reconhecerRamal(conversa.id)
        } else if (numero && podeIniciarConversa) {
          setNewConversationInitialData({
            name: contatoExistente?.name || clienteWhatsApp.nome,
            phone: formatarTelefone(normalizarTelefoneWhatsApp(contatoExistente?.phone) ?? numero),
          })
          setNewConversationOpen(true)
        } else {
          toast.info(numero
            ? 'Nenhuma conversa acessível para este número. Seu perfil não permite iniciar uma nova.'
            : 'Nenhuma conversa ativa acessível para este cliente. Cadastre um telefone WhatsApp para iniciar uma conversa.')
        }
        navigate(location.pathname + location.search, { replace: true, state: null })
      } catch (erro) {
        if (cancelado || intent !== selectionIntentRef.current) return
        console.error('Inbox: falha ao localizar conversa do cliente', erro)
        toast.error('Não foi possível localizar a conversa do cliente. Tente novamente pela Central de Clientes.')
        navigate(location.pathname + location.search, { replace: true, state: null })
      }
    }
    void resolver()
    return () => { cancelado = true }
  }, [clienteWhatsApp, loadingPermissoes, podeVisualizarConversas, podeIniciarConversa,
    reload, reconhecerRamal, whatsapp, navigate, location.pathname, location.search])

  useEffect(() => {
    if (clienteWhatsApp) return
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
    clienteWhatsApp,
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