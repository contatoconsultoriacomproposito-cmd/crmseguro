import { useRef, useState } from "react";
import { X } from "lucide-react";
import { centavos, FORMAS, hojeBrasil, registrarBaixaComissao, type DadosBaixa, type TipoFinanceiroComissao } from "../services/comissoesFinanceiroService";
import { formatarMoedaComissao } from "../services/comissoesCalculos";

const campo = "w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-900";
export interface AlvoBaixaComissao { tipo: TipoFinanceiroComissao | "PROPRIA"; id: string; saldo: number; titulo: string }
export function ModalBaixaFinanceiraComissao({ alvo, onClose, onSuccess }: { alvo: AlvoBaixaComissao; onClose: () => void; onSuccess: () => void }) {
  const propria = alvo.tipo === "PROPRIA";
  const [valor,setValor] = useState(alvo.saldo.toFixed(2));
  const [data,setData] = useState(hojeBrasil);
  const [forma,setForma] = useState("PIX");
  const [juros,setJuros] = useState("0");
  const [multa,setMulta] = useState("0");
  const [desconto,setDesconto] = useState("0");
  const [documento,setDocumento] = useState("");
  const [obs,setObs] = useState("");
  const [erro,setErro] = useState("");
  const [busy,setBusy] = useState(false);
  const [tentativa,setTentativa] = useState<DadosBaixa|null>(null);
  const trava = useRef(false);
  const v = centavos(valor), j = propria ? 0 : centavos(juros), m = propria ? 0 : centavos(multa), d = propria ? 0 : centavos(desconto);
  const liquido = v+j+m-d;
  const valido = Number.isFinite(liquido) && v>0 && v<=Math.round(alvo.saldo*100) && liquido>0 && liquido<=99999999999999 && !!data && data<=hojeBrasil();
  async function confirmar() {
    if (trava.current || (!tentativa && !valido)) return;
    trava.current=true; setBusy(true); setErro("");
    try {
      const payload = tentativa ?? {operacaoId:crypto.randomUUID(),saldo:alvo.saldo,data,valor:v/100,forma,juros:j/100,multa:m/100,desconto:d/100,documento,observacoes:obs};
      setTentativa(payload);
      await registrarBaixaComissao(alvo.tipo,alvo.id,payload);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível registrar a baixa.");
      return;
    } finally { setBusy(false); trava.current=false; }
    onSuccess();
  }
  return <div role="dialog" aria-modal="true" aria-label="Registrar baixa de comissão" className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 p-4">
    <form onSubmit={e=>{e.preventDefault();void confirmar();}} className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-950">
      <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{alvo.tipo==="PAGAR"?"Registrar pagamento":"Registrar recebimento"}</h2><p className="text-xs text-slate-500">{alvo.titulo}</p></div><button type="button" disabled={busy} onClick={onClose} aria-label="Fechar"><X size={20}/></button></div>
      <div className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/30 dark:text-blue-200">Saldo disponível: <strong>{formatarMoedaComissao(alvo.saldo)}</strong>. A baixa será registrada diretamente no {alvo.tipo==="RECEBER"?"Contas a Receber":"Contas a Pagar"} da corretora.</div>
      <fieldset disabled={busy || !!tentativa} className="space-y-3 disabled:opacity-70">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-medium">Valor a baixar<input className={campo} value={valor} onChange={e=>setValor(e.target.value)} inputMode="decimal" required/></label>
          <label className="text-xs font-medium">Data<input className={campo} type="date" max={hojeBrasil()} value={data} onChange={e=>setData(e.target.value)} required/></label>
        </div>
        <label className="block text-xs font-medium">Forma de pagamento<select className={campo} value={forma} onChange={e=>setForma(e.target.value)}>{FORMAS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        {!propria && <div className="grid grid-cols-3 gap-2">
          <label className="text-xs font-medium">Juros<input className={campo} inputMode="decimal" value={juros} onChange={e=>setJuros(e.target.value)}/></label>
          <label className="text-xs font-medium">Multa<input className={campo} inputMode="decimal" value={multa} onChange={e=>setMulta(e.target.value)}/></label>
          <label className="text-xs font-medium">Desconto<input className={campo} inputMode="decimal" value={desconto} onChange={e=>setDesconto(e.target.value)}/></label>
        </div>}
        <label className="block text-xs font-medium">Documento (opcional)<input className={campo} maxLength={200} value={documento} onChange={e=>setDocumento(e.target.value)}/></label>
        <label className="block text-xs font-medium">Observações (opcional)<textarea className={campo} rows={2} maxLength={2000} value={obs} onChange={e=>setObs(e.target.value)}/></label>
      </fieldset>
      <div className="mt-3 text-sm">Valor líquido: <strong>{Number.isFinite(liquido)?formatarMoedaComissao(liquido/100):"—"}</strong></div>
      {erro && <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{erro}<p className="mt-1">Tente novamente com a mesma operação ou feche para atualizar o saldo antes de alterar os dados.</p></div>}
      <div className="mt-4 flex justify-end gap-2"><button type="button" disabled={busy} onClick={onClose} className="rounded-lg border px-4 py-2 text-sm">{tentativa?"Fechar e atualizar":"Cancelar"}</button><button type="submit" disabled={busy || (!tentativa && !valido)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy?"Registrando…":tentativa?"Tentar novamente":"Registrar baixa"}</button></div>
    </form>
  </div>;
}
