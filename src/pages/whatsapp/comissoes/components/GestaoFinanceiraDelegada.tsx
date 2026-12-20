import { useEffect, useState } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { ModalFinanceiroComissao } from "./ModalFinanceiroComissao";
import { ModalBaixaLoteComissoes, type AberturaLoteComissao } from "./ModalBaixaLoteComissoes";
import { formatarMoedaComissao } from "../services/comissoesCalculos";
import { consultarFinanceiroComissoes, elegivelLoteAdmin, type ProvisaoLoteComissao, type TipoFinanceiroComissao } from "../services/comissoesFinanceiroService";
type Registro = {id:string;crm_contratos:{numero_apolice:string|null;data_venda:string|null}|null};
export function GestaoFinanceiraDelegada({tenantId,tipos,tiposLote=[],onAtualizar}:{tenantId:string;tipos:TipoFinanceiroComissao[];tiposLote?:TipoFinanceiroComissao[];onAtualizar?:()=>void}) {
  const [busca,setBusca]=useState("");
  const [filtro,setFiltro]=useState("");
  const [pagina,setPagina]=useState(0);
  const [lista,setLista]=useState<Registro[]>([]);
  const [total,setTotal]=useState(0);
  const [loading,setLoading]=useState(true);
  const [erro,setErro]=useState("");
  const [alvo,setAlvo]=useState<Registro|null>(null);
  const [lote,setLote]=useState<AberturaLoteComissao|null>(null);
  const [feedback,setFeedback]=useState("");
  function abrirLote(tipo:TipoFinanceiroComissao){
    const contratos=new Map(lista.map(r=>[r.id,r]));
    setFeedback("");
    setLote({tipo,escopo:"Provisões elegíveis dos contratos da página atual da gestão financeira",carregar:async()=>{
      const ids=[...contratos.keys()];
      if(!ids.length)return [];
      const tabela=tipo==="RECEBER"?"crm_comissao_recebimentos":"crm_comissao_pagamentos";
      const {data,error}=await supabase.from(tabela).select(tipo==="RECEBER"?"id,comissao_id,numero_provisao,descricao":"id,comissao_id,numero_provisao,descricao,split_id").eq("corretora_id",tenantId).in("comissao_id",ids);
      if(error)throw new Error(error.message);
      const provisoes=(data??[]) as unknown as {id:string;comissao_id:string;numero_provisao:number;descricao:string|null;split_id?:string}[];
      const nomes=new Map<string,string>();
      if(tipo==="PAGAR"){
        const {data:splits,error:err}=await supabase.from("crm_comissao_splits").select("id,participante_nome,tipo_participante,usuario_id,residual_corretora").eq("corretora_id",tenantId).in("comissao_id",ids);
        if(err)throw new Error(err.message);
        const usuarios=[...new Set((splits??[]).map(s=>s.usuario_id).filter((id):id is string=>typeof id==="string"&&!!id))];
        const nomeUsuario=new Map<string,string>();
        if(usuarios.length){
          const {data:us,error:ue}=await supabase.from("usuarios_perfis").select("id,nome").in("id",usuarios);
          if(ue)throw new Error(ue.message);
          for(const u of us??[])if(u.id&&u.nome)nomeUsuario.set(u.id,u.nome);
        }
        for(const s of splits??[])if(!s.residual_corretora&&s.tipo_participante!=="CORRETORA")
          nomes.set(s.id,s.participante_nome||nomeUsuario.get(s.usuario_id??"")||(s.tipo_participante+" · "+s.id.slice(0,8)));
      }
      const elegiveis=provisoes.filter(p=>tipo==="RECEBER"||(p.split_id&&nomes.has(p.split_id)));
      const mapa=new Map((await consultarFinanceiroComissoes(tipo,elegiveis.map(p=>p.id))).map(f=>[f.provisao_id,f]));
      return elegiveis.flatMap((p):ProvisaoLoteComissao[]=>{
        const f=mapa.get(p.id);
        if(!elegivelLoteAdmin(f))return [];
        return [{id:p.id,saldo:f.saldo_pendente,cliente:"Contrato",apolice:contratos.get(p.comissao_id)?.crm_contratos?.numero_apolice??"—",
          participante:tipo==="RECEBER"?"Seguradora":nomes.get(p.split_id??"")??"Participante",descricao:p.descricao||"Provisão "+p.numero_provisao,vencimento:f.data_vencimento}];
      });
    }});
  }
  useEffect(()=>{
    let ativo=true;setLoading(true);setErro("");setLista([]);
    async function carregar(){
      try{
        let q=supabase.from("crm_comissoes").select("id,crm_contratos!inner(numero_apolice,data_venda)",{count:"exact"}).eq("corretora_id",tenantId);
        if(filtro)q=q.ilike("crm_contratos.numero_apolice",`%${filtro.replace(/[%_\\]/g,"")}%`);
        const {data,error,count}=await q.order("created_at",{ascending:false}).order("id").range(pagina*20,pagina*20+19);
        if(error)throw new Error(error.message);
        if(ativo){setLista((data??[]) as unknown as Registro[]);setTotal(count??0);}
      }catch(e){if(ativo)setErro(e instanceof Error?e.message:"Falha na consulta.");}
      finally{if(ativo)setLoading(false);}
    }
    void carregar();return()=>{ativo=false;};
  },[tenantId,pagina,filtro]);
  return <section className="rounded-xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
    <h2 className="font-semibold">Gestão financeira de comissões</h2><p className="mt-1 text-xs text-slate-500">Consulte os contratos autorizados e registre baixas nas provisões permitidas.</p>
    <form className="my-4 flex gap-2" onSubmit={e=>{e.preventDefault();setFiltro(busca.trim());setPagina(0);}}><input value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Número da apólice" className="min-w-0 flex-1 rounded-lg border p-2 text-sm dark:bg-slate-900" /><button className="rounded-lg bg-blue-600 px-3 text-sm text-white">Buscar</button></form>
    {!!tiposLote.length&&<div className="mb-3 flex flex-wrap gap-2">{tiposLote.map(t=><button key={t} type="button" disabled={loading||!lista.length} onClick={()=>abrirLote(t)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{t==="RECEBER"?"Receber em lote":"Pagar em lote"}</button>)}</div>}
    {feedback&&<p role="status" className="mb-2 text-sm text-emerald-700 dark:text-emerald-300">{feedback}</p>}
    {erro&&<p role="alert" className="text-sm text-red-600">{erro}</p>}
    {loading?<p className="text-sm text-slate-500">Carregando contratos…</p>:lista.length===0?<p className="text-sm text-slate-500">Nenhuma comissão acessível.</p>:lista.map(r=><div key={r.id} className="flex items-center justify-between gap-2 border-b py-3 dark:border-slate-800"><div className="text-sm">Apólice {r.crm_contratos?.numero_apolice??"não informada"}<p className="text-xs text-slate-500">Venda: {r.crm_contratos?.data_venda??"—"}</p></div><button onClick={()=>setAlvo(r)} className="rounded-lg border px-3 py-2 text-xs">Recebimentos e repasses</button></div>)}
    <div className="mt-3 flex justify-between text-xs"><button disabled={loading||pagina===0} onClick={()=>setPagina(p=>p-1)} className="rounded border px-3 py-2 disabled:opacity-40">Anterior</button><span>Página {pagina+1} de {Math.max(1,Math.ceil(total/20))}</span><button disabled={loading||(pagina+1)*20>=total} onClick={()=>setPagina(p=>p+1)} className="rounded border px-3 py-2 disabled:opacity-40">Próxima</button></div>
    {lote&&lote.tipo!=="PROPRIA"&&tiposLote.includes(lote.tipo)&&<ModalBaixaLoteComissoes abertura={lote} onClose={()=>{setLote(null);onAtualizar?.();}} onSuccess={r=>{setLote(null);setFeedback((r.idempotente?"Lote já registrado: ":"Baixa em lote registrada: ")+r.quantidade+" provisão(ões) · "+formatarMoedaComissao(r.total)+".");onAtualizar?.();}}/>}
    {alvo&&<ModalFinanceiroComissao comissaoId={alvo.id} titulo={"Apólice "+(alvo.crm_contratos?.numero_apolice??"—")} tipos={tipos} onClose={()=>setAlvo(null)} onAtualizar={()=>{}}/>}
  </section>;
}
