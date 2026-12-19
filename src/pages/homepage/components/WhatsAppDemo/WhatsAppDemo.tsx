import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Database, Users, CalendarDays, CalendarPlus, Check, CheckCheck, CircleCheck, Download, FileAudio, FileImage, FileText, FolderOpen, Headphones, Menu, MessageCircle, MessageCirclePlus, Mic, PanelRightOpen, PanelRightClose, Pencil, Paperclip, Phone, PhoneOff, Play, RotateCcw, Search, SendHorizontal, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { initialAppointments, initialCalls, initialContacts, type DemoAppointment, type DemoCall, type DemoContact, type DemoDocument, type DemoMessage, type DemoStage, type DemoTab } from './demoData'

type Filter = 'Todas' | 'Minhas' | 'Sem dono' | 'Encerradas'
type View = 'list' | 'kanban' | 'agenda'
type Modal = 'new' | 'task' | 'appointment' | 'appointment-detail' | 'documents' | 'document-detail' | 'call' | 'ramal' | 'attachment' | 'client-detail' | 'share' | null
const tabs: {id:DemoTab;title:string}[] = [{id:'dados',title:'Dados'},{id:'propostas',title:'Propostas'},{id:'contratos',title:'Contratos'},{id:'contatos',title:'Contatos'},{id:'financeiro',title:'Financeiro'},{id:'comissoes',title:'Comissões'},{id:'assistencias',title:'Assistências'},{id:'sinistros',title:'Sinistros'}]
const stages:DemoStage[]=['Prospecção','Negociação','Fechamento','Pós-venda']
const staff=['Bruce','Camila','Rafael']
const uid=()=>`demo-${Date.now()}-${Math.random().toString(36).slice(2,8)}`
const nowTime=()=>new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
const displayDate=(value:string)=>value.split('-').reverse().join('/')
const btn='rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600'
const iconBtn='inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'
const initialTour=[
 {
  "target": "list",
  "title": "Sua central de atendimento",
  "desc": "Todos os clientes e conversas em um só lugar."
 },
 {
  "target": "avatar",
  "title": "Foto do contato",
  "desc": "Identifique rapidamente o cliente pela foto do perfil."
 },
 {
  "target": "name",
  "title": "Nome editável",
  "desc": "Personalize o nome do contato diretamente na lista."
 },
 {
  "target": "category",
  "title": "Classificação",
  "desc": "Identifique leads e clientes sem sair do atendimento."
 },
 {
  "target": "stage",
  "title": "Etapa do atendimento",
  "desc": "Veja em qual etapa está a oportunidade comercial."
 },
 {
  "target": "scheduled",
  "title": "Compromisso agendado",
  "desc": "Consulte a data, horário e assunto do próximo retorno."
 },
 {
  "target": "kanban-board",
  "title": "Kanban de atendimento",
  "desc": "Veja Mariana Costa avançar de Prospecção para Negociação. O cartão e os totais mudam automaticamente."
 },
 {
  "target": "agenda-board",
  "title": "Agenda conectada",
  "desc": "Visualize os compromissos dos clientes."
 },
 {
  "target": "chat",
  "title": "Conversa integrada",
  "desc": "Responda e compartilhe mídias no contexto do cliente."
 },
 {
  "target": "team-header",
  "title": "Um número, vários atendentes",
  "desc": "Camila, Bruce e Rafael atendem pelo mesmo WhatsApp comercial. O header identifica quem conduz cada conversa."
 },
 {
  "target": "transfer-demo",
  "title": "O gestor distribui e transfere atendimentos",
  "desc": "Veja o gestor transferir Ana de Camila para Rafael, mantendo o mesmo número e todas as mensagens anteriores."
 },
 {
  "target": "history",
  "title": "O histórico pertence à corretora",
  "desc": "Todo o histórico registrado no SeguroCRM fica vinculado à base da corretora, não ao atendente. A equipe autorizada continua o atendimento sem perder o contexto."
 },
 {
  "target": "agenda-action",
  "title": "Agenda",
  "desc": "Agende um compromisso vinculado ao cliente."
 },
 {
  "target": "ramal-action",
  "title": "Ramal de atendimento",
  "desc": "Gerencie responsáveis e transfira atendimentos."
 },
 {
  "target": "docs-action",
  "title": "Gestão de documentos",
  "desc": "Consulte os arquivos e anexos do cliente."
 },
 {
  "target": "call-action",
  "title": "Ligação",
  "desc": "Simule uma chamada e consulte seu histórico."
 },
 {
  "target": "expand-action",
  "title": "Expandir painel",
  "desc": "Mostre ou recolha o painel Cliente 360°."
 },
 {
  "target": "tab-dados",
  "title": "Dados do cliente",
  "desc": "Consulte o cadastro de Ana: identificação, telefone, e-mail, cidade, profissão, responsável e interesses."
 },
 {
  "target": "tab-propostas",
  "title": "Propostas",
  "desc": "Veja cada proposta, prêmio, status e detalhes da negociação sem interromper a conversa."
 },
 {
  "target": "tab-contratos",
  "title": "Contratos",
  "desc": "Identifique o seguro contratado, número de apólice, vigência e situação do contrato."
 },
 {
  "target": "tab-contatos",
  "title": "Contatos relacionados",
  "desc": "Consulte os contatos relacionados, vínculo e dados de comunicação."
 },
 {
  "target": "tab-financeiro",
  "title": "Financeiro",
  "desc": "Veja parcelas pagas e pendentes, valores e vencimentos do cliente."
 },
 {
  "target": "tab-comissoes",
  "title": "Comissões",
  "desc": "Acompanhe a origem das comissões, valores previstos, recebidos e datas."
 },
 {
  "target": "tab-assistencias",
  "title": "Assistências",
  "desc": "Consulte serviços solicitados, protocolos, datas e situação do atendimento."
 },
 {
  "target": "tab-sinistros",
  "title": "Sinistros",
  "desc": "Veja ocorrências, protocolos, situação da regulação e valores de indenização quando disponíveis."
 },
 {
  "target": "appointments",
  "title": "Incluir compromisso",
  "desc": "Crie retornos e consulte compromissos existentes."
 },
 {
  "target": "tasks",
  "title": "Incluir tarefas",
  "desc": "Organize atividades e marque as concluídas."
 },
 {
  "target": "classification",
  "title": "Alterar classificação",
  "desc": "Classifique o contato como Lead ou Cliente."
 },
 {
  "target": "temperature",
  "title": "Temperatura",
  "desc": "Defina a prioridade: frio, morno ou quente."
 },
 {
  "target": "attendance",
  "title": "Etapa de atendimento",
  "desc": "Atualize a etapa da oportunidade."
 },
 {
  "target": "notes",
  "title": "Anotações",
  "desc": "Registre informações úteis para o próximo atendimento."
 }
]
const fileText=(d:DemoDocument)=>`DOCUMENTO FICTÍCIO — DEMONSTRAÇÃO SEGUROCRM\n\nArquivo: ${d.name}\nContexto: ${d.context}\nTamanho ilustrativo: ${d.size}\n\nEste conteúdo é exclusivamente demonstrativo. Nenhum documento de cliente real foi utilizado.\n`
function Avatar({contact,large=false}:{contact:DemoContact;large?:boolean}){return <span className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white ${contact.color} ${large?'h-14 w-14 text-lg':'h-10 w-10 text-xs'}`}>{contact.avatar&&<img src={`https://randomuser.me/api/portraits/${contact.avatar}.jpg`} alt="" className="absolute inset-0 h-full w-full rounded-full object-cover" onError={e=>{e.currentTarget.style.display='none'}}/>}{contact.initials}</span>}
function Record({title,detail,value,children}:{title:string;detail?:string;value?:string;children?:ReactNode}){return <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><div className="text-xs font-bold text-slate-800">{title}</div>{detail&&<p className="mt-1 text-[11px] text-slate-500">{detail}</p>}{value&&<p className="mt-1 text-xs font-semibold text-blue-600">{value}</p>}{children}</div>}
function DetailFields({fields}:{fields?:{label:string;value:string}[]}){return fields?.length?<dl className="mt-2 space-y-1 border-t border-slate-200 pt-2">{fields.map(f=><div key={f.label} className="flex flex-wrap justify-between gap-x-2 text-[10px]"><dt className="text-slate-500">{f.label}</dt><dd className="font-semibold text-slate-700 break-all">{f.value}</dd></div>)}</dl>:null}
function PanelContent({tab,c}:{tab:DemoTab;c:DemoContact}){if(c.records?.[tab])return <div className="space-y-2">{c.records[tab]!.map(r=><Record key={r.name} title={r.name} detail={r.detail} value={r.value}><DetailFields fields={r.fields}/></Record>)}</div>;switch(tab){case 'dados':return <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-700"><div><span className="text-[9px] font-bold text-slate-400">NOME</span><p>{c.name}</p></div><div><span className="text-[9px] font-bold text-slate-400">TELEFONE</span><p>{c.phone}</p></div><div><span className="text-[9px] font-bold text-slate-400">CLASSIFICAÇÃO</span><p>{c.category}</p></div><div><span className="text-[9px] font-bold text-slate-400">RESPONSÁVEL</span><p>{c.owner}</p></div><div><span className="text-[9px] font-bold text-slate-400">E-MAIL</span><p className="break-all">{c.email||'Não informado'}</p></div><div><span className="text-[9px] font-bold text-slate-400">CIDADE</span><p>{c.city||'Não informada'}</p></div><div><span className="text-[9px] font-bold text-slate-400">PROFISSÃO</span><p>{c.role}</p></div><div><span className="text-[9px] font-bold text-slate-400">ETAPA</span><p>{c.stage}</p></div><div className="col-span-2"><span className="text-[9px] font-bold text-slate-400">INTERESSES</span><p>{c.proposals.map(p=>p.name).join(', ')||'A identificar'}</p></div></div>
case 'propostas':return <div className="space-y-2">{c.proposals.length?c.proposals.map(p=><Record key={p.name} title={p.name} detail={p.status} value={p.value}><DetailFields fields={[{label:"Proposta",value:p.number||"—"},{label:"Seguradora",value:p.insurer||"—"},{label:"Data",value:p.date||"—"},{label:"Coberturas",value:p.coverage||"—"}]}/></Record>):<p className="text-xs text-slate-400">Nenhuma proposta cadastrada.</p>}</div>
case 'contratos':return <div className="space-y-2">{c.contracts.length?c.contracts.map(p=><Record key={p.policy} title={p.name} detail={`Apólice ${p.policy}`} value={`Vigência até ${p.until}`}><DetailFields fields={[{label:"Seguradora",value:p.insurer||"—"},{label:"Início",value:p.start||"—"},{label:"Situação",value:"Ativo (demo)"}]}/></Record>):<p className="text-xs text-slate-400">Nenhum contrato emitido.</p>}</div>
case 'contatos':return <Record title="Nenhum contato relacionado"/>;
case 'financeiro':return <div className="space-y-2"><Record title="Situação das parcelas" value={c.contracts.length?'Em dia':'Sem lançamentos'}/><Record title="Próximo vencimento" value={c.contracts.length?'R$ 245,00 · 15/12/2026':'Não aplicável'}/></div>
case 'comissoes':return <Record title="Comissão prevista" detail="Valor demonstrativo" value={c.contracts.length?'R$ 324,00':'Sem comissões'}/>
case 'assistencias':return <Record title={c.contracts.length?'Assistência 24h disponível':'Sem assistências abertas'} detail="Exemplo de acompanhamento pós-venda" value={c.contracts.length?'Nenhuma solicitação pendente':undefined}/>
case 'sinistros':return <Record title="Acompanhamento de sinistros" detail="Nenhuma ocorrência em aberto para este cliente fictício"/>}}
function downloadDemoDocument(d:DemoDocument){const blob=new Blob([fileText(d)],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`demo-${d.name.replace(/\.[^.]+$/,'')}.txt`;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export default function WhatsAppDemo({suppressInvite=false}: {suppressInvite?:boolean}){
 const [contacts,setContacts]=useState<DemoContact[]>(initialContacts)
 const [appointments,setAppointments]=useState<DemoAppointment[]>(initialAppointments)
 const [calls,setCalls]=useState<DemoCall[]>(initialCalls)
 const [selectedId,setSelectedId]=useState('ana')
 const [filter,setFilter]=useState<Filter>('Todas')
 const [view,setView]=useState<View>('list')
 const [search,setSearch]=useState('')
 const [draft,setDraft]=useState('')
 const [tab,setTab]=useState<DemoTab>('dados')
 const [modal,setModal]=useState<Modal>(null)
 const [activeAppointmentId,setActiveAppointmentId]=useState('agenda1')
 const [activeDocumentId,setActiveDocumentId]=useState('ad1')
 const [newName,setNewName]=useState('')
 const [newPhone,setNewPhone]=useState('')
 const [taskDraft,setTaskDraft]=useState('')
 const [appointmentTitle,setAppointmentTitle]=useState('')
 const [appointmentDate,setAppointmentDate]=useState('2026-12-04')
 const [appointmentTime,setAppointmentTime]=useState('14:00')
 const [appointmentDescription,setAppointmentDescription]=useState('')
 const [notice,setNotice]=useState('')
 const [panelOpen,setPanelOpen]=useState(true)
 const [mobileView,setMobileView]=useState<'list'|'chat'|'client'>('list')
 const [quickOpen,setQuickOpen]=useState(false)
  const [ramalActive,setRamalActive]=useState(true)
 const [transfers,setTransfers]=useState<{contactId:string;from:string;to:string;time:string}[]>([])
 const [callActive,setCallActive]=useState(false)
 const [guideActive,setGuideActive]=useState(false)
 const [inviteReady,setInviteReady]=useState(false)
 const inviteHandled=useRef(false)
 const dismissInvite=useCallback(()=>{
   if(inviteHandled.current)return
   inviteHandled.current=true
   setInviteReady(false)
 },[])
 const inviteVisible=inviteReady&&!suppressInvite&&!guideActive&&!modal
 const [guideStep,setGuideStep]=useState(0)
 const [guideRect,setGuideRect]=useState<{top:number;left:number;width:number;height:number}|null>(null)
 const demoRef=useRef<HTMLElement|null>(null)
 const selected=contacts.find(c=>c.id===selectedId)??contacts[0]
 const appointment=appointments.find(a=>a.id===activeAppointmentId)
 const activeDocument=selected.documents.find(d=>d.id===activeDocumentId)??selected.documents[0]
 const visible=useMemo(()=>contacts.filter(c=>(filter==='Todas'?!c.archived:filter==='Encerradas'?c.archived:filter==='Minhas'?!c.archived&&c.owner==='Bruce':!c.archived&&c.owner==='Sem dono')&&`${c.name} ${c.role} ${c.phone}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),[contacts,filter,search])
 const update=(id:string,fn:(c:DemoContact)=>DemoContact)=>setContacts(prev=>prev.map(c=>c.id===id?fn(c):c))
 const alert=(value:string)=>setNotice(value)
 const choose=(id:string)=>{setSelectedId(id);setTab('dados');setMobileView('chat');setModal(null)}
 const openAppointment=(a:DemoAppointment)=>{setActiveAppointmentId(a.id);setSelectedId(a.contactId);setModal('appointment-detail')}
 const openDocument=(d:DemoDocument)=>{setActiveDocumentId(d.id);setModal('document-detail')}
 const addMessage=(text:string,kind:DemoMessage['kind']='text')=>{if(!text.trim())return;update(selected.id,c=>({...c,messages:[...c.messages,{id:uid(),direction:'outbound',text:text.trim(),kind,time:nowTime(),status:'read',attendant:c.owner}]}));setDraft('');setQuickOpen(false);alert('Mensagem adicionada à conversa fictícia. Nenhum envio real foi realizado.')}
 const makeTask=(e:FormEvent)=>{e.preventDefault();if(!taskDraft.trim())return;update(selected.id,c=>({...c,tasks:[...c.tasks,{id:uid(),title:taskDraft.trim(),done:false}]}));setTaskDraft('');setModal(null);alert('Tarefa criada no modo demonstração.')}
 const makeAppointment=(e:FormEvent)=>{e.preventDefault();if(!appointmentTitle.trim()||!appointmentDate||!appointmentTime)return;setAppointments(prev=>[...prev,{id:uid(),contactId:selected.id,title:appointmentTitle.trim(),date:appointmentDate,time:appointmentTime,kind:'Comercial',done:false,description:appointmentDescription}]);setAppointmentTitle('');setAppointmentDescription('');setModal(null);alert('Compromisso criado: confira o calendário ou a lista de conversas.')}
 const newContact=(e:FormEvent)=>{e.preventDefault();if(!newName.trim()||!newPhone.trim())return;const id=uid();setContacts(prev=>[{id,name:newName.trim(),initials:newName.trim().split(/\s+/).slice(0,2).map(w=>w[0].toUpperCase()).join(''),phone:newPhone.trim(),role:'Novo contato',color:'bg-blue-600',owner:'Bruce',stage:'Prospecção',category:'Lead',temperature:'Morno',proposals:[],contracts:[],messages:[{id:uid(),direction:'inbound',text:'Conversa fictícia criada. Experimente responder!',time:nowTime()}],tasks:[],notes:'',documents:[]},...prev]);setNewName('');setNewPhone('');choose(id)}
 const reset=()=>{dismissInvite();setTransfers([]);setContacts(initialContacts);setAppointments(initialAppointments);setCalls(initialCalls);setSelectedId('ana');setFilter('Todas');setView('list');setSearch('');setDraft('');setTab('dados');setModal(null);setRamalActive(true);setCallActive(false);setGuideActive(false);setMobileView('list');setPanelOpen(true);setNotice('Demonstração reiniciada.')}
 const finishCall=()=>{setCallActive(false);setCalls(p=>[{id:uid(),contactId:selected.id,attendant:selected.owner,when:new Date().toLocaleString('pt-BR'),duration:'00:12',status:'Concluída'},...p]);alert('Ligação simulada finalizada e adicionada ao histórico.');setModal('call')}
 const guideFrame=useRef<HTMLDivElement|null>(null)
 const transfer=(id:string,from:string,to:string)=>{if(from===to)return;update(id,c=>({...c,owner:to}));setTransfers(prev=>[...prev,{contactId:id,from,to,time:nowTime()}]);alert(`Atendimento transferido de ${from} para ${to}. Histórico preservado.`)}
 const [paused,setPaused]=useState(false)
 const jump=(step:number)=>{setGuideStep(step);setModal(null);setGuideActive(true);const target=initialTour[step].target;setView(target==='kanban-board'?'kanban':target==='agenda-board'?'agenda':'list');if(target==='kanban-board'){setSelectedId('mariana');update('mariana',c=>({...c,stage:'Prospecção'}));setPanelOpen(false);setMobileView('chat');return}if(target==='agenda-board'){setPanelOpen(false);setMobileView('chat');return}setSelectedId('ana');setFilter('Todas');setSearch('');if(step===0)setSelectedId('ana');if(target.startsWith('tab-')||['appointments','tasks','classification','temperature','attendance','notes'].includes(target)){setPanelOpen(true);setMobileView('client');if(target.startsWith('tab-'))setTab(target.slice(4) as DemoTab)}else if(['chat','team-header','transfer-demo','history'].includes(target)||target.endsWith('-action')){setPanelOpen(true);setMobileView('chat')}else{setMobileView('list')}}
 // Somente um convite por visita: o tempo e a rolagem nunca iniciam o guia.
 const startGuide=()=>{
   dismissInvite()
   setPaused(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
   jump(0)
 }
 useEffect(()=>{
   let timer:number|undefined
   let triggered=false
   const cleanup=()=>{
     if(timer!==undefined)window.clearTimeout(timer)
     window.removeEventListener('scroll',onScroll)
   }
   const offerInvite=()=>{
     if(triggered)return
     triggered=true
     cleanup()
     if(!inviteHandled.current)setInviteReady(true)
   }
   const onScroll=()=>{
     if(window.scrollY>=350)offerInvite()
   }
   timer=window.setTimeout(offerInvite,10000)
   window.addEventListener('scroll',onScroll,{passive:true})
   onScroll()
   return cleanup
 },[])
 useEffect(()=>{
   if(!inviteVisible)return
   const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')dismissInvite()}
   document.addEventListener('keydown',onKey)
   return()=>document.removeEventListener('keydown',onKey)
 },[inviteVisible,dismissInvite])
 useEffect(()=>{if(!guideActive)return;const el=guideFrame.current;if(!el)return;const r=el.getBoundingClientRect();const top=Math.max(0,window.scrollY+r.top-96);window.scrollTo({top,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})},[guideActive])
 useEffect(()=>{if(!guideActive||paused||initialTour[guideStep].target!=='transfer-demo')return;const timer=window.setTimeout(()=>{const c=contacts.find(c=>c.id==='ana');if(c&&c.owner!=='Rafael')transfer(c.id,c.owner,'Rafael')},2500);return()=>clearTimeout(timer)},[guideActive,paused,guideStep])
 useEffect(()=>{if(!guideActive||paused||initialTour[guideStep].target!=='kanban-board')return;const timer=window.setTimeout(()=>{update('mariana',c=>({...c,stage:'Negociação'}))},2400);return()=>clearTimeout(timer)},[guideActive,paused,guideStep])
 useEffect(()=>{if(!guideActive||paused)return;const timer=window.setTimeout(()=>{if(guideStep===initialTour.length-1)setGuideActive(false);else jump(guideStep+1)},initialTour[guideStep].target.startsWith('tab-')?10000:['kanban-board','transfer-demo','history','team-header'].includes(initialTour[guideStep].target)?10000:6500);return()=>clearTimeout(timer)},[guideActive,paused,guideStep])
 useEffect(()=>{if(!guideActive)return;const target=initialTour[guideStep].target;const selector=target.startsWith('tab-')?'[data-demo-guide="tab-content"]':`[data-demo-guide="${target}"]`;const getTarget=()=>Array.from(demoRef.current?.querySelectorAll(selector)??[]).find(el=>el.getClientRects().length>0);const calc=()=>{const el=getTarget();if(!el){setGuideRect(null);return}const r=el.getBoundingClientRect();let top=Math.max(80,r.top),left=Math.max(0,r.left),bottom=Math.min(window.innerHeight,r.bottom),right=Math.min(window.innerWidth,r.right);for(let a=el.parentElement;a&&a!==demoRef.current;a=a.parentElement){const style=getComputedStyle(a);const b=a.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(style.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)}if(/auto|scroll|hidden|clip/.test(style.overflowX)){left=Math.max(left,b.left);right=Math.min(right,b.right)}}setGuideRect({top,left,width:Math.max(0,right-left),height:Math.max(0,bottom-top)})};const id=requestAnimationFrame(()=>{const el=getTarget();if(el){for(let a=el.parentElement;a&&a!==guideFrame.current;a=a.parentElement){const style=getComputedStyle(a);if(/auto|scroll/.test(style.overflowY)&&a.scrollHeight>a.clientHeight){const r=el.getBoundingClientRect(),b=a.getBoundingClientRect();const offset=r.top-b.top;const desired=target.startsWith('tab-')?0:Math.max(0,(a.clientHeight-r.height)/2);if(target.startsWith('tab-')||r.top<b.top||r.bottom>b.bottom)a.scrollTo({top:Math.max(0,a.scrollTop+offset-desired),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});break}}}calc()});window.addEventListener('resize',calc);window.addEventListener('scroll',calc,true);return()=>{cancelAnimationFrame(id);window.removeEventListener('resize',calc);window.removeEventListener('scroll',calc,true)}},[guideActive,guideStep,view,mobileView,panelOpen,tab])
 useEffect(()=>{if(!guideActive)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setGuideActive(false)};document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey)},[guideActive])
 const latestFor=(id:string)=>appointments.filter(a=>a.contactId===id&&!a.done).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0]
 const upcoming=[...appointments].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
 const goView=(v:View)=>{dismissInvite();setView(v);setGuideActive(false)}
 return <section ref={demoRef} id="demo-interativa" className="relative scroll-mt-16 bg-[#07162f] pb-20 pt-28 text-white sm:pb-28 sm:pt-32">
  <div className="relative mx-auto max-w-[1600px] px-3 sm:px-6">
   <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-16 h-[620px] overflow-hidden"><div className="absolute -left-28 top-0 h-80 w-80 rounded-full bg-blue-500/20 blur-[110px]"/><div className="absolute -right-24 top-20 h-96 w-96 rounded-full bg-cyan-500/10 blur-[130px]"/></div>
   <div id="inicio" className="relative mb-8 scroll-mt-24 text-center"><span className="inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-white/10 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[.18em] text-sky-200"><span className="h-2 w-2 rounded-full bg-emerald-400"/> Experiência interativa · 100% demonstrativa</span><h1 className="mx-auto mt-6 max-w-5xl text-4xl font-black leading-[1.04] tracking-[-.05em] text-white sm:text-6xl lg:text-7xl">Quer o WhatsApp da sua corretora <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-300 bg-clip-text text-transparent">assim?</span></h1><p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">Uma conversa pode movimentar sua corretora inteira. Responda, organize negócios e explore o cliente 360° <strong className="font-semibold text-white">agora mesmo, sem cadastro.</strong></p><p className="mt-3 text-xs text-sky-300">↓ Esta não é uma imagem. Clique e experimente.</p></div>
   <div className="relative mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 p-3 shadow-lg backdrop-blur-md"><div className="flex items-center gap-2"><Sparkles size={17} className="text-sky-300"/><span className="text-xs font-extrabold text-white">Explore o SeguroCRM por dentro</span><span className="hidden text-[11px] text-slate-300 sm:inline">Navegue livremente ou siga a visita guiada.</span></div><div className="flex gap-2"><button className={`${btn} border-blue-300 text-blue-700`} type="button" onClick={startGuide}>Iniciar visita guiada</button><button className={btn} onClick={reset}><RotateCcw size={13} className="mr-1 inline"/> Reiniciar</button></div></div>
   {notice&&!guideActive&&<div role="status" className="mb-2 flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50 px-4 py-2 text-xs text-blue-700"><span>{notice}</span><button aria-label="Fechar aviso" onClick={()=>setNotice('')}><X size={14}/></button></div>}
   <div ref={guideFrame} onPointerDownCapture={dismissInvite} onFocusCapture={dismissInvite} className="relative flex h-[min(74dvh,700px)] min-h-[380px] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-[0_25px_70px_-35px_rgba(11,43,88,.28)] sm:h-[min(745px,calc(100dvh-115px))] sm:min-h-0">
    <aside data-demo-guide="list" className={`${mobileView==='list'?'flex':'hidden'} w-full shrink-0 flex-col border-r border-slate-200 bg-white md:flex md:w-[290px] xl:w-[310px]`}>
     <div className="border-b p-3 text-slate-800"><button className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 p-3 text-xs font-bold text-white hover:bg-emerald-700" onClick={()=>setModal('new')}><MessageCirclePlus size={16}/> Novo contato</button></div>
     <div className="border-b p-3"><div className="mb-3 flex items-center justify-between"><div><strong className="text-sm text-slate-800">Conversas</strong><p className="text-[10px] text-slate-400">{contacts.length} contatos demonstrativos</p></div><div data-demo-guide="views" className="flex gap-1"><button title="Lista de conversas" aria-pressed={view==='list'} className={`${iconBtn} ${view==='list'?'border-blue-300 bg-blue-50 text-blue-700':''}`} onClick={()=>goView('list')}><Menu size={15}/></button><button title="Compromissos da agenda" aria-pressed={view==='agenda'} className={`${iconBtn} ${view==='agenda'?'border-blue-300 bg-blue-50 text-blue-700':''}`} onClick={()=>goView('agenda')}><CalendarDays size={15}/></button><button title="Kanban de conversas" aria-pressed={view==='kanban'} className={`${iconBtn} ${view==='kanban'?'border-blue-300 bg-blue-50 text-blue-700':''}`} onClick={()=>goView('kanban')}><SlidersHorizontal size={15}/></button></div></div><div className="flex items-center gap-2 rounded-lg border bg-slate-50 px-2"><Search size={14} className="text-slate-400"/><input aria-label="Pesquisar conversa" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pesquisar conversa..." className="h-9 min-w-0 flex-1 bg-transparent text-xs outline-none"/></div><div className="mt-3 flex gap-2 overflow-x-auto">{(['Todas','Minhas','Sem dono','Encerradas'] as Filter[]).map(f=><button key={f} onClick={()=>setFilter(f)} className={`shrink-0 border-b-2 px-1 py-1 text-[10px] font-bold ${filter===f?'border-blue-600 text-blue-600':'border-transparent text-slate-400'}`}>{f}</button>)}</div></div>
     <div className="min-h-0 flex-1 overflow-y-auto">
      {view==='agenda'?<div className="space-y-2 p-3"><h4 className="text-xs font-extrabold text-slate-700">Próximos compromissos</h4>{upcoming.map(a=>{const c=contacts.find(x=>x.id===a.contactId);if(!c)return null;return <button key={a.id} onClick={()=>openAppointment(a)} className={`w-full rounded-xl border p-3 text-left hover:border-blue-300 hover:bg-blue-50 ${a.done?'opacity-60':''}`}><p className="text-xs font-bold text-slate-800">{a.title}</p><p className="mt-1 text-[11px] text-blue-600">{displayDate(a.date)} às {a.time}</p><p className="mt-1 text-[10px] text-slate-500">{c.name} · {a.kind}</p>{a.done&&<span className="text-[10px] text-emerald-600">Concluído</span>}</button>})}</div>:
       view==='kanban'?<div className="grid gap-3 p-2">{stages.map(s=><div key={s} className="rounded-xl bg-slate-100 p-2"><p className="mb-2 flex items-center justify-between text-[11px] font-extrabold text-slate-700">{s}<span>{visible.filter(c=>c.stage===s).length}</span></p>{visible.filter(c=>c.stage===s).map(c=><div key={c.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',c.id)} className="mb-2 rounded-lg border bg-white p-2"><button className="w-full text-left" onClick={()=>choose(c.id)}><p className="text-xs font-bold">{c.name}</p><p className="truncate text-[10px] text-slate-500">{c.messages.at(-1)?.text}</p></button><select aria-label={`Alterar etapa de ${c.name}`} className="mt-2 w-full rounded border p-1 text-[10px]" value={c.stage} onChange={e=>update(c.id,x=>({...x,stage:e.target.value as DemoStage}))}>{stages.map(v=><option key={v}>{v}</option>)}</select></div>)}<div onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(contacts.some(x=>x.id===id))update(id,c=>({...c,stage:s}))}} className="rounded-md border border-dashed border-slate-300 py-2 text-center text-[10px] text-slate-400">Arraste um cartão para cá</div></div>)}</div>:
       visible.length?visible.map(c=>{const a=latestFor(c.id);return <div key={c.id} className={`border-b border-slate-100 px-3 py-3 ${selected.id===c.id?'border-l-[3px] border-l-blue-600 bg-slate-50':'border-l-[3px] border-l-transparent'}`}><button className="flex w-full gap-2.5 text-left" onClick={()=>choose(c.id)}><span data-demo-guide={selected.id===c.id?'avatar':undefined}><Avatar contact={c}/></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-slate-800">{c.name} · {c.role}</span><span className="mt-1 block truncate text-[11px] text-slate-500">{c.messages.at(-1)?.text}</span><span className="mt-1 block text-[10px] text-slate-400">WhatsApp · {c.phone}</span><span className="mt-1 flex flex-wrap gap-1"><span data-demo-guide={selected.id===c.id?'category':undefined} className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">{c.category}</span><span data-demo-guide={selected.id===c.id?'stage':undefined} className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-600">{c.stage}</span></span></span></button><label data-demo-guide={selected.id===c.id?'name':undefined} className="mt-1 flex items-center gap-1 text-[10px] text-slate-500"><Pencil size={12}/><input aria-label={`Editar nome de ${c.name}`} className="min-w-0 flex-1 rounded border border-slate-200 px-1 py-1 text-slate-700" value={c.name} onChange={e=>update(c.id,x=>({...x,name:e.target.value}))}/></label>{a&&<button data-demo-guide={selected.id===c.id?'scheduled':undefined} className="mt-2 flex w-full items-center gap-1 rounded-lg border border-amber-100 bg-amber-50 px-2 py-1.5 text-left text-[10px] text-amber-800 hover:border-amber-300" onClick={()=>openAppointment(a)}><CalendarDays size={12}/><span className="truncate">{displayDate(a.date)} {a.time} · {a.title}</span><ArrowRight size={11} className="ml-auto"/></button>}</div>}):<p className="p-6 text-center text-xs text-slate-400">Nenhum contato encontrado.</p>}
     </div>
    </aside>
    <main data-demo-guide="chat" className={`${mobileView==='chat'?'flex':'hidden'} min-w-0 flex-1 flex-col md:flex`}>
     <div data-demo-guide="header" className="flex min-h-[70px] shrink-0 items-center gap-1.5 border-b bg-white px-2 py-2 text-slate-800 sm:px-3"><button type="button" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 md:hidden" aria-label="Voltar à lista de conversas" title="Voltar às conversas" onClick={()=>setMobileView('list')}><ArrowLeft size={20}/></button><span className="hidden min-[390px]:inline-flex"><Avatar contact={selected}/></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-slate-800">{selected.name} · {selected.role}</p><p className="text-[10px] text-slate-400">{selected.phone}</p><div data-demo-guide="team-header" className="mt-1 text-[10px] font-bold text-blue-700"><Users size={12} className="mr-1 inline"/> Atendente: {selected.owner}<span className="block font-normal text-slate-500">WhatsApp comercial único · 3 atendentes</span></div></div><div className="flex min-w-0 max-w-[48%] shrink-0 items-center gap-1 overflow-x-auto sm:max-w-none"><button className={iconBtn} data-demo-guide="agenda-action" title="Agendar compromisso" onClick={()=>setModal('appointment')}><CalendarPlus size={15}/></button><button className={iconBtn} data-demo-guide="ramal-action" title="Ramal e responsáveis" onClick={()=>setModal('ramal')}><Headphones size={15}/></button><button className={iconBtn} data-demo-guide="docs-action" title="Gestão de documentos" onClick={()=>setModal('documents')}><FolderOpen size={15}/></button><button className={iconBtn} data-demo-guide="call-action" title="Simular ligação" onClick={()=>setModal('call')}><Phone size={15}/></button><button type="button" className={`${iconBtn} xl:hidden`} data-demo-guide="expand-action" title="Abrir Cliente 360°" aria-label="Abrir painel Cliente 360°" onClick={()=>{setPanelOpen(true);setMobileView('client')}}><PanelRightOpen size={15}/></button><button type="button" className={`${iconBtn} hidden xl:inline-flex`} data-demo-guide="expand-action" title="Mostrar ou ocultar cliente 360°" onClick={()=>setPanelOpen(v=>!v)}>{panelOpen?<PanelRightClose size={15}/>:<PanelRightOpen size={15}/>}</button></div></div>
     {view==='list'&&<><div data-demo-guide="transfer-demo" className="shrink-0 flex flex-wrap items-center justify-between gap-1 border-b border-blue-100 bg-blue-50 px-3 py-2 text-[10px] text-blue-800"><span><strong>Gestão de atendimento</strong> · {selected.owner}{transfers.filter(t=>t.contactId===selected.id).slice(-1).map(t=><span key={t.time} className="block text-emerald-700">✓ {t.from} → {t.to} · histórico preservado</span>)}</span><button className="rounded border border-blue-200 bg-white px-2 py-1 font-bold" onClick={()=>setModal('ramal')}>Transferir atendente</button></div><div data-demo-guide="history" className="shrink-0 flex items-center gap-2 border-b border-emerald-100 bg-emerald-50 px-3 py-2 text-[10px] text-emerald-800"><Database size={16} className="shrink-0"/><span><strong>Histórico da corretora</strong> · {selected.messages.length} mensagens registradas nesta demo. A troca de atendente não apaga a conversa.</span></div></>}
     {view==='kanban'?<div data-demo-guide="kanban-board" className="min-h-0 flex-1 overflow-auto bg-[#f2f5fa] p-3"><div className="mb-3 flex items-center justify-between"><strong className="text-sm text-slate-800">Kanban de atendimento</strong><span className="text-[10px] text-slate-500">Arraste cartões entre etapas</span></div>{guideActive&&initialTour[guideStep].target==='kanban-board'&&<div role="status" className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs font-bold text-blue-800">{contacts.find(c=>c.id==='mariana')?.stage==='Negociação'?'✓ Mariana Costa: Prospecção → Negociação. Totais atualizados!':'Mariana Costa · preparando avanço para Negociação…'}</div>}<div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{stages.map(s=><div key={s} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(contacts.some(c=>c.id===id))update(id,c=>({...c,stage:s}))}} className="min-h-[180px] rounded-xl border border-slate-200 bg-white/70 p-2"><div className="mb-3 rounded-lg bg-blue-50 px-2 py-3 text-center text-[11px] font-extrabold text-blue-700">{s} <span className="ml-1 text-blue-400">{visible.filter(c=>c.stage===s).length}</span></div>{visible.filter(c=>c.stage===s).map(c=><div key={c.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',c.id)} className={`mb-2 rounded-xl border bg-white p-2.5 shadow-sm transition-all ${guideActive&&c.id==='mariana'?'ring-2 ring-blue-500 bg-blue-50':''}`}><button onClick={()=>{choose(c.id);setView('list')}} className="block w-full text-left"><span className="flex items-center gap-1 text-[11px] font-bold text-slate-800"><Avatar contact={c}/>{c.name}</span><span className="mt-1 block truncate text-[10px] text-slate-500">{c.messages.at(-1)?.text}</span></button><select aria-label={`Etapa de ${c.name}`} value={c.stage} onChange={e=>update(c.id,x=>({...x,stage:e.target.value as DemoStage}))} className="mt-2 w-full rounded border px-1 py-1 text-[10px]">{stages.map(v=><option key={v}>{v}</option>)}</select></div>)}<p className="mt-4 text-center text-[10px] text-slate-400">Solte aqui</p></div>)}</div></div>:view==='agenda'?<div data-demo-guide="agenda-board" className="min-h-0 flex-1 overflow-y-auto bg-[#f6f9fc] p-4"><div className="mb-4 flex items-center justify-between"><div><strong className="text-sm text-slate-800">Agenda de compromissos</strong><p className="text-[11px] text-slate-500">Atendimentos e retornos vinculados aos clientes</p></div><button className={btn} onClick={()=>setModal('appointment')}><CalendarPlus size={14} className="mr-1 inline"/> Novo</button></div><div className="grid gap-3 sm:grid-cols-2">{upcoming.map(a=>{const c=contacts.find(x=>x.id===a.contactId);return <button key={a.id} onClick={()=>openAppointment(a)} className={`rounded-xl border bg-white p-4 text-left shadow-sm hover:border-blue-300 ${a.done?'opacity-50':''}`}><span className="text-xs font-extrabold text-blue-600">{displayDate(a.date)} · {a.time}</span><p className="mt-2 text-sm font-bold text-slate-800">{a.title}</p><p className="mt-2 text-[11px] text-slate-500">{c?.name} · {a.kind}</p><p className="mt-1 text-[10px] text-slate-400">{a.description}</p></button>})}</div></div>:<>
     <div className="relative min-h-0 flex-1 overflow-y-auto bg-[#eef7fb] px-3 py-5" style={{backgroundImage:'radial-gradient(rgba(65,142,179,.10) 1px,transparent 1px)',backgroundSize:'23px 23px'}}><p className="mb-4 text-center text-[10px] text-slate-400">Conversa fictícia · Hoje</p>{selected.messages.map(m=><div key={m.id} className={`mb-3 flex ${m.direction==='outbound'?'justify-end':'justify-start'}`}><div className={`max-w-[84%] rounded-xl px-3 py-2 shadow-sm ${m.direction==='outbound'?'bg-[#d8fbe5]':'bg-white'}`}><>{m.direction==='outbound'&&<p className="mb-1 text-[10px] font-bold text-emerald-800">{m.attendant||'Equipe'}</p>}</><p className="whitespace-pre-wrap text-xs leading-5 text-slate-800">{m.kind==='image'?'🖼️ ':m.kind==='video'?'🎞️ ':m.kind==='audio'?'🎤 ':m.kind==='document'?'📄 ':m.kind==='contact'?'👤 ':''}{m.text}</p><div className="mt-1 flex justify-end gap-1 text-[10px] text-slate-400">{m.time}{m.direction==='outbound'&&(m.status==='read'?<CheckCheck size={13} className="text-blue-500"/>:m.status==='delivered'?<CheckCheck size={13}/>:<Check size={13}/>)}</div></div></div>)}</div>
     </>}
     {view==='list'&&<div className="shrink-0 border-t bg-white p-2 sm:p-3"><form onSubmit={e=>{e.preventDefault();addMessage(draft)}} className="rounded-xl border"><input aria-label="Mensagem fictícia" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Digite uma mensagem de demonstração..." className="h-11 w-full rounded-t-xl px-3 text-xs outline-none"/><div className="flex items-center gap-2 border-t p-1"><button type="button" className={iconBtn} title="Anexar mídia ou contato" onClick={()=>setModal('attachment')}><Paperclip size={15}/></button><button type="button" className={iconBtn} title="Respostas rápidas" onClick={()=>setQuickOpen(v=>!v)}><MessageCircle size={15}/></button><span className="flex-1"/>{draft.trim()?<button title="Enviar mensagem fictícia" className="rounded-lg bg-emerald-500 p-2 text-white"><SendHorizontal size={15}/></button>:<button type="button" title="Mensagem de áudio demonstrativa" className={iconBtn} onClick={()=>addMessage('Mensagem de áudio (00:09)','audio')}><Mic size={15}/></button>}</div></form>{quickOpen&&<div className="mt-2 flex flex-wrap gap-1">{['Olá! Como posso ajudar?','Vou preparar sua cotação.','Podemos agendar um retorno?'].map(s=><button key={s} className={btn} onClick={()=>addMessage(s)}>{s}</button>)}</div>}</div>}
    </main>
    {panelOpen&&<aside data-demo-guide="panel" className={`${mobileView==='client'?'flex':'hidden'} absolute inset-0 z-20 w-full min-w-0 shrink-0 flex-col border-l bg-white text-slate-800 md:inset-auto md:right-0 md:top-0 md:h-full md:w-[345px] xl:relative xl:z-auto xl:flex xl:w-[345px] 2xl:w-[375px]`}><div className="relative shrink-0 border-b p-3 text-center"><button type="button" className="absolute left-0 top-0 inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 text-slate-700 xl:hidden" aria-label="Voltar à conversa" title="Voltar à conversa" onClick={()=>setMobileView('chat')}><ArrowLeft size={19}/></button><div className="mx-auto w-fit"><Avatar contact={selected} large={!guideActive}/></div><p className="mt-2 text-xs font-bold text-slate-800">{selected.name}</p><p className="text-[10px] text-slate-400">{selected.phone}</p><div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-700"><CircleCheck size={12}/>{selected.category==='Cliente'?'Cliente cadastrado':'Lead identificado'}</div><div className={`${guideActive&&initialTour[guideStep].target.startsWith('tab-')?'hidden':'flex'} mx-auto mt-2 flex-wrap items-center justify-center gap-2`}><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${selected.temperature==='Quente'?'border-rose-200 bg-rose-50 text-rose-700':selected.temperature==='Morno'?'border-amber-200 bg-amber-50 text-amber-700':'border-sky-200 bg-sky-50 text-sky-700'}`}>Temperatura: {selected.temperature}</span><span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] text-slate-500">{selected.stage}</span></div><div className={`${guideActive&&initialTour[guideStep].target.startsWith('tab-')?'hidden':'flex'} mt-2 items-center justify-center gap-2`}><button className={iconBtn} title="Visualizar cadastro completo" onClick={()=>setModal('client-detail')}><Search size={14}/></button><button className={iconBtn} title="Ver documentos" onClick={()=>setModal('documents')}><FolderOpen size={14}/></button><button className={iconBtn} title="Agendar retorno" onClick={()=>setModal('appointment')}><CalendarPlus size={14}/></button></div><div className="mt-3 grid grid-cols-2 gap-1.5 min-[400px]:grid-cols-3">{tabs.map(t=><button key={t.id} aria-pressed={tab===t.id} onClick={()=>setTab(t.id)} className={`min-h-10 rounded-lg border px-1.5 py-2 text-[11px] font-semibold ${tab===t.id?'border-blue-300 bg-blue-50 text-blue-700':'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{t.title}</button>)}</div></div>
     <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-white p-3 text-slate-800"><div data-demo-guide="tab-content" className="rounded-xl border border-slate-200 bg-white p-3"><div className="mb-3 flex items-center justify-between"><strong className="text-xs text-slate-700">{tabs.find(x=>x.id===tab)?.title} · {selected.name}</strong><button title="Abrir cadastro detalhado" className="text-blue-600" onClick={()=>setModal('client-detail')}><FileText size={15}/></button></div><PanelContent tab={tab} c={selected}/></div>
      <div data-demo-guide="appointments" className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex justify-between"><strong className="text-xs text-slate-800">Compromissos</strong><button className="text-[10px] font-bold text-blue-600" onClick={()=>setModal('appointment')}>Novo compromisso</button></div>{appointments.filter(a=>a.contactId===selected.id).map(a=><button key={a.id} onClick={()=>openAppointment(a)} className="mt-2 flex w-full gap-2 rounded-lg bg-amber-50 p-2 text-left text-[10px] text-amber-800"><CalendarDays size={13}/><span>{a.title}<br/>{displayDate(a.date)} · {a.time}</span></button>)}</div>
      <div data-demo-guide="tasks" className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex justify-between"><strong className="text-xs text-slate-800">Tarefas</strong><button className="text-[10px] font-bold text-blue-600" onClick={()=>setModal('task')}>Nova tarefa</button></div>{selected.tasks.length?selected.tasks.map(t=><label key={t.id} className="mt-2 flex gap-2 text-[11px]"><input type="checkbox" checked={t.done} onChange={()=>update(selected.id,c=>({...c,tasks:c.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)}))}/><span className={t.done?'text-slate-400 line-through':''}>{t.title}</span></label>):<p className="mt-2 text-[10px] text-slate-400">Nenhuma tarefa pendente</p>}</div>
      <div data-demo-guide="classification" className="rounded-xl border border-slate-200 bg-white p-3"><strong className="text-xs text-slate-800">Classificação</strong><div className="mt-2 grid grid-cols-2 gap-2">{(['Lead','Cliente'] as const).map(x=><button key={x} onClick={()=>update(selected.id,c=>({...c,category:x}))} className={`${btn} ${selected.category===x?'border-blue-300 bg-blue-50 text-blue-600':''}`}>{x}</button>)}</div></div>
      <div data-demo-guide="temperature" className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between gap-2"><strong className="text-xs text-slate-800">Temperatura do cliente</strong><span aria-live="polite" className="text-[10px] font-extrabold text-blue-700">{selected.temperature}</span></div><p className="mt-1 text-[10px] text-slate-500">Clique para simular a prioridade comercial.</p><div className="mt-3 grid grid-cols-3 gap-1.5">{(['Frio','Morno','Quente'] as const).map(x=><button type="button" aria-pressed={selected.temperature===x} key={x} className={`rounded-lg border px-1 py-2.5 text-[11px] font-bold transition ${selected.temperature===x?(x==='Quente'?'border-rose-400 bg-rose-50 text-rose-700':x==='Morno'?'border-amber-400 bg-amber-50 text-amber-700':'border-sky-400 bg-sky-50 text-sky-700'):'border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:bg-blue-50'}`} onClick={()=>{update(selected.id,c=>({...c,temperature:x}));alert(`Temperatura de ${selected.name} alterada para ${x} na demonstração.`)}}>{x==='Quente'?'● ':x==='Morno'?'◐ ':'○ '}{x}</button>)}</div></div>
      <div data-demo-guide="attendance" className="rounded-xl border border-slate-200 bg-white p-3"><strong className="text-xs text-slate-800">Etapa de atendimento</strong><select aria-label="Etapa da conversa" className="mt-2 min-h-11 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-800" value={selected.stage} onChange={e=>update(selected.id,c=>({...c,stage:e.target.value as DemoStage}))}>{stages.map(s=><option key={s}>{s}</option>)}</select></div>
      <div data-demo-guide="notes" className="rounded-xl border border-slate-200 bg-white p-3"><strong className="text-xs text-slate-800">Anotações particulares</strong><textarea aria-label="Anotações fictícias" value={selected.notes} onChange={e=>update(selected.id,c=>({...c,notes:e.target.value}))} className="mt-2 min-h-24 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 placeholder:text-slate-400" placeholder="Sua anotação de demonstração..."/></div><button className={`${btn} w-full`} onClick={()=>{update(selected.id,c=>({...c,archived:!c.archived}));alert(selected.archived?'Conversa reaberta.':'Conversa encerrada no modo demo.')}}>{selected.archived?'Reabrir conversa':'Encerrar conversa'}</button>
     </div></aside>}
    
   </div>
   <p className="mt-3 text-center text-[11px] text-slate-400">Demonstração local com informações inventadas: mensagens, ligações, documentos e agenda nunca acessam sistemas reais.</p><div className="mt-6 text-center"><a href="#planos" className="inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-extrabold text-[#07162f] shadow-lg shadow-blue-950/20 transition hover:bg-sky-100">Quero o SeguroCRM na minha corretora <ArrowRight size={16}/></a></div>
  </div>
  {inviteVisible&&(
   <aside aria-label="Convite para visita guiada" className="fixed inset-x-3 bottom-24 z-50 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-blue-100 bg-white p-4 text-slate-800 shadow-[0_12px_44px_rgba(7,22,47,.24)] sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[370px] sm:p-5">
    <div className="flex items-start gap-3">
     <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><MessageCircle size={23} aria-hidden="true"/></span>
     <div className="min-w-0 flex-1">
      <h2 className="text-base font-extrabold leading-snug text-[#07162f]">Quer ver como seu WhatsApp vai funcionar?</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">Conheça na prática os recursos do WhatsApp integrado ao SeguroCRM, sem precisar de cadastro.</p>
     </div>
     <button type="button" aria-label="Fechar convite" onClick={dismissInvite} className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"><X size={18}/></button>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2">
     <button type="button" onClick={startGuide} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"><Play size={16} aria-hidden="true"/> Sim, quero ver</button>
     <button type="button" onClick={dismissInvite} className="min-h-11 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">Agora não</button>
    </div>
   </aside>
  )}
  {guideActive&&<div className="fixed inset-0 z-[110]" role="dialog" aria-modal="true" aria-label="Visita guiada">{!guideRect&&<div className="absolute inset-0 bg-slate-950/60"/>}<div className="absolute inset-0" onClick={()=>setGuideActive(false)}/>{guideRect&&<div className="pointer-events-none fixed rounded-xl transition-[top,left,width,height] duration-200 motion-reduce:transition-none border-[3px] border-sky-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.65),0_0_24px_rgba(56,189,248,.8)]" style={{top:Math.max(0,guideRect.top-5),left:Math.max(0,guideRect.left-5),width:guideRect.width+10,height:guideRect.height+10}}/>}<div className="fixed w-[min(420px,calc(100vw-28px))] rounded-2xl border border-blue-200 bg-white p-4 text-slate-800 shadow-2xl sm:p-5" style={{...{bottom:16},...(window.innerWidth>=900&&guideRect&&guideRect.left>window.innerWidth/2?{left:24}:window.innerWidth>=900&&guideRect&&guideRect.left+guideRect.width<window.innerWidth/2?{right:24}:{left:'50%',transform:'translateX(-50%)'})}}><div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-extrabold uppercase tracking-widest text-blue-600">Visita guiada · {guideStep+1}/{initialTour.length}</span><button className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Fechar guia" onClick={()=>setGuideActive(false)}><X size={18}/></button></div><h3 className="text-lg font-black text-slate-900">{initialTour[guideStep].title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{initialTour[guideStep].desc}</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600 transition-all" style={{width:`${(guideStep+1)/initialTour.length*100}%`}}/></div><div className="mt-4 flex flex-wrap items-center justify-between gap-2"><button className={btn} onClick={()=>setPaused(v=>!v)}>{paused?'Continuar':'Pausar'}</button><button className={btn} onClick={()=>setGuideActive(false)}>Experimentar agora</button><button className={btn} disabled={guideStep===0} onClick={()=>jump(guideStep-1)}>Anterior</button><button className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white" onClick={()=>guideStep===initialTour.length-1?setGuideActive(false):jump(guideStep+1)}>{guideStep===initialTour.length-1?'Explorar livremente':'Próxima etapa'}</button></div></div></div>}
  {modal&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3" onMouseDown={e=>{if(e.target===e.currentTarget){if(callActive)finishCall();else setModal(null)}}}><div role="dialog" aria-modal="true" aria-label="Ação demonstrativa" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 text-slate-800 shadow-2xl sm:p-5"><div className="mb-4 flex justify-between"><h3 className="text-base font-black text-slate-900">{({new:'Novo contato',task:'Nova tarefa',appointment:'Agendar compromisso','appointment-detail':'Detalhes do compromisso',documents:'Documentos do cliente','document-detail':'Documento demonstrativo',call:'Ligação WhatsApp',ramal:'Ramal de atendimento',attachment:'Compartilhar conteúdo','client-detail':'Cadastro do cliente',share:'Compartilhar contato'} as Record<Exclude<Modal,null>,string>)[modal]}</h3><button aria-label="Fechar modal" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" onClick={()=>{if(callActive)finishCall();else setModal(null)}}><X size={19}/></button></div>
   {modal==='new'&&<form onSubmit={newContact} className="space-y-3"><label className="block text-xs">Nome<input required value={newName} onChange={e=>setNewName(e.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="Nome fictício"/></label><label className="block text-xs">Telefone<input required value={newPhone} onChange={e=>setNewPhone(e.target.value)} className="mt-1 w-full rounded-lg border p-3" placeholder="(48) 99999-9999"/></label><button className="w-full rounded-lg bg-emerald-600 p-3 text-sm font-bold text-white">Criar contato</button></form>}
   {modal==='task'&&<form onSubmit={makeTask} className="space-y-3"><input autoFocus required aria-label="Descrição da tarefa" value={taskDraft} onChange={e=>setTaskDraft(e.target.value)} placeholder="Ex.: Retornar cotação" className="w-full rounded-lg border p-3 text-sm"/><button className="w-full rounded-lg bg-blue-600 p-3 text-sm font-bold text-white">Salvar tarefa</button></form>}
   {modal==='appointment'&&<form onSubmit={makeAppointment} className="space-y-3"><p className="text-xs text-slate-500">Compromisso vinculado a {selected.name}.</p><label className="block text-xs">Assunto<input required value={appointmentTitle} onChange={e=>setAppointmentTitle(e.target.value)} className="mt-1 w-full rounded-lg border p-2" placeholder="Retorno comercial"/></label><div className="grid grid-cols-2 gap-2"><label className="text-xs">Data<input type="date" required value={appointmentDate} onChange={e=>setAppointmentDate(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label><label className="text-xs">Horário<input type="time" required value={appointmentTime} onChange={e=>setAppointmentTime(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label></div><label className="block text-xs">Descrição<textarea value={appointmentDescription} onChange={e=>setAppointmentDescription(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label><button className="w-full rounded-lg bg-blue-600 p-3 text-sm font-bold text-white">Agendar na demonstração</button></form>}
   {modal==='appointment-detail'&&appointment&&<div className="space-y-3 text-xs"><Record title={appointment.title} detail={`${displayDate(appointment.date)} às ${appointment.time}`} value={`Contato: ${contacts.find(c=>c.id===appointment.contactId)?.name}`}/><p className="text-slate-600">{appointment.description||'Compromisso de demonstração.'}</p><div className="flex gap-2"><button className={btn} onClick={()=>{choose(appointment.contactId);setModal(null)}}>Abrir conversa</button><button className={btn} onClick={()=>{setAppointments(prev=>prev.map(a=>a.id===appointment.id?{...a,done:!a.done}:a));setModal(null)}}>{appointment.done?'Reabrir compromisso':'Concluir compromisso'}</button></div></div>}
   {modal==='documents'&&<div className="space-y-2">{selected.documents.length?selected.documents.map(d=><button key={d.id} className="flex w-full items-center gap-3 rounded-xl border p-3 text-left hover:bg-blue-50" onClick={()=>openDocument(d)}>{d.type==='IMG'?<FileImage size={19} className="text-blue-600"/>:d.type==='ÁUDIO'?<FileAudio size={19} className="text-blue-600"/>:<FileText size={19} className="text-blue-600"/>}<span className="flex-1"><span className="block text-xs font-bold">{d.name}</span><span className="text-[10px] text-slate-500">{d.context} · {d.size}</span></span><ArrowRight size={14}/></button>):<p className="text-xs text-slate-500">Sem documentos. Compartilhe um anexo fictício para criar um registro.</p>}</div>}
   {modal==='document-detail'&&activeDocument&&<div className="space-y-3"><Record title={activeDocument.name} detail={`Origem: ${activeDocument.context}`} value={`Tamanho: ${activeDocument.size}`}/><pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-[11px] text-slate-700">{fileText(activeDocument)}</pre><button className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white" onClick={()=>downloadDemoDocument(activeDocument)}><Download size={15}/> Baixar exemplo .txt</button><p className="text-[10px] text-slate-500">O download contém texto fictício, não um PDF ou documento real.</p></div>}
   {modal==='call'&&<div className="space-y-3 text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Phone size={29}/></div><p className="text-sm font-bold">{callActive?'Ligação demonstrativa em andamento':selected.name}</p><p className="text-xs text-slate-500">{selected.phone} · Nenhuma chamada externa será iniciada.</p>{!callActive?<button className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white" onClick={()=>setCallActive(true)}><Play size={15} className="mr-1 inline"/> Iniciar simulação</button>:<button className="rounded-xl bg-red-600 px-6 py-3 text-sm font-bold text-white" onClick={finishCall}><PhoneOff size={15} className="mr-1 inline"/> Encerrar ligação</button>}<div className="mt-4 border-t pt-3 text-left"><p className="mb-2 text-xs font-bold">Histórico de ligações</p>{calls.filter(c=>c.contactId===selected.id).map(c=><Record key={c.id} title={`${c.status} · ${c.duration}`} detail={`${c.when} · ${c.attendant}`}/>)}</div></div>}
   {modal==='ramal'&&<div className="space-y-3"><Record title="Ramal de Atendimento" detail={`Operador atual: ${selected.owner}`} value={ramalActive?'Em atendimento':'Disponível para assumir'}/><p className="text-xs text-slate-600">Gestor · distribua conversas do mesmo número comercial entre os atendentes autorizados. O histórico permanece na corretora.</p><div className="grid gap-2">{staff.map(s=><button key={s} className={`${btn} text-left ${selected.owner===s?'border-blue-300 bg-blue-50':''}`} onClick={()=>{setRamalActive(true);transfer(selected.id,selected.owner,s)}}>Transferir para {s}</button>)}</div><button className={btn} onClick={()=>{setRamalActive(v=>!v);alert('Estado do ramal alterado apenas na demonstração.')}}>{ramalActive?'Liberar ramal':'Assumir atendimento'}</button></div>}
   {modal==='attachment'&&<div className="grid gap-2">{([{name:'Imagem',kind:'image',title:'Foto do imóvel.jpg',type:'IMG'},{name:'Vídeo',kind:'video',title:'Vídeo de vistoria.mp4',type:'DOC'},{name:'Áudio',kind:'audio',title:'Áudio de atendimento (00:09)',type:'ÁUDIO'},{name:'Documento',kind:'document',title:'Proposta comercial.pdf',type:'PDF'},{name:'Contato',kind:'contact',title:'Contato: Maria Souza · (48) 99999-0000',type:'DOC'}] as const).map(x=><button key={x.name} className="flex items-center gap-2 rounded-xl border p-3 text-left text-xs hover:bg-blue-50" onClick={()=>{addMessage(x.title,x.kind);if(x.kind!=='contact')update(selected.id,c=>({...c,documents:[...c.documents,{id:uid(),name:x.title,type:x.type,context:'Conversa WhatsApp',size:'Exemplo'}]}));setModal(null)}}><Paperclip size={15} className="text-blue-600"/>{x.name} — {x.title}</button>)}</div>}
   {modal==='client-detail'&&<div className="space-y-3"><Record title={selected.name} detail={`${selected.role} · ${selected.phone}`} value={`Responsável: ${selected.owner}`}/><div className="grid grid-cols-2 gap-2">{tabs.map(t=><button className={btn} key={t.id} onClick={()=>{setTab(t.id);setModal(null)}}>{t.title}</button>)}</div><PanelContent tab={tab} c={selected}/></div>}
   <p className="mt-4 border-t pt-3 text-[10px] text-slate-400">Ambiente totalmente fictício. Nada é enviado à DAPI, Supabase, Google Agenda ou telefone.</p>
  </div></div>}
 </section>
}
