import { useEffect, useRef, useState, type MouseEventHandler } from 'react'
import { assinarMidia } from '../services/whatsappTimelineService'
import type { WhatsAppMedia } from '../types/whatsapp'
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Video,
  AudioLines,
} from 'lucide-react'

interface MediaMessageProps {
  media: WhatsAppMedia
  onOpenImage?: (url: string) => void
}

export default function MediaMessage({ media, onOpenImage }: MediaMessageProps) {
  return (
    <div className={media.type === 'sticker' ? 'w-36 max-w-full' : 'min-w-[220px] max-w-full'}>
      <MediaContent key={`${media.type}:${media.storagePath || media.url}`} media={media} onOpenImage={onOpenImage} />
    </div>
  )
}

function MediaContent({ media, onOpenImage }: MediaMessageProps) {
  const original = typeof media.url === 'string' ? media.url.trim() : ''
  const [renovada, setRenovada] = useState<{ url: string; expiresAt: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const tentativaAutomatica = useRef(false)
  const ativo = useRef(true)
  const emVoo = useRef(false)
  const url = renovada?.url || original
  const expira = renovada?.expiresAt ?? media.urlExpiresAt
  const vencida = Boolean(media.storagePath && (!expira || expira <= Date.now()))

  useEffect(() => { ativo.current = true; return () => { ativo.current = false } }, [])
  useEffect(() => {
    setRenovada(null)
    setFailed(false)
    tentativaAutomatica.current = false
  }, [original, media.urlExpiresAt])

  const renovar = async () => {
    if (!media.storagePath || emVoo.current) return
    emVoo.current = true
    setLoading(true)
    try {
      const resultado = await assinarMidia(media.storagePath)
      if (!ativo.current) return
      if (resultado) { setRenovada(resultado); setFailed(false) }
      else setFailed(true)
    } catch { if (ativo.current) setFailed(true) }
    finally { emVoo.current = false; if (ativo.current) setLoading(false) }
  }
  const erro = () => {
    if (!media.storagePath || tentativaAutomatica.current) { setFailed(true); return }
    tentativaAutomatica.current = true
    setFailed(true)
    void renovar()
  }
  // Não faz polling; primeira assinatura normalmente já está em voo na Timeline.
  useEffect(() => {
    if (media.storagePath && (!original || !media.urlExpiresAt || media.urlExpiresAt <= Date.now())) {
      if (!tentativaAutomatica.current) { tentativaAutomatica.current = true; void renovar() }
    }
    // A chave do componente isola a identidade do arquivo ao trocar de mensagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, media.storagePath, media.urlExpiresAt])

  if (loading && (failed || !url || vencida)) return <MediaLoading type={media.type} name={media.name} />
  if (failed || (vencida && media.storagePath)) {
    return <div role="status" className="rounded-lg border border-gray-200 bg-white/70 px-3 py-2 text-xs text-gray-600">
      <p>{media.type === 'audio' ? 'Áudio indisponível para reprodução' : 'Mídia indisponível no momento'}</p>
      {media.durationSeconds != null && media.type === 'audio' && <p>Duração registrada: {media.durationSeconds}s</p>}
      {media.storagePath && <button type="button" className="mt-1 font-medium text-green-700 underline" disabled={loading} onClick={() => { void renovar() }}>Tentar novamente</button>}
    </div>
  }
  if (media.type === 'sticker') return <StickerMedia key={url} url={url} onError={erro} />
  if (!url) return <MediaLoading type={media.type} name={media.name} />
  if (media.type === 'image') {
    const imagem = <img src={url} onError={erro} alt={media.name || 'Imagem'} className="max-h-80 max-w-full object-cover" />
    return <div className="overflow-hidden rounded-lg">{onOpenImage ? <button type="button" onClick={() => {
      if (media.storagePath && expira && expira <= Date.now()) { void renovar(); return }
      onOpenImage(url)
    }} className="block w-full cursor-zoom-in" title="Clique para ampliar">{imagem}</button> : imagem}</div>
  }
  if (media.type === 'video') return <video key={url} src={url} controls preload="metadata" onError={erro} className="max-h-80 max-w-full rounded-lg" />
  if (media.type === 'audio') return <div className="min-w-[260px] py-1"><audio key={url} src={url} controls preload="metadata" onError={erro} className="w-full max-w-full" /></div>
  return <DocumentMedia media={media} url={url} onClick={event => {
    if (media.storagePath && expira && expira <= Date.now()) { event.preventDefault(); void renovar() }
  }} />
}

function StickerMedia({ url, onError }: { url: string; onError: () => void }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) {
    return (
      <div role="status" className="flex h-24 items-center justify-center gap-2 text-center text-xs text-gray-500">
        <ImageIcon size={16} />
        <span>{failed ? 'Figurinha indisponível' : 'Figurinha aguardando mídia'}</span>
      </div>
    )
  }
  return <img src={url} alt="Figurinha" onError={() => { setFailed(true); onError() }} className="mx-auto h-36 w-36 max-w-full object-contain" />
}

function MediaLoading({
  type,
  name,
}: {
  type: WhatsAppMedia['type']
  name?: string
}) {
  const Icon =
    type === 'image'
      ? ImageIcon
      : type === 'video'
        ? Video
        : type === 'audio'
          ? AudioLines
          : FileText

  const label =
    type === 'image'
      ? 'Imagem aguardando disponibilidade'
      : type === 'video'
        ? 'Vídeo aguardando disponibilidade'
        : type === 'audio'
          ? 'Áudio aguardando disponibilidade'
          : 'Documento aguardando disponibilidade'

  return (
    <div className="flex min-h-[64px] min-w-[220px] items-center gap-3 rounded-lg border border-gray-200 bg-white/70 px-3 py-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400">
        <Icon size={19} />
      </div>

      <div className="min-w-0 flex-1">
        {name ? (
          <p className="truncate text-xs font-medium text-gray-600">
            {name}
          </p>
        ) : null}

        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-400">
          <span role="status">{label}</span>
        </div>
      </div>
    </div>
  )
}

function DocumentMedia({
  media,
  url,
  onClick,
}: {
  media: WhatsAppMedia
  url: string
  onClick: MouseEventHandler<HTMLAnchorElement>
}) {
  return (
    <a
      href={url}
      onClick={onClick}
      target="_blank"
      rel="noopener noreferrer"
      className="group/document flex min-w-[260px] items-center gap-3 rounded-lg border border-gray-200 bg-white/70 px-3 py-3 transition hover:bg-white"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
        <FileText size={19} />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-700">
          {media.name || 'Documento'}
        </p>

        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-400">
          <span>Documento</span>

          {media.size ? (
            <>
              <span>•</span>
              <span>
                {formatFileSize(media.size)}
              </span>
            </>
          ) : null}
        </div>
      </div>

      <ExternalLink
        size={15}
        className="shrink-0 text-gray-400 transition group-hover/document:text-gray-600"
      />
    </a>
  )
}

function formatFileSize(bytes: number) {
  if (!bytes) return ''

  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}