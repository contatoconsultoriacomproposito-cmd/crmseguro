import { useState, type ComponentType } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, CalendarCheck2, Check, ChevronLeft,
  ChevronRight, FileText, FolderOpen, Globe2,
  MessageCircle, ShieldCheck, Sparkles, Users, Wallet,
} from 'lucide-react'

type StoryIcon = ComponentType<{ size?: number; className?: string }>
type Story = {
  number: string
  short: string
  eyebrow: string
  title: string
  accent: string
  description: string
  items: string[]
  metric: string
  metricLabel: string
  icon: StoryIcon
  theme: string
}

const stories: Story[] = [
  {
    number: '01', short: 'Atendimento', eyebrow: 'Da primeira conversa ao relacionamento',
    title: 'Uma conversa abre portas.', accent: 'O contexto faz a diferença.',
    description: 'O WhatsApp não precisa terminar em um histórico isolado. No SeguroCRM, o atendimento é o ponto de entrada para conhecer, acompanhar e desenvolver cada cliente.',
    items: ['Atendimento com múltiplos operadores', 'Distribuição, ramal e histórico de ligações', 'Tarefas, compromissos e Kanban na mesma operação'],
    metric: '360°', metricLabel: 'visão do cliente', icon: MessageCircle,
    theme: 'from-[#164b9c] via-[#123574] to-[#091a37]',
  },
  {
    number: '02', short: 'Carteira', eyebrow: 'Relacionamento que vira inteligência',
    title: 'Cada cliente é uma história.', accent: 'E uma oportunidade.',
    description: 'Dados, documentos, negociações e apólices se conectam em uma visão única. A carteira deixa de ser uma lista de nomes e se torna uma ferramenta de relacionamento.',
    items: ['Clientes pessoa física e jurídica', 'Filtros, Kanban e exportações personalizadas', 'Identificação de oportunidades na carteira'],
    metric: 'PF + PJ', metricLabel: 'no mesmo fluxo', icon: Users,
    theme: 'from-[#114b65] via-[#093b59] to-[#091a37]',
  },
  {
    number: '03', short: 'Negócios', eyebrow: 'O ciclo comercial não termina na venda',
    title: 'Proposta, apólice e renovação.', accent: 'Tudo se encontra.',
    description: 'Acompanhe as negociações e os contratos resultantes, encontre vencimentos e mantenha o histórico necessário para iniciar o próximo ciclo comercial.',
    items: ['Propostas e itens vinculados ao cliente', 'Contratos, vigência e emissão', 'Renovações com filtros e estimativas por produto'],
    metric: '1 ciclo', metricLabel: 'comercial conectado', icon: ShieldCheck,
    theme: 'from-[#2b327c] via-[#192b69] to-[#091a37]',
  },
  {
    number: '04', short: 'Financeiro', eyebrow: 'Organização além do atendimento',
    title: 'Mais controle de caixa.', accent: 'Menos planilhas.',
    description: 'Comissões, contas a pagar e receber, parcelas e fluxo de caixa fazem parte da mesma gestão. Sua equipe acompanha a operação com os dados relacionados ao negócio.',
    items: ['Comissões e distribuição por participantes', 'Receitas, despesas, lançamentos e baixas', 'Fluxo de caixa e controle de parcelas'],
    metric: '1 gestão', metricLabel: 'financeira integrada', icon: Wallet,
    theme: 'from-[#155b71] via-[#15506b] to-[#091a37]',
  },
  {
    number: '05', short: 'Operação', eyebrow: 'Pós-venda, documentos e equipe',
    title: 'Seu histórico continua vivo.', accent: 'Mesmo depois da venda.',
    description: 'Organize sinistros, assistências, documentos e atividades sem tirar o cliente do centro. Defina responsáveis e controle o que cada integrante da equipe pode fazer.',
    items: ['Sinistros e assistências vinculados ao cliente', 'Central de documentos e mídias', 'Equipe com permissões granulares'],
    metric: '+110', metricLabel: 'permissões configuráveis', icon: FolderOpen,
    theme: 'from-[#3c417e] via-[#22345c] to-[#091a37]',
  },
  {
    number: '06', short: 'Seu site', eyebrow: 'A presença digital entra na mesma conversa',
    title: 'Sua marca na internet.', accent: 'Sua operação por trás.',
    description: 'A corretora pode personalizar a presença digital com sua identidade, portfólio e informações comerciais, conectando a apresentação institucional ao relacionamento.',
    items: ['Identidade visual e conteúdo personalizáveis', 'Apresentação de seguradoras e produtos', 'Canais de contato ligados à operação'],
    metric: '1 marca', metricLabel: 'do site ao CRM', icon: Globe2,
    theme: 'from-[#14508f] via-[#102b60] to-[#091a37]',
  },
]

const pills = [
  { label: 'Converse', icon: MessageCircle },
  { label: 'Conheça', icon: Users },
  { label: 'Negocie', icon: FileText },
  { label: 'Acompanhe', icon: CalendarCheck2 },
  { label: 'Administre', icon: Wallet },
]

