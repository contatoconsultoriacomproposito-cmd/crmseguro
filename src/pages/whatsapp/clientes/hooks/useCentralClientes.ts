
import {
  type AcessoClientes,
  podeCliente,
} from './useAcessoClientes'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import {
  atualizarKanbanCliente,
  buscarClientesCentral,
  buscarClientesKanban,
  buscarProdutosDisponiveisCentral,
  buscarResponsaveisCentral,
  buscarResumoCentral,
  excluirClienteCentral,
  tornarClienteLead,
  transferirResponsavelCentral,
} from '../services/centralClientesService'

import {
  FILTROS_INICIAIS,
  type CentralClientesFiltros,
  type CentralClientesPaginacao,
  type CentralClientesResumo,
  type ClienteCentral,
  type ClienteKanbanStage,
  type ClienteProdutoResumo,
  type ResponsavelCentral,
  type VisualizacaoCentral,
} from '../types/centralClientes'

const DEBOUNCE_BUSCA_MS = 400
const MIN_CARACTERES_BUSCA = 3

const PAGINACAO_INICIAL: CentralClientesPaginacao = {
  pagina: 1,
  porPagina: 20,
  total: 0,
  totalPaginas: 1,
}

const RESUMO_INICIAL: CentralClientesResumo = {
  total: 0,
  pessoas: 0,
  empresas: 0,
  leads: 0,
  semCompromisso: 0,
}

