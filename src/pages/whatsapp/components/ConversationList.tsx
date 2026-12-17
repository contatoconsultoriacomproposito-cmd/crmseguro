import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WhatsAppAttendant, WhatsAppConversation } from '../types/whatsapp'
import { useWhatsApp } from '../hooks/useWhatsApp'
import type { RamalNotification } from '../hooks/useConversations'
import ConversationItem from './ConversationItem'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  Cake,
  ArrowLeft,
  MessagesSquare,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Columns3,
  Filter,
  Inbox,
  Search,
  SlidersHorizontal,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import { useAuth } from '../../../auth/AuthContext'
import { supabase } from '../../../lib/supabaseClient'
import { toast } from 'sonner'
import { buscarAgendaWhatsApp, subscribeAgendaWhatsApp } from '../services/whatsappAgendaService'
import type { WhatsAppAgendaCommitment, WhatsAppAgendaData } from '../services/whatsappAgendaService'
import {
  buscarResumoClientesWhatsApp,
  subscribeResumoClientesWhatsApp,
  type WhatsAppClienteResumo,
} from '../services/crmWhatsAppClienteService'
import ModalCompromisso, {
  type ModalCompromissoEdicao,
  type ModalCompromissoReagendamento,
} from '../agenda/components/ModalCompromisso'
import {
  atualizarCompromisso,
  buscarCompromissoPorId,
  cancelarCompromisso,
  concluirCompromisso,
  reagendarCompromisso,
} from '../agenda/services/agendaService'

import type { AgendaItem } from '../agenda/types/agenda'



interface ConversationListProps {
  conversations: WhatsAppConversation[]
  ramalNotifications?: RamalNotification[]
  selectedId?: string
  loading?: boolean
  error?: Error | null
  onRetry?: () => void
  agendaRefreshKey?: number
  onSelect: (id: string) => void
  onStartBirthdayConversation?: (name: string, phone: string) => void
}

type InboxFilter =
  | 'all'
  | 'mine'
  | 'unassigned'
  | 'closed_inactive'
const INBOX_FILTER_OPTIONS: { value: InboxFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'mine', label: 'Minhas' },
  { value: 'unassigned', label: 'Sem dono' },
  { value: 'closed_inactive', label: 'Encerradas' },
]

// Todas representa as abertas; Encerradas pode ser combinada com qualquer grupo.
function toggleInboxFilter(current: InboxFilter[], value: InboxFilter): InboxFilter[] {
  if (current.includes(value)) {
    const next = current.filter(item => item !== value)
    return next.length ? next : ['all']
  }
  if (value === 'all') {
    return current.includes('closed_inactive') ? ['all', 'closed_inactive'] : ['all']
  }
  const next = value === 'closed_inactive' ? current : current.filter(item => item !== 'all')
  return [...next, value]
}

function matchesInboxFilter(
  filters: InboxFilter[],
  closed: boolean,
  assignedUserId: string | null | undefined,
  currentUserId: string | null | undefined,
): boolean {
  if (closed) return filters.includes('closed_inactive')
  return filters.includes('all') ||
    (filters.includes('mine') && Boolean(currentUserId) && assignedUserId === currentUserId) ||
    (filters.includes('unassigned') && !assignedUserId)
}

type RegistrationFilter = 'all' | 'client' | 'non_client'
type QualificationFilter = 'all' | 'NAO_QUALIFICADO' | 'LEAD'
type KanbanStageFilter =
  | 'all'
  | 'prospeccao'
  | 'negociacao'
  | 'fechamento'
  | 'pos_venda'
  | 'perdido'
  | 'assistencia'
  | 'sinistro'
type TemperatureFilter = 'all' | 'Frio' | 'Morno' | 'Quente'
type ResponsibleFilter = 'all' | 'unassigned' | string
type BirthdayPeriod = 'hoje' | 'sete' | 'mes'
type BirthdayRow = { cliente_id: string; nome: string; aniversario: string; telefone: string | null; contato_id: string | null }

type ViewMode = 'conversations' | 'commitments'
type CommitmentFilter = 'all' | 'overdue' | 'today' | 'upcoming'

const EMPTY_AGENDA: WhatsAppAgendaData = {
  atrasados: [],
  hoje: [],
  proximos: [],
  todos: [],
  proximoPorConversa: {},
}

