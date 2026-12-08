import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react"

import { useAuth } from "../../../auth/AuthContext"
import { supabase } from "../../../lib/supabaseClient"

export type EscopoPermissao =
  | "none"
  | "own"
  | "team"
  | "assigned"
  | "tenant"
  | "all"

type PermissoesJson = Record<string, unknown>

type EstadoPermissoes = {
  permissoes: PermissoesJson
  loading: boolean
  erro: string | null
}

type StorePermissoes = {
  usuarioId: string
  tenantId: string
  estado: EstadoPermissoes
  ouvintes: Set<() => void>
  requisicao: Promise<void> | null
  ultimaConsultaEm: number
  ultimaTentativaEm: number
  removerEventos: (() => void) | null
}

const ESCOPOS_VALIDOS = new Set<EscopoPermissao>([
  "none",
  "own",
  "team",
  "assigned",
  "tenant",
  "all",
])

const stores = new Map<string, StorePermissoes>()

const ESTADO_SEM_SESSAO: EstadoPermissoes = Object.freeze({
  permissoes: {},
  loading: false,
  erro: null,
})

const ESTADO_AGUARDANDO_PERFIL: EstadoPermissoes = Object.freeze({
  permissoes: {},
  loading: true,
  erro: null,
})

const INTERVALO_MINIMO_FOCO_MS = 2000
const VALIDADE_CACHE_MONTAGEM_MS = 30000

const DEBUG = import.meta.env.DEV

// ======================================================
// UTILITÁRIOS
// ======================================================

function gerarChave(
  usuarioId: string,
  tenantId: string,
): string {
  return `${usuarioId}:${tenantId}`
}

function storeVigente(store: StorePermissoes): boolean {
  return (
    stores.get(
      gerarChave(store.usuarioId, store.tenantId),
    ) === store
  )
}

function lerCaminho(
  origem: unknown,
  caminho: string,
): unknown {
  if (!origem || typeof origem !== "object") {
    return undefined
  }

  return caminho
    .split(".")
    .filter(Boolean)
    .reduce<unknown>((valor, chave) => {
      if (!valor || typeof valor !== "object") {
        return undefined
      }

      if (
        !Object.prototype.hasOwnProperty.call(
          valor,
          chave,
        )
      ) {
        return undefined
      }

      return (valor as Record<string, unknown>)[chave]
    }, origem)
}

function normalizarEscopo(
  valor: unknown,
): EscopoPermissao {
  return (
    typeof valor === "string" &&
    ESCOPOS_VALIDOS.has(valor as EscopoPermissao)
  )
    ? (valor as EscopoPermissao)
    : "none"
}

function converterPermissoes(
  valor: unknown,
): PermissoesJson {
  if (
    !valor ||
    typeof valor !== "object" ||
    Array.isArray(valor)
  ) {
    throw new Error(
      "Formato inválido no retorno das permissões.",
    )
  }

  return valor as PermissoesJson
}

