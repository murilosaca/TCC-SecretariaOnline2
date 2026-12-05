import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { tccsApi } from '../../api/tccs'
import { useActions } from '../../hooks/useActions'
import { rotuloEstadoTcc } from '../../lib/tcc'
import type { Tcc } from '../../models/tcc'

export function TccsSecretaria() {
  const lista = useQuery({
    queryKey: ['tccs', 'secretaria'],
    queryFn: () => tccsApi.listarDoEscopo(),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1>Cadastro de TCCs</h1>
            {colecao.can('novo') && (
              <Link to="/secretaria/tccs/nova" className="button-link">
                Novo TCC
              </Link>
            )}
          </div>
          <p className="muted">
            Consulte e gerencie os TCCs dos cursos da secretaria. O aluno acompanha o andamento e
            envia a versão final pelos fluxos já existentes.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para registrar TCCs.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os TCCs.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {lista.isLoading && (
        <p className="muted" aria-busy="true">
          Carregando TCCs…
        </p>
      )}
      {lista.data && lista.data.content.length === 0 && (
        <p className="empty" role="status">
          Nenhum TCC registrado nos cursos da secretaria.
        </p>
      )}
      {lista.data && lista.data.content.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Aluno</th>
              <th scope="col">Título</th>
              <th scope="col">Orientador</th>
              <th scope="col">Entrega</th>
              <th scope="col">Defesa</th>
              <th scope="col">Situação</th>
              <th scope="col">Estado</th>
              <th scope="col" className="col-acoes">
                Ações
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.data.content.map((item) => (
              <Linha key={item.id} item={item} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function rotuloOrientador(item: Tcc) {
  const membro = item.membros.find((m) => m.papel === 'ORIENTADOR')
  return membro?.rotulo || item.orientadorRotulo || '—'
}

function Linha({ item }: { item: Tcc }) {
  const actions = useActions(item._links)
  return (
    <tr>
      <td>{item.alunoNome ?? '—'}</td>
      <td>{item.titulo}</td>
      <td>{rotuloOrientador(item)}</td>
      <td>{item.dataEntrega.slice(0, 10)}</td>
      <td>{item.dataDefesa.slice(0, 10)}</td>
      <td>
        <span className={`badge estado-${item.situacao.toLowerCase()}`}>{item.situacao}</span>
      </td>
      <td>{rotuloEstadoTcc(item.estado)}</td>
      <td className="col-acoes">
        <div className="actions actions-centered">
          {actions.can('editar') && (
            <Link to={`/secretaria/tccs/${item.id}`} className="button-link ghost">
              Editar
            </Link>
          )}
        </div>
      </td>
    </tr>
  )
}