export default function ConversationList({
  conversations,
  ramalNotifications = [],
  selectedId,
  loading,
  error,
  onRetry,
  agendaRefreshKey,
  onSelect,
  onStartBirthdayConversation,
}: ConversationListProps) {
  const navigate = useNavigate()
  const { userProfile } = useAuth()
  const whatsapp = useWhatsApp()
  const [attendants, setAttendants] = useState<WhatsAppAttendant[]>([])
  const [attendantsLoading, setAttendantsLoading] = useState(false)
  const [crmClientsByContactId, setCrmClientsByContactId] = useState<Map<string, WhatsAppClienteResumo>>(
    () => new Map()
  )
  const [search, setSearch] = useState('')
  const [birthdaysOpen, setBirthdaysOpen] = useState(false)
  const [birthdayPeriod, setBirthdayPeriod] = useState<BirthdayPeriod>('hoje')
  const [birthdays, setBirthdays] = useState<BirthdayRow[]>([])
  const [birthdaysLoading, setBirthdaysLoading] = useState(false)
  const [birthdaysError, setBirthdaysError] = useState(false)
  const [birthdayRetry, setBirthdayRetry] = useState(0)
  useEffect(() => {
    if (!birthdaysOpen || !userProfile?.id) return
    let active = true
    setBirthdays([])
    setBirthdaysLoading(true)
    setBirthdaysError(false)
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('crm_whatsapp_aniversariantes_17c', { p_periodo: birthdayPeriod })
        if (error) throw error
        if (active) setBirthdays((data ?? []) as BirthdayRow[])
      } catch {
        if (active) setBirthdaysError(true)
      } finally {
        if (active) setBirthdaysLoading(false)
      }
    })()
    return () => { active = false }
  }, [birthdaysOpen, birthdayPeriod, birthdayRetry, userProfile?.id, userProfile?.corretora_id])
  const visibleBirthdays = useMemo(() => birthdays.filter(item => item.nome.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR'))), [birthdays, search])

  const [inboxFilters, setInboxFilters] = useState<InboxFilter[]>(['all'])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [commitmentFiltersOpen, setCommitmentFiltersOpen] = useState(false)
  const [registrationFilter, setRegistrationFilter] = useState<RegistrationFilter>('all')
  const [qualificationFilter, setQualificationFilter] = useState<QualificationFilter>('all')
  const [kanbanStageFilter, setKanbanStageFilter] = useState<KanbanStageFilter>('all')
  const [temperatureFilter, setTemperatureFilter] = useState<TemperatureFilter>('all')
  const [responsibleFilter, setResponsibleFilter] = useState<ResponsibleFilter>('all')
  const [viewMode, setViewMode] = useState<ViewMode>('conversations')
  const [commitmentFilter, setCommitmentFilter] = useState<CommitmentFilter>('all')
  const [commitmentDateStart, setCommitmentDateStart] = useState('')
  const [commitmentDateEnd, setCommitmentDateEnd] = useState('')
  const [agenda, setAgenda] = useState<WhatsAppAgendaData>(EMPTY_AGENDA)
  const [agendaLoading, setAgendaLoading] = useState(false)
  const [agendaError, setAgendaError] = useState<string | null>(null)
  const [avatarAtualizandoId, setAvatarAtualizandoId] = useState<string | null>(null)
  const [avataresAtualizados, setAvataresAtualizados] = useState<Record<string, string>>({})
  const avatarAtualizandoRef = useRef<string | null>(null)
  const [compromissoSelecionado, setCompromissoSelecionado] = useState<AgendaItem | null>(null)
  const [modalCompromissoAberto, setModalCompromissoAberto] = useState(false)
  const [salvandoCompromisso, setSalvandoCompromisso] = useState(false)

  const corretoraId = userProfile?.tipo_usuario === 'CORRETORA' ? userProfile.id : userProfile?.corretora_id

  useEffect(() => {
  let active = true

  const loadAttendants = async () => {
    if (!userProfile?.id) {
      setAttendants([])
      return
    }

    setAttendantsLoading(true)

    try {
      const data = await whatsapp.getAttendants()
      if (active) setAttendants(data)
    } catch (error) {
      console.error('❌ ConversationList → erro ao carregar responsáveis:', error)
      if (active) setAttendants([])
    } finally {
      if (active) setAttendantsLoading(false)
    }
  }

  void loadAttendants()

  return () => {
    active = false
  }
}, [userProfile?.id, whatsapp])

const loadCrmClients = useCallback(async () => {
  if (!corretoraId || conversations.length === 0) {
    setCrmClientsByContactId(new Map())
    return
  }

  try {
    const data = await buscarResumoClientesWhatsApp()
    setCrmClientsByContactId(data)
  } catch (error) {
    console.error('❌ ConversationList → erro ao carregar vínculos CRM:', error)
  }
}, [corretoraId, conversations.length])

useEffect(() => {
  void loadCrmClients()
}, [loadCrmClients])

useEffect(() => {
  if (!corretoraId) return

  let refreshTimer: ReturnType<typeof setTimeout> | null = null

  const unsubscribe = subscribeResumoClientesWhatsApp(
    corretoraId,
    () => {
      if (refreshTimer !== null) {
        clearTimeout(refreshTimer)
      }

      refreshTimer = setTimeout(() => {
        refreshTimer = null
        void loadCrmClients()
      }, 500)
    }
  )

  return () => {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer)
    }

    unsubscribe()
  }
}, [corretoraId, loadCrmClients])

  const novasTransferencias = useMemo(
    () => new Set(ramalNotifications.map(notification => notification.conversa_id)),
    [ramalNotifications],
  )

const attendantById = useMemo(
  () => new Map(attendants.map(attendant => [attendant.id, attendant])),
  [attendants]
)

const agendaConversationsSignature =
  useMemo(
    () =>
      conversations
        .map(
          conversation =>
            [
              conversation.id,
              conversation.contact?.id ?? '',
              conversation.contact?.name ?? '',
              conversation.contact?.phone ?? '',
            ].join(':')
        )
        .join('|'),
    [conversations]
  )

  const loadAgenda = useCallback(async (silent = false) => {
  if (!corretoraId || conversations.length === 0) {
    setAgenda(EMPTY_AGENDA)
    setAgendaError(null)
    setAgendaLoading(false)
    return
  }

  if (!silent) setAgendaLoading(true)
  setAgendaError(null)

  try {
    const data = await buscarAgendaWhatsApp(corretoraId, conversations)
    setAgenda(data)
  } catch (error) {
    console.error('❌ ConversationList → erro ao carregar compromissos:', error)
    if (!silent) setAgenda(EMPTY_AGENDA)
    setAgendaError('Não foi possível carregar os compromissos.')
  } finally {
    if (!silent) setAgendaLoading(false)
  }
}, [
  corretoraId,
  agendaConversationsSignature,
])

useEffect(() => {
  void loadAgenda()
}, [loadAgenda])

useEffect(() => {
  if (!corretoraId) return

  return subscribeAgendaWhatsApp(corretoraId, () => {
    void loadAgenda(true)
  })
}, [corretoraId, loadAgenda])

  const ultimoRefreshAgendaRef = useRef<number | undefined>(
  agendaRefreshKey
)

useEffect(() => {
  if (
    agendaRefreshKey === undefined ||
    agendaRefreshKey === ultimoRefreshAgendaRef.current
  ) {
    return
  }

  ultimoRefreshAgendaRef.current = agendaRefreshKey

  void loadAgenda(true)
}, [agendaRefreshKey, loadAgenda])

const handleAbrirCompromisso = useCallback(async (commitment: WhatsAppAgendaCommitment) => {
  try {
    const compromisso = await buscarCompromissoPorId(commitment.id)

    if (!compromisso) {
      console.warn('⚠️ ConversationList → compromisso não encontrado:', commitment.id)
      return
    }

    setCompromissoSelecionado(compromisso)
    setModalCompromissoAberto(true)
  } catch (error) {
    console.error('❌ ConversationList → erro ao abrir compromisso:', error)
  }
}, [])

const handleFecharCompromisso = useCallback(() => {
  if (salvandoCompromisso) return

  setModalCompromissoAberto(false)
  setCompromissoSelecionado(null)
}, [salvandoCompromisso])

const handleConcluirCompromisso = useCallback(async (compromisso: AgendaItem) => {
  setSalvandoCompromisso(true)

  try {
    await concluirCompromisso(compromisso.id)
    setModalCompromissoAberto(false)
    setCompromissoSelecionado(null)
    await loadAgenda(true)
  } finally {
    setSalvandoCompromisso(false)
  }
}, [loadAgenda])

