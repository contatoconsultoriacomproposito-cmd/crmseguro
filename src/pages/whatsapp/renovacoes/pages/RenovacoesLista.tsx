import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  Check, ExternalLink, FileDown, FileSpreadsheet, Filter, Loader2, RefreshCw, RotateCcw, Search, X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { dataCivilSaoPaulo, vigenciaVencida } from '../../propostas/types/propostas';
import { useAuth } from '../../../../auth/AuthContext';
import { usePermissoes } from '../../hooks/usePermissoes';
import { listarRenovacoes, obterOpcoesRenovacoes } from '../services/renovacoesService';
import { gerarPdfRenovacoes } from '../services/renovacoesPdfService';
import { ROTULOS_PERIODICIDADE_RENOVACAO, type FiltrosRenovacoes, type OpcoesRenovacoes, type ResultadoRenovacoes, type PeriodicidadeRenovacao } from '../types/renovacoes';

const PAGE_SIZE = 20;

function filtrosIniciais(): FiltrosRenovacoes {
  const agora = new Date();
  return {
    busca: '',
    corretor_ids: [],
    produto_ids: [],
    seguradora_ids: [],
    periodicidades: [],
    data_venda_inicio: '',
    data_venda_fim: '',
    vigencia_inicio: dataCivilSaoPaulo(agora),
    vigencia_fim: dataCivilSaoPaulo(agora, 90),
  };
}

const moeda = (valor: number): string =>
  Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function dataBR(valor?: string | null): string {
  if (!valor) return '—';
  const [ano, mes, dia] = valor.slice(0, 10).split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : valor;
}

