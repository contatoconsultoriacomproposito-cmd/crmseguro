import { supabase } from "../../../../lib/supabaseClient";
export type TipoFinanceiroComissao = "PAGAR" | "RECEBER";
export type StatusFinanceiroComissao = "PAGA" | "RECEBIDA" | "PARCIAL" | "PENDENTE" | "CANCELADA" | "NAO_INTEGRADO";
export interface BaixaFinanceiraComissao {
  id: string; data: string; valor_baixado: number; valor_liquido: number;
  juros: number; multa: number; desconto: number; forma: string | null; numero_documento: string | null;
}
export interface FinanceiroComissao {
  provisao_id: string; integrado: boolean; status_financeiro: StatusFinanceiroComissao;
  valor_previsto: number; valor_baixado: number | null; valor_liquido: number | null;
  saldo_pendente: number | null; data_vencimento: string | null; ultima_data_baixa: string | null;
  quantidade_baixas: number; pode_baixar: boolean; pode_estornar: boolean; baixas_ativas: BaixaFinanceiraComissao[] | null;
}
export const FORMAS = [
  ["PIX","Pix"], ["BOLETO","Boleto"], ["TRANSFERENCIA","Transferência"], ["DEBITO_CONTA","Débito em conta"],
  ["CARTAO_CREDITO","Cartão de crédito"], ["CARTAO_DEBITO","Cartão de débito"], ["DINHEIRO","Dinheiro"], ["CHEQUE","Cheque"], ["OUTROS","Outros"],
] as const;
export function hojeBrasil(): string {
  const p = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit"}).formatToParts(new Date());
  return ["year","month","day"].map(k => p.find(x => x.type === k)?.value).join("-");
}
export function centavos(valor: string): number {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(valor.trim())) return NaN;
  const [inteiro, decimal = ""] = valor.trim().replace(",", ".").split(".");
  const n = Number(inteiro) * 100 + Number(decimal.padEnd(2,"0"));
  return Number.isSafeInteger(n) && n <= 99999999999999 ? n : NaN;
}
export interface DadosBaixa {
  operacaoId: string; saldo: number; data: string; valor: number; forma: string;
  juros: number; multa: number; desconto: number; documento: string; observacoes: string;
}
function numero(n: number | null): number | null { return n == null ? null : Number(n); }
export async function consultarFinanceiroComissoes(tipo: TipoFinanceiroComissao, ids: string[], historico = false): Promise<FinanceiroComissao[]> {
  const unicos = [...new Set(ids)];
  const tamanho = historico ? 20 : 100;
  const resultado: FinanceiroComissao[] = [];
  for (let i=0; i<unicos.length; i+=tamanho) {
    const {data,error} = await supabase.rpc("crm_comissoes_financeiro_consultar_v1", {p_tipo:tipo,p_provisao_ids:unicos.slice(i,i+tamanho),p_incluir_baixas:historico});
    if (error) throw new Error(error.message);
    if (!Array.isArray(data)) throw new Error("Resposta financeira inválida.");
    for (const r of data as FinanceiroComissao[]) {
      resultado.push({...r,valor_previsto:Number(r.valor_previsto),valor_baixado:numero(r.valor_baixado),valor_liquido:numero(r.valor_liquido),saldo_pendente:numero(r.saldo_pendente),quantidade_baixas:Number(r.quantidade_baixas)});
    }
  }
  return resultado;
}
export async function registrarBaixaComissao(tipo: TipoFinanceiroComissao | "PROPRIA", id: string, d: DadosBaixa): Promise<void> {
  const comum = {p_operacao_id:d.operacaoId,p_saldo_esperado:d.saldo,p_valor_baixado:d.valor,p_numero_documento:d.documento.trim()||null,p_observacoes:d.observacoes.trim()||null};
  const {data,error} = tipo === "PROPRIA"
    ? await supabase.rpc("crm_comissoes_baixar_repasse_proprio_v1",{...comum,p_pagamento_id:id,p_data_pagamento:d.data,p_forma_pagamento:d.forma})
    : await supabase.rpc("crm_comissoes_financeiro_baixar_v1",{...comum,p_tipo:tipo,p_provisao_id:id,p_data:d.data,p_forma:d.forma,p_juros:d.juros,p_multa:d.multa,p_desconto:d.desconto});
  if (error) throw new Error(error.message);
  if (!data?.baixa_id) throw new Error("Resposta de baixa não reconhecida. Atualize antes de iniciar outra operação.");
}
export async function estornarBaixaComissao(tipo: TipoFinanceiroComissao, id: string, baixaId: string, motivo: string): Promise<void> {
  const {data,error} = await supabase.rpc("crm_comissoes_financeiro_estornar_v1",{p_tipo:tipo,p_provisao_id:id,p_baixa_id:baixaId,p_motivo:motivo.trim()});
  if (error) throw new Error(error.message);
  if (!data?.baixa_id) throw new Error("Resposta de estorno não reconhecida. Atualize os dados.");
}