const handleReagendarCompromisso = useCallback(async (
  compromisso: AgendaItem,
  payload: ModalCompromissoReagendamento
) => {
  setSalvandoCompromisso(true)

  try {
    await reagendarCompromisso(compromisso.id, payload)
    setModalCompromissoAberto(false)
    setCompromissoSelecionado(null)
    await loadAgenda(true)
  } finally {
    setSalvandoCompromisso(false)
  }
}, [loadAgenda])

const handleEditarCompromisso = useCallback(async (
  compromisso: AgendaItem,
  payload: ModalCompromissoEdicao
) => {
  setSalvandoCompromisso(true)

  try {
    await atualizarCompromisso(compromisso.id, payload)
    setModalCompromissoAberto(false)
    setCompromissoSelecionado(null)
    await loadAgenda(true)
  } finally {
    setSalvandoCompromisso(false)
  }
}, [loadAgenda])

const handleCancelarCompromisso = useCallback(async (compromisso: AgendaItem) => {
  setSalvandoCompromisso(true)

  try {
    await cancelarCompromisso(compromisso.id)
    setModalCompromissoAberto(false)
    setCompromissoSelecionado(null)
    await loadAgenda(true)
  } finally {
    setSalvandoCompromisso(false)
  }
}, [loadAgenda])

  const filteredConversations = useMemo(() => {
    const normalizedSearch = normalizeText(search)

    return conversations.filter(conversation => {
      const isClosedOrInactive =
        conversation.status === 'encerrada' ||
        conversation.instanceActive === false

      if (!matchesInboxFilter(
        inboxFilters,
        isClosedOrInactive,
        conversation.assignedUserId,
        userProfile?.id,
      )) return false

      const crmClient =
        crmClientsByContactId.get(conversation.contact.id)

      const isCliente = Boolean(crmClient)
      const isLead =
        crmClient?.classificacao === 'LEAD'

      const currentTemperature =
        crmClient?.temperatura === 'FRIO'
          ? 'Frio'
          : crmClient?.temperatura === 'MORNO'
            ? 'Morno'
            : crmClient?.temperatura === 'QUENTE'
              ? 'Quente'
              : null

      if (
        registrationFilter === 'client' &&
        !isCliente
      ) {
        return false
      }

      if (
        registrationFilter === 'non_client' &&
        isCliente
      ) {
        return false
      }

      if (
        qualificationFilter !== 'all' &&
        crmClient?.classificacao !== qualificationFilter
      ) {
        return false
      }

      if (kanbanStageFilter !== 'all') {
        if (!isLead) {
          return false
        }

        if (
          conversation.etapaKanban !==
          kanbanStageFilter
        ) {
          return false
        }
      }

      if (
        temperatureFilter !== 'all' &&
        currentTemperature !== temperatureFilter
      ) {
        return false
      }

      if (
        responsibleFilter === 'unassigned' &&
        conversation.assignedUserId
      ) {
        return false
      }

      if (
        responsibleFilter !== 'all' &&
        responsibleFilter !== 'unassigned' &&
        conversation.assignedUserId !== responsibleFilter
      ) {
        return false
      }

      if (!normalizedSearch) {
        return true
      }

      const contactName =
        normalizeText(conversation.contact.name)

      const phone =
        normalizeText(conversation.contact.phone)

      const lastMessage =
        normalizeText(
          conversation.lastMessage?.text || ''
        )

      return (
        contactName.includes(normalizedSearch) ||
        phone.includes(normalizedSearch) ||
        lastMessage.includes(normalizedSearch)
      )
    })
  }, [
    conversations,
    search,
    inboxFilters,
    registrationFilter,
    qualificationFilter,
    kanbanStageFilter,
    temperatureFilter,
    responsibleFilter,
    userProfile?.id,
    attendantById,
    crmClientsByContactId,
  ])

  // Consulta sob demanda, exclusivamente a conversa cujo avatar foi clicado.
  // Não altera o fluxo de abertura, os filtros, a timeline ou o estado do inbox.
  const handleAtualizarAvatar = async (conversation: WhatsAppConversation) => {
    if (avatarAtualizandoRef.current || loading) return
    if (!conversation.instanceId || conversation.instanceActive === false || conversation.status === 'encerrada') {
      toast.info('A conexão desta conversa está inativa ou encerrada.')
      return
    }

    avatarAtualizandoRef.current = conversation.contact.id
    setAvatarAtualizandoId(conversation.contact.id)
    try {
      const { data, error } = await supabase.functions.invoke('dapi-refresh-avatars', {
        body: { conversationIds: [conversation.id] },
      })
      if (error || !data || data.success !== true) {
        console.error('Atualização individual de avatar:', error || data)
        toast.error(data?.error || 'Não foi possível consultar a fotografia na DAPI.')
        return
      }

      const resultado = data as {
        atualizados?: number
        inalterados?: number
        semFoto?: number
        falhas?: number
        ignorados?: number
        avatares?: Array<{ contatoId: string; avatarUrl: string }>
      }
      for (const avatar of resultado.avatares || []) {
        if (avatar.contatoId && avatar.avatarUrl) {
          setAvataresAtualizados(anterior => ({
            ...anterior,
            [avatar.contatoId]: avatar.avatarUrl,
          }))
        }
      }
      if (resultado.atualizados) {
        toast.success('A DAPI retornou um novo endereço de fotografia para este contato.')
      } else if (resultado.inalterados) {
        toast.info('A DAPI retornou o mesmo endereço de fotografia. A imagem pode estar em cache no provedor.')
      } else if (resultado.semFoto) {
        toast.info('A DAPI não disponibilizou fotografia para este contato.')
      } else if (resultado.ignorados) {
        toast.warning('Esta conversa não está disponível para atualização de avatar.')
      } else {
        toast.error('A consulta à DAPI falhou. A fotografia anterior foi preservada.')
      }
    } catch (error) {
      console.error('Erro na atualização individual de avatar:', error)
      toast.error('Erro ao atualizar a fotografia do contato.')
    } finally {
      avatarAtualizandoRef.current = null
      setAvatarAtualizandoId(null)
    }
  }

  const dateFilteredCommitments = useMemo(() => {
    if (!commitmentDateStart && !commitmentDateEnd) {
      return agenda.todos
    }

    const inicioPeriodo = commitmentDateStart
      ? new Date(`${commitmentDateStart}T00:00:00`)
      : null

    const fimPeriodo = commitmentDateEnd
      ? new Date(`${commitmentDateEnd}T23:59:59.999`)
      : null

    return agenda.todos.filter(commitment => {
      const dataCompromisso = new Date(commitment.inicioEm)

      if (Number.isNaN(dataCompromisso.getTime())) {
        return false
      }

      if (inicioPeriodo && dataCompromisso < inicioPeriodo) {
        return false
      }

      if (fimPeriodo && dataCompromisso > fimPeriodo) {
        return false
      }

      return true
    })
  }, [agenda.todos, commitmentDateStart, commitmentDateEnd])

  const commitmentCounts = useMemo(() => {
    return {
      total: dateFilteredCommitments.length,
      overdue: dateFilteredCommitments.filter(item => item.situacao === 'ATRASADO').length,
      today: dateFilteredCommitments.filter(item => item.situacao === 'HOJE').length,
      upcoming: dateFilteredCommitments.filter(item => item.situacao === 'PROXIMO').length,
    }
  }, [dateFilteredCommitments])

  const commitmentsByFilter = useMemo(() => {
    if (commitmentFilter === 'overdue') {
      return dateFilteredCommitments.filter(item => item.situacao === 'ATRASADO')
    }

    if (commitmentFilter === 'today') {
      return dateFilteredCommitments.filter(item => item.situacao === 'HOJE')
    }

    if (commitmentFilter === 'upcoming') {
      return dateFilteredCommitments.filter(item => item.situacao === 'PROXIMO')
    }

    return dateFilteredCommitments
  }, [commitmentFilter, dateFilteredCommitments])

  const filteredCommitments = useMemo(() => {
    const normalizedSearch = normalizeText(search)
    if (!normalizedSearch) return commitmentsByFilter

    return commitmentsByFilter.filter(commitment => {
      return (
        normalizeText(commitment.contactName).includes(normalizedSearch) ||
        normalizeText(commitment.contactPhone || '').includes(normalizedSearch) ||
        normalizeText(commitment.titulo).includes(normalizedSearch) ||
        normalizeText(commitment.descricao || '').includes(normalizedSearch) ||
        normalizeText(commitment.categoria).includes(normalizedSearch)
      )
    })
  }, [commitmentsByFilter, search])

  const groupedCommitments = useMemo(() => {
    if (commitmentFilter !== 'all') return null

    return {
      atrasados: filteredCommitments.filter(item => item.situacao === 'ATRASADO'),
      hoje: filteredCommitments.filter(item => item.situacao === 'HOJE'),
      proximos: filteredCommitments.filter(item => item.situacao === 'PROXIMO'),
    }
  }, [commitmentFilter, filteredCommitments])

  const activeAdvancedFilters =
    Number(registrationFilter !== 'all') +
    Number(qualificationFilter !== 'all') +
    Number(kanbanStageFilter !== 'all') +
    Number(temperatureFilter !== 'all') +
    Number(responsibleFilter !== 'all')

  const hasAdvancedFilters = activeAdvancedFilters > 0
  const activeCommitmentFilters = Number(Boolean(commitmentDateStart || commitmentDateEnd))
  const currentFilterCount = viewMode === 'conversations' ? activeAdvancedFilters : activeCommitmentFilters
  const currentFiltersOpen = viewMode === 'conversations' ? filtersOpen : commitmentFiltersOpen

  const clearAdvancedFilters = () => {
    setRegistrationFilter('all')
    setQualificationFilter('all')
    setKanbanStageFilter('all')
    setTemperatureFilter('all')
    setResponsibleFilter('all')
  }

  const changeViewMode = (mode: ViewMode) => {
    setBirthdaysOpen(false)
    setViewMode(mode)
    setSearch('')
  }

  const handleOpenConversation = (conversationId: string) => {
    setBirthdaysOpen(false)
    setViewMode('conversations')
    setSearch('')
    onSelect(conversationId)
  }
