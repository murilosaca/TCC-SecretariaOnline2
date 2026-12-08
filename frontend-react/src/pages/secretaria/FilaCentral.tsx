import { FormEvent, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { solicitacoesApi } from '../../api/solicitacoes'
import { useActions } from '../../hooks/useActions'
import { rotuloCodigo } from '../../lib/rotulos'
import type { Solicitacao } from '../../models/solicitacao'

export function FilaCentral() {
  const [params, setParams] = useSearchParams()
  const estado = params.get('estado') ?? 'ABERTA'
  const tipo = params.get('tipo') ?? ''
  const curso = params.get('curso') ?? ''
  const atraso = params.get('atraso') === 'true'
  const page = Number(params.get('page') ?? '0') || 0

  const [estadoDraft, setEstadoDraft] = useState(estado)
  const [tipoDraft, setTipoDraft] = useState(tipo)
  const [cursoDraft, setCursoDraft] = useState(curso)
  const [atrasoDraft, setAtrasoDraft] = useState(atraso ? 'true' : '')
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [deliberadorId, setDeliberadorId] = useState('')
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const tipos = useQuery({
    queryKey: ['request-types', 'filtro'],
    queryFn: () => solicitacoesApi.listarTipos(0, 100),
  })
  const cursos = useQuery({
    queryKey: ['cursos', 'fila-filtro'],
    queryFn: () => academicoApi.listarCursos(0, 100),
  })
  const publicados = (tipos.data?.content ?? []).filter((tipo) => tipo.status !== 'DRAFT')

  useEffect(() => {
    setEstadoDraft(estado)
    setTipoDraft(tipo)
    setCursoDraft(curso)
    setAtrasoDraft(atraso ? 'true' : '')
  }, [estado, tipo, curso, atraso])

  const lista = useQuery({
    queryKey: ['solicitacoes', 'fila-curso', { estado, tipo, curso, atraso, page }],
    queryFn: () =>
      solicitacoesApi.listarFilaCurso({
        estado: estado || undefined,
        tipo: tipo || undefined,
        curso: curso || undefined,
        atraso: atraso || undefined,
        page,
      }),
  })

  const atribuir = useMutation({
    mutationFn: (ids: string[]) => solicitacoesApi.atribuirEmMassa(ids, deliberadorId),
    onSuccess: async () => {
      setSelecionados([])
      setDeliberadorId('')
      setErroAcao(null)
      await queryClient.invalidateQueries({ queryKey: ['solicitacoes', 'fila-curso'] })
    },
    onError: (erro) => {
      setErroAcao(erro instanceof ApiError ? erro.message : 'Não foi possível atribuir o deliberador.')
    },
  })

  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403
  const atribuiveis = useMemo(
    () => (lista.data?.content ?? []).filter((item) => Boolean(item._links?.bulk_assign)).map((i) => i.id),
    [lista.data],
  )

  function aplicarFiltros(event: FormEvent) {
    event.preventDefault()
    const next = new URLSearchParams()
    if (estadoDraft) next.set('estado', estadoDraft)
    if (tipoDraft) next.set('tipo', tipoDraft)
    if (cursoDraft) next.set('curso', cursoDraft)
    if (atrasoDraft === 'true') next.set('atraso', 'true')
    next.set('page', '0')
    setParams(next)
    setSelecionados([])
  }

  function alternar(id: string, marcado: boolean) {
    setSelecionados((atual) => (marcado ? [...new Set([...atual, id])] : atual.filter((x) => x !== id)))
  }

  function alternarTodos(marcado: boolean) {
    setSelecionados(marcado ? atribuiveis : [])
  }

  const colecao = useActions(lista.data?._links)

  return (
    <section className="page" aria-labelledby="fila-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="fila-titulo">Fila de solicitações</h1>
            {colecao.can('novaInterna') && (
              <Link to={colecao.href('novaInterna') ?? '/solicitacoes/nova'} className="button-link">
                Nova interna
              </Link>
            )}
          </div>
          <p className="muted">
            Acompanhe e atribua as solicitações dos cursos da secretaria. Use os filtros para achar o
            que precisa e delibere ou indique um professor responsável.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Fila central indisponível para esta sessão.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar a fila.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {erroAcao && (
        <div className="banner danger" role="alert">
          {erroAcao}
        </div>
      )}

      {!forbidden && (
        <form className="filter-bar" onSubmit={aplicarFiltros} aria-label="Filtros da fila">
          <label>
            Estado
            <select value={estadoDraft} onChange={(e) => setEstadoDraft(e.target.value)}>
              <option value="ABERTA">Abertas</option>
              <option value="TODOS">Todos</option>
              <option value="EM_ANALISE">Em análise</option>
              <option value="EM_AJUSTE">Em ajuste</option>
              <option value="DELIBERADA">Deliberada</option>
              <option value="INDEFERIDA">Indeferida</option>
              <option value="CONCLUIDA">Concluída</option>
            </select>
          </label>
          <label>
            Tipo
            <select value={tipoDraft} onChange={(e) => setTipoDraft(e.target.value)}>
              <option value="">Todos</option>
              {tipos.isLoading && (
                <option value="" disabled>
                  Carregando tipos…
                </option>
              )}
              {publicados.map((tipo) => (
                <option key={tipo.codigo} value={tipo.codigo}>
                  {tipo.nome}
                </option>
              ))}
            </select>
            {tipos.isError && <span className="field-error">Não foi possível carregar os tipos.</span>}
          </label>
          <label>
            Curso
            <select value={cursoDraft} onChange={(e) => setCursoDraft(e.target.value)}>
              <option value="">Todos</option>
              {cursos.isLoading && (
                <option value="" disabled>
                  Carregando cursos…
                </option>
              )}
              {(cursos.data?.content ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.sigla ? `${item.sigla} — ${item.nome}` : item.nome}
                </option>
              ))}
            </select>
            {cursos.isError && <span className="field-error">Não foi possível carregar os cursos.</span>}
          </label>
          <label>
            Prazo
            <select value={atrasoDraft} onChange={(e) => setAtrasoDraft(e.target.value)}>
              <option value="">Todos</option>
              <option value="true">Somente atrasadas</option>
            </select>
          </label>
          <button type="submit">Filtrar</button>
        </form>
      )}

      {lista.isLoading && (
        <p className="muted" aria-busy="true">
          Carregando fila…
        </p>
      )}
      {lista.data && lista.data.content.length === 0 && (
        <p className="empty" role="status">
          Nenhuma solicitação encontrada com estes filtros.
        </p>
      )}
      {lista.data && lista.data.content.length > 0 && (
        <>
          {selecionados.length > 0 && (
            <div className="bulk-bar bulk-bar-top" role="region" aria-label="Atribuição em massa">
              <p>
                {selecionados.length}{' '}
                {selecionados.length === 1 ? 'solicitação selecionada' : 'solicitações selecionadas'}
              </p>
              <div className="bulk-bar-actions">
                <label>
                  Deliberador
                  <select
                    value={deliberadorId}
                    onChange={(e) => setDeliberadorId(e.target.value)}
                    aria-label="Selecionar deliberador"
                  >
                    <option value="">Selecione</option>
                    {(lista.data.deliberadores ?? []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!deliberadorId || atribuir.isPending}
                  onClick={() => atribuir.mutate(selecionados)}
                >
                  Atribuir
                </button>
              </div>
            </div>
          )}
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">
                  {atribuiveis.length > 0 ? (
                    <input
                      type="checkbox"
                      checked={selecionados.length === atribuiveis.length}
                      onChange={(e) => alternarTodos(e.target.checked)}
                      aria-label="Selecionar todas atribuíveis"
                    />
                  ) : null}
                </th>
                <th scope="col">Número</th>
                <th scope="col">Aluno</th>
                <th scope="col">Tipo</th>
                <th scope="col">Estado</th>
                <th scope="col">Deliberador</th>
                <th scope="col">SLA</th>
                <th scope="col" className="col-acoes">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.data.content.map((item) => (
                <Linha
                  key={item.id}
                  item={item}
                  selecionado={selecionados.includes(item.id)}
                  pending={atribuir.isPending}
                  onAlternar={alternar}
                  onAtribuir={() => {
                    setSelecionados([item.id])
                    setDeliberadorId('')
                  }}
                />
              ))}
            </tbody>
          </table>
        </>
      )}

      {lista.data && lista.data.page.totalPages > 1 && (
        <nav className="pagination" aria-label="Paginação da fila">
          <button
            type="button"
            disabled={page <= 0}
            onClick={() => {
              const next = new URLSearchParams(params)
              next.set('page', String(page - 1))
              setParams(next)
            }}
          >
            Anterior
          </button>
          <span className="muted">
            Página {page + 1} de {lista.data.page.totalPages}
          </span>
          <button
            type="button"
            disabled={page + 1 >= lista.data.page.totalPages}
            onClick={() => {
              const next = new URLSearchParams(params)
              next.set('page', String(page + 1))
              setParams(next)
            }}
          >
            Próxima
          </button>
        </nav>
      )}
    </section>
  )
}

