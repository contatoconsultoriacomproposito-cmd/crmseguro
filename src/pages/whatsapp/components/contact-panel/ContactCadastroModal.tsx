import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import ClienteCadastroTab from '../../clientes/components/cliente360/tabs/ClienteCadastroTab'
import { useAcessoClientes, podeCliente } from '../../clientes/hooks/useAcessoClientes'
import { buscarClienteCentralPorId, buscarResponsaveisCentral, transferirResponsavelCentral } from '../../clientes/services/centralClientesService'
import type { ClienteCentral, ResponsavelCentral } from '../../clientes/types/centralClientes'

interface Props {
  open: boolean
  clienteId: string
  tipoCliente: 'PF' | 'PJ'
  onClose: () => void
  onUpdated?: () => void | Promise<void>
}

export default function ContactCadastroModal(props: Props) {
  if (!props.open) return null
  return <CadastroAberto key={`${props.tipoCliente}:${props.clienteId}`} {...props} />
}

function CadastroAberto({ clienteId, tipoCliente, onClose, onUpdated }: Props) {
  const { acesso, loading, error } = useAcessoClientes()
  const [cliente, setCliente] = useState<ClienteCentral | null>(null)
  const [responsaveis, setResponsaveis] = useState<ResponsavelCentral[]>([])
  const [buscando, setBuscando] = useState(true)
  const [falha, setFalha] = useState('')

  useEffect(() => {
    let cancelado = false
    setCliente(null)
    setResponsaveis([])
    setFalha('')
    if (loading) return
    setBuscando(true)
    void (async () => {
      try {
        if (!acesso || !podeCliente(acesso, 'open') || !podeCliente(acesso, 'view_cadastro')) return
        const atual = await buscarClienteCentralPorId(tipoCliente, clienteId, acesso)
        if (!atual || !podeCliente(acesso, 'view_cadastro', atual)) return
        const lista = podeCliente(acesso, 'transfer', atual) ? await buscarResponsaveisCentral(acesso) : []
        if (!cancelado) { setCliente(atual); setResponsaveis(lista) }
      } catch (e) {
        if (!cancelado) setFalha(e instanceof Error ? e.message : 'Falha ao carregar cadastro.')
      } finally {
        if (!cancelado) setBuscando(false)
      }
    })()
    return () => { cancelado = true }
  }, [acesso, loading, clienteId, tipoCliente])

  const permitido = !!cliente && podeCliente(acesso, 'open', cliente) && podeCliente(acesso, 'view_cadastro', cliente)
  const atualizar = async () => {
    if (!acesso) return
    const atual = await buscarClienteCentralPorId(tipoCliente, clienteId, acesso)
    setCliente(atual && podeCliente(acesso, 'view_cadastro', atual) ? atual : null)
    await onUpdated?.()
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Cadastro completo do cliente" className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/60 p-3 md:p-6">
      <div className="flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl">
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <h2 className="font-semibold text-slate-800">Cadastro completo do cliente</h2>
          <button type="button" aria-label="Fechar cadastro" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
          {loading || buscando ? <p>Carregando cadastro...</p> : error || falha ? <p role="alert">{error || falha}</p> : permitido && cliente ? (
            <ClienteCadastroTab cliente={cliente} responsaveis={responsaveis}
              podeEditar={podeCliente(acesso, 'update', cliente)}
              podeTransferir={podeCliente(acesso, 'transfer', cliente)}
              onUpdated={atualizar}
              onTransferir={async (alvo, responsavelId) => {
                if (!podeCliente(acesso, 'transfer', alvo)) throw new Error('Sem permissão para transferir.')
                await transferirResponsavelCentral(alvo, responsavelId)
              }} />
          ) : <p>Cadastro indisponível ou sem permissão de acesso.</p>}
        </div>
      </div>
    </div>, document.body
  )
}