return (
  <>
    <aside className="flex h-full w-full min-w-0 flex-col bg-white">
      <div className="shrink-0 border-b bg-white">
        <div className="px-3 pb-3 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                {birthdaysOpen ? 'Aniversariantes' : viewMode === 'conversations' ? 'Conversas' : 'Compromissos'}
              </h2>

              <p className="mt-0.5 text-[11px] text-slate-400">
                {birthdaysOpen ? `${visibleBirthdays.length} aniversariantes` : viewMode === 'conversations'
                  ? filteredConversations.length === 1
                    ? '1 conversa'
                    : `${filteredConversations.length} conversas`
                  : commitmentCounts.total === 1
                    ? '1 compromisso'
                    : `${commitmentCounts.total} compromissos`}
              </p>
            </div>
<div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                title="Visualização Kanban"
                onClick={() => navigate('/whatsapp/kanban')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
              >
                <Columns3 size={16} />
              </button>

              <button
                type="button"
                title={viewMode === 'conversations' ? 'Visualizar compromissos' : 'Voltar para conversas'}
                aria-label={viewMode === 'conversations' ? 'Visualizar compromissos' : 'Voltar para conversas'}
                onClick={() => changeViewMode(viewMode === 'conversations' ? 'commitments' : 'conversations')}
                className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  viewMode === 'commitments'
                    ? 'border-blue-200 bg-blue-50 text-blue-600'
                    : 'border-slate-200 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                {viewMode === 'conversations' ? <CalendarDays size={16} /> : <MessagesSquare size={16} />}

                {viewMode === 'conversations' && agenda.atrasados.length > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[9px] font-bold text-white">
                    {agenda.atrasados.length > 99 ? '99+' : agenda.atrasados.length}
                  </span>
                )}
              </button>

                <button
                  type="button"
                  title={viewMode === 'conversations' ? 'Filtros de conversas' : 'Filtrar compromissos por período'}
                  aria-label={viewMode === 'conversations' ? 'Filtros de conversas' : 'Filtrar compromissos por período'}
                  aria-expanded={currentFiltersOpen}
                  onClick={() => viewMode === 'conversations'
                    ? setFiltersOpen(current => !current)
                    : setCommitmentFiltersOpen(current => !current)}
                  className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                    currentFiltersOpen || currentFilterCount > 0
                      ? 'border-blue-200 bg-blue-50 text-blue-600'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                  }`}
                >
                  <SlidersHorizontal size={16} />

                  {currentFilterCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-blue-600 px-1 text-[9px] font-bold text-white">
                      {currentFilterCount}
                    </span>
                  )}
                </button>
            </div>
          </div>

          {viewMode === 'commitments' && (
            <button
              type="button"
              onClick={() => changeViewMode('conversations')}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-600 transition hover:text-blue-700"
            >
              <ArrowLeft size={13} />
              Voltar para conversas
            </button>
          )}

            <div className="relative mt-3">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />

            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder={birthdaysOpen ? 'Pesquisar aniversariante...' : viewMode === 'conversations' ? 'Pesquisar conversa...' : 'Pesquisar compromisso...'}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-9 text-xs text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-50"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                title="Limpar pesquisa"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {viewMode === 'conversations' ? (
          <>
            <div className="flex items-start gap-2 px-3 pb-3">
              <details className="group min-w-0 flex-1 rounded-lg border border-slate-200 bg-white">
                <summary
                  className="flex min-h-9 cursor-pointer list-none items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 [&::-webkit-details-marker]:hidden"
                  title="Selecionar grupos de conversas"
                >
                  <Filter size={14} className="shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate">
                    {INBOX_FILTER_OPTIONS.filter(option => inboxFilters.includes(option.value)).map(option => option.label).join(' + ')}
                  </span>
                  <ChevronDown size={14} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <fieldset className="space-y-1 border-t border-slate-100 p-2">
                  <legend className="sr-only">Grupos de conversas</legend>
                  {INBOX_FILTER_OPTIONS.map(option => (
                    <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-slate-700 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={inboxFilters.includes(option.value)}
                        onChange={() => setInboxFilters(current => toggleInboxFilter(current, option.value))}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600"
                      />
                      {option.value === 'all' ? <Inbox size={14} /> : option.value === 'mine' ? <UserRound size={14} /> : option.value === 'unassigned' ? <UsersRound size={14} /> : <Archive size={14} />}
                      <span>{option.label}</span>
                    </label>
                  ))}
                  <p className="px-2 pb-1 text-[10px] text-slate-400">Todas inclui as abertas. Combine com Encerradas para ver também as inativas.</p>
                </fieldset>
              </details>
              <button type="button" aria-pressed={birthdaysOpen}
                onClick={() => { setBirthdaysOpen(current => !current); setSearch('') }}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${birthdaysOpen ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                <Cake size={15} /> Aniversariantes
              </button>
            </div>
            {birthdaysOpen && <div className="flex gap-1 px-3 pb-3">
              {([{value:'hoje',label:'Hoje'},{value:'sete',label:'7 dias'},{value:'mes',label:'Mês'}] as const).map(period => <button key={period.value} type="button" aria-pressed={birthdayPeriod === period.value} onClick={() => setBirthdayPeriod(period.value)} className={`flex-1 rounded-md border px-2 py-2 text-xs ${birthdayPeriod === period.value ? 'border-blue-200 bg-blue-50 font-semibold text-blue-700' : 'border-slate-200 text-slate-600'}`}>{period.label}</button>)}
            </div>}


            {!birthdaysOpen && filtersOpen && (
              <AdvancedFilters
                registration={registrationFilter}
                qualification={qualificationFilter}
                kanbanStage={kanbanStageFilter}
                temperature={temperatureFilter}
                responsible={responsibleFilter}
                attendants={attendants}
                attendantsLoading={attendantsLoading}
                onRegistrationChange={setRegistrationFilter}
                onQualificationChange={setQualificationFilter}
                onKanbanStageChange={setKanbanStageFilter}
                onTemperatureChange={setTemperatureFilter}
                onResponsibleChange={setResponsibleFilter}
                onClear={clearAdvancedFilters}
                onClose={() => setFiltersOpen(false)}
              />
            )}

            {!birthdaysOpen && hasAdvancedFilters && !filtersOpen && (
              <div className="flex items-center gap-1.5 border-t border-slate-100 px-3 py-2">
                <Filter size={11} className="shrink-0 text-blue-500" />

                <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-blue-600">
                  {activeAdvancedFilters === 1 ? '1 filtro ativo' : `${activeAdvancedFilters} filtros ativos`}
                </span>

                <button type="button" onClick={clearAdvancedFilters} className="text-[10px] font-medium text-slate-400 transition hover:text-slate-700">
                  Limpar
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <CommitmentTabs
              active={commitmentFilter}
              total={commitmentCounts.total}
              overdue={commitmentCounts.overdue}
              today={commitmentCounts.today}
              upcoming={commitmentCounts.upcoming}
              onChange={setCommitmentFilter}
            />

            {commitmentFiltersOpen && (
            <div className="border-t border-slate-100 bg-slate-50/60 px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  Período
                </span>

                {(commitmentDateStart || commitmentDateEnd) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCommitmentDateStart('')
                      setCommitmentDateEnd('')
                    }}
                    className="text-[9px] font-semibold text-blue-600 transition hover:text-blue-700"
                  >
                    Limpar
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-[9px] font-medium text-slate-400">
                    De
                  </label>

                  <input
                    type="date"
                    value={commitmentDateStart}
                    onChange={event => setCommitmentDateStart(event.target.value)}
                    max={commitmentDateEnd || undefined}
                    className="h-8 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-[10px] text-slate-600 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-50"
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-[9px] font-medium text-slate-400">
                    Até
                  </label>

                  <input
                    type="date"
                    value={commitmentDateEnd}
                    onChange={event => setCommitmentDateEnd(event.target.value)}
                    min={commitmentDateStart || undefined}
                    className="h-8 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-[10px] text-slate-600 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-50"
                  />
                </div>
              </div>
            </div>
            )}
            {!commitmentFiltersOpen && activeCommitmentFilters > 0 && (
              <div className="flex items-center gap-1.5 border-t border-slate-100 px-3 py-2">
                <Filter size={11} className="shrink-0 text-blue-500" />
                <button type="button" onClick={() => setCommitmentFiltersOpen(true)} className="min-w-0 flex-1 truncate text-left text-[10px] font-medium text-blue-600">Período filtrado</button>
                <button type="button" onClick={() => { setCommitmentDateStart(''); setCommitmentDateEnd('') }} className="text-[10px] font-medium text-slate-400 hover:text-slate-700">Limpar</button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {birthdaysOpen ? (
          birthdaysLoading ? <p className="p-4 text-xs text-slate-500">Carregando aniversariantes...</p> :
          birthdaysError ? <div role="alert" className="space-y-2 p-4 text-xs text-slate-600"><p>Não foi possível consultar os aniversariantes.</p><button type="button" className="text-blue-600" onClick={() => setBirthdayRetry(n => n + 1)}>Tentar novamente</button></div> :
          visibleBirthdays.length === 0 ? <p className="p-4 text-xs text-slate-500">Nenhum aniversariante encontrado neste período.</p> :
          visibleBirthdays.map(item => {
            const matches = conversations.filter(c => c.contact.clienteId === item.cliente_id && c.contact.clienteTipo === 'PESSOA' || Boolean(item.contato_id && c.contact.id === item.contato_id))
            const existing = matches.find(c => c.status !== 'encerrada' && c.instanceActive !== false && c.instanceId) ?? matches[0]
            const phone = item.telefone ?? existing?.contact.phone
            const canOpen = Boolean(existing || (phone && onStartBirthdayConversation))
            const hoje = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
            return <button key={item.cliente_id} type="button" disabled={!canOpen}
              onClick={() => { if (existing) handleOpenConversation(existing.id); else if (phone) onStartBirthdayConversation?.(item.nome, phone) }}
              className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-3 text-left hover:bg-blue-50 disabled:cursor-default disabled:hover:bg-white">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600"><Cake size={18}/></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800">{item.nome}</span><span className="block text-[11px] text-slate-500">{existing ? 'Abrir conversa' : phone && onStartBirthdayConversation ? 'Iniciar conversa' : 'Sem conversa disponível'}</span></span>
              <span className="shrink-0 text-xs font-semibold text-blue-600">{item.aniversario === hoje ? 'Hoje · ' : ''}{item.aniversario.slice(8,10)}/{item.aniversario.slice(5,7)}</span>
            </button>
          })
        ) : viewMode === 'conversations' ? (
          loading && conversations.length === 0 ? (
            <ConversationListLoading />
          ) : error && conversations.length === 0 ? (
            <div className="space-y-3 p-4 text-sm text-slate-600" role="alert">
              <p>Não foi possível carregar as conversas.</p>
              <button type="button" onClick={onRetry} className="rounded-md border border-slate-200 px-3 py-2 text-blue-600 hover:bg-slate-50">
                Tentar novamente
              </button>
            </div>
          ) : filteredConversations.length === 0 ? (
            <EmptyState hasSearch={Boolean(search.trim())} />
          ) : (
            filteredConversations.map(conversation => {
            const assignedTo = conversation.assignedUserId
              ? attendantById.get(conversation.assignedUserId)?.name
              : undefined

            const crmClient = crmClientsByContactId.get(conversation.contact.id)

            const temperature =
              crmClient?.temperatura === 'FRIO'
                ? 'Frio'
                : crmClient?.temperatura === 'MORNO'
                  ? 'Morno'
                  : crmClient?.temperatura === 'QUENTE'
                    ? 'Quente'
                    : undefined

            const kanbanStage =
              crmClient?.classificacao === 'LEAD'
                ? conversation.etapaKanban
                : undefined

            return (
              <div
                key={conversation.id}
                className={novasTransferencias.has(conversation.id)
                  ? 'border-l-[3px] border-blue-500 bg-blue-50/40'
                  : undefined}
              >
                {novasTransferencias.has(conversation.id) && (
                  <div className="flex items-center gap-1.5 px-3 pt-2 text-[10px] font-semibold text-blue-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    Novo atendimento recebido
                  </div>
                )}
                <ConversationItem
                conversation={avataresAtualizados[conversation.contact.id]
                  ? { ...conversation, contact: { ...conversation.contact, avatar: avataresAtualizados[conversation.contact.id] } }
                  : conversation}
                selected={conversation.id === selectedId}
                nextCommitment={agenda.proximoPorConversa[conversation.id]}
                onCommitmentClick={handleAbrirCompromisso}
                assignedTo={assignedTo}
                crmContext={{
                  isCliente: Boolean(crmClient),
                  temperature,
                  kanbanStage,
                }}
                onClick={() => onSelect(conversation.id)}
                onAvatarRefresh={() => void handleAtualizarAvatar(conversation)}
                avatarRefreshing={avatarAtualizandoId === conversation.contact.id}
                avatarRefreshDisabled={Boolean(avatarAtualizandoId) || conversation.instanceActive === false || conversation.status === 'encerrada'}
                />
              </div>
            )
          })
          )
        ) : agendaLoading ? (
          <CommitmentListLoading />
        ) : agendaError ? (
          <CommitmentError message={agendaError} />
        ) : filteredCommitments.length === 0 ? (
          <CommitmentEmptyState hasSearch={Boolean(search.trim())} filter={commitmentFilter} />
        ) : groupedCommitments ? (
          <div className="pb-2">
            <CommitmentGroup
              title="Atrasados"
              items={groupedCommitments.atrasados}
              variant="overdue"
              onOpenConversation={handleOpenConversation}
            />

            <CommitmentGroup
              title="Hoje"
              items={groupedCommitments.hoje}
              variant="today"
              onOpenConversation={handleOpenConversation}
            />

            <CommitmentGroup
              title="Próximos"
              items={groupedCommitments.proximos}
              variant="upcoming"
              onOpenConversation={handleOpenConversation}
            />
          </div>
        ) : (
          <div className="pb-2">
            {filteredCommitments.map(commitment => (
              <CommitmentItem key={commitment.id} commitment={commitment} onOpenConversation={handleOpenConversation} />
            ))}
          </div>
        )}
      </div>

      {viewMode === 'commitments' && (
        <div className="shrink-0 border-t border-slate-100 bg-white p-2.5">
          <button
            type="button"
            onClick={() => navigate('/whatsapp/agenda')}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
          >
            Abrir agenda completa
            <ChevronRight size={13} />
          </button>
        </div>
      )}
    </aside>

    <ModalCompromisso
      aberto={modalCompromissoAberto}
      compromisso={compromissoSelecionado}
      salvando={salvandoCompromisso}
      onClose={handleFecharCompromisso}
      onConcluir={handleConcluirCompromisso}
      onReagendar={handleReagendarCompromisso}
      onEditar={handleEditarCompromisso}
      onCancelar={handleCancelarCompromisso}
    />
  </>
)
}

function CommitmentTabs({
  active,
  total,
  overdue,
  today,
  upcoming,
  onChange,
}: {
  active: CommitmentFilter
  total: number
  overdue: number
  today: number
  upcoming: number
  onChange: (filter: CommitmentFilter) => void
}) {
  return (
    <div className="flex border-t border-slate-100 px-1">
      <CommitmentTab active={active === 'all'} label="Todos" count={total} onClick={() => onChange('all')} />
      <CommitmentTab active={active === 'overdue'} label="Atrasados" count={overdue} danger={overdue > 0} onClick={() => onChange('overdue')} />
      <CommitmentTab active={active === 'today'} label="Hoje" count={today} onClick={() => onChange('today')} />
      <CommitmentTab active={active === 'upcoming'} label="Próximos" count={upcoming} onClick={() => onChange('upcoming')} />
    </div>
  )
}

function CommitmentTab({
  active,
  label,
  count,
  danger = false,
  onClick,
}: {
  active: boolean
  label: string
  count: number
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex min-w-0 flex-1 items-center justify-center gap-1 px-1 py-2.5 text-[10px] font-medium transition ${
        active ? (danger ? 'text-red-600' : 'text-blue-600') : 'text-slate-400 hover:text-slate-700'
      }`}
    >
      <span className="truncate">{label}</span>

      <span
        className={`flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[8px] font-semibold ${
          active
            ? danger
              ? 'bg-red-50 text-red-600'
              : 'bg-blue-50 text-blue-600'
            : danger && count > 0
              ? 'bg-red-50 text-red-500'
              : 'bg-slate-100 text-slate-400'
        }`}
      >
        {count > 99 ? '99+' : count}
      </span>

      {active && <span className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full ${danger ? 'bg-red-500' : 'bg-blue-500'}`} />}
    </button>
  )
}

function CommitmentGroup({
  title,
  items,
  variant,
  onOpenConversation,
}: {
  title: string
  items: WhatsAppAgendaCommitment[]
  variant: 'overdue' | 'today' | 'upcoming'
  onOpenConversation: (conversationId: string) => void
}) {
  if (items.length === 0) return null

  const titleStyle =
    variant === 'overdue'
      ? 'text-red-500'
      : variant === 'today'
        ? 'text-blue-600'
        : 'text-slate-500'

  return (
    <section>
      <div className="sticky top-0 z-[1] flex items-center justify-between border-b border-slate-100 bg-slate-50/95 px-3 py-2 backdrop-blur-sm">
        <span className={`text-[9px] font-bold uppercase tracking-[0.12em] ${titleStyle}`}>{title}</span>
        <span className="text-[9px] font-medium text-slate-400">{items.length}</span>
      </div>

      {items.map(commitment => (
        <CommitmentItem key={commitment.id} commitment={commitment} onOpenConversation={onOpenConversation} />
      ))}
    </section>
  )
}

function CommitmentItem({
  commitment,
  onOpenConversation,
}: {
  commitment: WhatsAppAgendaCommitment
  onOpenConversation: (conversationId: string) => void
}) {
  const overdue = commitment.situacao === 'ATRASADO'

  return (
    <div className="border-b border-slate-100 bg-white px-3 py-3 transition hover:bg-slate-50">
      <div className="flex items-start gap-2.5">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
            overdue ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'
          }`}
        >
          {getInitials(commitment.contactName)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">
              {commitment.contactName}
            </span>

            <span className={`shrink-0 text-[10px] font-semibold ${overdue ? 'text-red-500' : 'text-slate-500'}`}>
              {formatCommitmentWhen(commitment)}
            </span>
          </div>

          <p className="mt-0.5 truncate text-[11px] font-medium text-slate-600">{commitment.titulo}</p>

          <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2">
            <span className="min-w-0 truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
              {formatCategory(commitment.categoria)}
            </span>

            <button
              type="button"
              onClick={() => onOpenConversation(commitment.conversationId)}
              className="flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-blue-600 transition hover:text-blue-700"
            >
              Abrir conversa
              <ChevronRight size={11} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function AdvancedFilters({
  registration,
  qualification,
  kanbanStage,
  temperature,
  responsible,
  attendants,
  attendantsLoading,
  onRegistrationChange,
  onQualificationChange,
  onKanbanStageChange,
  onTemperatureChange,
  onResponsibleChange,
  onClear,
  onClose,
}: {
  registration: RegistrationFilter
  qualification: QualificationFilter
  kanbanStage: KanbanStageFilter
  temperature: TemperatureFilter
  responsible: ResponsibleFilter
  attendants: WhatsAppAttendant[]
  attendantsLoading: boolean
  onRegistrationChange: (value: RegistrationFilter) => void
  onQualificationChange: (value: QualificationFilter) => void
  onKanbanStageChange: (value: KanbanStageFilter) => void
  onTemperatureChange: (value: TemperatureFilter) => void
  onResponsibleChange: (value: ResponsibleFilter) => void
  onClear: () => void
  onClose: () => void
}) {
  return (
    <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-3">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Filter size={13} className="text-slate-500" />
          <span className="text-xs font-semibold text-slate-700">Filtros</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200 hover:text-slate-600"
        >
          <X size={13} />
        </button>
      </div>

      <div className="space-y-3">
        <FilterSelect
          label="Cadastro"
          value={registration}
          options={['all', 'client', 'non_client']}
          labels={{
            all: 'Todos',
            client: 'Cliente',
            non_client: 'Não Cliente',
          }}
          onChange={value => onRegistrationChange(value as RegistrationFilter)}
        />

        <FilterSelect
          label="Qualificação"
          value={qualification}
          options={['all', 'NAO_QUALIFICADO', 'LEAD']}
          labels={{
            all: 'Todas',
            NAO_QUALIFICADO: 'Não qualificado',
            LEAD: 'Lead',
          }}
          onChange={value => onQualificationChange(value as QualificationFilter)}
        />

        <FilterSelect
          label="Etapa do Kanban"
          value={kanbanStage}
          options={[
            'all',
            'prospeccao',
            'negociacao',
            'fechamento',
            'pos_venda',
            'perdido',
            'assistencia',
            'sinistro',
          ]}
          labels={{
            all: 'Todas',
            prospeccao: 'Prospecção',
            negociacao: 'Negociação',
            fechamento: 'Fechamento',
            pos_venda: 'Pós-venda',
            perdido: 'Perdido',
            assistencia: 'Assistência',
            sinistro: 'Sinistro',
          }}
          onChange={value => onKanbanStageChange(value as KanbanStageFilter)}
        />

        <FilterSelect
          label="Temperatura"
          value={temperature}
          options={['all', 'Frio', 'Morno', 'Quente']}
          labels={{
            all: 'Todas',
            Frio: '❄ Frio',
            Morno: '◐ Morno',
            Quente: '🔥 Quente',
          }}
          onChange={value => onTemperatureChange(value as TemperatureFilter)}
        />

        <FilterSelect
          label="Responsável"
          value={responsible}
          options={['all', 'unassigned', ...attendants.map(attendant => attendant.id)]}
          labels={{
            all: 'Todos',
            unassigned: 'Não atribuído',
            ...Object.fromEntries(
              attendants.map(attendant => [attendant.id, attendant.name])
            ),
          }}
          onChange={value => onResponsibleChange(value as ResponsibleFilter)}
          disabled={attendantsLoading}
        />
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
        <button
          type="button"
          onClick={onClear}
          className="text-[11px] font-medium text-slate-500 transition hover:text-slate-800"
        >
          Limpar filtros
        </button>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md bg-slate-800 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-700"
        >
          Concluir
        </button>
      </div>
    </div>
  )
}

function FilterSelect({
  label,
  value,
  options,
  labels,
  onChange,
  disabled = false,
}: {
  label: string
  value: string
  options: string[]
  labels: Record<string, string>
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div>
      <label className="mb-1 block text-[10px] font-medium text-slate-500">{label}</label>

      <div className="relative">
        <select
          value={value}
          onChange={event => onChange(event.target.value)}
          disabled={disabled}
          className="h-8 w-full appearance-none rounded-md border border-slate-200 bg-white px-2.5 pr-8 text-[11px] text-slate-700 outline-none transition focus:border-blue-300 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          {options.map(option => (
            <option key={option} value={option}>
              {labels[option]}
            </option>
          ))}
        </select>

        <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
      </div>
    </div>
  )
}

