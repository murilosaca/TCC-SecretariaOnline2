import { FormEvent, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { estagiosApi } from '../../api/estagios'
import { useActions } from '../../hooks/useActions'
import { rotuloSituacaoEstagio, vigencia } from '../../lib/estagio'
import type { Estagio } from '../../models/estagio'

type OrientadorFiltro = '' | 'com' | 'sem'

export function EstagiosSecretaria() {
  const [buscaDraft, setBuscaDraft] = useState('')
  const [situacaoDraft, setSituacaoDraft] = useState('')
  const [orientadorDraft, setOrientadorDraft] = useState<OrientadorFiltro>('')
  const [busca, setBusca] = useState('')
  const [situacao, setSituacao] = useState('')
  const [orientador, setOrientador] = useState<OrientadorFiltro>('')

  const lista = useQuery({
    queryKey: ['estagios', 'secretaria', situacao],
    queryFn: () => estagiosApi.listarDoEscopo(situacao || undefined, 0, 100),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return (lista.data?.content ?? []).filter((item) => {
      if (orientador === 'sem' && item.idOrientador) {
        return false
      }
      if (orientador === 'com' && !item.idOrientador) {
        return false
      }
      if (!termo) {
        return true
      }
      const alvo = [item.alunoNome, item.empresa, item.supervisor, item.orientadorRotulo]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return alvo.includes(termo)
    })
  }, [lista.data, busca, orientador])

  function aplicarFiltros(event: FormEvent) {
    event.preventDefault()
    setBusca(buscaDraft)
    setSituacao(situacaoDraft)
    setOrientador(orientadorDraft)
  }

  const filtrosAtivos = Boolean(busca || situacao || orientador)

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1>Cadastro de estágios</h1>
            {colecao.can('novo') && (
              <Link to="/secretaria/estagios/nova" className="button-link">
                Novo estágio
              </Link>
            )}
          </div>
          <p className="muted">
            Consulte e gerencie os estágios dos cursos da secretaria. O orientador é definido depois
            pela COE.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para registrar estágios.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os estágios.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {!forbidden && (
        <form className="filter-bar" onSubmit={aplicarFiltros} aria-label="Filtros de estágios">
          <label>
            Busca
            <input
              value={buscaDraft}
              onChange={(event) => setBuscaDraft(event.target.value)}
              placeholder="Aluno, empresa ou supervisor"
            />
          </label>
          <label>
            Situação
            <select value={situacaoDraft} onChange={(event) => setSituacaoDraft(event.target.value)}>
              <option value="">Todas</option>
              <option value="ATIVO">Ativo</option>
              <option value="PENDENTE">Pendente</option>
              <option value="CONCLUIDO">Concluído</option>
            </select>
          </label>
          <label>
            Orientador
            <select
              value={orientadorDraft}
              onChange={(event) => setOrientadorDraft(event.target.value as OrientadorFiltro)}
            >
              <option value="">Todos</option>
              <option value="sem">Sem orientador</option>
              <option value="com">Com orientador</option>
            </select>
          </label>
          <button type="submit">Filtrar</button>
        </form>
      )}

      {lista.isLoading && (
        <p className="muted" aria-busy="true">
          Carregando estágios…
        </p>
      )}
      {lista.data && lista.data.content.length === 0 && (
        <p className="empty" role="status">
          {filtrosAtivos
            ? 'Nenhum estágio encontrado com estes filtros.'
            : 'Nenhum estágio registrado nos cursos da secretaria.'}
        </p>
      )}
      {lista.data && lista.data.content.length > 0 && filtrados.length === 0 && (
        <p className="empty" role="status">
          Nenhum estágio encontrado com estes filtros.
        </p>
      )}
      {filtrados.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Aluno</th>
              <th scope="col">Empresa</th>
              <th scope="col">Supervisor</th>
              <th scope="col">Vigência</th>
              <th scope="col">Situação</th>
              <th scope="col">Orientador</th>
              <th scope="col" className="col-acoes">
                Ações
              </th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((item) => (
              <Linha key={item.id} item={item} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Linha({ item }: { item: Estagio }) {
  const actions = useActions(item._links)
  return (
    <tr>
      <td>{item.alunoNome ?? '—'}</td>
      <td>{item.empresa}</td>
      <td>{item.supervisor}</td>
      <td>{vigencia(item.inicio, item.fim)}</td>
      <td>
        <span className={`badge estado-${item.situacao.toLowerCase()}`}>{rotuloSituacaoEstagio(item.situacao)}</span>
      </td>
      <td>{item.idOrientador ? item.orientadorRotulo ?? 'Atribuído' : 'Sem orientador'}</td>
      <td className="col-acoes">
        <div className="actions actions-centered">
          {actions.can('editar') && (
            <Link to={`/secretaria/estagios/${item.id}`} className="button-link ghost">
              Editar
            </Link>
          )}
        </div>
      </td>
    </tr>
  )
}
