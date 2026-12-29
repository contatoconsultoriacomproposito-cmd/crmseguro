import { useAcessoClientes, podeCliente, exigirCliente } from '../hooks/useAcessoClientes'
import { useState } from 'react'
import { formatarTelefone } from '../utils/clienteFormatters'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import ModalCadastroWhatsApp from '../../automation/components/ModalCadastroWhatsApp'
import CentralClientesHeader from '../components/CentralClientesHeader'
import CentralClientesResumo from '../components/CentralClientesResumo'
import CentralClientesFiltros from '../components/CentralClientesFiltros'
import ClientesLista from '../components/lista/ClientesLista'
import ClientesKanban from '../components/kanban/ClientesKanban'
import Cliente360Modal from '../components/cliente360/Cliente360Modal'
import { useCentralClientes } from '../hooks/useCentralClientes'
import ModalExportarClientes, {
  type ConfiguracaoExportacaoClientes,
} from '../components/ModalExportarClientes'
import { exportarClientesExcel } from '../services/clientesExportacaoService'
import { exportarClientesPdf } from '../services/clientesExportacaoPdfService'
import type {
  ClienteCentral,
  ClienteKanbanStage,
} from '../types/centralClientes'

export default function CentralClientes() {
  const navigate = useNavigate()
  const { acesso, loading: carregandoPermissoes, error: erroPermissoes } = useAcessoClientes()
  const central = useCentralClientes(carregandoPermissoes ? null : acesso)
  const permitido = (acao: Parameters<typeof podeCliente>[1], cliente?: ClienteCentral) =>
    podeCliente(acesso, acao, cliente)
  const abrirCliente = (cliente: ClienteCentral) => {
    if (permitido('open', cliente)) setClienteSelecionado(cliente)
    else toast.error('Sem permissão para abrir este cliente.')
  }

  const [clienteSelecionado, setClienteSelecionado] =
    useState<ClienteCentral | null>(null)

  const [novoClienteAberto, setNovoClienteAberto] =
    useState(false)

  const [modalExportarAberto, setModalExportarAberto] = useState(false)

  const exportarClientes = async (config: ConfiguracaoExportacaoClientes) => {
    if (!acesso || !permitido('read') || !permitido('view_cadastro')) {
      throw new Error('Sem permissão para exportar os dados cadastrais.')
    }
    const quantidade = config.formato === 'PDF'
      ? await exportarClientesPdf(config, acesso)
      : await exportarClientesExcel(config, acesso)
    toast.success(`Arquivo gerado com ${quantidade} cliente(s).`)
  }


  const [clienteEscolhaWhatsApp, setClienteEscolhaWhatsApp] = useState<ClienteCentral | null>(null)

  const encaminharWhatsApp = (cliente: ClienteCentral, telefone?: string) => {
    try { exigirCliente(acesso, 'whatsapp', cliente) } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Sem permissão.'); return
    }
    setClienteEscolhaWhatsApp(null)
    navigate('/whatsapp', {
      state: {
        clienteWhatsApp: {
          nome: cliente.nome,
          telefone: telefone ? formatarTelefone(telefone) : undefined,
          clienteId: cliente.id,
          tipo: cliente.tipo,
          contatoId: cliente.whatsappContatoId ?? undefined,
        },
      },
    })
  }

  const abrirWhatsApp = (
    cliente: ClienteCentral
  ) => {
    try { exigirCliente(acesso, 'whatsapp', cliente) } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Sem permissão.'); return
    }
    const telefones = cliente.whatsappTelefones ?? []
    if (telefones.length > 1) {
      setClienteEscolhaWhatsApp(cliente)
      return
    }

    if (telefones.length === 1 || cliente.possuiWhatsApp) {
      encaminharWhatsApp(cliente, telefones[0])
      return
    }

    toast.info('Este cliente não possui WhatsApp cadastrado ou vinculado.')
  }

  const tornarLead = async (
    cliente: ClienteCentral
  ) => {
    try {
      exigirCliente(acesso, 'make_lead', cliente)
      await central.tornarLead(cliente)
      toast.success('Cliente classificado como Lead.')
    } catch (error: any) {
      toast.error(
        error?.message ||
          'Não foi possível tornar o cliente Lead.'
      )
      throw error
    }
  }

  const alterarEtapa = async (
    cliente: ClienteCentral,
    etapa: ClienteKanbanStage
  ) => {
    try {
      exigirCliente(acesso, 'update', cliente)
      const posicao =
        cliente.posicaoKanban ?? 0

      await central.moverKanban(
        cliente,
        etapa,
        posicao
      )
    } catch (error: any) {
      toast.error(
        error?.message ||
          'Não foi possível alterar a etapa.'
      )
      throw error
    }
  }

  const excluir = async (
    cliente: ClienteCentral
  ) => {
    if (!permitido('delete', cliente)) {
      toast.error('Sem permissão para excluir este cliente.'); return
    }
    const confirmar = window.confirm(
      `Excluir ${cliente.nome}? Esta ação respeitará as regras e vínculos do novo núcleo.`
    )

    if (!confirmar) return

    try {
      await central.excluir(cliente)
      toast.success('Cliente excluído.')
      if (
        clienteSelecionado?.id === cliente.id &&
        clienteSelecionado.tipo === cliente.tipo
      ) {
        setClienteSelecionado(null)
      }
    } catch (error: any) {
      toast.error(
        error?.message ||
          'Não foi possível excluir o cliente.'
      )
    }
  }

  if (carregandoPermissoes) return (
    <div className="flex h-full items-center justify-center p-8 text-sm text-slate-500">Verificando permissões de Clientes...</div>
  )
  if (erroPermissoes) return (
    <div className="p-8 text-center text-sm text-rose-600">{erroPermissoes}</div>
  )
  if (!permitido('read') && !permitido('create')) return (
    <div className="p-8 text-center text-sm text-slate-600">Você não possui acesso à Central de Clientes.</div>
  )

  return (
    <>
      <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-slate-100 pt-[72px] md:p-3 lg:p-4">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-y-contain bg-white md:rounded-2xl md:border md:border-slate-200 md:shadow-sm lg:overflow-hidden">
          <CentralClientesHeader
            visualizacao={central.visualizacao}
            onVisualizacaoChange={
              central.setVisualizacao
            }
            podeCriar={permitido('create')}
            podeVisualizar={permitido('read')}
            podeExportar={permitido('read') && permitido('view_cadastro')}
            onExportar={() => setModalExportarAberto(true)}
            onNovoCliente={() => {
              if (permitido('create')) setNovoClienteAberto(true)
            }}
          />

          {permitido('read') && <div className="shrink-0 space-y-3 border-b border-slate-200 bg-slate-50/70 p-3 md:p-4">
            <CentralClientesResumo
              resumo={central.resumo}
            />

            {central.visualizacao === 'LISTA' && (
              <CentralClientesFiltros
                filtros={central.filtros}
                responsaveis={central.responsaveis}
                produtosDisponiveis={central.produtosDisponiveis}
                buscaDigitada={central.buscaDigitada}
                buscaValida={central.buscaValida}
                onBuscaChange={central.setBuscaDigitada}
                onChange={central.atualizarFiltros}
                onReset={central.limparFiltros}
              />
            )}
          </div>}

          {/* Em telas pequenas, cabeçalho, resumo, filtros e lista compartilham a rolagem do painel. */}
          {permitido('read') ? <main className="min-h-0 min-w-0 shrink-0 overflow-visible bg-slate-100/60 p-3 md:p-4 lg:shrink lg:flex-1 lg:overflow-y-auto lg:overflow-x-hidden">
            {central.error ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
                {central.error.message}
              </div>
            ) : central.visualizacao === 'LISTA' ? (
              <ClientesLista
                clientes={central.clientes}
                paginacao={central.paginacao}
                loading={central.loading}
                onPaginaChange={central.setPagina}
                onOpen={abrirCliente}
                podeAbrir={cliente => permitido('open', cliente)}
                podeWhatsApp={cliente => permitido('whatsapp', cliente)}
                podeTornarLead={cliente => permitido('make_lead', cliente)}
                podeExcluir={cliente => permitido('delete', cliente)}
                onWhatsApp={abrirWhatsApp}
                onTornarLead={cliente =>
                  void tornarLead(cliente)
                }
                onExcluir={cliente =>
                  void excluir(cliente)
                }
              />
            ) : (
              <ClientesKanban
                clientes={central.clientesKanban}
                loading={central.loadingKanban}
                onOpen={abrirCliente}
                podeAbrir={cliente => permitido('open', cliente)}
                podeMover={cliente => permitido('update', cliente)}
                onMove={central.moverKanban}
              />
            )}
          </main> : <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">Sem permissão para visualizar a lista de clientes.</div>}
        </div>
      </div>

      {clienteSelecionado && permitido('open', clienteSelecionado) && (
        <Cliente360Modal
          clienteInicial={clienteSelecionado}
          acesso={acesso}
          responsaveis={central.responsaveis}
          onClose={() =>
            setClienteSelecionado(null)
          }
          onWhatsApp={abrirWhatsApp}
          onTornarLead={tornarLead}
          onAlterarEtapa={alterarEtapa}
          onTransferir={async (cliente, responsavelId) => {
            await central.transferir(cliente, responsavelId)
            if (acesso?.escopos.open === 'own' && responsavelId !== acesso.usuarioId) {
              setClienteSelecionado(null)
            }
          }}
          onUpdated={central.recarregar}
        />
      )}

      {clienteEscolhaWhatsApp && permitido('whatsapp', clienteEscolhaWhatsApp) && (
        <div role="dialog" aria-modal="true" aria-label="Escolher telefone WhatsApp"
          className="fixed inset-0 z-[170] flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="font-semibold text-slate-800">Escolha o WhatsApp</h2>
            <p className="mt-1 text-sm text-slate-500">{clienteEscolhaWhatsApp.nome}</p>
            <div className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
              {(clienteEscolhaWhatsApp.whatsappTelefones ?? []).map(telefone => (
                <button key={telefone} type="button"
                  className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-left text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
                  onClick={() => encaminharWhatsApp(clienteEscolhaWhatsApp, telefone)}>
                  {formatarTelefone(telefone)}
                </button>
              ))}
            </div>
            <button type="button" className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600"
              onClick={() => setClienteEscolhaWhatsApp(null)}>Cancelar</button>
          </div>
        </div>
      )}

      <ModalExportarClientes
        open={modalExportarAberto && permitido('read') && permitido('view_cadastro')}
        onClose={() => setModalExportarAberto(false)}
        onExportar={exportarClientes}
        produtosDisponiveis={central.produtosDisponiveis}
        responsaveis={central.responsaveis}
        filtrosAtuais={central.filtros}
      />

      <ModalCadastroWhatsApp
        open={novoClienteAberto && permitido('create')}
        conversation={undefined}
        onClose={() =>
          setNovoClienteAberto(false)
        }
        onSuccess={() => {
          setNovoClienteAberto(false)
          void central.recarregar()
        }}
      />
    </>
  )
}