function ConversationListLoading() {
  return (
    <div className="space-y-1 p-3">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex animate-pulse gap-3 rounded-lg px-1 py-3">
          <div className="h-11 w-11 shrink-0 rounded-full bg-slate-200" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <div className="h-3 w-28 rounded bg-slate-200" />
              <div className="h-2.5 w-8 rounded bg-slate-100" />
            </div>

            <div className="mt-2 h-2.5 w-full rounded bg-slate-100" />

            <div className="mt-2 flex gap-1.5">
              <div className="h-4 w-12 rounded bg-slate-100" />
              <div className="h-4 w-14 rounded bg-slate-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function CommitmentListLoading() {
  return (
    <div className="p-3">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex animate-pulse gap-2.5 border-b border-slate-100 py-3">
          <div className="h-9 w-9 shrink-0 rounded-full bg-slate-200" />

          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-3">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="h-2.5 w-14 rounded bg-slate-100" />
            </div>

            <div className="mt-2 h-2.5 w-36 rounded bg-slate-100" />

            <div className="mt-2 flex justify-between">
              <div className="h-4 w-16 rounded bg-slate-100" />
              <div className="h-3 w-20 rounded bg-slate-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function EmptyState({ hasSearch }: { hasSearch: boolean }) {
  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        {hasSearch ? <Search size={18} /> : <Inbox size={18} />}
      </div>

      <p className="mt-3 text-sm font-medium text-slate-600">
        {hasSearch ? 'Nenhuma conversa encontrada' : 'Nenhuma conversa'}
      </p>

      <p className="mt-1 max-w-[200px] text-[11px] leading-4 text-slate-400">
        {hasSearch
          ? 'Tente pesquisar por outro nome, telefone ou conteúdo da mensagem.'
          : 'As conversas do WhatsApp aparecerão aqui.'}
      </p>
    </div>
  )
}

function CommitmentEmptyState({ hasSearch, filter }: { hasSearch: boolean; filter: CommitmentFilter }) {
  const message = hasSearch
    ? 'Nenhum compromisso encontrado'
    : filter === 'overdue'
      ? 'Nenhum compromisso atrasado'
      : filter === 'today'
        ? 'Nenhum compromisso para hoje'
        : filter === 'upcoming'
          ? 'Nenhum próximo compromisso'
          : 'Nenhum compromisso'

  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        {hasSearch ? <Search size={18} /> : <CalendarDays size={18} />}
      </div>

      <p className="mt-3 text-sm font-medium text-slate-600">{message}</p>

      <p className="mt-1 max-w-[210px] text-[11px] leading-4 text-slate-400">
        {hasSearch
          ? 'Tente pesquisar por outro cliente, título ou categoria.'
          : 'Os compromissos relacionados às conversas aparecerão aqui.'}
      </p>
    </div>
  )
}

