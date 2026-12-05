import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { solicitacoesApi } from '../../api/solicitacoes'
import { useActions } from '../../hooks/useActions'
import { rotuloCodigo } from '../../lib/rotulos'
import type { Solicitacao } from '../../models/solicitacao'

export function AutorizacoesImagem() {
  const queryClient = useQueryClient()
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [justificativa, setJustificativa] = useState('')
  const [rejeicaoIds, setRejeicaoIds] = useState<string[] | null>(null)
  const [falha, setFalha] = useState<string[] | null>(null)

  const lista = useQuery({
    queryKey: ['solicitacoes', 'autorizacoes-imagem'],
    queryFn: () => solicitacoesApi.listarAutorizacoesImagem(),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  const deliberaveis = useMemo(
    () => (lista.data?.content ?? []).filter((item) => Boolean(item._links?.bulk_deliberate)),
    [lista.data],
  )

  const lote = useMutation({
    mutationFn: ({ ids, decisao }: { ids: string[]; decisao: 'DEFERIDA' | 'INDEFERIDA' }) =>
      solicitacoesApi.deliberarImagemLote(ids, decisao, decisao === 'INDEFERIDA' ? justificativa : undefined),
    onSuccess: async () => {
      setFalha(null)
      setSelecionados([])
      setJustificativa('')
      setRejeicaoIds(null)
      await queryClient.invalidateQueries({ queryKey: ['solicitacoes', 'autorizacoes-imagem'] })
    },
    onError: async (erro) => {
      setFalha(erro instanceof ApiError ? erro.failedIds ?? [] : [])
      await queryClient.invalidateQueries({ queryKey: ['solicitacoes', 'autorizacoes-imagem'] })
    },
  })

  function alternar(id: string, marcado: boolean) {
    setSelecionados((atual) => (marcado ? [...new Set([...atual, id])] : atual.filter((item) => item !== id)))
  }

  function alternarTodos(marcado: boolean) {
    setSelecionados(marcado ? deliberaveis.map((item) => item.id) : [])
  }

  return (
    <section className="page" aria-labelledby="imagem-titulo">
      <header className="page-head">
        <div>
          <h1 id="imagem-titulo">Autorizações de imagem</h1>
          <p className="muted">
            Revise os pedidos de uso de imagem dos alunos. Você pode aprovar ou rejeitar um a um, ou
            selecionar vários para decidir em lote.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Autorizações de imagem indisponíveis para esta sessão.
        </p>
      )}
      {falha && (
        <div className="banner danger" role="alert">
          O lote não foi gravado. Itens fora de ABERTA: {falha.length === 0 ? 'consulte o detalhe.' : falha.join(', ')}
        </div>
      )}
      {rejeicaoIds && (
        <form
          className="panel"
          onSubmit={(event) => {
            event.preventDefault()
            lote.mutate({ ids: rejeicaoIds, decisao: 'INDEFERIDA' })
          }}
        >
          <label htmlFor="justificativa-imagem">Justificativa da rejeição</label>
          <textarea
            id="justificativa-imagem"
            value={justificativa}
            onChange={(event) => setJustificativa(event.target.value)}
            required
          />
          <div className="bulk-bar-actions">
            <button type="submit" disabled={lote.isPending}>
              Confirmar rejeição
            </button>
            <button
              type="button"
              className="ghost"
              disabled={lote.isPending}
              onClick={() => {
                setRejeicaoIds(null)
                setJustificativa('')
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {lista.isLoading && (
        <p className="muted" aria-busy="true">
          Carregando autorizações…
        </p>
      )}
      {lista.data && lista.data.content.length === 0 && (
        <p className="empty" role="status">
          Nenhuma autorização de imagem pendente.
        </p>
      )}
      {lista.data && lista.data.content.length > 0 && (
        <>
          {selecionados.length > 0 && colecao.can('bulkDeliberate') && (
            <div className="bulk-bar bulk-bar-top" role="region" aria-label="Ações em lote">
              <p>
                {selecionados.length}{' '}
                {selecionados.length === 1 ? 'autorização selecionada' : 'autorizações selecionadas'}
              </p>
              <div className="bulk-bar-actions">
                <button
                  type="button"
                  disabled={lote.isPending}
                  onClick={() => lote.mutate({ ids: selecionados, decisao: 'DEFERIDA' })}
                >
                  Aprovar selecionadas
                </button>
                <button type="button" disabled={lote.isPending} onClick={() => setRejeicaoIds(selecionados)}>
                  Rejeitar selecionadas
                </button>
              </div>
            </div>
          )}
          <table className="dense">
            <thead>
              <tr>
                <th scope="col">
                  {deliberaveis.length > 0 ? (
                    <input
                      type="checkbox"
                      checked={selecionados.length === deliberaveis.length}
                      onChange={(event) => alternarTodos(event.target.checked)}
                      aria-label="Selecionar todas"
                    />
                  ) : null}
                </th>
                <th scope="col">Foto</th>
                <th scope="col">Nome</th>
                <th scope="col">GRR</th>
                <th scope="col">Curso</th>
                <th scope="col">Data</th>
                <th scope="col">Status</th>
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
                  marcado={selecionados.includes(item.id)}
                  pending={lote.isPending}
                  onToggle={alternar}
                  onAprovar={() => lote.mutate({ ids: [item.id], decisao: 'DEFERIDA' })}
                  onRejeitar={() => setRejeicaoIds([item.id])}
                />
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

function Miniatura({ url, nome }: { url?: string | null; nome: string }) {
  const [quebrada, setQuebrada] = useState(false)
  if (!url || quebrada) {
    return (
      <span className="thumb-48 placeholder" role="img" aria-label={`Sem foto de ${nome}`}>
        Sem foto
      </span>
    )
  }
  return <img className="thumb-48" src={url} alt={nome} onError={() => setQuebrada(true)} />
}

function Linha({
  item,
  marcado,
  pending,
  onToggle,
  onAprovar,
  onRejeitar,
}: {
  item: Solicitacao
  marcado: boolean
  pending: boolean
  onToggle: (id: string, marcado: boolean) => void
  onAprovar: () => void
  onRejeitar: () => void
}) {
  const acoes = useActions(item._links)
  const podeDeliberar = acoes.can('bulk_deliberate')
  const nome = item.solicitanteNome ?? 'Aluno'
  return (
    <tr>
      <td>
        {podeDeliberar ? (
          <input
            type="checkbox"
            aria-label={`Selecionar ${nome}`}
            checked={marcado}
            onChange={(event) => onToggle(item.id, event.target.checked)}
          />
        ) : null}
      </td>
      <td>
        <Miniatura url={item.thumbnailUrl} nome={nome} />
      </td>
      <td>{nome}</td>
      <td>{item.solicitanteGrr ?? '—'}</td>
      <td>{item.cursoSigla ?? item.cursoNome ?? '—'}</td>
      <td>{item.createdAt?.slice(0, 10)}</td>
      <td>{rotuloCodigo(item.estado)}</td>
      <td className="col-acoes">
        {podeDeliberar && (
          <div className="actions actions-centered">
            <button type="button" className="ghost" disabled={pending} onClick={onAprovar}>
              Aprovar
            </button>
            <button type="button" className="ghost" disabled={pending} onClick={onRejeitar}>
              Rejeitar
            </button>
          </div>
        )}
      </td>
    </tr>
  )
}
