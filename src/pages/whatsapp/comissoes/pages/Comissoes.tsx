import { useEffect, useMemo, useState } from "react";
import { usePermissoes } from "../../hooks/usePermissoes";
import { ModalBaixaFinanceiraComissao, type AlvoBaixaComissao } from "../components/ModalBaixaFinanceiraComissao";
import { ModalFinanceiroComissao } from "../components/ModalFinanceiroComissao";
import { GestaoFinanceiraDelegada } from "../components/GestaoFinanceiraDelegada";
import { ModalBaixaLoteComissoes, type AberturaLoteComissao } from "../components/ModalBaixaLoteComissoes";
import type { TipoFinanceiroComissao, TipoLoteComissao } from "../services/comissoesFinanceiroService";
import { useNavigate } from "react-router-dom";
import { AlertCircle, FileText, ReceiptText, RefreshCw, X, Eye } from "lucide-react";
import { useComissoes } from "../hooks/useComissoes";
import { ComissoesResumoCards } from "../components/ComissoesResumoCards";
import { ComissoesFiltros } from "../components/ComissoesFiltros";
import { TabelaComissoes } from "../components/TabelaComissoes";
import ModalRelatorioComissoes from "../components/ModalRelatorioComissoes";
import { formatarMoedaComissao } from "../services/comissoesCalculos";
import { buscarComissoesGeral, buscarMinhasComissoesCorretor, buscarParticipantesFiltroComissao, provisoesPropriasLote, type OpcaoParticipanteComissao } from "../services/comissoesService";
import { valoresFiltro } from "../services/filtrosComissoesUtils";
import type { FiltrosComissoes, ItemComissaoGeral, ItemMinhaComissaoCorretor } from "../types/comissoes";

interface Opcao { value: string; label: string }
function opcoesUnicas(itens: Array<{ value: string | null | undefined; label: string | null | undefined }>): Opcao[] {
  const unico = new Map<string, string>();
  itens.forEach(({ value, label }) => { if (value && label) unico.set(value, label); });
  return [...unico].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}
const statusLabel: Record<string,string> = {
  PAGA: "Liquidado", PARCIAL: "Parcial", A_PAGAR: "A receber", VENCE_HOJE: "Vence hoje", ATRASADA: "Atrasado", CANCELADA: "Cancelado", NAO_INTEGRADO: "Sem vínculo financeiro",
};