function CommitmentError({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-400">
        <CalendarDays size={18} />
      </div>

      <p className="mt-3 text-sm font-medium text-slate-600">Agenda indisponível</p>
      <p className="mt-1 max-w-[210px] text-[11px] leading-4 text-slate-400">{message}</p>
    </div>
  )
}

function formatCommitmentWhen(commitment: WhatsAppAgendaCommitment) {
  const date = new Date(commitment.inicioEm)
  if (Number.isNaN(date.getTime())) return ''

  const time = commitment.diaInteiro
    ? 'Dia inteiro'
    : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  if (commitment.situacao === 'ATRASADO') {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const commitmentDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    if (commitmentDay.getTime() === yesterday.getTime()) {
      return commitment.diaInteiro ? 'Ontem' : `Ontem ${time}`
    }

    const formattedDate = date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    return commitment.diaInteiro ? formattedDate : `${formattedDate} ${time}`
  }

  if (commitment.situacao === 'HOJE') {
    return commitment.diaInteiro ? 'Hoje' : time
  }

  const now = new Date()
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  tomorrow.setDate(tomorrow.getDate() + 1)

  const commitmentDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  if (commitmentDay.getTime() === tomorrow.getTime()) {
    return commitment.diaInteiro ? 'Amanhã' : `Amanhã ${time}`
  }

  const formattedDate = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  return commitment.diaInteiro ? formattedDate : `${formattedDate} ${time}`
}

function formatCategory(category: string) {
  if (!category) return 'Compromisso'

  return category
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, character => character.toUpperCase())
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase()
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}