export function SeguroCRMStoryFlow() {
  const [active, setActive] = useState(0)
  const story = stories[active]
  const Icon = story.icon

  const navigate = (delta: number) => {
    setActive(current => (current + delta + stories.length) % stories.length)
  }

  return (
    <section id="explorar" className="relative scroll-mt-20 overflow-hidden bg-[#f5f8fe] text-[#07162f]">
      <div className="pointer-events-none absolute -left-48 top-28 h-[560px] w-[560px] rounded-full bg-blue-100/65 blur-[110px]" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-40 bottom-10 h-[620px] w-[620px] rounded-full bg-cyan-100/55 blur-[120px]" aria-hidden="true" />

      <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-16 sm:px-6 sm:pt-24 lg:pb-28 lg:pt-32">
        <div className="grid gap-8 lg:grid-cols-[1.12fr_.88fr] lg:items-end">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[.2em] text-blue-600"><Sparkles size={15} /> O SeguroCRM vai além do chat</div>
            <h2 className="mt-6 max-w-4xl text-3xl font-black leading-[1.08] tracking-[-.045em] sm:text-6xl lg:text-7xl">
              Você já viu como atende.<br /><span className="text-blue-600">Agora descubra tudo o que conecta.</span>
            </h2>
          </div>
          <p className="max-w-md text-base leading-8 text-slate-600 lg:ml-auto">
            Um único ambiente para a corretora inteira. Explore cada universo abaixo — sem navegar por uma sequência interminável de imagens e blocos separados.
          </p>
        </div>

        <div aria-label="Fluxo da operação" className="mt-8 flex flex-wrap items-center gap-2 sm:gap-4">
          {pills.map(({ label, icon: PillIcon }, index) => (
            <div key={label} className="flex items-center gap-2 sm:gap-4">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 sm:text-sm"><PillIcon size={17} className="text-blue-600" />{label}</span>
              {index < pills.length - 1 && <ArrowRight size={16} className="hidden text-blue-300 sm:block" />}
            </div>
          ))}
        </div>

        <div className="mt-9 grid gap-5 sm:mt-14 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12">
          <nav className="flex gap-1 overflow-x-auto overscroll-x-contain pb-3 lg:flex-col lg:overflow-visible lg:py-6" aria-label="Explore as áreas da plataforma">
            {stories.map((item, index) => {
              const ItemIcon = item.icon
              const selected = active === index
              return (
                <button key={item.number} type="button" aria-current={selected ? 'step' : undefined} onClick={() => setActive(index)}
                  className={`group flex shrink-0 items-center gap-3 border-b-2 px-4 py-3 text-left text-sm font-bold transition lg:w-full lg:rounded-r-xl lg:border-b-0 lg:border-l-[3px] lg:px-5 lg:py-4 ${selected ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-transparent text-slate-500 hover:bg-white hover:text-blue-700'}`}>
                  <span className="hidden text-[10px] tabular-nums text-slate-400 lg:inline">{item.number}</span>
                  <ItemIcon size={18} />{item.short}
                </button>
              )
            })}
          </nav>

          <div className="relative min-w-0">
            <div className={`absolute -inset-2 rounded-[40px] bg-gradient-to-br ${story.theme} opacity-15 blur-2xl`} aria-hidden="true" />
            <AnimatePresence mode="wait">
              <motion.div key={story.number} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.23 }}
                className={`relative overflow-hidden rounded-[24px] bg-gradient-to-br ${story.theme} p-5 text-white shadow-[0_35px_100px_-48px_rgba(9,26,55,.7)] sm:rounded-[40px] sm:p-12 lg:min-h-[540px] lg:p-14`}>
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-80 w-80 rounded-full border-[44px] border-white/[.055]" />
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -right-12 h-72 w-72 rounded-full border-[46px] border-white/[.05]" />
                <div className="relative grid gap-10 md:grid-cols-[1.25fr_.75fr] md:items-end">
                  <div>
                    <span className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[.21em] text-sky-200"><Icon size={17} /> {story.eyebrow}</span>
                    <h3 className="mt-6 max-w-xl text-2xl font-black leading-[1.08] tracking-[-.04em] sm:text-5xl">
                      {story.title} <span className="text-sky-300">{story.accent}</span>
                    </h3>
                    <p className="mt-4 max-w-lg text-sm leading-7 text-slate-200 sm:text-base">{story.description}</p>
                    <a href="#funcionalidades" className="mt-9 inline-flex items-center gap-2 border-b border-sky-300/70 pb-2 text-xs font-black uppercase tracking-widest text-white transition hover:text-sky-200">Explorar os recursos <ArrowUpRight size={17} /></a>
                  </div>
                  <div className="relative border-t border-white/20 pt-7 md:border-l md:border-t-0 md:pl-8 md:pt-0">
                    <div className="text-5xl font-black tracking-[-.06em] text-white sm:text-6xl">{story.metric}</div>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-sky-200">{story.metricLabel}</p>
                    <div className="mt-7 space-y-4">
                      {story.items.map(text => <div key={text} className="flex items-start gap-3 text-xs leading-5 text-slate-100 sm:text-sm"><Check size={17} className="mt-0.5 shrink-0 text-sky-300" />{text}</div>)}
                    </div>
                  </div>
                </div>
                <div className="relative mt-10 flex items-center justify-between gap-3 border-t border-white/15 pt-5">
                  <span className="text-[11px] font-bold tracking-widest text-slate-300">{story.number} / 06</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => navigate(-1)} aria-label="Área anterior" className="rounded-full border border-white/20 p-3 text-white transition hover:bg-white/15"><ChevronLeft size={18} /></button>
                    <button type="button" onClick={() => navigate(1)} aria-label="Próxima área" className="rounded-full border border-white/20 p-3 text-white transition hover:bg-white/15"><ChevronRight size={18} /></button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="mt-16 flex flex-wrap items-center justify-between gap-6 border-t border-blue-900/10 pt-8">
          <p className="max-w-lg text-sm leading-6 text-slate-600">O WhatsApp é a porta de entrada. <strong className="text-[#07162f]">A operação inteira é o diferencial.</strong></p>
          <a href="#planos" className="inline-flex items-center gap-2 text-sm font-extrabold text-blue-700 hover:text-blue-900">Quero levar essa experiência para minha corretora <ArrowDownRight size={18} /></a>
        </div>
      </div>
    </section>
  )
}
