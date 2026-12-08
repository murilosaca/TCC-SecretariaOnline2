import { FormEvent, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { auditApi, type AuditLogItem } from '../../api/audit'

function formatarQuando(valor: string) {
  const data = new Date(valor)
  if (Number.isNaN(data.getTime())) {
    return valor
  }
  return data.toLocaleString('pt-BR')
}

export function AuditLog() {
  const [ator, setAtor] = useState('')
  const [acao, setAcao] = useState('')
  const [entidade, setEntidade] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [filtros, setFiltros] = useState({ ator: '', acao: '', entidade: '', de: '', ate: '' })
  const [aberto, setAberto] = useState<AuditLogItem | null>(null)

  const lista = useQuery({
    queryKey: ['audit-log', filtros],
    queryFn: () =>
      auditApi.listar({
        ator: filtros.ator || undefined,
        acao: filtros.acao || undefined,
        entidade: filtros.entidade || undefined,
        de: filtros.de || undefined,
        ate: filtros.ate || undefined,
        size: 50,
      }),
  })
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  useEffect(() => {
    if (!aberto) return
    function fechar(event: KeyboardEvent) {
      if (event.key === 'Escape') setAberto(null)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [aberto])

  function aplicar(event: FormEvent) {
    event.preventDefault()
    setFiltros({ ator, acao, entidade, de, ate })
  }

  return (
    <section className="page" aria-labelledby="audit-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <h1 id="audit-titulo">Trilha de auditoria</h1>
          <p className="muted">
            Histórico imutável do que aconteceu no sistema: quem fez o quê, em qual registro e quando.
            Use os filtros para investigar um caso. Sem exclusão nem edição.
          </p>
        </div>
      </header>
      <form className="filter-bar" onSubmit={aplicar} aria-label="Filtros da trilha de auditoria">
        <label htmlFor="audit-ator">
          Quem
          <input
            id="audit-ator"
            value={ator}
            onChange={(event) => setAtor(event.target.value)}
            placeholder="Nome ou e-mail"
          />
        </label>
        <label htmlFor="audit-acao">
          Ação
          <input
            id="audit-acao"
            value={acao}
            onChange={(event) => setAcao(event.target.value)}
            placeholder="Ex.: login, reset de senha"
          />
        </label>
        <label htmlFor="audit-entidade">
          Registro
          <input
            id="audit-entidade"
            value={entidade}
            onChange={(event) => setEntidade(event.target.value)}
            placeholder="Tipo ou identificador"
          />
        </label>
        <label htmlFor="audit-de">
          De
          <input id="audit-de" type="date" value={de} onChange={(event) => setDe(event.target.value)} />
        </label>
        <label htmlFor="audit-ate">
          Até
          <input id="audit-ate" type="date" value={ate} onChange={(event) => setAte(event.target.value)} />
        </label>
        <button type="submit">Filtrar</button>
      </form>
      {forbidden && <p className="empty">Trilha indisponível para esta sessão.</p>}
      {lista.isLoading && <p className="muted">Carregando trilha…</p>}
      <table>
        <thead>
          <tr>
            <th>Quando</th>
            <th>Quem</th>
            <th>Ação</th>
            <th>Registro</th>
            <th>
              <span className="sr-only">Detalhes</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {(lista.data?.content ?? []).map((item) => (
            <tr key={item.id}>
              <td>{formatarQuando(item.timestamp)}</td>
              <td>{item.atorNome ?? '—'}</td>
              <td>{item.acao}</td>
              <td>{item.entidade ?? '—'}</td>
              <td className="actions">
                <button type="button" className="ghost" onClick={() => setAberto(item)}>
                  Ver alterações
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {aberto && (
        <div className="overlay" role="presentation" onClick={() => setAberto(null)}>
          <aside
            className="assignment-board"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-detalhe-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="audit-detalhe-titulo">O que mudou</h2>
            <p className="muted">
              {formatarQuando(aberto.timestamp)}
              {aberto.atorNome ? ` · ${aberto.atorNome}` : ''}
              {aberto.acao ? ` · ${aberto.acao}` : ''}
              {aberto.entidade ? ` · ${aberto.entidade}` : ''}
            </p>
            <p>
              <strong>Antes</strong>
            </p>
            <pre>{aberto.payloadAntes ?? '—'}</pre>
            <p>
              <strong>Depois</strong>
            </p>
            <pre>{aberto.payloadDepois ?? '—'}</pre>
            <div className="action-bar">
              <button type="button" onClick={() => setAberto(null)}>
                Fechar
              </button>
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}
