import { ROTULOS_PERIODICIDADE_RENOVACAO, type FiltrosRenovacoes, type ResultadoRenovacoes } from '../types/renovacoes';

function dataExcel(valor: string | null | undefined): Date | null {
  if (!valor || !/^\d{4}-\d{2}-\d{2}/.test(valor)) return null;
  const data = new Date(valor.slice(0, 10) + 'T00:00:00Z');
  return Number.isNaN(data.getTime()) ? null : data;
}

export async function gerarExcelRenovacoes(
  resultado: ResultadoRenovacoes,
  filtros: FiltrosRenovacoes,
): Promise<void> {
  if (resultado.excedeu_limite_exportacao || resultado.dados.length !== resultado.total) {
    throw new Error('A exportação não contém a carteira completa. Reduza o período ou refine os filtros.');
  }
  const modulo = await import('exceljs');
  const Workbook = modulo.Workbook ?? (modulo as unknown as { default?: typeof modulo }).default?.Workbook;
  if (!Workbook) throw new Error('Biblioteca de exportação Excel indisponível.');
  const workbook = new Workbook();
  workbook.creator = 'SeguroCRM';
  workbook.created = new Date();

  const planilha = workbook.addWorksheet('Renovações', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  planilha.columns = [
    { header: 'Proposta', key: 'proposta', width: 20 },
    { header: 'Cliente', key: 'cliente', width: 42 },
    { header: 'Tipo', key: 'tipo', width: 9 },
    { header: 'Venda', key: 'venda', width: 14 },
    { header: 'Início da vigência', key: 'inicio', width: 21 },
    { header: 'Fim da vigência', key: 'fim', width: 21 },
    { header: 'Produto', key: 'produto', width: 38 },
    { header: 'Periodicidade', key: 'periodicidade', width: 18 },
    { header: 'Prêmio atual (R$)', key: 'premio', width: 21 },
    { header: 'Apólice', key: 'apolice', width: 24 },
    { header: 'Corretor', key: 'corretor', width: 30 },
    { header: 'Renovação em andamento', key: 'renovando', width: 26 },
  ];
  for (const item of resultado.dados) {
    planilha.addRow({
      proposta: String(item.numero_proposta ?? ''),
      cliente: item.cliente_nome,
      tipo: item.cliente_tipo,
      venda: dataExcel(item.data_venda),
      inicio: dataExcel(item.inicio_vigencia),
      fim: dataExcel(item.fim_vigencia),
      produto: item.produto_nome,
      periodicidade: ROTULOS_PERIODICIDADE_RENOVACAO[item.periodicidade],
      premio: item.valor_premio_atual,
      apolice: String(item.numero_apolice ?? ''),
      corretor: item.corretor_nome,
      renovando: item.renovacao_em_andamento ? 'Sim' : 'Não',
    });
  }
  const cabecalho = planilha.getRow(1);
  cabecalho.height = 26;
  cabecalho.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cabecalho.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  cabecalho.alignment = { vertical: 'middle', wrapText: true };
  for (const key of ['venda', 'inicio', 'fim']) planilha.getColumn(key).numFmt = 'dd/mm/yyyy';
  planilha.getColumn('premio').numFmt = '#,##0.00';
  planilha.getColumn('proposta').numFmt = '@';
  planilha.getColumn('apolice').numFmt = '@';
  planilha.autoFilter = { from: 'A1', to: 'L1' };
  planilha.eachRow((linha, n) => {
    if (n > 1 && n % 2 === 0) linha.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  });

  const resumo = workbook.addWorksheet('Resumo');
  resumo.columns = [{ width: 44 }, { width: 24 }, { width: 24 }];
  resumo.addRow(['Relatório de renovações']);
  resumo.getRow(1).font = { bold: true, size: 16, color: { argb: 'FF1D4ED8' } };
  resumo.addRow(['Quantidade de contratos', resultado.total]);
  resumo.addRow(['Prêmio atual total (R$)', resultado.valor_total]);
  resumo.getCell('B3').numFmt = '#,##0.00';
  resumo.addRow(['Vencimento de', dataExcel(filtros.vigencia_inicio)]);
  resumo.addRow(['Vencimento até', dataExcel(filtros.vigencia_fim)]);
  resumo.addRow(['Venda de', dataExcel(filtros.data_venda_inicio)]);
  resumo.addRow(['Venda até', dataExcel(filtros.data_venda_fim)]);
  for (let i = 4; i <= 7; i++) resumo.getCell(`B${i}`).numFmt = 'dd/mm/yyyy';
  resumo.addRow(['Periodicidade', (filtros.periodicidades?.length ? filtros.periodicidades : ['ANUAL','PERSONALIZADO'] as const)
    .map(p => ROTULOS_PERIODICIDADE_RENOVACAO[p]).join(', ')]);
  resumo.addRow([]);
  const topo = resumo.addRow(['Produto', 'Contratos', 'Prêmio atual (R$)']);
  topo.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  topo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  for (const p of resultado.por_produto) {
    const linha = resumo.addRow([p.produto_nome, p.quantidade, p.valor_total]);
    linha.getCell(3).numFmt = '#,##0.00';
  }
  const bytes = await workbook.xlsx.writeBuffer();
  const arquivo = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = url;
  const agora = new Date();
  const dia = `${agora.getFullYear()}-${String(agora.getMonth()+1).padStart(2,'0')}-${String(agora.getDate()).padStart(2,'0')}`;
  link.download = `renovacoes_${dia}.xlsx`;
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}