function Linha({
  item,
  selecionado,
  pending,
  onAlternar,
  onAtribuir,
}: {
  item: Solicitacao
  selecionado: boolean
  pending: boolean
  onAlternar: (id: string, marcado: boolean) => void
  onAtribuir: () => void
}) {
  const actions = useActions(item._links)
  const podeAtribuir = actions.can('bulk_assign')
  const slaClass =
    item.slaStatus === 'danger' ? 'sla-danger' : item.slaStatus === 'warning' ? 'sla-warning' : undefined
  return (
    <tr>
      <td>
        {podeAtribuir ? (
          <input
            type="checkbox"
            checked={selecionado}
            onChange={(e) => onAlternar(item.id, e.target.checked)}
            aria-label={`Selecionar ${item.protocolo}`}
          />
        ) : null}
      </td>
      <td>{item.protocolo}</td>
      <td>{item.solicitanteNome || '—'}</td>
      <td>{item.tipoNome}</td>
      <td>{rotuloCodigo(item.estado)}</td>
      <td>{item.deliberadorNome || '—'}</td>
      <td className={slaClass}>
        {item.slaStatus === 'danger' ? 'Atrasado' : item.slaStatus === 'warning' ? 'Alerta' : 'No prazo'}
      </td>
      <td className="col-acoes">
        <div className="actions actions-centered">
          {podeAtribuir && (
            <button type="button" className="ghost" disabled={pending} onClick={onAtribuir}>
              Atribuir
            </button>
          )}
          {actions.can('deliberar') && (
            <Link to={`/solicitacoes/${item.id}/deliberar`} className="button-link ghost">
              Deliberar
            </Link>
          )}
        </div>
      </td>
    </tr>
  )
}