function FiltroDropdown({
  titulo, quantidade, children,
}: { titulo: string; quantidade: number; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fecharFora = (event: PointerEvent) => {
      const el = ref.current;
      if (el?.open && event.target instanceof Node && !el.contains(event.target)) el.open = false;
    };
    const fecharEscape = (event: KeyboardEvent) => {
      const el = ref.current;
      if (event.key === 'Escape' && el?.open) {
        el.open = false;
        el.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', fecharFora);
    document.addEventListener('keydown', fecharEscape);
    return () => {
      document.removeEventListener('pointerdown', fecharFora);
      document.removeEventListener('keydown', fecharEscape);
    };
  }, []);
  return (
    <details ref={ref} className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">
        {titulo}
        {quantidade > 0 && (
          <span className="rounded-full bg-blue-600 px-1.5 text-xs font-bold text-white">{quantidade}</span>
        )}
        <ChevronDown size={15} className="text-slate-400 transition group-open:rotate-180" />
      </summary>
      <div className="absolute left-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <p className="px-2 pb-2 text-xs font-semibold text-slate-500">{titulo}</p>
        <div className="max-h-64 overflow-y-auto">{children}</div>
      </div>
    </details>
  );
}

function FiltroCheckbox({
  checked, label, detalhe, onChange,
}: { checked: boolean; label: string; detalhe?: string | null; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer gap-2.5 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600"
      />
      <span className="min-w-0 text-sm text-slate-700 dark:text-slate-200">
        <span className="block break-words">{label}</span>
        {detalhe && <span className="block text-xs text-slate-400">{detalhe}</span>}
      </span>
    </label>
  );
}

function PeriodoFiltro({
  titulo, inicio, fim, onInicio, onFim,
}: { titulo: string; inicio: string; fim: string; onInicio: (v: string) => void; onFim: (v: string) => void }) {
  return (
    <div className="flex min-w-[315px] flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1 dark:border-slate-700 dark:bg-slate-950">
      <span className="shrink-0 text-xs font-semibold text-slate-500">{titulo}</span>
      <input
        aria-label={`${titulo}: de`}
        type="date"
        value={inicio}
        max={fim || undefined}
        onChange={e => onInicio(e.target.value)}
        className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      />
      <span className="text-xs text-slate-400">até</span>
      <input
        aria-label={`${titulo}: até`}
        type="date"
        value={fim}
        min={inicio || undefined}
        onChange={e => onFim(e.target.value)}
        className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      />
    </div>
  );
}

export default function RenovacoesLista() {
  const { userProfile } = useAuth();
  const { escopo } = usePermissoes();
  const administrador = userProfile?.tipo_usuario === 'CORRETORA' || userProfile?.tipo_usuario === 'ADMIN';
  const escopoLeitura = administrador ? 'tenant' : escopo('operacoes.renovacoes', 'read');
  const escopoExportacao = administrador ? 'tenant' : escopo('operacoes.renovacoes', 'export');
  const podeVisualizar = escopoLeitura === 'tenant' || escopoLeitura === 'own';
  const podeExportar = podeVisualizar && (escopoExportacao === 'tenant' || escopoExportacao === 'own');

  const [filtros, setFiltros] = useState<FiltrosRenovacoes>(filtrosIniciais);
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [mostrarFiltros, setMostrarFiltros] = useState(true);
  const [opcoes, setOpcoes] = useState<OpcoesRenovacoes>({ corretores: [], produtos: [], seguradoras: [] });
  const [erroOpcoes, setErroOpcoes] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoRenovacoes | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportando, setExportando] = useState<'pdf' | 'excel' | null>(null);
  const [chaveResultado, setChaveResultado] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const [recarregar, setRecarregar] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const busca = filtros.busca?.trim() ?? '';
      setBuscaAplicada(busca.length >= 3 ? busca : '');
      setPagina(1);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [filtros.busca]);

  const parametros = useMemo<FiltrosRenovacoes>(() => ({
    busca: buscaAplicada,
    corretor_ids: filtros.corretor_ids,
    produto_ids: filtros.produto_ids,
    seguradora_ids: filtros.seguradora_ids,
    periodicidades: filtros.periodicidades,
    data_venda_inicio: filtros.data_venda_inicio,
    data_venda_fim: filtros.data_venda_fim,
    vigencia_inicio: filtros.vigencia_inicio,
    vigencia_fim: filtros.vigencia_fim,
  }), [
    buscaAplicada,
    filtros.corretor_ids,
    filtros.produto_ids,
    filtros.seguradora_ids,
    filtros.periodicidades,
    filtros.data_venda_inicio,
    filtros.data_venda_fim,
    filtros.vigencia_inicio,
    filtros.vigencia_fim,
  ]);

  useEffect(() => {
    if (!podeVisualizar) return;
    let ativo = true;
    obterOpcoesRenovacoes()
      .then(data => { if (ativo) setOpcoes(data); })
      .catch(error => {
        if (ativo) setErroOpcoes(error instanceof Error ? error.message : 'Erro ao carregar opções.');
      });
    return () => { ativo = false; };
  }, [podeVisualizar]);

  const chaveConsulta = JSON.stringify([parametros, pagina, recarregar, userProfile?.id, escopoLeitura]);

  useEffect(() => {
    if (!podeVisualizar) {
      setResultado(null);
      setLoading(false);
      return;
    }
    let ativo = true;
    setLoading(true);
    setErro(null);
    listarRenovacoes(parametros, pagina, PAGE_SIZE)
      .then(data => {
        if (!ativo) return;
        setResultado(data);
        setChaveResultado(chaveConsulta);
      })
      .catch(error => {
        if (!ativo) return;
        setResultado(null);
        setErro(error instanceof Error ? error.message : 'Não foi possível consultar renovações.');
      })
      .finally(() => { if (ativo) setLoading(false); });
    return () => { ativo = false; };
  }, [parametros, pagina, podeVisualizar, recarregar, chaveConsulta]);

  const filtrosExtras = (filtros.corretor_ids?.length ?? 0) +
    (filtros.produto_ids?.length ?? 0) +
    (filtros.seguradora_ids?.length ?? 0) +
    (filtros.periodicidades?.length ?? 0) +
    Number(Boolean(filtros.data_venda_inicio || filtros.data_venda_fim));
  const selecionados = filtros.produto_ids ?? [];
  const facetas = resultado?.facetas_produto ?? [];
  // Um produto selecionado continua visível mesmo quando outro filtro zera seus resultados.
  const cards = [...facetas, ...selecionados.filter(id => !facetas.some(p => p.produto_id === id))
    .map(id => ({ produto_id: id, produto_nome: opcoes.produtos.find(p => p.id === id)?.nome ?? 'Produto selecionado', quantidade: 0, valor_total: 0 }))];
  const totalCards = facetas.reduce((acc, p) => acc + p.quantidade, 0);
  const valorCards = facetas.reduce((acc, p) => acc + p.valor_total, 0);
  const total = resultado?.total ?? 0;
  const buscaPendente = ((filtros.busca?.trim().length ?? 0) >= 3 ? filtros.busca?.trim() : '') !== buscaAplicada;
  const consultaPendente = loading || chaveResultado !== chaveConsulta || buscaPendente;
  const gradePendente = loading || (chaveResultado !== chaveConsulta && !erro);
  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const inicioExibido = total ? (pagina - 1) * PAGE_SIZE + 1 : 0;
  const fimExibido = Math.min(pagina * PAGE_SIZE, total);

  useEffect(() => {
    if (resultado && pagina > totalPaginas) setPagina(totalPaginas);
  }, [resultado, pagina, totalPaginas]);

  function alterarCampo(chave: 'busca' | 'data_venda_inicio' | 'data_venda_fim' | 'vigencia_inicio' | 'vigencia_fim', valor: string): void {
    setFiltros(prev => ({ ...prev, [chave]: valor }));
    if (chave !== 'busca') setPagina(1);
  }

  function alternarValor(chave: 'corretor_ids' | 'produto_ids' | 'seguradora_ids', id: string): void {
    setFiltros(prev => {
      const atual = prev[chave] ?? [];
      return { ...prev, [chave]: atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id] };
    });
    setPagina(1);
  }

  function alternarPeriodicidade(valor: PeriodicidadeRenovacao): void {
    setFiltros(prev => {
      const atual = prev.periodicidades ?? [];
      return { ...prev, periodicidades: atual.includes(valor) ? atual.filter(p => p !== valor) : [...atual, valor] };
    });
    setPagina(1);
  }

  function limparProdutos(): void {
    setFiltros(prev => ({ ...prev, produto_ids: [] }));
    setPagina(1);
  }

  function aplicarPeriodoRapido(vencidas: boolean): void {
    const agora = new Date();
    setFiltros(prev => ({
      ...prev,
      vigencia_inicio: vencidas ? '' : dataCivilSaoPaulo(agora),
      vigencia_fim: dataCivilSaoPaulo(agora, vencidas ? -1 : 90),
    }));
    setPagina(1);
  }

  const atualizar = useCallback(() => setRecarregar(prev => prev + 1), []);

  async function exportar(formato: 'pdf' | 'excel'): Promise<void> {
    if (!podeExportar || exportando || consultaPendente || total === 0) return;
    setExportando(formato);
    setErro(null);
    try {
      const exportacao = await listarRenovacoes(parametros, 1, PAGE_SIZE, true);
      if (formato === 'pdf') await gerarPdfRenovacoes(exportacao, parametros);
      else {
        const { gerarExcelRenovacoes } = await import('../services/renovacoesExcelService');
        await gerarExcelRenovacoes(exportacao, parametros);
      }
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível exportar o relatório.');
    } finally {
      setExportando(null);
    }
  }

  if (!podeVisualizar) {
    return (
      <div className="min-h-full bg-slate-50 p-6 dark:bg-slate-950">
        <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <RotateCcw size={36} className="mx-auto mb-4 text-blue-600" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Renovações</h1>
          <p className="mt-2 text-sm text-slate-500">Você não possui permissão para consultar as renovações.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-slate-50 p-4 dark:bg-slate-950 sm:p-6">
      <div className="mx-auto max-w-[1600px]">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
              <RotateCcw size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Renovações</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Carteira a renovar pela data de vencimento das apólices.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={atualizar}
              disabled={loading}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Atualizar
            </button>
            {podeExportar && (
              <>
                <button
                  type="button"
                  onClick={() => void exportar('pdf')}
                  disabled={consultaPendente || Boolean(exportando) || !resultado || total === 0}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {exportando === 'pdf' ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
                  Exportar PDF
                </button>
                <button
                  type="button"
                  onClick={() => void exportar('excel')}
                  disabled={consultaPendente || Boolean(exportando) || !resultado || total === 0}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {exportando === 'excel' ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />}
                  Exportar Excel
                </button>
              </>
            )}
          </div>
        </header>

        <div className="mb-4 flex flex-wrap gap-2" aria-label="Atalhos de vencimento">
          <button type="button" onClick={() => aplicarPeriodoRapido(false)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300">
            <CalendarDays size={15} /> Próximos 90 dias
          </button>
          <button type="button" onClick={() => aplicarPeriodoRapido(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
            <RotateCcw size={15} /> Vencidas / retroativas
          </button>
        </div>

        <section aria-label="Valor estimado por produto" className="mb-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">Valor estimado de renovação por produto</h2>
            <span className="text-xs text-slate-500" aria-live="polite">{gradePendente ? 'Atualizando valores…' : 'Selecione um ou mais produtos para filtrar a grade.'}</span>
          </div>
          <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              aria-pressed={selecionados.length === 0}
              onClick={limparProdutos}
              className={`rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${selecionados.length === 0
                ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-950/40'
                : 'border-slate-200 bg-white hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Todos os produtos</p>
                {selecionados.length === 0 && <Check size={16} className="text-blue-600 dark:text-blue-400" />}
              </div>
              <p className="mt-1 text-xl font-bold text-blue-700 dark:text-blue-300">{moeda(valorCards)}</p>
              <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">{totalCards} contratos a renovar</p>
            </button>
            {cards.map(produto => {
              const ativo = selecionados.includes(produto.produto_id);
              return (
                <button
                  key={produto.produto_id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarValor('produto_ids', produto.produto_id)}
                  className={`min-w-0 rounded-xl border p-4 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${ativo
                    ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-950/40'
                    : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p title={produto.produto_nome} className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">{produto.produto_nome}</p>
                    {ativo && <Check size={16} className="shrink-0 text-blue-600 dark:text-blue-400" />}
                  </div>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{moeda(produto.valor_total)}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{produto.quantidade} contrato(s)</p>
                </button>
              );
            })}
          </div>
          {selecionados.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-3 text-sm text-blue-700 dark:text-blue-300">
              <strong>{selecionados.length} produto(s) selecionado(s)</strong>
              <button type="button" onClick={limparProdutos} className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"><X size={14} /> Limpar seleção</button>
            </div>
          )}
          <p className="text-xs text-slate-400">Estimativa baseada no prêmio atual do contrato, não em nova cotação.</p>
        </section>

        <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3 top-3.5 text-slate-400" />
              <input
                aria-label="Busca global de renovações"
                type="text"
                value={filtros.busca ?? ''}
                onChange={e => alterarCampo('busca', e.target.value)}
                placeholder="Buscar por proposta, cliente, CPF/CNPJ, apólice, produto ou corretor..."
                className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {(filtros.busca?.trim().length ?? 0) > 0 && (filtros.busca?.trim().length ?? 0) < 3 && (
                <p className="mt-1 text-xs text-amber-600">Digite pelo menos 3 caracteres para pesquisar.</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMostrarFiltros(prev => !prev)}
              aria-expanded={mostrarFiltros}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <Filter size={16} />Filtros {filtrosExtras > 0 && `(${filtrosExtras})`}
              <ChevronDown size={15} className={mostrarFiltros ? 'rotate-180' : ''} />
            </button>
          </div>
          {mostrarFiltros && (
            <div className="mt-4 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <FiltroDropdown titulo="Corretor" quantidade={filtros.corretor_ids?.length ?? 0}>
                {opcoes.corretores.length > 0 ? opcoes.corretores.map(c => (
                  <FiltroCheckbox key={c.id} checked={(filtros.corretor_ids ?? []).includes(c.id)} label={c.nome} onChange={() => alternarValor('corretor_ids', c.id)} />
                )) : <p className="p-3 text-xs text-slate-500">Nenhum corretor disponível.</p>}
              </FiltroDropdown>
              <FiltroDropdown titulo="Produto" quantidade={filtros.produto_ids?.length ?? 0}>
                {opcoes.produtos.length > 0 ? opcoes.produtos.map(p => (
                  <FiltroCheckbox key={p.id} checked={(filtros.produto_ids ?? []).includes(p.id)} label={p.nome} detalhe={p.categoria} onChange={() => alternarValor('produto_ids', p.id)} />
                )) : <p className="p-3 text-xs text-slate-500">Nenhum produto disponível.</p>}
              </FiltroDropdown>
              <FiltroDropdown titulo="Seguradora" quantidade={filtros.seguradora_ids?.length ?? 0}>
                {opcoes.seguradoras.length > 0 ? opcoes.seguradoras.map(s => (
                  <FiltroCheckbox key={s.id} checked={(filtros.seguradora_ids ?? []).includes(s.id)} label={s.nome} onChange={() => alternarValor('seguradora_ids', s.id)} />
                )) : <p className="p-3 text-xs text-slate-500">Nenhuma seguradora disponível.</p>}
              </FiltroDropdown>
              <FiltroDropdown titulo="Periodicidade" quantidade={filtros.periodicidades?.length ?? 0}>
                {(Object.keys(ROTULOS_PERIODICIDADE_RENOVACAO) as PeriodicidadeRenovacao[]).map(p => (
                  <FiltroCheckbox key={p} checked={(filtros.periodicidades ?? []).includes(p)} label={ROTULOS_PERIODICIDADE_RENOVACAO[p]} onChange={() => alternarPeriodicidade(p)} />
                ))}
              </FiltroDropdown>
              <PeriodoFiltro
                titulo="Venda" inicio={filtros.data_venda_inicio ?? ''} fim={filtros.data_venda_fim ?? ''}
                onInicio={v => alterarCampo('data_venda_inicio', v)} onFim={v => alterarCampo('data_venda_fim', v)}
              />
              <PeriodoFiltro
                titulo="Fim da vigência" inicio={filtros.vigencia_inicio ?? ''} fim={filtros.vigencia_fim ?? ''}
                onInicio={v => alterarCampo('vigencia_inicio', v)} onFim={v => alterarCampo('vigencia_fim', v)}
              />
              <button
                type="button"
                onClick={() => { setFiltros(filtrosIniciais()); setBuscaAplicada(''); setPagina(1); }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={15} />Restaurar filtros
              </button>
              {erroOpcoes && <p className="w-full text-sm text-amber-700">{erroOpcoes}</p>}
            </div>
          )}
        </section>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <p><strong className="text-slate-900 dark:text-white">{total}</strong> renovações encontradas · <strong className="text-slate-900 dark:text-white">{moeda(resultado?.valor_total ?? 0)}</strong> em prêmios atuais</p>
          {total > 0 && <p className="text-xs">Exibindo {inicioExibido}–{fimExibido} de {total}</p>}
        </div>
        {erro && (
          <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <AlertTriangle size={18} className="shrink-0" />{erro}
          </div>
        )}
        {gradePendente ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <Loader2 size={26} className="animate-spin text-blue-600" />
            <p className="mt-3 text-sm text-slate-500">Carregando renovações...</p>
          </div>
        ) : total === 0 ? (
          <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-7 text-center dark:border-slate-700 dark:bg-slate-900">
            <div>
              <CalendarDays size={30} className="mx-auto mb-3 text-slate-400" />
              <p className="font-semibold text-slate-800 dark:text-slate-200">Nenhuma renovação encontrada</p>
              <p className="mt-1 text-sm text-slate-500">Ajuste o período ou os demais filtros.</p>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-left">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3">Proposta / Cliente</th>
                    <th className="px-4 py-3">Venda / Vigência</th>
                    <th className="px-4 py-3">Produto</th>
                    <th className="px-4 py-3">Seguradora</th>
                    <th className="px-4 py-3 text-right">Prêmio atual</th>
                    <th className="px-4 py-3">Apólice atual</th>
                    <th className="px-4 py-3">Corretor</th>
                    <th className="px-4 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(resultado?.dados ?? []).map(item => (
                    <tr key={item.contrato_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-4">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{item.numero_proposta}</p>
                        <p className="mt-1 max-w-[250px] text-sm text-slate-600 dark:text-slate-300">{item.cliente_nome}</p>
                        {vigenciaVencida(item.fim_vigencia) && (
                          <span className="mt-1 mr-1 inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                            Renovação retroativa
                          </span>
                        )}
                        {item.status_contrato === 'ENCERRADO' && (
                          <span className="mt-1 mr-1 inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Encerrado</span>
                        )}
                        {item.renovacao_em_andamento && (
                          <span className="mt-1 inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">Renovação em andamento</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">Venda: {dataBR(item.data_venda)}</p>
                        <p className="mt-1">Início: {dataBR(item.inicio_vigencia)}</p>
                        <p className="mt-1 font-semibold text-blue-700 dark:text-blue-400">Fim: {dataBR(item.fim_vigencia)}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex max-w-[230px] rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">{item.produto_nome}</span>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{ROTULOS_PERIODICIDADE_RENOVACAO[item.periodicidade]}</p>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-300">{item.seguradora_nome || '—'}</td>
                      <td className="px-4 py-4 text-right text-sm font-bold text-slate-800 dark:text-white">{moeda(item.valor_premio_atual)}</td>
                      <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-300">{item.numero_apolice || '—'}</td>
                      <td className="px-4 py-4 text-sm text-slate-600 dark:text-slate-300">{item.corretor_nome}</td>
                      <td className="px-4 py-4 text-right">
                        <Link
                          to={`/whatsapp/propostas/${item.proposta_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Abrir proposta em nova guia"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          Abrir <ExternalLink size={14} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!gradePendente && totalPaginas > 1 && (
          <footer className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500">Página <strong>{pagina}</strong> de <strong>{totalPaginas}</strong></p>
            <div className="flex gap-2">
              <button type="button" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => setPagina(p => Math.max(1, p - 1))} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40 dark:border-slate-700">
                <ChevronLeft size={16} />
              </button>
              <button type="button" aria-label="Próxima página" disabled={pagina >= totalPaginas} onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40 dark:border-slate-700">
                <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
