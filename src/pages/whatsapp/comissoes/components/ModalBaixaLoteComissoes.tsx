import { useEffect, useMemo, useRef, useState } from "react";
import { X, Wallet } from "lucide-react";
import { centavos, FORMAS, hojeBrasil, LIMITE_LOTE_COMISSAO, registrarBaixaLoteComissoes, saldoLoteValido, totalCentavosLote, type DadosLoteComissao, type ProvisaoLoteComissao, type TipoLoteComissao } from "../services/comissoesFinanceiroService";
import { formatarMoedaComissao } from "../services/comissoesCalculos";

export interface AberturaLoteComissao {
  tipo: TipoLoteComissao;
  carregar: () => Promise<ProvisaoLoteComissao[]>;
  escopo: string;
}
const campo = "w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const botao = "rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40 dark:border-slate-700";
export function ModalBaixaLoteComissoes({ abertura, onClose, onSuccess }: {
  abertura: AberturaLoteComissao;
  onClose: () => void;
  onSuccess: (r: {quantidade:number;total:number;idempotente:boolean}) => void;
}) {
  const {tipo,carregar,escopo}=abertura;
  const [linhas,setLinhas]=useState<ProvisaoLoteComissao[]>([]);
  const [loading,setLoading]=useState(true);
  const [erro,setErro]=useState("");
  const [busca,setBusca]=useState("");
  const [ids,setIds]=useState<string[]>([]);
  const [valores,setValores]=useState<Record<string,string>>({});
  const [data,setData]=useState(hojeBrasil);
  const [forma,setForma]=useState("PIX");
  const [documento,setDocumento]=useState("");
  const [obs,setObs]=useState("");
  const [busy,setBusy]=useState(false);
  const [tentativa,setTentativa]=useState<DadosLoteComissao|null>(null);
  const [revisar,setRevisar]=useState(false);
  const [conferido,setConferido]=useState(false);
  const formRevisao=useRef<HTMLFormElement>(null);
  const trava=useRef(false);
  useEffect(()=>{
    let ativo=true;
    setLoading(true);setErro("");setLinhas([]);setIds([]);setValores({});setConferido(false);setRevisar(false);
    void carregar().then(rows=>{
      if(!ativo)return;
      const mapa=new Map<string,ProvisaoLoteComissao>();
      for(const r of rows)if(saldoLoteValido(r.saldo)&&r.id)mapa.set(r.id,r);
      setLinhas([...mapa.values()].sort((a,b)=>(a.vencimento??"9999").localeCompare(b.vencimento??"9999")||a.cliente.localeCompare(b.cliente,"pt-BR")||a.id.localeCompare(b.id)));
    }).catch(e=>{if(ativo)setErro(e instanceof Error?e.message:"Não foi possível consultar as provisões.");})
      .finally(()=>{if(ativo)setLoading(false);});
    return ()=>{ativo=false;};
  },[carregar]);
  const marcados=useMemo(()=>new Set(ids),[ids]);
  const selecionadas=useMemo(()=>linhas.filter(l=>marcados.has(l.id)),[linhas,marcados]);
  const visiveis=useMemo(()=>{
    const q=busca.toLocaleLowerCase("pt-BR").trim();
    return linhas.filter(l=>!q||[l.cliente,l.apolice,l.participante,l.descricao,l.vencimento??""].join(" ").toLocaleLowerCase("pt-BR").includes(q));
  },[linhas,busca]);
  const saldoTotalCentavos=totalCentavosLote(selecionadas.map(l=>({saldo_esperado:l.saldo})));
  const valorTexto=(l:ProvisaoLoteComissao)=>valores[l.id]??l.saldo.toFixed(2).replace(".",",");
  const valorValido=(l:ProvisaoLoteComissao)=>{
    const n=centavos(valorTexto(l));
    return Number.isSafeInteger(n)&&n>0&&n<=Math.round(l.saldo*100);
  };
  const valoresValidos=selecionadas.length>0&&selecionadas.every(valorValido);
  const itensBaixa=selecionadas.map(l=>({provisao_id:l.id,saldo_esperado:l.saldo,valor_baixado:centavos(valorTexto(l))/100}));
  const baixaTotalCentavos=valoresValidos?totalCentavosLote(itensBaixa):NaN;
  const quantidadeParciais=valoresValidos?itensBaixa.filter(i=>Math.round(i.valor_baixado*100)<Math.round(i.saldo_esperado*100)).length:0;
  function abrirRevisao(){
    // Apenas prepara os campos. Nenhuma RPC de baixa é chamada nesta etapa.
    setValores(atuais=>Object.fromEntries(selecionadas.map(l=>[l.id,atuais[l.id]??l.saldo.toFixed(2).replace(".",",")])));
    setConferido(false);setRevisar(true);setErro("");
  }
  const todasVisiveis=visiveis.length>0&&visiveis.every(l=>marcados.has(l.id));
  const uniao=new Set([...ids,...visiveis.map(l=>l.id)]);
  const limiteAtingido=ids.length>=LIMITE_LOTE_COMISSAO;
  function marcar(id:string,checked:boolean) {
    if(revisar||tentativa||trava.current)return;
    setIds(atuais=>checked?(atuais.includes(id)||atuais.length>=LIMITE_LOTE_COMISSAO?atuais:[...atuais,id]):atuais.filter(i=>i!==id));
  }
  function marcarVisiveis(){
    if(revisar||tentativa||trava.current)return;
    if(todasVisiveis)setIds(atuais=>atuais.filter(id=>!visiveis.some(l=>l.id===id)));
    else if(uniao.size<=LIMITE_LOTE_COMISSAO)setIds([...uniao]);
  }
  function fechar(){
    if(!trava.current)onClose();
  }
  async function confirmar(){
    if(trava.current||loading||!revisar||!conferido||!valoresValidos||!selecionadas.length||selecionadas.length>LIMITE_LOTE_COMISSAO||!data||data>hojeBrasil())return;
    if(!tentativa && (!formRevisao.current || !formRevisao.current.reportValidity()))return;
    trava.current=true;setBusy(true);setErro("");
    try{
      const payload=tentativa??{loteId:crypto.randomUUID(),itens:itensBaixa,data,forma,documento,observacoes:obs};
      setTentativa(payload);
      const resultado=await registrarBaixaLoteComissoes(tipo,payload);
      onSuccess(resultado);
    }catch(e){setErro(e instanceof Error?e.message:"Não foi possível concluir o lote.");}
    finally{trava.current=false;setBusy(false);}
  }
  const titulo=tipo==="PAGAR"?"Pagar comissões em lote":tipo==="PROPRIA"?"Receber minhas comissões em lote":"Receber comissões em lote";
  const bloquear=busy||!!tentativa;
  return <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 p-3">
    <section className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-slate-950">
      <header className="flex items-start justify-between gap-3 border-b p-4 dark:border-slate-800">
        <div><h2 className="flex items-center gap-2 text-lg font-semibold"><Wallet size={19}/>{titulo}</h2><p className="text-xs text-slate-500">{escopo}</p></div>
        <button type="button" disabled={busy} onClick={fechar} aria-label="Fechar" className="rounded-lg p-2 disabled:opacity-40"><X size={20}/></button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <div className="mb-3 rounded-lg bg-blue-50 p-3 text-xs text-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
          {revisar?"Edite o valor de cada baixa se necessário. Confirme somente valores efetivamente recebidos ou pagos.":"Selecione provisões com saldo pendente. Na revisão você poderá baixar o saldo integral ou parte dele, sem juros, multa ou desconto."}
          {" "}A baixa é registrada diretamente no {tipo==="RECEBER"?"Contas a Receber":"Contas a Pagar"} da corretora.
        </div>
        {!revisar&&<div className="mb-3 flex flex-wrap items-center gap-2">
          <input aria-label="Buscar provisões" placeholder="Buscar cliente, apólice ou participante..." className={campo+" min-w-[200px] flex-1"} value={busca} onChange={e=>setBusca(e.target.value)}/>
          <button type="button" className={botao} disabled={loading||!visiveis.length||(!todasVisiveis&&uniao.size>LIMITE_LOTE_COMISSAO)} onClick={marcarVisiveis}>{todasVisiveis?"Desmarcar exibidas":"Selecionar todas exibidas"}</button>
          <button type="button" className={botao} disabled={!ids.length} onClick={()=>{setIds([]);setValores({});}}>Limpar seleção</button>
          {uniao.size>LIMITE_LOTE_COMISSAO&&!todasVisiveis&&<p className="w-full text-xs text-amber-700 dark:text-amber-300">Limite de 50 provisões por lote. Refine a busca ou marque manualmente.</p>}
          <p className="w-full text-xs text-slate-500">{visiveis.length} de {linhas.length} provisões elegíveis · {ids.filter(id=>!visiveis.some(l=>l.id===id)).length} selecionadas fora da busca</p>
        </div>}
        {loading?<p className="py-8 text-center text-sm text-slate-500">Consultando saldos atualizados…</p>:<>
          <div className="max-h-[40vh] overflow-auto rounded-lg border dark:border-slate-800">
            <table className="w-full text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-900"><tr>
              {!revisar&&<th className="p-2"><input type="checkbox" aria-label="Selecionar provisões exibidas" checked={todasVisiveis} disabled={!visiveis.length||(!todasVisiveis&&uniao.size>LIMITE_LOTE_COMISSAO)} onChange={marcarVisiveis}/></th>}
              {(revisar?["Cliente / apólice","Participante / provisão","Vencimento","Saldo atual","Valor a baixar","Saldo restante"]:["Cliente / apólice","Participante / provisão","Vencimento","Saldo pendente"]).map((nome,i)=><th key={nome} className={"p-2 "+(i>=3?"text-right":"")}>{nome}</th>)}
            </tr></thead><tbody>
              {(revisar?selecionadas:visiveis).map(l=><tr key={l.id} className="border-t border-slate-100 dark:border-slate-800">
                {!revisar&&<td className="p-2"><input type="checkbox" checked={marcados.has(l.id)} disabled={!marcados.has(l.id)&&limiteAtingido} onChange={e=>marcar(l.id,e.target.checked)} aria-label={"Selecionar "+l.cliente+" · "+l.descricao+" · "+l.participante}/></td>}
                <td className="p-2"><span className="block font-medium">{l.cliente}</span><span className="text-slate-500">{l.apolice}</span></td>
                <td className="p-2"><span className="block font-medium">{l.participante}</span><span className="text-slate-500">{l.descricao}</span></td>
                <td className="p-2 whitespace-nowrap">{l.vencimento?.split("-").reverse().join("/")??"—"}</td>
                <td className="p-2 text-right font-semibold tabular-nums whitespace-nowrap">{formatarMoedaComissao(l.saldo)}</td>
                {revisar&&<>
                  <td className="min-w-[120px] p-2 text-right">
                    <input type="text" inputMode="decimal" aria-label={"Valor a baixar de "+l.cliente+" · "+l.descricao+" · "+l.participante}
                      aria-invalid={!valorValido(l)} disabled={bloquear} value={valorTexto(l)}
                      onChange={e=>{setValores(v=>({...v,[l.id]:e.target.value}));setConferido(false);}}
                      className={"w-full min-w-[104px] max-w-[150px] rounded-lg border bg-white p-2 text-right text-sm tabular-nums disabled:opacity-70 dark:bg-slate-900 "+(valorValido(l)?"border-slate-300 dark:border-slate-700":"border-red-500")}/>
                    {!valorValido(l)&&<span className="block text-[10px] text-red-600">Valor inválido</span>}
                  </td>
                  <td className="p-2 text-right font-medium tabular-nums whitespace-nowrap">{valorValido(l)?formatarMoedaComissao((Math.round(l.saldo*100)-centavos(valorTexto(l)))/100):"—"}</td>
                </>}
              </tr>)}
              {!(revisar?selecionadas:visiveis).length&&<tr><td colSpan={revisar?6:5} className="p-6 text-center text-slate-500">Nenhuma provisão elegível nesta consulta.</td></tr>}
            </tbody></table>
          </div>
        </>}
        {revisar&&<div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" disabled={bloquear} className={botao} onClick={()=>{setValores(Object.fromEntries(selecionadas.map(l=>[l.id,l.saldo.toFixed(2).replace(".",",")])));setConferido(false);}}>Restaurar valores integrais</button>
          <p className="text-xs text-slate-500">Informe um valor maior que zero e até o saldo de cada provisão, com no máximo duas casas decimais.</p>
        </div>}
        {revisar&&!valoresValidos&&<p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-300">Corrija os valores destacados para confirmar a baixa.</p>}
        {revisar&&<form ref={formRevisao} id="form-baixa-lote-comissoes" onSubmit={e=>{e.preventDefault();}} className="mt-4">
          <fieldset disabled={bloquear} className="grid gap-3 sm:grid-cols-2 disabled:opacity-70">
            <label className="text-xs font-medium">Data da baixa<input className={campo} type="date" required max={hojeBrasil()} value={data} onChange={e=>{setData(e.target.value);setConferido(false);}}/></label>
            <label className="text-xs font-medium">Forma de pagamento<select className={campo} value={forma} onChange={e=>{setForma(e.target.value);setConferido(false);}}>{FORMAS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
            <label className="text-xs font-medium">Documento (opcional)<input className={campo} maxLength={200} value={documento} onChange={e=>{setDocumento(e.target.value);setConferido(false);}}/></label>
            <label className="text-xs font-medium">Observações (opcional)<textarea rows={2} className={campo} maxLength={2000} value={obs} onChange={e=>{setObs(e.target.value);setConferido(false);}}/></label>
          </fieldset>
          <label className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={conferido} disabled={bloquear||!valoresValidos} onChange={e=>setConferido(e.target.checked)}/>
            <span>Conferi as provisões, os valores e os dados da baixa.</span>
          </label>
        </form>}
        {erro&&<div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{erro}{tentativa&&<p className="mt-1">Em caso de falha, tente novamente com o mesmo lote. Para mudar a seleção, feche e consulte os saldos antes de iniciar outra operação.</p>}</div>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4 dark:border-slate-800">
        <div><p className="text-xs text-slate-500">{selecionadas.length} de {LIMITE_LOTE_COMISSAO} provisões selecionadas</p>
          {revisar?<div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
            <div><p className="text-xs text-slate-500">Saldo selecionado</p><strong className="text-sm tabular-nums">{formatarMoedaComissao(saldoTotalCentavos/100)}</strong></div>
            <div><p className="text-xs text-slate-500">Total a baixar</p><strong className="text-base text-emerald-700 dark:text-emerald-300 tabular-nums">{valoresValidos?formatarMoedaComissao(baixaTotalCentavos/100):"—"}</strong></div>
            <div><p className="text-xs text-slate-500">Saldo restante</p><strong className="text-sm tabular-nums">{valoresValidos?formatarMoedaComissao((saldoTotalCentavos-baixaTotalCentavos)/100):"—"}</strong></div>
            {valoresValidos&&<p className="w-full text-xs text-slate-500">{selecionadas.length-quantidadeParciais} integral(is) · {quantidadeParciais} parcial(is)</p>}
          </div>:<strong className="text-lg tabular-nums">{formatarMoedaComissao(saldoTotalCentavos/100)}</strong>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={fechar} className={botao}>{tentativa?"Fechar e atualizar":"Cancelar"}</button>
          {revisar&&!tentativa&&<button key="voltar" type="button" className={botao} onClick={e=>{e.preventDefault();setConferido(false);setRevisar(false);}}>Voltar</button>}
          {/* A ação de revisão nunca pode se transformar em submit no mesmo clique.
              As duas etapas mantêm elementos distintos, ambos type=button.
              Somente a confirmação explícita, após a conferência, executa a RPC. */}
          {revisar?<button key="confirmar-lote" type="button" disabled={busy||!conferido||!valoresValidos||!selecionadas.length||!data||data>hojeBrasil()} onClick={e=>{e.preventDefault();void confirmar();}} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy?"Registrando…":tentativa?"Tentar novamente":"Confirmar baixa em lote"}</button>:
          <button key="revisar-lote" type="button" disabled={loading||!selecionadas.length} onClick={e=>{e.preventDefault();abrirRevisao();}} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Revisar baixas</button>}
        </div>
      </footer>
    </section>
  </div>;
}