function TabelaPessoal({ itens, loading, total, pagina, totalPaginas, onAnterior, onProxima, onAbrir }: {
  itens: ItemMinhaComissaoCorretor[]; loading: boolean; total: number; pagina: number; totalPaginas: number;
  onAnterior: () => void; onProxima: () => void; onAbrir: (item: ItemMinhaComissaoCorretor) => void;
}) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
    <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-800">Minhas comissões <span className="ml-2 text-xs font-normal text-slate-500">{total} registros</span></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[960px] text-sm">
      <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-900"><tr>
        {['Cliente','Apólice','Produto','Seguradora','Minha comissão','Repassado','Saldo a receber','Situação','Ações'].map((rotulo, i) => <th key={rotulo} className={`px-3 py-3 ${i === 4 || i === 5 || i === 6 ? 'text-right' : ''}`}>{rotulo}</th>)}
      </tr></thead>
      <tbody>
        {!itens.length && <tr><td colSpan={9} className="px-3 py-10 text-center text-slate-500">{loading ? 'Carregando...' : 'Nenhuma comissão encontrada.'}</td></tr>}
        {itens.map((item) => {
          const situacoes = item.pagamentos.map((p) => p.situacao);
          const status = situacoes.includes('ATRASADA') ? 'ATRASADA' : situacoes.includes('VENCE_HOJE') ? 'VENCE_HOJE' : situacoes.includes('PARCIAL') ? 'PARCIAL' : situacoes.includes('A_PAGAR') ? 'A_PAGAR' : situacoes.includes('NAO_INTEGRADO') ? 'NAO_INTEGRADO' : situacoes.some((s) => s === 'PAGA') ? 'PAGA' : situacoes.length ? 'CANCELADA' : '';
          const semVinculo = situacoes.includes('NAO_INTEGRADO');
          const temFinanceiro = item.pagamentos.some(p => p.repasse_financeiro?.integrado_contas_pagar);
          return <tr key={item.split.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60">
            <td className="max-w-[200px] px-3 py-3 font-medium"><span className="block truncate" title={item.cliente?.nome ?? ''}>{item.dados_contrato_restritos ? 'Dados comerciais restritos' : item.cliente?.nome ?? '—'}</span></td>
            <td className="px-3 py-3">{item.contrato.numero_apolice ?? '—'}</td>
            <td className="max-w-[160px] px-3 py-3"><span className="block truncate">{item.produto_nome ?? '—'}</span></td>
            <td className="max-w-[150px] px-3 py-3"><span className="block truncate">{item.seguradora_nome ?? '—'}</span></td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold">{formatarMoedaComissao(item.split.valor_liquido_split)}</td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-emerald-600">{temFinanceiro ? formatarMoedaComissao(item.resumo_pagamentos.valor_pago) : '—'}</td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold">{temFinanceiro ? formatarMoedaComissao(item.resumo_pagamentos.valor_pendente) : '—'}</td>
            <td className="px-3 py-3 text-xs text-slate-500">{statusLabel[status] ?? 'Sem provisão'}{semVinculo && status !== 'NAO_INTEGRADO' && <span className="mt-1 block text-amber-700 dark:text-amber-400">Também sem vínculo</span>}</td>
            <td className="px-3 py-3 text-center"><button type="button" title="Ver meus pagamentos" aria-label="Ver meus pagamentos" onClick={() => onAbrir(item)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700"><Eye size={15}/></button></td>
          </tr>;
        })}
      </tbody>
    </table></div>
    <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800"><span>Página {pagina} de {Math.max(1,totalPaginas)}</span><div className="flex gap-2"><button disabled={loading || pagina <= 1} onClick={onAnterior} className="rounded-lg border px-3 py-2 disabled:opacity-40 dark:border-slate-700">Anterior</button><button disabled={loading || pagina >= totalPaginas} onClick={onProxima} className="rounded-lg border px-3 py-2 disabled:opacity-40 dark:border-slate-700">Próxima</button></div></div>
  </section>;
}

export default function Comissoes() {
  const navigate = useNavigate();
  const { visao, filtros, itens, resumo, itensCorretor, resumoCorretor, total, pagina, totalPaginas, loading, erro,
    atualizarFiltro, limparFiltros, irParaPagina, paginaAnterior, proximaPagina, recarregar, temFiltrosAtivos } = useComissoes();
  const apenasCorretor = visao === "CORRETOR";
  const {escopo,loading: carregandoPermissoes,tenantId}=usePermissoes();
  const baixaPropria=apenasCorretor && !carregandoPermissoes && escopo("operacoes.comissoes","settle_own")==="own";
  const tiposAdmin:TipoFinanceiroComissao[] = !carregandoPermissoes && escopo("operacoes.comissoes","read_full")==="tenant"
    ? (["RECEBER","PAGAR"] as const).filter(t=>escopo(t==="RECEBER"?"financeiro.contas_receber":"financeiro.contas_pagar","read")==="tenant") : [];
  const tiposLoteAdmin=tiposAdmin.filter(t=>escopo("operacoes.comissoes",t==="RECEBER"?"settle_receivable":"settle_payable")==="tenant" &&
    escopo(t==="RECEBER"?"financeiro.contas_receber":"financeiro.contas_pagar","baixar")==="tenant");
  const [gestaoDelegada,setGestaoDelegada]=useState(false);
  const [lote,setLote]=useState<AberturaLoteComissao|null>(null);
  function abrirLote(tipo:TipoLoteComissao) {
    setFeedback("");
    const snapshot={...filtros};
    setLote({tipo,escopo:"Provisões elegíveis de todos os resultados dos filtros atuais",carregar:async()=>{
      if(tipo==="PROPRIA") {
        const r=await buscarMinhasComissoesCorretor(snapshot,true);
        return provisoesPropriasLote(r.itens,snapshot);
      }
      const r=await buscarComissoesGeral(snapshot,true,true);
      return r.itens.flatMap(i=>i.provisoes_lote?.[tipo]??[]);
    }});
  }
  function fecharLote(){setLote(null);void recarregar();}
  function sucessoLote(r:{quantidade:number;total:number;idempotente:boolean}) {
    setFeedback((r.idempotente?"Lote já registrado: ":"Baixa em lote registrada: ")+r.quantidade+" provisão(ões) · "+formatarMoedaComissao(r.total)+".");
    fecharLote();
  }
  const [alvoBaixa,setAlvoBaixa]=useState<AlvoBaixaComissao|null>(null);
  const [alvoAdmin,setAlvoAdmin]=useState<ItemComissaoGeral|null>(null);
  const [feedback,setFeedback]=useState("");
  const [modalRelatorioAberto, setModalRelatorioAberto] = useState(false);
  const [participantes, setParticipantes] = useState<OpcaoParticipanteComissao[]>([]);
  const [catalogoCorretora, setCatalogoCorretora] = useState<ItemComissaoGeral[]>([]);
  const [catalogoCorretor, setCatalogoCorretor] = useState<ItemMinhaComissaoCorretor[]>([]);
  const [detalhePessoalId, setDetalhePessoalId] = useState<string|null>(null);
  const detalhePessoal = itensCorretor.find(i=>i.split.id===detalhePessoalId)??null;
  function atualizarAposBaixa() { setAlvoBaixa(null); setFeedback("Baixa registrada no Contas a Pagar da corretora."); void recarregar(); }

  // Opções independentes da página atual e dos filtros ativos. Não são dados novos nem permissões adicionais.
  useEffect(() => {
    let ativo = true;
    async function carregarCatalogo() {
      try {
        if (apenasCorretor) {
          // O serviço já calcula todos os registros antes de paginar.
          const catalogo = await buscarMinhasComissoesCorretor({ pagina: 1, limite: 100 }, true);
          if (ativo) setCatalogoCorretor(catalogo.itens);
        } else {
          const [primeira, participantesEncontrados] = await Promise.all([
            buscarComissoesGeral({ pagina: 1, limite: 100 }, true), buscarParticipantesFiltroComissao(),
          ]);
          const lista = primeira.itens;
          if (ativo) { setCatalogoCorretora(lista); setParticipantes(participantesEncontrados); }
        }
      } catch (e) {
        console.error("Erro ao carregar opções dos filtros de comissões:", e);
      }
    }
    void carregarCatalogo();
    return () => { ativo = false; };
  }, [apenasCorretor]);

  const todosItens = catalogoCorretora.length ? catalogoCorretora : itens;
  const todosItensCorretor = catalogoCorretor.length ? catalogoCorretor : itensCorretor;
  const corretores = useMemo(() => opcoesUnicas(todosItens.map((i) => ({ value: i.contrato.corretor_id, label: i.corretor_nome }))), [todosItens]);
  const seguradoras = useMemo(() => opcoesUnicas(apenasCorretor ? todosItensCorretor.map((i) => ({ value: i.contrato.seguradora_id, label: i.seguradora_nome })) : todosItens.map((i) => ({ value: i.contrato.seguradora_id, label: i.seguradora_nome }))), [apenasCorretor, todosItens, todosItensCorretor]);
  const produtos = useMemo(() => opcoesUnicas(apenasCorretor ? todosItensCorretor.map((i) => ({ value: i.contrato.produto_id, label: i.produto_nome })) : todosItens.map((i) => ({ value: i.contrato.produto_id, label: i.produto_nome }))), [apenasCorretor, todosItens, todosItensCorretor]);
  const opcoesParticipantes = useMemo(() => participantes.map(({value,label}) => ({value,label})), [participantes]);

  const filtrosDescricao = useMemo(() => {
    const campos: Array<[string, string | string[] | undefined, Opcao[]]> = [
      ["Corretor", filtros.corretor_id, corretores],
      ["Seguradora", filtros.seguradora_id, seguradoras],
      ["Produto", filtros.produto_id, produtos],
      ["Recebimento da corretora", filtros.situacao_recebimento, [{value:'A_RECEBER',label:'A receber'},{value:'RECEBE_HOJE',label:'Hoje'},{value:'ATRASADA',label:'Atrasada'},{value:'RECEBIDA',label:'Recebida'},{value:'CANCELADA',label:'Cancelada'}]],
      ["Pagamento aos participantes", filtros.situacao_pagamento, [{value:'A_PAGAR',label:'A pagar'},{value:'VENCE_HOJE',label:'Hoje'},{value:'ATRASADA',label:'Atrasada'},{value:'PARCIAL',label:'Parcialmente paga'},{value:'PAGA',label:'Paga'},{value:'CANCELADA',label:'Cancelada'},{value:'NAO_INTEGRADO',label:'Sem vínculo financeiro'}]],
      ["Tipo", filtros.tipo_participante, [{value:'CORRETOR',label:'Corretor'},{value:'SUPERVISOR',label:'Supervisor'},{value:'PARCEIRO',label:'Parceiro'},{value:'INDICADOR',label:'Indicador'},{value:'OUTRO',label:'Outro'},{value:'CORRETORA',label:'Corretora'}]],
      ["Participante", filtros.participante_id, opcoesParticipantes],
    ];
    const descricoes = campos.flatMap(([titulo, value, opcoes]) => {
      const selecoes = valoresFiltro(value);
      return selecoes.length ? [`${titulo}: ${selecoes.map((id) => opcoes.find((o) => o.value === id)?.label ?? id).join(', ')}`] : [];
    });
    if (filtros.busca) descricoes.unshift(`Busca: ${filtros.busca}`);
    return descricoes;
  }, [filtros, corretores, seguradoras, produtos, opcoesParticipantes]);

  const handleFiltro = <K extends keyof FiltrosComissoes>(campo: K, valor: FiltrosComissoes[K]) => atualizarFiltro(campo, valor);
  return <div className="min-h-full bg-slate-50 dark:bg-slate-950">
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900"><ReceiptText size={20}/></div>
          <div><h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{apenasCorretor ? 'Minhas comissões' : 'Comissões'}</h1><p className="mt-0.5 text-xs text-slate-500">{apenasCorretor ? 'Seus valores e pagamentos' : 'Recebimentos e repasses em um só lugar'}</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {apenasCorretor && !(gestaoDelegada && tiposAdmin.length>0) && baixaPropria && <button type="button" disabled={loading} onClick={()=>abrirLote("PROPRIA")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Receber em lote</button>}
          {!apenasCorretor && tiposLoteAdmin.map(t=><button key={t} type="button" disabled={loading} onClick={()=>abrirLote(t)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{t==="RECEBER"?"Receber em lote":"Pagar em lote"}</button>)}
          {!apenasCorretor && <button onClick={() => setModalRelatorioAberto(true)} type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-300"><FileText size={15}/> Exportar PDF</button>}
          <button onClick={() => void recarregar()} disabled={loading} type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/> Atualizar</button>
        </div>
      </div>
      {feedback&&<div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">{feedback}</div>}
      {apenasCorretor && tiposAdmin.length>0 && <div className="flex gap-2"><button className={`rounded-lg px-4 py-2 text-sm ${!gestaoDelegada?"bg-blue-600 text-white":"border"}`} onClick={()=>setGestaoDelegada(false)}>Minhas comissões</button><button className={`rounded-lg px-4 py-2 text-sm ${gestaoDelegada?"bg-blue-600 text-white":"border"}`} onClick={()=>setGestaoDelegada(true)}>Gestão financeira</button></div>}
      {apenasCorretor && gestaoDelegada && tiposAdmin.length>0 && tenantId ? <GestaoFinanceiraDelegada tenantId={tenantId} tipos={tiposAdmin} tiposLote={tiposLoteAdmin} onAtualizar={()=>{void recarregar();}}/> : <>
      <ComissoesResumoCards resumo={resumo} resumoCorretor={resumoCorretor} apenasCorretor={apenasCorretor} loading={loading}/>
      {apenasCorretor && !loading && (resumoCorretor.quantidade_sem_vinculo ?? 0) > 0 && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">{resumoCorretor.quantidade_sem_vinculo} provisão(ões) sem vínculo financeiro. Esses valores não compõem o saldo verificável nem os repasses efetivos.</div>}
      {!apenasCorretor && !loading && (resumo.quantidade_sem_vinculo??0)>0 && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">{resumo.quantidade_sem_vinculo} provisão(ões) sem vínculo financeiro. Não compõem os totais efetivos nem o saldo verificável.</div>}
      <ComissoesFiltros filtros={filtros} loading={false} temFiltrosAtivos={temFiltrosAtivos} apenasCorretor={apenasCorretor} corretores={corretores} seguradoras={seguradoras} produtos={produtos} participantes={opcoesParticipantes} onFiltroChange={handleFiltro} onLimpar={limparFiltros}/>
      {erro && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/20 dark:text-red-300"><AlertCircle size={18} />{erro}</div>}
      {apenasCorretor ?
        <TabelaPessoal itens={itensCorretor} loading={loading} total={total} pagina={pagina} totalPaginas={totalPaginas} onAnterior={paginaAnterior} onProxima={proximaPagina} onAbrir={item=>{setFeedback("");setDetalhePessoalId(item.split.id);}} /> :
        <TabelaComissoes itens={itens} loading={loading} total={total} pagina={pagina} totalPaginas={totalPaginas} onPaginaAnterior={paginaAnterior} onProximaPagina={proximaPagina} onIrParaPagina={irParaPagina} onAbrirComissao={(item) => navigate(`/whatsapp/comissoes/contratos/${item.contrato.id}`)} onFinanceiro={tiposAdmin.length?setAlvoAdmin:undefined}/>}
      </>}
    </div>
    {!apenasCorretor && <ModalRelatorioComissoes isOpen={modalRelatorioAberto} onClose={() => setModalRelatorioAberto(false)} filtros={filtros} filtrosDescricao={filtrosDescricao} />}
    {detalhePessoal && <div role="dialog" aria-modal="true" aria-label="Meus pagamentos da comissão" className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-950">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="text-base font-semibold">Meus pagamentos</h2><p className="text-xs text-slate-500">{detalhePessoal.cliente?.nome ?? 'Cliente'}</p></div><button onClick={() => setDetalhePessoalId(null)} aria-label="Fechar" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-900"><X size={18}/></button></div>
        {feedback&&<p role="status" className="mb-2 text-xs text-emerald-700 dark:text-emerald-300">{feedback}</p>}
        {loading&&<p className="mb-2 text-xs text-slate-500">Atualizando saldo…</p>}
        <div className="max-h-[50vh] space-y-2 overflow-auto">
          {detalhePessoal.pagamentos.length === 0 && <p className="py-4 text-sm text-slate-500">Sem provisões.</p>}
          {detalhePessoal.pagamentos.map((p) => <div key={p.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">Provisão {p.numero_provisao} · {formatarMoedaComissao(p.valor_previsto)}</p><p className="text-xs text-slate-500">Vencimento: {p.data_prevista?.split('-').reverse().join('/')}</p></div><span className="text-xs font-medium text-slate-600 dark:text-slate-300">{statusLabel[p.situacao] ?? p.situacao}</span></div>
            {p.repasse_financeiro?.integrado_contas_pagar ? <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="text-emerald-600">Repassado: {formatarMoedaComissao(p.repasse_financeiro.valor_pago)}</div>
              <div>Saldo: {formatarMoedaComissao(p.repasse_financeiro.saldo_pendente)}</div>
              <div>Liquidado: {formatarMoedaComissao(p.repasse_financeiro.valor_baixado)}</div>
              <div>Baixas ativas: {p.repasse_financeiro.quantidade_baixas}</div>
              {p.data_pagamento && <div className="col-span-2 text-slate-500">Último pagamento: {p.data_pagamento.split('-').reverse().join('/')}</div>}
              {baixaPropria && !loading && p.status==="PENDENTE" && Number(p.repasse_financeiro.saldo_pendente)>0 && <button type="button" onClick={()=>setAlvoBaixa({tipo:"PROPRIA",id:p.id,saldo:Number(p.repasse_financeiro!.saldo_pendente),titulo:"Minha comissão · Provisão "+p.numero_provisao})} className="col-span-2 mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Registrar recebimento</button>}
            </div> : <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">{p.situacao === "CANCELADA" ? "Provisão cancelada, sem lançamento financeiro." : "Sem vínculo financeiro: pagamento e saldo não verificáveis."}</p>}
          </div>)}
        </div>
        <div className="mt-4 flex justify-end"><button onClick={() => setDetalhePessoalId(null)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Fechar</button></div>
      </div>
    </div>}
    {lote && (lote.tipo==="PROPRIA"?baixaPropria:!apenasCorretor&&tiposLoteAdmin.includes(lote.tipo)) && <ModalBaixaLoteComissoes abertura={lote} onClose={fecharLote} onSuccess={sucessoLote}/>}
    {alvoBaixa && baixaPropria && <ModalBaixaFinanceiraComissao alvo={alvoBaixa} onClose={()=>{setAlvoBaixa(null);void recarregar();}} onSuccess={atualizarAposBaixa}/>}
    {alvoAdmin && tiposAdmin.length>0 && <ModalFinanceiroComissao comissaoId={alvoAdmin.comissao.id} titulo={alvoAdmin.cliente?.nome??"Comissão"} tipos={tiposAdmin} onClose={()=>setAlvoAdmin(null)} onAtualizar={()=>{void recarregar();}}/>}
  </div>;
}