function mesmasPermissoes(
  a: PermissoesJson,
  b: PermissoesJson,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function extrairMensagemErro(
  error: unknown,
): string {
  if (error instanceof Error) {
    return error.message
  }

  if (
    error &&
    typeof error === "object" &&
    "message" in error
  ) {
    return String(error.message)
  }

  return "Não foi possível carregar as permissões."
}

// ======================================================
// DIAGNÓSTICO CONSOLIDADO
// ======================================================

function contabilizarEscopos(
  objeto: unknown,
): number {
  if (!objeto || typeof objeto !== "object") {
    return 0
  }

  return Object.values(objeto).reduce<number>(
    (total, valor) => {
      if (
        typeof valor === "string" &&
        ESCOPOS_VALIDOS.has(valor as EscopoPermissao)
      ) {
        return total + 1
      }

      if (valor && typeof valor === "object") {
        return total + contabilizarEscopos(valor)
      }

      return total
    },
    0,
  )
}

function diagnosticarPermissoes(
  permissoes: PermissoesJson,
  duracaoMs: number,
  alteradas: boolean,
  totalOuvintes: number,
) {
  if (!DEBUG) return

  const verificar = (
    recurso: string,
    acao: string,
  ) =>
    normalizarEscopo(
      lerCaminho(
        permissoes,
        `${recurso}.${acao}`,
      ),
    )

  console.log("[PERMISSOES] Carregamento concluído", {
    rpc: "crm_minhas_permissoes",
    duracaoMs: Math.round(duracaoMs),
    formatoValido: true,
    permissoesAlteradas: alteradas,
    totalEscopos: contabilizarEscopos(permissoes),
    totalOuvintes,
    cacheCompartilhado: true,
    grupos: Object.keys(permissoes),
    jsonVazio: Object.keys(permissoes).length === 0,
  })

  console.table({
    "Contatos": verificar(
      "atendimento.contatos", "read",
    ),
    "Conversas": verificar(
      "atendimento.conversas", "read",
    ),
    "Agenda": verificar(
      "atendimento.agenda", "read",
    ),
    "Tarefas": verificar(
      "atendimento.tarefas", "read",
    ),
    "Clientes": verificar(
      "operacoes.clientes", "read",
    ),
    "Propostas": verificar(
      "operacoes.propostas", "read",
    ),
    "Renovações": verificar(
      "operacoes.renovacoes", "read",
    ),
    "Comissões próprias": verificar(
      "operacoes.comissoes", "read_own",
    ),
    "Comissões completas": verificar(
      "operacoes.comissoes", "read_full",
    ),
    "Sinistros": verificar(
      "operacoes.sinistros", "read",
    ),
    "Assistências": verificar(
      "operacoes.assistencias", "read",
    ),
    "Conexões - Criar": verificar(
      "gestao.conexoes_whatsapp", "create",
    ),
    "Conexões - Desconectar": verificar(
      "gestao.conexoes_whatsapp", "disconnect",
    ),
    "Conexões - Cancelar": verificar(
      "gestao.conexoes_whatsapp", "cancel",
    ),
    "Armazenamento": verificar(
      "gestao.armazenamento", "read",
    ),
    "Seguradoras": verificar(
      "gestao.seguradoras", "read",
    ),
    "Equipe - Criar": verificar(
      "operacoes.equipe", "create",
    ),
    "Equipe - Excluir": verificar(
      "operacoes.equipe", "delete",
    ),
    "Equipe - Editar": verificar(
      "operacoes.equipe", "update",
    ),
    "Equipe - Senhas": verificar(
      "operacoes.equipe", "password",
    ),
    "Equipe - Permissões": verificar(
      "operacoes.equipe", "permissions",
    ),
    "Contas a pagar": verificar(
      "financeiro.contas_pagar", "read",
    ),
    "Contas a receber": verificar(
      "financeiro.contas_receber", "read",
    ),
    "Fluxo de caixa": verificar(
      "financeiro.fluxo_caixa", "read",
    ),
    "Parcelas clientes": verificar(
      "financeiro.parcelas_clientes", "read",
    ),
  })
}

// ======================================================
// CACHE COMPARTILHADO
// ======================================================

function obterStore(
  usuarioId: string,
  tenantId: string,
): StorePermissoes {
  const chave = gerarChave(usuarioId, tenantId)

  const existente = stores.get(chave)

  if (existente) {
    return existente
  }

  const novo: StorePermissoes = {
    usuarioId,
    tenantId,
    estado: {
      permissoes: {},
      loading: true,
      erro: null,
    },
    ouvintes: new Set(),
    requisicao: null,
    ultimaConsultaEm: 0,
    ultimaTentativaEm: 0,
    removerEventos: null,
  }

  stores.set(chave, novo)

  return novo
}

function publicar(
  store: StorePermissoes,
  proximo: EstadoPermissoes,
) {
  const anterior = store.estado

  if (
    anterior.permissoes === proximo.permissoes &&
    anterior.loading === proximo.loading &&
    anterior.erro === proximo.erro
  ) {
    return
  }

  store.estado = proximo

  store.ouvintes.forEach(notificar => {
    notificar()
  })
}

// ======================================================
// CONSULTA CENTRALIZADA
// ======================================================

async function consultarPermissoes(
  store: StorePermissoes,
  mostrarLoading: boolean,
): Promise<void> {
  if (!storeVigente(store)) return

  // Reaproveita a requisição já existente.
  if (store.requisicao) {
    return store.requisicao
  }

  store.ultimaTentativaEm = Date.now()

  if (
    mostrarLoading &&
    store.ultimaConsultaEm === 0
  ) {
    publicar(store, {
      ...store.estado,
      loading: true,
      erro: null,
    })
  }

  const inicio = performance.now()

  const requisicao = (async () => {
    try {
      const { data, error } = await supabase.rpc(
        "crm_minhas_permissoes",
      )

      // Impede publicação em caches invalidados.
      if (!storeVigente(store)) return

      if (error) throw error

      // IMPORTANTE:
      // A RPC retorna diretamente o JSON de permissões.
      // Não utilizar data?.permissoes.

      const recebidas = converterPermissoes(data)

      const atuais = store.estado.permissoes

      const alteradas = !mesmasPermissoes(
        atuais,
        recebidas,
      )

      const permissoes = alteradas
        ? recebidas
        : atuais

      store.ultimaConsultaEm = Date.now()

      publicar(store, {
        permissoes,
        loading: false,
        erro: null,
      })

      diagnosticarPermissoes(
        permissoes,
        performance.now() - inicio,
        alteradas,
        store.ouvintes.size,
      )
    } catch (error) {
      if (!storeVigente(store)) return

      const mensagem = extrairMensagemErro(error)

      console.error(
        "[PERMISSOES] Falha no carregamento:",
        {
          mensagem,
          duracaoMs: Math.round(
            performance.now() - inicio,
          ),
          primeiraCarga: store.ultimaConsultaEm === 0,
        },
      )

      // Primeira carga: permanece sem permissões.
      // Atualizações: preserva o último estado conhecido.
      // A autorização efetiva continua no backend.

      publicar(store, {
        permissoes:
          store.ultimaConsultaEm > 0
            ? store.estado.permissoes
            : {},
        loading: false,
        erro: mensagem,
      })
    }
  })()

  store.requisicao = requisicao

  try {
    await requisicao
  } finally {
    if (store.requisicao === requisicao) {
      store.requisicao = null
    }
  }
}

// ======================================================
// ATUALIZAÇÃO AUTOMÁTICA
// ======================================================

function solicitarAtualizacaoPorFoco(
  store: StorePermissoes,
) {
  if (!storeVigente(store)) return

  const agora = Date.now()

  if (
    agora - store.ultimaTentativaEm <
    INTERVALO_MINIMO_FOCO_MS
  ) {
    return
  }

  void consultarPermissoes(store, false)
}

function assinarStore(
  store: StorePermissoes,
  notificar: () => void,
) {
  if (!storeVigente(store)) {
    return () => {}
  }

  store.ouvintes.add(notificar)

  if (store.ouvintes.size === 1) {
    const aoFocar = () => {
      solicitarAtualizacaoPorFoco(store)
    }

    const aoMudarVisibilidade = () => {
      if (document.visibilityState === "visible") {
        solicitarAtualizacaoPorFoco(store)
      }
    }

    window.addEventListener("focus", aoFocar)

    document.addEventListener(
      "visibilitychange",
      aoMudarVisibilidade,
    )

    store.removerEventos = () => {
      window.removeEventListener(
        "focus",
        aoFocar,
      )

      document.removeEventListener(
        "visibilitychange",
        aoMudarVisibilidade,
      )
    }
  }

  return () => {
    store.ouvintes.delete(notificar)

    if (store.ouvintes.size === 0) {
      store.removerEventos?.()
      store.removerEventos = null
    }
  }
}

// ======================================================
// CARREGAMENTO ANTECIPADO
// ======================================================

export async function precarregarPermissoes(
  usuarioId: string,
  tenantId: string,
): Promise<void> {
  if (!usuarioId || !tenantId) return

  const store = obterStore(
    usuarioId,
    tenantId,
  )

  const cacheValido =
    store.ultimaConsultaEm > 0 &&
    store.estado.erro === null &&
    Date.now() - store.ultimaConsultaEm <
      VALIDADE_CACHE_MONTAGEM_MS

  if (cacheValido) {
    return
  }

  await consultarPermissoes(store, true)

  if (!storeVigente(store)) {
    throw new Error(
      "Cache de permissões invalidado.",
    )
  }

  if (store.estado.erro) {
    throw new Error(store.estado.erro)
  }
}

// ======================================================
// INVALIDAÇÃO DO CACHE
// ======================================================

export function limparCachePermissoes(): void {
  const anteriores = Array.from(stores.values())

  // Invalida primeiro, impedindo respostas tardias.
  stores.clear()

  anteriores.forEach(store => {
    store.removerEventos?.()
    store.removerEventos = null

    store.ultimaConsultaEm = 0
    store.ultimaTentativaEm = 0

    publicar(store, {
      permissoes: {},
      loading: false,
      erro: null,
    })
  })

  if (DEBUG) {
    console.log(
      "[PERMISSOES] Cache invalidado.",
    )
  }
}

// ======================================================
// HOOK PRINCIPAL
// ======================================================

export function usePermissoes() {
  const { user, userProfile } = useAuth()

  const usuarioId: string | null =
    user?.id ?? null

  const perfilDisponivel =
    Boolean(userProfile)

  const perfilValido =
    Boolean(
      usuarioId &&
      userProfile &&
      userProfile.id === usuarioId &&
      userProfile.ativo === true,
    )

  const tipoUsuario =
    userProfile?.tipo_usuario

  const acessoEstruturalTotal =
    perfilValido &&
    (
      tipoUsuario === "CORRETORA" ||
      tipoUsuario === "ADMIN"
    )

  const tenantId: string | null =
    userProfile?.corretora_id ||
    (
      tipoUsuario === "CORRETORA"
        ? (userProfile?.id ?? usuarioId)
        : null
    )

  const store = useMemo(() => {
    if (
      !usuarioId ||
      !perfilValido ||
      acessoEstruturalTotal ||
      !tenantId
    ) {
      return null
    }

    return obterStore(
      usuarioId,
      tenantId,
    )
  }, [
    usuarioId,
    perfilValido,
    acessoEstruturalTotal,
    tenantId,
  ])

  const subscribe = useCallback(
    (notificar: () => void) =>
      store
        ? assinarStore(store, notificar)
        : () => {},
    [store],
  )

  const getSnapshot = useCallback(
    (): EstadoPermissoes => {
      if (store && storeVigente(store)) {
        return store.estado
      }

      if (usuarioId && !perfilDisponivel) {
        return ESTADO_AGUARDANDO_PERFIL
      }

      return ESTADO_SEM_SESSAO
    },
    [
      store,
      usuarioId,
      perfilDisponivel,
    ],
  )

  const estado = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot,
  )

  useEffect(() => {
    if (!store || !storeVigente(store)) {
      return
    }

    const agora = Date.now()

    const precisaConsultar =
      !store.ultimaConsultaEm ||
      agora - store.ultimaConsultaEm >=
        VALIDADE_CACHE_MONTAGEM_MS

    if (precisaConsultar) {
      void consultarPermissoes(
        store,
        store.ultimaConsultaEm === 0,
      )
    }
  }, [store])

  const refresh = useCallback(
    async (): Promise<void> => {
      if (store && storeVigente(store)) {
        await consultarPermissoes(
          store,
          false,
        )
      }
    },
    [store],
  )

  const escopo = useCallback(
    (
      recurso: string,
      acao: string,
    ): EscopoPermissao => {
      if (!perfilValido) {
        return "none"
      }

      // Preserva a regra estrutural existente.
      if (acessoEstruturalTotal) {
        if (
          recurso === "atendimento.agenda" &&
          acao === "google"
        ) {
          return "own"
        }

        return "tenant"
      }

      return normalizarEscopo(
        lerCaminho(
          estado.permissoes,
          `${recurso}.${acao}`,
        ),
      )
    },
    [
      perfilValido,
      acessoEstruturalTotal,
      estado.permissoes,
    ],
  )

  const possui = useCallback(
    (
      recurso: string,
      acao: string,
    ) => escopo(recurso, acao) !== "none",
    [escopo],
  )

  const erro =
    usuarioId &&
    perfilDisponivel &&
    !perfilValido
      ? "Perfil de usuário inválido ou inativo."
      : !tenantId &&
        usuarioId &&
        perfilDisponivel &&
        !acessoEstruturalTotal
        ? "Corretora não identificada."
        : estado.erro

  return {
    permissoes: estado.permissoes,
    loading: estado.loading,
    erro,
    tenantId,
    escopo,
    possui,
    refresh,
  }
}