export function useCentralClientes(
  acesso: AcessoClientes | null
) {
  const [visualizacao, setVisualizacao] =
    useState<VisualizacaoCentral>('LISTA')

  const [filtros, setFiltros] =
    useState<CentralClientesFiltros>(FILTROS_INICIAIS)

  // O campo conserva exatamente o que foi digitado. Apenas a consulta
  // recebe o texto normalizado, depois de uma pausa na digitação.
  const [buscaDigitada, setBuscaDigitada] = useState('')
  const [pagina, setPagina] = useState(1)

  useEffect(() => {
    const termo = buscaDigitada.trim()
    const busca = termo.length >= MIN_CARACTERES_BUSCA ? termo : ''
    if (busca === filtros.busca) return

    const aplicar = () => {
      setFiltros(atual => atual.busca === busca ? atual : { ...atual, busca })
      setPagina(1)
    }

    // Limpar o campo (ou voltar para menos de três caracteres) remove
    // a pesquisa anterior, sem pesquisar por um termo curto.
    if (!busca) {
      aplicar()
      return
    }

    const timeout = window.setTimeout(aplicar, DEBOUNCE_BUSCA_MS)
    return () => window.clearTimeout(timeout)
  }, [buscaDigitada, filtros.busca])

  const [clientes, setClientes] =
    useState<ClienteCentral[]>([])

  const [clientesKanban, setClientesKanban] =
    useState<ClienteCentral[]>([])

  const [resumo, setResumo] =
    useState<CentralClientesResumo>(RESUMO_INICIAL)

  const [paginacao, setPaginacao] =
    useState<CentralClientesPaginacao>(PAGINACAO_INICIAL)

  const [responsaveis, setResponsaveis] =
    useState<ResponsavelCentral[]>([])

  // Produtos disponíveis para o filtro múltiplo.
  const [produtosDisponiveis, setProdutosDisponiveis] =
    useState<ClienteProdutoResumo[]>([])

  const [loading, setLoading] = useState(true)

  const [loadingKanban, setLoadingKanban] =
    useState(false)

  const [error, setError] =
    useState<Error | null>(null)

  // Uma resposta só pode escrever no estado se ainda for a mais recente
  // da respectiva consulta, inclusive após recarregar ou mudar de escopo.
  const listaRequisicao = useRef(0)
  const resumoRequisicao = useRef(0)
  const responsaveisRequisicao = useRef(0)
  const produtosRequisicao = useRef(0)
  const kanbanRequisicao = useRef(0)

  /*
   * Carrega a lista de clientes respeitando
   * os filtros, permissões e paginação.
   */
  const carregarLista = useCallback(async () => {
    const requisicao = ++listaRequisicao.current
    if (!podeCliente(acesso, 'read')) {
      setClientes([])
      setPaginacao(PAGINACAO_INICIAL)
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const resultado = await buscarClientesCentral(
        filtros,
        acesso!,
        pagina,
        20
      )

      if (listaRequisicao.current !== requisicao) return
      setClientes(resultado.clientes)
      setPaginacao(resultado.paginacao)
    } catch (erro) {
      if (listaRequisicao.current !== requisicao) return
      const falha =
        erro instanceof Error
          ? erro
          : new Error('Erro ao carregar clientes.')

      setError(falha)
    } finally {
      if (listaRequisicao.current === requisicao) setLoading(false)
    }
  }, [filtros, pagina, acesso])

  /*
   * Carrega os clientes classificados
   * como Lead para o Kanban.
   */
  const carregarKanban = useCallback(async () => {
    const requisicao = ++kanbanRequisicao.current
    if (!podeCliente(acesso, 'read')) {
      setClientesKanban([])
      setLoadingKanban(false)
      return
    }

    setLoadingKanban(true)

    try {
      const resultado = await buscarClientesKanban(acesso!)
      if (kanbanRequisicao.current === requisicao) setClientesKanban(resultado)
    } catch (erro) {
      if (kanbanRequisicao.current === requisicao) {
        setError(erro instanceof Error ? erro : new Error('Erro ao carregar Kanban.'))
      }
    } finally {
      if (kanbanRequisicao.current === requisicao) setLoadingKanban(false)
    }
  }, [acesso])

  /*
   * O resumo acompanha os filtros; os responsáveis dependem apenas do
   * acesso e não precisam ser consultados de novo a cada pesquisa.
   */
  const carregarResumo = useCallback(async () => {
    const requisicao = ++resumoRequisicao.current
    if (!podeCliente(acesso, 'read')) {
      setResumo(RESUMO_INICIAL)
      return
    }

    try {
      const novoResumo = await buscarResumoCentral(filtros, acesso!)
      if (resumoRequisicao.current === requisicao) setResumo(novoResumo)
    } catch (erro) {
      if (resumoRequisicao.current !== requisicao) return
      setError(
        erro instanceof Error
          ? erro
          : new Error('Falha ao carregar resumo de clientes.')
      )
    }
  }, [filtros, acesso])

  const carregarResponsaveis = useCallback(async () => {
    const requisicao = ++responsaveisRequisicao.current
    if (!podeCliente(acesso, 'read')) {
      setResponsaveis([])
      return
    }

    try {
      const resultado = await buscarResponsaveisCentral(acesso!)
      if (responsaveisRequisicao.current === requisicao) setResponsaveis(resultado)
    } catch (erro) {
      if (responsaveisRequisicao.current !== requisicao) return
      setError(
        erro instanceof Error
          ? erro
          : new Error('Falha ao carregar responsáveis.')
      )
    }
  }, [acesso])

  /*
   * Carrega os produtos disponíveis.
   *
   * Essa consulta é independente dos
   * filtros ativos e não precisa ser
   * repetida a cada seleção.
   *
   * A consulta no service deverá respeitar
   * a corretora e o escopo de leitura.
   */
  const carregarProdutos = useCallback(async () => {
    const requisicao = ++produtosRequisicao.current
    if (!podeCliente(acesso, 'read')) {
      setProdutosDisponiveis([])
      return
    }

    try {
      const produtos =
        await buscarProdutosDisponiveisCentral(acesso!)

      if (produtosRequisicao.current === requisicao) setProdutosDisponiveis(produtos)
    } catch (erro) {
      if (produtosRequisicao.current !== requisicao) return
      setProdutosDisponiveis([])

      setError(
        erro instanceof Error
          ? erro
          : new Error(
              'Falha ao carregar produtos disponíveis.'
            )
      )
    }
  }, [acesso])

  /*
   * Recarrega os dados da Central.
   *
   * Inclui os produtos para refletir
   * eventuais alterações nos vínculos
   * dos clientes.
   */
  const recarregarAtual = useCallback(async () => {
    await Promise.all([
      carregarLista(),
      carregarResumo(),
      carregarResponsaveis(),
      carregarProdutos(),
      visualizacao === 'KANBAN'
        ? carregarKanban()
        : Promise.resolve(),
    ])
  }, [
    carregarLista,
    carregarResumo,
    carregarResponsaveis,
    carregarProdutos,
    carregarKanban,
    visualizacao,
  ])

  // Invalida as consultas anteriores assim que a nova configuração
  // é confirmada pelo React, antes dos efeitos de carregamento.
  useLayoutEffect(() => () => { listaRequisicao.current += 1 }, [carregarLista])
  useLayoutEffect(() => () => { resumoRequisicao.current += 1 }, [carregarResumo])
  useLayoutEffect(() => () => { responsaveisRequisicao.current += 1 }, [carregarResponsaveis])
  useLayoutEffect(() => () => { produtosRequisicao.current += 1 }, [carregarProdutos])
  useLayoutEffect(() => () => { kanbanRequisicao.current += 1 }, [carregarKanban, visualizacao])

  // Uma operação iniciada antes de trocar o filtro deve atualizar a
  // consulta atual quando terminar, não ressuscitar a consulta antiga.
  const recarregarRef = useRef<(() => Promise<void>) | null>(null)
  useLayoutEffect(() => {
    recarregarRef.current = recarregarAtual
    return () => { recarregarRef.current = null }
  }, [recarregarAtual])

  const recarregar = useCallback(async () => {
    await recarregarRef.current?.()
  }, [])

  /*
   * Atualização automática da lista
   * quando filtros, página ou acesso mudam.
   */
  useEffect(() => {
    void carregarLista()
  }, [carregarLista])

  useEffect(() => {
    void carregarResumo()
  }, [carregarResumo])

  useEffect(() => {
    void carregarResponsaveis()
  }, [carregarResponsaveis])

  /*
   * Produtos são carregados quando
   * o acesso de leitura é definido
   * ou alterado.
   */
  useEffect(() => {
    void carregarProdutos()
  }, [carregarProdutos])

  /*
   * Kanban só é carregado quando
   * a visualização correspondente
   * estiver ativa.
   */
  useEffect(() => {
    if (visualizacao === 'KANBAN') {
      void carregarKanban()
    }
  }, [
    visualizacao,
    carregarKanban,
  ])

  /*
   * Atualiza parcialmente os filtros
   * e retorna para a primeira página.
   */
  const atualizarFiltros = useCallback(
    (patch: Partial<CentralClientesFiltros>) => {
      setPagina(1)

      setFiltros(atual => ({
        ...atual,
        ...patch,
      }))
    },
    []
  )

  /*
   * Limpa todos os filtros,
   * incluindo produtos selecionados
   * e a opção sem produtos.
   */
  const limparFiltros = useCallback(() => {
    setBuscaDigitada('')
    setPagina(1)

    setFiltros({
      ...FILTROS_INICIAIS,
      produtoIds: [],
      semProdutos: false,
    })
  }, [])

  /*
   * Classifica o cliente como Lead.
   */
  const tornarLead = useCallback(
    async (cliente: ClienteCentral) => {
      if (!podeCliente(acesso, 'make_lead', cliente)) {
        throw new Error(
          'Sem permissão para tornar Lead.'
        )
      }

      await tornarClienteLead(cliente)
      await recarregar()
    },
    [recarregar, acesso]
  )

  /*
   * Movimenta o cliente no Kanban.
   */
  const moverKanban = useCallback(
    async (
      cliente: ClienteCentral,
      etapa: ClienteKanbanStage,
      posicao: number
    ) => {
      if (!podeCliente(acesso, 'update', cliente)) {
        throw new Error(
          'Sem permissão para mover o Kanban.'
        )
      }

      await atualizarKanbanCliente(
        cliente,
        etapa,
        posicao
      )

      setClientesKanban(atual =>
        atual.map(item =>
          item.id === cliente.id &&
          item.tipo === cliente.tipo
            ? {
                ...item,
                classificacao: 'LEAD',
                etapaKanban: etapa,
                posicaoKanban: posicao,
              }
            : item
        )
      )
    },
    [acesso]
  )

  /*
   * Transfere a responsabilidade
   * de um cliente.
   */
  const transferir = useCallback(
    async (
      cliente: ClienteCentral,
      responsavelId: string
    ) => {
      if (!podeCliente(acesso, 'transfer', cliente)) {
        throw new Error(
          'Sem permissão para transferir.'
        )
      }

      await transferirResponsavelCentral(
        cliente,
        responsavelId
      )

      await recarregar()
    },
    [recarregar, acesso]
  )

  /*
   * Exclui o cliente.
   */
  const excluir = useCallback(
    async (cliente: ClienteCentral) => {
      if (!podeCliente(acesso, 'delete', cliente)) {
        throw new Error(
          'Sem permissão para excluir.'
        )
      }

      await excluirClienteCentral(cliente)
      await recarregar()
    },
    [recarregar, acesso]
  )

  /*
   * Validação da busca global.
   */
  const tamanhoBusca = buscaDigitada.trim().length
  const buscaValida = tamanhoBusca === 0 || tamanhoBusca >= MIN_CARACTERES_BUSCA

  return {
    visualizacao,
    setVisualizacao,

    filtros,
    buscaDigitada,
    setBuscaDigitada,
    atualizarFiltros,
    limparFiltros,

    pagina,
    setPagina,

    clientes,
    clientesKanban,

    resumo,
    paginacao,

    responsaveis,
    produtosDisponiveis,

    loading,
    loadingKanban,
    error,
    buscaValida,

    recarregar,
    tornarLead,
    moverKanban,
    transferir,
    excluir,
  }
}