// Fase 02F: uma única chamada transacional, sem baixar itens sequencialmente.
export type TipoLoteComissao = TipoFinanceiroComissao | "PROPRIA";
export const LIMITE_LOTE_COMISSAO = 50;
export interface ProvisaoLoteComissao {
  id: string;
  saldo: number;
  cliente: string;
  apolice: string;
  participante: string;
  descricao: string;
  vencimento: string | null;
}
export interface DadosLoteComissao {
  loteId: string;
  itens: { provisao_id: string; saldo_esperado: number; valor_baixado?: number }[];
  data: string;
  forma: string;
  documento: string;
  observacoes: string;
}
export function saldoLoteValido(saldo: number | null | undefined): saldo is number {
  return typeof saldo === "number" && Number.isFinite(saldo) && saldo > 0 &&
    saldo <= 999999999999.99 && Math.abs(saldo - Math.round(saldo * 100) / 100) < 0.000001;
}
export function elegivelLoteAdmin(f: FinanceiroComissao | undefined): f is FinanceiroComissao & {saldo_pendente:number} {
  return !!f && f.integrado && f.pode_baixar && (f.status_financeiro === "PENDENTE" || f.status_financeiro === "PARCIAL") &&
    saldoLoteValido(f.saldo_pendente);
}
export function totalCentavosLote(itens: readonly {saldo_esperado:number;valor_baixado?:number}[]): number {
  return itens.reduce((total, item) => total + Math.round((item.valor_baixado===undefined?item.saldo_esperado:item.valor_baixado) * 100), 0);
}
export async function registrarBaixaLoteComissoes(tipo: TipoLoteComissao, d: DadosLoteComissao): Promise<{quantidade:number;total:number;idempotente:boolean}> {
  if (!["PAGAR","RECEBER","PROPRIA"].includes(tipo) || !d.loteId || d.itens.length < 1 || d.itens.length > LIMITE_LOTE_COMISSAO ||
      new Set(d.itens.map(i=>i.provisao_id)).size !== d.itens.length || d.itens.some(i=>!i.provisao_id || !saldoLoteValido(i.saldo_esperado) ||
        (i.valor_baixado!==undefined && (!saldoLoteValido(i.valor_baixado) || Math.round(i.valor_baixado*100)>Math.round(i.saldo_esperado*100)))) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(d.data) || d.data > hojeBrasil() || !FORMAS.some(([id])=>id===d.forma) ||
      d.documento.trim().length > 200 || d.observacoes.trim().length > 2000) {
    throw new Error("Dados do lote inválidos. Confira as provisões e a data.");
  }
  const total = totalCentavosLote(d.itens);
  const {data,error}=await supabase.rpc("crm_comissoes_baixar_lote_v1", {
    p_tipo:tipo,p_lote_id:d.loteId,
    p_itens:d.itens.map(i=>({provisao_id:i.provisao_id,saldo_esperado:i.saldo_esperado,
      ...(i.valor_baixado===undefined?{}:{valor_baixado:i.valor_baixado})})),
    p_data:d.data,p_forma:d.forma,p_numero_documento:d.documento.trim()||null,p_observacoes:d.observacoes.trim()||null,
  });
  if(error)throw new Error(error.message);
  if(!data || data.status!=="CONCLUIDO" || data.lote_id!==d.loteId || data.tipo!==tipo ||
    Number(data.quantidade)!==d.itens.length || Math.round(Number(data.total_baixado)*100)!==total ||
    typeof data.idempotente!=="boolean" || !Array.isArray(data.itens) || data.itens.length!==d.itens.length ||
    (data.idempotente ? Number(data.novas_baixas)!==0 || Number(data.repeticoes)!==d.itens.length :
      Number(data.novas_baixas)!==d.itens.length || Number(data.repeticoes)!==0) ||
    new Set(data.itens.map((i:{provisao_id:string})=>i.provisao_id)).size!==d.itens.length ||
    !d.itens.every(i=>data.itens.some((r:{provisao_id:string;status_baixa:string;valor_baixado:number;baixa_id:string})=>
      r.provisao_id===i.provisao_id && r.status_baixa==="ATIVA" && !!r.baixa_id &&
      Math.round(Number(r.valor_baixado)*100)===Math.round((i.valor_baixado===undefined?i.saldo_esperado:i.valor_baixado)*100)))) {
    throw new Error("Resposta do lote não reconhecida. Tente novamente com o mesmo lote ou feche e atualize os saldos.");
  }
  return {quantidade:d.itens.length,total:total/100,idempotente:data.idempotente};
}
