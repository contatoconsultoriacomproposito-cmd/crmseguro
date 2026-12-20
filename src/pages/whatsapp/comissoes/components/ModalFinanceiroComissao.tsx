import { useEffect, useRef, useState } from "react";
import { X, RefreshCw } from "lucide-react";
import { supabase } from "../../../../lib/supabaseClient";
import { consultarFinanceiroComissoes, estornarBaixaComissao, type FinanceiroComissao, type TipoFinanceiroComissao, type BaixaFinanceiraComissao } from "../services/comissoesFinanceiroService";
import { formatarMoedaComissao } from "../services/comissoesCalculos";
import { ModalBaixaFinanceiraComissao, type AlvoBaixaComissao } from "./ModalBaixaFinanceiraComissao";

type Provisao = { id: string; numero_provisao: number; descricao: string | null; split_id?: string };
type Linha = FinanceiroComissao & { titulo: string; participante: string };
const moeda = (v: number|null) => v == null ? "—" : formatarMoedaComissao(v);
const labels = {PAGA:"Pago",RECEBIDA:"Recebido",PARCIAL:"Parcial",PENDENTE:"Pendente",CANCELADA:"Cancelado",NAO_INTEGRADO:"Sem vínculo financeiro"};

export function ModalFinanceiroComissao({comissaoId,titulo,tipos,tipoInicial,onClose,onAtualizar}:{
  comissaoId:string;titulo:string;tipos:TipoFinanceiroComissao[];tipoInicial?:TipoFinanceiroComissao;onClose:()=>void;onAtualizar:()=>void;
}) {
  const [tipo,setTipo]=useState<TipoFinanceiroComissao>(tipoInicial && tipos.includes(tipoInicial)?tipoInicial:tipos.includes("RECEBER")?"RECEBER":"PAGAR");
  const [linhas,setLinhas]=useState<Linha[]>([]);
  const [loading,setLoading]=useState(true);
  const [erro,setErro]=useState("");
  const [feedback,setFeedback]=useState("");
  const [versao,setVersao]=useState(0);
  const [alvo,setAlvo]=useState<AlvoBaixaComissao|null>(null);
  const [historico,setHistorico]=useState<string|null>(null);
  const [estorno,setEstorno]=useState<{linha:Linha;baixa:BaixaFinanceiraComissao}|null>(null);
  const [motivo,setMotivo]=useState("");
  const [busy,setBusy]=useState(false);
  const trava=useRef(false);
  useEffect(()=>{
    let ativo=true;
    setLoading(true);setErro("");setLinhas([]);setHistorico(null);
    async function carregar(){
      try {
        const tabela=tipo==="RECEBER"?"crm_comissao_recebimentos":"crm_comissao_pagamentos";
        const {data,error}=await supabase.from(tabela).select(tipo==="RECEBER"?"id,numero_provisao,descricao":"id,numero_provisao,descricao,split_id").eq("comissao_id",comissaoId).order("numero_provisao");
        if(error) throw new Error(error.message);
        const provisoes=(data??[]) as unknown as Provisao[];
        const nomes=new Map<string,string>();
        if(tipo==="PAGAR"){
          const {data:splits,error:err}=await supabase.from("crm_comissao_splits").select("id,participante_nome,tipo_participante,usuario_id,residual_corretora").eq("comissao_id",comissaoId);
          if(err) throw new Error(err.message);
          const usuarios=[...new Set((splits??[]).map(s=>s.usuario_id).filter((id): id is string=>typeof id==="string" && !!id))];
          const usuariosNome=new Map<string,string>();
          if(usuarios.length){
            const {data:us}=await supabase.from("usuarios_perfis").select("id,nome").in("id",usuarios);
            for(const u of us??[]) if(u.id&&u.nome) usuariosNome.set(u.id,u.nome);
          }
          for(const s of splits??[]) if(!s.residual_corretora && s.tipo_participante!=="CORRETORA") nomes.set(s.id,s.participante_nome || usuariosNome.get(s.usuario_id??"") || s.tipo_participante);
        }
        const elegiveis=provisoes.filter(p=>tipo==="RECEBER" || (p.split_id && nomes.has(p.split_id)));
        const financeiro=await consultarFinanceiroComissoes(tipo,elegiveis.map(p=>p.id));
        const porId=new Map(financeiro.map(f=>[f.provisao_id,f]));
        const novas=elegiveis.flatMap(p=>{const f=porId.get(p.id);return f?[{...f,titulo:p.descricao||"Provisão "+p.numero_provisao,participante:tipo==="RECEBER"?"Seguradora":nomes.get(p.split_id??"")??"Participante"}]:[];});
        if(ativo) setLinhas(novas);
      }catch(e){if(ativo)setErro(e instanceof Error?e.message:"Falha ao consultar provisões.");}
      finally{if(ativo)setLoading(false);}
    }
    void carregar();return()=>{ativo=false;};
  },[comissaoId,tipo,versao]);
  function atualizar(){setLoading(true);setLinhas([]);setVersao(v=>v+1);onAtualizar();}
  async function abrirHistorico(linha:Linha){
    if(trava.current)return;
    if(historico===linha.provisao_id){setHistorico(null);return;}
    trava.current=true;setBusy(true);setErro("");
    try{
      const [r]=await consultarFinanceiroComissoes(tipo,[linha.provisao_id],true);
      if(!r)throw new Error("Provisão não disponível.");
      setLinhas(ls=>ls.map(l=>l.provisao_id===r.provisao_id?{...l,...r}:l));setHistorico(r.provisao_id);
    }catch(e){setErro(e instanceof Error?e.message:"Falha ao carregar baixas.");}
    finally{setBusy(false);trava.current=false;}
  }
  async function confirmarEstorno(){
    if(!estorno||!motivo.trim()||trava.current)return;
    trava.current=true;setBusy(true);setErro("");
    try{
      await estornarBaixaComissao(tipo,estorno.linha.provisao_id,estorno.baixa.id,motivo);
      setEstorno(null);setFeedback("Baixa estornada no financeiro.");atualizar();
    }catch(e){setErro(e instanceof Error?e.message:"Falha ao estornar.");}
    finally{setBusy(false);trava.current=false;}
  }
  return <div role="dialog" aria-modal="true" aria-label="Financeiro da comissão" className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 p-3">
    <section className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-slate-950">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b p-4 dark:border-slate-800"><div><h2 className="text-lg font-semibold">Financeiro da comissão</h2><p className="text-xs text-slate-500">{titulo}</p></div><div className="flex gap-2"><button type="button" disabled={loading||busy} onClick={atualizar} className="rounded-lg border p-2" aria-label="Atualizar"><RefreshCw size={16}/></button><button type="button" disabled={busy} onClick={onClose} aria-label="Fechar"><X size={20}/></button></div></header>
      <div className="flex gap-2 border-b p-3 dark:border-slate-800">{tipos.map(t=><button key={t} type="button" disabled={busy} onClick={()=>{if(t!==tipo){setLoading(true);setLinhas([]);setTipo(t);setFeedback("");setEstorno(null);}}} className={`rounded-lg px-4 py-2 text-sm font-medium ${tipo===t?"bg-blue-600 text-white":"bg-slate-100 dark:bg-slate-800"}`}>{t==="RECEBER"?"Recebimentos da seguradora":"Repasses aos participantes"}</button>)}</div>
      <div className="overflow-auto p-4">
        <p className="mb-3 text-xs text-slate-500">As baixas e os estornos são os mesmos registros do {tipo==="RECEBER"?"Contas a Receber":"Contas a Pagar"}. Não há lançamento duplicado.</p>
        {erro&&<div role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{erro}</div>}
        {feedback&&<div role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">{feedback}</div>}
        {loading?<p className="py-6 text-center text-sm text-slate-500">Carregando saldos…</p>:!linhas.length?<p className="py-6 text-center text-sm text-slate-500">Nenhuma provisão disponível para esta consulta.</p>:linhas.map(l=><article key={l.provisao_id} className="mb-3 rounded-xl border p-3 dark:border-slate-800">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-semibold">{l.participante} · {l.titulo}</p><p className="text-xs text-slate-500">Vencimento: {l.data_vencimento?.split("-").reverse().join("/")??"—"}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium dark:bg-slate-800">{labels[l.status_financeiro]}</span></div>
          <div className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Previsto",l.valor_previsto],["Liquidado",l.valor_baixado],["Valor efetivo",l.valor_liquido],["Saldo",l.saldo_pendente]].map(([label,v])=><div key={String(label)} className="text-xs text-slate-500">{label}<strong className="block text-sm text-slate-800 dark:text-slate-200">{moeda(v as number|null)}</strong></div>)}</div>
          <div className="flex flex-wrap gap-2">{l.pode_baixar&&l.integrado&&Number(l.saldo_pendente)>0&&<button disabled={busy} onClick={()=>setAlvo({tipo,id:l.provisao_id,saldo:Number(l.saldo_pendente),titulo:l.participante+" · "+l.titulo})} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">{tipo==="RECEBER"?"Receber":"Pagar"}</button>}{l.quantidade_baixas>0&&<button disabled={busy} onClick={()=>void abrirHistorico(l)} className="rounded-lg border px-3 py-2 text-xs dark:border-slate-700">{historico===l.provisao_id?"Ocultar baixas":"Ver baixas ("+l.quantidade_baixas+")"}</button>}{!l.integrado&&<p className="text-xs text-amber-700 dark:text-amber-300">Sem lançamento vinculado. Não é possível baixar.</p>}</div>
          {historico===l.provisao_id&&<div className="mt-3 space-y-2 border-t pt-3 dark:border-slate-800">{(l.baixas_ativas??[]).map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-900"><div>{b.data?.split("-").reverse().join("/")} · {moeda(b.valor_baixado)} liquidado · {moeda(b.valor_liquido)} efetivo · {b.forma??"—"}{b.numero_documento&&" · "+b.numero_documento}</div>{l.pode_estornar&&<button disabled={busy} onClick={()=>{setEstorno({linha:l,baixa:b});setMotivo("");setErro("");}} className="rounded-lg border border-red-300 px-3 py-1 text-red-700 dark:text-red-300">Estornar</button>}</div>)}</div>}
        </article>)}
      </div>
    </section>
    {alvo&&<ModalBaixaFinanceiraComissao alvo={alvo} onClose={()=>{setAlvo(null);atualizar();}} onSuccess={()=>{setAlvo(null);setFeedback("Baixa registrada no financeiro.");atualizar();}}/>}
    {estorno&&<div role="dialog" aria-modal="true" aria-label="Estornar baixa" className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 p-4"><form onSubmit={e=>{e.preventDefault();void confirmarEstorno();}} className="w-full max-w-md rounded-xl bg-white p-5 dark:bg-slate-950"><h3 className="font-semibold">Estornar baixa de {moeda(estorno.baixa.valor_baixado)}</h3><p className="my-2 text-xs text-slate-500">Somente a baixa selecionada será estornada. O saldo será recomposto no financeiro.</p><label className="text-xs">Motivo obrigatório<textarea value={motivo} maxLength={2000} onChange={e=>setMotivo(e.target.value)} disabled={busy} required className="mt-1 w-full rounded-lg border p-2 dark:bg-slate-900"/></label>{erro&&<p role="alert" className="mt-2 text-xs text-red-600">{erro}</p>}<div className="mt-3 flex justify-end gap-2"><button type="button" disabled={busy} onClick={()=>{setEstorno(null);atualizar();}} className="rounded-lg border px-3 py-2 text-sm">Cancelar</button><button type="submit" disabled={busy||!motivo.trim()} className="rounded-lg bg-red-700 px-3 py-2 text-sm text-white disabled:opacity-40">{busy?"Estornando…":"Estornar baixa"}</button></div></form></div>}
  </div>;
}
