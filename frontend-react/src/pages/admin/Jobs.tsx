import { FormEvent, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { jobsApi, type JobCard, type OutboxEvento } from '../../api/jobs'
import { ApiError } from '../../api/client'
import { useActions } from '../../hooks/useActions'

const ABAS = [
  { valor: 'PENDING', rotulo: 'Na fila' },
  { valor: 'PROCESSING', rotulo: 'Enviando' },
  { valor: 'SENT', rotulo: 'Enviados' },
  { valor: 'FAILED', rotulo: 'Falharam' },
  { valor: 'DEAD', rotulo: 'Esgotados' },
] as const

type StatusOutbox = (typeof ABAS)[number]['valor']

const ROTULO_STATUS: Record<string, string> = {
  PENDING: 'Na fila',
  PROCESSING: 'Enviando',
  SENT: 'Enviado',
  FAILED: 'Falhou',
  DEAD: 'Esgotado',
}

const ROTULO_JOB_STATUS: Record<string, string> = {
  OK: 'Ok',
  ATRASADO: 'Atrasado',
  FALHOU: 'Falhou',
}

export function Jobs() {
  const [status, setStatus] = useState<StatusOutbox>('FAILED')
  const [tipoDraft, setTipoDraft] = useState('')
  const [tipo, setTipo] = useState('')
  const [pagina, setPagina] = useState(0)
  const [detalhe, setDetalhe] = useState<OutboxEvento | null>(null)
  const [confirmar, setConfirmar] = useState<OutboxEvento | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  const client = useQueryClient()

  const lista = useQuery({
    queryKey: ['admin-outbox', status, tipo, pagina],
    queryFn: () => jobsApi.listar(status, tipo || undefined, pagina),
  })

  const reentregar = useMutation({
    mutationFn: (path: string) => jobsApi.reentregar(path),
    onSuccess: () => {
      setConfirmar(null)
      setErroAcao(null)
      setInfo('Evento recolocado na fila. O dispatcher tenta de novo em alguns segundos.')
      client.invalidateQueries({ queryKey: ['admin-outbox'] })
    },
    onError: (error) => {
      setErroAcao(error instanceof ApiError ? error.message : 'Não foi possível reentregar o evento.')
    },
  })

  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403
  const meta = lista.data?.page
  const jobs = lista.data?.jobs ?? []

  useEffect(() => {
    if (!detalhe && !confirmar) return
    function fechar(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (confirmar) setConfirmar(null)
      else setDetalhe(null)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [detalhe, confirmar])

  function aplicarFiltro(event: FormEvent) {
    event.preventDefault()
    setPagina(0)
    setTipo(tipoDraft.trim())
  }

  return (
    <section className="page" aria-labelledby="jobs-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <h1 id="jobs-titulo">Jobs e Outbox</h1>
          <p className="muted">
            Acompanhe a fila de notificações e o dispatcher. Quando um envio falha, você pode
            recolocar o evento na fila para nova tentativa.
          </p>
        </div>
      </header>

      {lista.data?.alertaLatencia && (
        <div className="banner warning" role="status">
          {lista.data.alertaLatencia}
        </div>
      )}
      {info && (
        <div className="banner info" role="status">
          {info}
        </div>
      )}
      {erroAcao && (
        <div className="banner danger" role="alert">
          {erroAcao}
        </div>
      )}
      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para observar o Outbox.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar o Outbox.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {!forbidden && (
        <>
          <section className="jobs-section" aria-labelledby="jobs-agendados-titulo">
            <h2 id="jobs-agendados-titulo" className="section-title">
              Processos neste servidor
            </h2>
            {lista.isLoading && jobs.length === 0 ? (
              <p className="muted" aria-busy="true">
                Carregando processos…
              </p>
            ) : jobs.length === 0 ? (
              <p className="empty">Nenhum job agendado reportado neste processo.</p>
            ) : (
              <div className="cards jobs-cards" aria-label="Jobs neste processo">
                {jobs.map((job) => (
                  <JobCardView key={job.nome} job={job} />
                ))}
              </div>
            )}
          </section>

          <section className="jobs-section" aria-labelledby="outbox-titulo">
            <h2 id="outbox-titulo" className="section-title">
              Fila de notificações
            </h2>

            <div className="tabs tabs-scroll" role="tablist" aria-label="Status da fila">
              {ABAS.map((aba) => (
                <button
                  key={aba.valor}
                  type="button"
                  role="tab"
                  aria-selected={status === aba.valor}
                  onClick={() => {
                    setStatus(aba.valor)
                    setPagina(0)
                    setInfo(null)
                  }}
                >
                  {aba.rotulo}
                </button>
              ))}
            </div>

            <form className="filter-bar" onSubmit={aplicarFiltro} aria-label="Filtros do Outbox">
              <label htmlFor="outbox-tipo">
                Tipo do evento
                <input
                  id="outbox-tipo"
                  value={tipoDraft}
                  onChange={(event) => setTipoDraft(event.target.value)}
                  placeholder="Ex.: solicitacao.deliberada"
                />
              </label>
              <button type="submit">Filtrar</button>
            </form>

            {lista.isLoading && (
              <p className="muted" aria-busy="true">
                Carregando eventos…
              </p>
            )}
            {!lista.isLoading && lista.data && lista.data.content.length === 0 && (
              <p className="empty">
                Nenhum evento {ROTULO_STATUS[status]?.toLowerCase() ?? status.toLowerCase()}
                {tipo ? ` do tipo “${tipo}”` : ''}.
              </p>
            )}
            {!lista.isLoading && lista.data && lista.data.content.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th scope="col">Quando</th>
                    <th scope="col">Evento</th>
                    <th scope="col">Resumo</th>
                    <th scope="col">Tentativas</th>
                    <th scope="col">Situação</th>
                    <th scope="col">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lista.data.content.map((evento) => (
                    <Linha
                      key={evento.id}
                      evento={evento}
                      onDetalhe={() => setDetalhe(evento)}
                      onReentregar={() => {
                        setErroAcao(null)
                        setConfirmar(evento)
                      }}
                    />
                  ))}
                </tbody>
              </table>
            )}

            {meta && meta.totalPages > 1 && (
              <nav className="pagination" aria-label="Paginação do Outbox">
                <button
                  type="button"
                  className="ghost"
                  disabled={pagina <= 0 || lista.isFetching}
                  onClick={() => setPagina((atual) => Math.max(0, atual - 1))}
                >
                  Anterior
                </button>
                <span className="muted">
                  Página {meta.number + 1} de {meta.totalPages}
                </span>
                <button
                  type="button"
                  className="ghost"
                  disabled={pagina >= meta.totalPages - 1 || lista.isFetching}
                  onClick={() => setPagina((atual) => atual + 1)}
                >
                  Próxima
                </button>
              </nav>
            )}
          </section>
        </>
      )}

      {detalhe && <DrawerEvento evento={detalhe} onFechar={() => setDetalhe(null)} />}

      {confirmar && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmar(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reentregar-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="reentregar-titulo">Reentregar evento</h2>
            <p>
              Recolocar <strong>{rotuloTipo(confirmar.tipo)}</strong> na fila?
              {resumoProtocolo(confirmar.payloadResumo)
                ? ` Protocolo ${resumoProtocolo(confirmar.payloadResumo)}.`
                : ''}{' '}
              O dispatcher tenta o envio de novo em alguns segundos.
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmar(null)}>
                Cancelar
              </button>
              <button
                type="button"
                disabled={reentregar.isPending}
                onClick={() => {
                  const path = confirmar._links?.retry
                  if (path) reentregar.mutate(path)
                }}
              >
                {reentregar.isPending ? 'Reentregando…' : 'Confirmar reentrega'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function JobCardView({ job }: { job: JobCard }) {
  return (
    <article className="card job-card">
      <header className="job-card-head">
        <h3>{rotuloJob(job.nome)}</h3>
        <span className={badgeJob(job.status)}>{ROTULO_JOB_STATUS[job.status] ?? job.status}</span>
      </header>
      <dl className="job-card-meta">
        <div>
          <dt>Frequência</dt>
          <dd>{job.frequencia}</dd>
        </div>
        <div>
          <dt>Última execução</dt>
          <dd>{formatarQuando(job.ultimoRun)}</dd>
        </div>
        <div>
          <dt>Próxima</dt>
          <dd>{formatarQuando(job.proximoRun)}</dd>
        </div>
      </dl>
    </article>
  )
}

function Linha({
  evento,
  onDetalhe,
  onReentregar,
}: {
  evento: OutboxEvento
  onDetalhe: () => void
  onReentregar: () => void
}) {
  const actions = useActions(evento._links)
  const perigo = evento.status === 'FAILED' || evento.status === 'DEAD'
  return (
    <tr className={perigo ? 'danger' : undefined}>
      <td>{formatarQuando(evento.createdAt)}</td>
      <td>
        <div className="outbox-evento-cell">
          <strong>{rotuloTipo(evento.tipo)}</strong>
          <span className="muted caption mono">{evento.tipo}</span>
        </div>
      </td>
      <td>{resumoAmigavel(evento.payloadResumo)}</td>
      <td>{evento.tentativas}</td>
      <td>
        <span className={badgeOutbox(evento.status)}>{ROTULO_STATUS[evento.status] ?? evento.status}</span>
      </td>
      <td className="actions">
        <button type="button" className="ghost" onClick={onDetalhe}>
          Ver detalhes
        </button>
        {actions.can('retry') && (
          <button type="button" className="ghost" onClick={onReentregar}>
            Reentregar
          </button>
        )}
      </td>
    </tr>
  )
}

function DrawerEvento({ evento, onFechar }: { evento: OutboxEvento; onFechar: () => void }) {
  return (
    <div className="overlay" role="presentation" onClick={onFechar}>
      <aside
        className="assignment-board"
        role="dialog"
        aria-modal="true"
        aria-labelledby="outbox-detalhe-titulo"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="outbox-detalhe-titulo">{rotuloTipo(evento.tipo)}</h2>
        <p className="muted">
          {formatarQuando(evento.createdAt)} · {ROTULO_STATUS[evento.status] ?? evento.status} ·{' '}
          {evento.tentativas} {evento.tentativas === 1 ? 'tentativa' : 'tentativas'}
        </p>
        <dl className="job-card-meta">
          <div>
            <dt>Tipo técnico</dt>
            <dd className="mono">{evento.tipo}</dd>
          </div>
          <div>
            <dt>Identificador</dt>
            <dd className="mono">{evento.id}</dd>
          </div>
        </dl>
        <p>
          <strong>Conteúdo</strong>
        </p>
        <pre>{formatarPayload(evento.payloadResumo)}</pre>
        <div className="action-bar">
          <button type="button" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </aside>
    </div>
  )
}

function formatarQuando(valor?: string | null) {
  if (!valor) return '—'
  const data = new Date(valor)
  if (Number.isNaN(data.getTime())) return valor
  return data.toLocaleString('pt-BR')
}

function rotuloJob(nome: string) {
  if (nome === 'OutboxDispatcher') return 'Dispatcher de notificações'
  return nome
}

function rotuloTipo(tipo: string) {
  const mapa: Record<string, string> = {
    'solicitacao.criada': 'Solicitação criada',
    'solicitacao.deliberada': 'Solicitação deliberada',
    'solicitacao.ajuste_solicitado': 'Ajuste solicitado',
    'certificado.emitido': 'Certificado emitido',
    'iam.password_reset_requested': 'Pedido de redefinição de senha',
    'comunicacao.publicada': 'Comunicado publicado',
  }
  return mapa[tipo] ?? tipo.replaceAll('.', ' · ')
}

function resumoProtocolo(payload: string) {
  try {
    const json = JSON.parse(payload) as { protocolo?: string }
    return json.protocolo ?? null
  } catch {
    return null
  }
}

function resumoAmigavel(payload: string) {
  const protocolo = resumoProtocolo(payload)
  if (protocolo) return protocolo
  try {
    const json = JSON.parse(payload) as Record<string, unknown>
    const chaves = Object.keys(json).slice(0, 3)
    if (chaves.length === 0) return '—'
    return chaves.map((chave) => `${chave}: ${String(json[chave])}`).join(' · ')
  } catch {
    return payload.length > 80 ? `${payload.slice(0, 77)}…` : payload
  }
}

function formatarPayload(payload: string) {
  try {
    return JSON.stringify(JSON.parse(payload), null, 2)
  } catch {
    return payload || '—'
  }
}

function badgeOutbox(status: string) {
  if (status === 'FAILED') return 'badge danger'
  if (status === 'DEAD') return 'badge neutral'
  if (status === 'PENDING' || status === 'PROCESSING') return 'badge warning'
  return 'badge'
}

function badgeJob(status: string) {
  if (status === 'FALHOU') return 'badge danger'
  if (status === 'ATRASADO') return 'badge warning'
  return 'badge'
}
