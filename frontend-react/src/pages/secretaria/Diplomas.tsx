import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { diplomasApi } from '../../api/diplomas'
import { useActions } from '../../hooks/useActions'
import type { Diploma, ElegivelColacao } from '../../models/diploma'

const METODOS = [
  { value: 'PRESENCIAL', label: 'Retirada presencial' },
  { value: 'PROCURACAO', label: 'Procuração' },
  { value: 'CORREIO', label: 'Correio' },
] as const

export function Diplomas() {
  const queryClient = useQueryClient()
  const [passo, setPasso] = useState(1)
  const [cursoId, setCursoId] = useState('')
  const [periodoId, setPeriodoId] = useState('')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [dataColacao, setDataColacao] = useState('')
  const [livro, setLivro] = useState('')
  const [folha, setFolha] = useState('')
  const [turma, setTurma] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [confirmarAberto, setConfirmarAberto] = useState(false)
  const [entregaId, setEntregaId] = useState<string | null>(null)
  const [metodo, setMetodo] = useState<(typeof METODOS)[number]['value']>('PRESENCIAL')
  const [dataEntrega, setDataEntrega] = useState(() => new Date().toISOString().slice(0, 10))

  const cursos = useQuery({
    queryKey: ['cursos', 'diplomas'],
    queryFn: () => academicoApi.listarCursos(0, 100),
  })
  const periodos = useQuery({
    queryKey: ['periodos', 'diplomas'],
    queryFn: () => academicoApi.listarPeriodos(0, 100),
  })

  const elegiveis = useQuery({
    queryKey: ['diplomas', 'elegiveis', cursoId, periodoId],
    queryFn: () => diplomasApi.elegiveis(cursoId, periodoId),
    enabled: Boolean(cursoId && periodoId),
  })
  const colecao = useActions(elegiveis.data?._links)

  const pendentes = useQuery({
    queryKey: ['diplomas', 'pendentes', cursoId],
    queryFn: () => diplomasApi.listar(cursoId, 'PENDENTE'),
    enabled: Boolean(cursoId),
  })

  const confirmar = useMutation({
    mutationFn: () =>
      diplomasApi.confirmar({
        cursoId,
        periodoId,
        alunoIds: Array.from(selecionados),
        dataColacao: new Date(`${dataColacao}T12:00:00`).toISOString(),
        livro,
        folha,
        turma: turma.trim() || null,
      }),
    onSuccess: (criados) => {
      const qtd = criados.length
      setErro(null)
      setConfirmarAberto(false)
      setSelecionados(new Set())
      setPasso(1)
      setLivro('')
      setFolha('')
      setTurma('')
      setDataColacao('')
      setInfo(
        qtd === 1
          ? 'Colação registrada para 1 aluno. O diploma aparece em Entrega física pendente.'
          : `Colação registrada para ${qtd} alunos. Os diplomas aparecem em Entrega física pendente.`,
      )
      queryClient.invalidateQueries({ queryKey: ['diplomas'] })
    },
    onError: (falha) => {
      setConfirmarAberto(false)
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao confirmar a colação.')
    },
  })

  const entregar = useMutation({
    mutationFn: () =>
      diplomasApi.confirmarEntrega(entregaId as string, {
        metodo,
        dataEntrega: new Date(`${dataEntrega}T12:00:00`).toISOString(),
      }),
    onSuccess: () => {
      setEntregaId(null)
      setErro(null)
      setInfo('Entrega registrada. O aluno passa a constar como egresso.')
      queryClient.invalidateQueries({ queryKey: ['diplomas'] })
    },
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao confirmar a entrega.')
    },
  })

  const upload = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => diplomasApi.uploadPdf(id, file),
    onSuccess: () => {
      setErro(null)
      setInfo('PDF do diploma anexado.')
      queryClient.invalidateQueries({ queryKey: ['diplomas'] })
    },
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao enviar o PDF do diploma.')
    },
  })

  const itens = elegiveis.data?.content ?? []
  const elegiveisCount = useMemo(() => itens.filter((item) => item.elegivel).length, [itens])
  const mensagemEscopo = detalheForbidden(elegiveis.error) ?? detalheForbidden(pendentes.error)
  const diplomaEntrega = pendentes.data?.content.find((item) => item.id === entregaId) ?? null

  useEffect(() => {
    if (!entregaId && !confirmarAberto) return
    function fechar(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (confirmarAberto) setConfirmarAberto(false)
      else setEntregaId(null)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [entregaId, confirmarAberto])

  function toggle(item: ElegivelColacao) {
    if (!item.elegivel) return
    setSelecionados((atual) => {
      const next = new Set(atual)
      if (next.has(item.alunoId)) next.delete(item.alunoId)
      else next.add(item.alunoId)
      return next
    })
  }

  function avancarPasso2() {
    setErro(null)
    setInfo(null)
    if (selecionados.size === 0) {
      setErro('Selecione ao menos um aluno elegível.')
      return
    }
    setPasso(2)
  }

  function onConfirmar(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    if (!colecao.can('confirm')) {
      setErro('Sem permissão para confirmar a colação.')
      return
    }
    if (!dataColacao || !livro.trim() || !folha.trim()) {
      setErro('Preencha data da cerimônia, livro e folha.')
      return
    }
    setConfirmarAberto(true)
  }

  function onEntregar(event: FormEvent) {
    event.preventDefault()
    if (!entregaId) return
    entregar.mutate()
  }

  return (
    <section className="page wizard" aria-labelledby="diplomas-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <h1 id="diplomas-titulo">Diplomas e colação</h1>
          <p className="muted">
            Registre a colação de grau em lote e, depois, a entrega física do diploma. Com a
            entrega, o aluno passa ao perfil de egresso.
          </p>
        </div>
      </header>

      {info && (
        <div className="banner info" role="status">
          {info}
        </div>
      )}
      {mensagemEscopo && (
        <div className="banner danger" role="alert">
          {mensagemEscopo}
        </div>
      )}
      {erro && (
        <div className="banner danger" role="alert">
          {erro}
        </div>
      )}

      <form className="filter-bar" aria-labelledby="filtros-colacao" onSubmit={(e) => e.preventDefault()}>
        <h2 id="filtros-colacao" className="sr-only">
          Curso e período
        </h2>
        <label htmlFor="diploma-curso">
          Curso
          <select
            id="diploma-curso"
            value={cursoId}
            onChange={(event) => {
              setCursoId(event.target.value)
              setSelecionados(new Set())
              setPasso(1)
              setErro(null)
              setInfo(null)
            }}
          >
            <option value="">Selecione…</option>
            {(cursos.data?.content ?? []).map((curso) => (
              <option key={curso.id} value={curso.id}>
                {curso.sigla} — {curso.nome}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="diploma-periodo">
          Período letivo
          <select
            id="diploma-periodo"
            value={periodoId}
            onChange={(event) => {
              setPeriodoId(event.target.value)
              setSelecionados(new Set())
              setPasso(1)
              setErro(null)
              setInfo(null)
            }}
          >
            <option value="">Selecione…</option>
            {(periodos.data?.content ?? []).map((periodo) => (
              <option key={periodo.id} value={periodo.id}>
                {periodo.ano}/{periodo.semestre}
              </option>
            ))}
          </select>
        </label>
      </form>
      {(cursos.isError || periodos.isError) && (
        <p className="field-error" role="alert">
          Não foi possível carregar cursos ou períodos.
        </p>
      )}
      {!cursoId && (
        <p className="empty" role="status">
          Escolha um curso para ver a colação e as entregas pendentes.
        </p>
      )}

      {cursoId && periodoId && !mensagemEscopo && (
        <>
          <ol className="stepper" aria-label="Passos do wizard de colação">
            <li aria-current={passo === 1 ? 'step' : undefined} className={passo === 1 ? 'atual' : undefined}>
              1. Selecionar elegíveis
            </li>
            <li aria-current={passo === 2 ? 'step' : undefined} className={passo === 2 ? 'atual' : undefined}>
              2. Confirmar colação
            </li>
          </ol>

          {passo === 1 && (
            <section className="panel" aria-labelledby="elegiveis-titulo">
              <h2 id="elegiveis-titulo">Elegíveis ({elegiveisCount})</h2>
              <p className="muted">
                Só entram alunos aptos à colação. Os demais mostram o motivo do bloqueio.
              </p>
              {elegiveis.isLoading && (
                <p className="muted" aria-busy="true">
                  Carregando alunos…
                </p>
              )}
              {elegiveis.isError && (
                <div className="banner danger" role="alert">
                  Não foi possível carregar a elegibilidade.{' '}
                  <button type="button" onClick={() => elegiveis.refetch()}>
                    Tentar de novo
                  </button>
                </div>
              )}
              {elegiveis.data && itens.length === 0 && (
                <p className="empty" role="status">
                  Nenhum aluno ativo neste curso para colação.
                </p>
              )}
              {itens.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="sr-only">Selecionar</span>
                      </th>
                      <th scope="col">Nome</th>
                      <th scope="col">GRR</th>
                      <th scope="col">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map((item) => (
                      <tr key={item.alunoId} className={item.elegivel ? undefined : 'muted-row'}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selecionados.has(item.alunoId)}
                            disabled={!item.elegivel}
                            title={item.bloqueio?.razao ?? undefined}
                            aria-label={`Selecionar ${item.nome}`}
                            onChange={() => toggle(item)}
                          />
                        </td>
                        <td>{item.nome}</td>
                        <td>
                          <code>{item.grr}</code>
                        </td>
                        <td>
                          {item.elegivel ? (
                            <span className="badge">Elegível</span>
                          ) : (
                            <span
                              className="badge warning"
                              title={item.bloqueio?.detalhe ?? undefined}
                            >
                              {item.bloqueio?.razao ?? 'Inelegível'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="wizard-actions">
                <button
                  type="button"
                  disabled={selecionados.size === 0 || !colecao.can('confirm')}
                  onClick={avancarPasso2}
                >
                  Continuar ({selecionados.size})
                </button>
              </div>
            </section>
          )}

          {passo === 2 && (
            <section className="panel" aria-labelledby="confirmar-titulo">
              <h2 id="confirmar-titulo">Confirmar colação</h2>
              <p className="muted">
                {selecionados.size}{' '}
                {selecionados.size === 1 ? 'aluno selecionado' : 'alunos selecionados'}. Informe os
                dados do livro de colação.
              </p>
              <form className="form-stack" onSubmit={onConfirmar}>
                <div className="grid">
                  <label htmlFor="diploma-data-colacao">
                    Data da cerimônia
                    <input
                      id="diploma-data-colacao"
                      type="date"
                      required
                      value={dataColacao}
                      onChange={(event) => setDataColacao(event.target.value)}
                    />
                  </label>
                  <label htmlFor="diploma-livro">
                    Livro
                    <input
                      id="diploma-livro"
                      required
                      value={livro}
                      onChange={(event) => setLivro(event.target.value)}
                    />
                  </label>
                  <label htmlFor="diploma-folha">
                    Folha
                    <input
                      id="diploma-folha"
                      required
                      value={folha}
                      onChange={(event) => setFolha(event.target.value)}
                    />
                  </label>
                  <label htmlFor="diploma-turma">
                    Turma (opcional)
                    <input
                      id="diploma-turma"
                      value={turma}
                      onChange={(event) => setTurma(event.target.value)}
                    />
                  </label>
                </div>
                <div className="wizard-actions">
                  <button type="button" className="ghost" onClick={() => setPasso(1)}>
                    Voltar
                  </button>
                  <button type="submit" disabled={confirmar.isPending || !colecao.can('confirm')}>
                    Confirmar colação
                  </button>
                </div>
              </form>
            </section>
          )}
        </>
      )}

      {cursoId && !mensagemEscopo && (
        <section className="panel" aria-labelledby="pendentes-titulo">
          <h2 id="pendentes-titulo">Entrega física pendente</h2>
          <p className="muted">
            Anexe o PDF, se houver, e registre quando o diploma for entregue ao egresso.
          </p>
          {pendentes.isLoading && (
            <p className="muted" aria-busy="true">
              Carregando diplomas…
            </p>
          )}
          {pendentes.isError && (
            <div className="banner danger" role="alert">
              Não foi possível carregar diplomas pendentes.{' '}
              <button type="button" onClick={() => pendentes.refetch()}>
                Tentar de novo
              </button>
            </div>
          )}
          {pendentes.data && pendentes.data.content.length === 0 && (
            <p className="empty" role="status">
              Nenhum diploma aguardando entrega neste curso.
            </p>
          )}
          {pendentes.data && pendentes.data.content.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Aluno</th>
                  <th scope="col">Número</th>
                  <th scope="col">Colação</th>
                  <th scope="col">PDF</th>
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pendentes.data.content.map((item) => (
                  <LinhaPendente
                    key={item.id}
                    item={item}
                    onEntregar={() => {
                      setEntregaId(item.id)
                      setErro(null)
                      setInfo(null)
                    }}
                    onUpload={(file) => upload.mutate({ id: item.id, file })}
                    uploading={upload.isPending}
                  />
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {confirmarAberto && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmarAberto(false)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="colacao-confirm-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="colacao-confirm-titulo">Registrar colação</h2>
            <p>
              Confirmar colação de <strong>{selecionados.size}</strong>{' '}
              {selecionados.size === 1 ? 'aluno' : 'alunos'} em{' '}
              <strong>{formatarData(dataColacao)}</strong>, livro <strong>{livro}</strong>, folha{' '}
              <strong>{folha}</strong>? Esta ação gera os diplomas pendentes de entrega.
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmarAberto(false)}>
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmar.isPending}
                onClick={() => confirmar.mutate()}
              >
                {confirmar.isPending ? 'Confirmando…' : 'Confirmar registro'}
              </button>
            </div>
          </div>
        </div>
      )}

      {entregaId && diplomaEntrega && (
        <div className="overlay" role="presentation" onClick={() => setEntregaId(null)}>
          <aside
            className="assignment-board"
            role="dialog"
            aria-modal="true"
            aria-labelledby="entrega-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="entrega-titulo">Confirmar entrega</h2>
            <p className="muted">
              Diploma de <strong>{diplomaEntrega.alunoNome ?? diplomaEntrega.alunoId}</strong> (
              <code>{diplomaEntrega.numero}</code>).
            </p>
            <form className="form-stack" onSubmit={onEntregar} aria-label="Confirmar entrega">
              <label htmlFor="diploma-metodo">
                Modalidade
                <select
                  id="diploma-metodo"
                  value={metodo}
                  onChange={(event) =>
                    setMetodo(event.target.value as (typeof METODOS)[number]['value'])
                  }
                >
                  {METODOS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="diploma-data-entrega">
                Data da entrega
                <input
                  id="diploma-data-entrega"
                  type="date"
                  required
                  value={dataEntrega}
                  onChange={(event) => setDataEntrega(event.target.value)}
                />
              </label>
              <div className="action-bar">
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setEntregaId(null)}
                  disabled={entregar.isPending}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={entregar.isPending}>
                  {entregar.isPending ? 'Registrando…' : 'Confirmar entrega'}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </section>
  )
}

function detalheForbidden(error: unknown): string | null {
  if (error instanceof ApiError && error.status === 403) {
    return error.message
  }
  return null
}

function formatarData(valor: string) {
  if (!valor) return '—'
  const data = new Date(`${valor}T12:00:00`)
  if (Number.isNaN(data.getTime())) return valor
  return data.toLocaleDateString('pt-BR')
}

function LinhaPendente({
  item,
  onEntregar,
  onUpload,
  uploading,
}: {
  item: Diploma
  onEntregar: () => void
  onUpload: (file: File) => void
  uploading: boolean
}) {
  const actions = useActions(item._links)
  return (
    <tr>
      <td>{item.alunoNome ?? item.alunoId}</td>
      <td>
        <code>{item.numero}</code>
      </td>
      <td>{new Date(item.dataColacao).toLocaleDateString('pt-BR')}</td>
      <td>
        {item.temPdf ? (
          <span className="badge">Anexado</span>
        ) : actions.can('upload-pdf') ? (
          <label className="button-link ghost">
            Enviar PDF
            <input
              type="file"
              accept="application/pdf"
              hidden
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onUpload(file)
                event.target.value = ''
              }}
            />
          </label>
        ) : (
          <span className="muted">Sem PDF</span>
        )}
      </td>
      <td className="actions">
        {actions.can('confirm-delivery') && (
          <button type="button" className="ghost" onClick={onEntregar}>
            Confirmar entrega
          </button>
        )}
      </td>
    </tr>
  )
}
