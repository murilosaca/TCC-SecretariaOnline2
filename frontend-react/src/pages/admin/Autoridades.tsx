import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { autoridadesApi, type AuthorityItem, type PerfilAcesso } from '../../api/perfis'
import { ApiError } from '../../api/client'

export function Autoridades() {
  const client = useQueryClient()
  const lista = useQuery({ queryKey: ['admin-autoridades'], queryFn: () => autoridadesApi.listar() })
  const [matriz, setMatriz] = useState<Record<string, string[]> | null>(null)
  const [descricao, setDescricao] = useState<Record<string, string>>({})
  const [editando, setEditando] = useState<AuthorityItem | null>(null)
  const grade = matriz ?? lista.data?.matriz ?? {}

  const salvar = useMutation({
    mutationFn: () =>
      autoridadesApi.salvarMatriz(
        (lista.data?.perfis ?? []).map((perfil) => ({
          id: perfil.id,
          authorities: grade[perfil.id] ?? [],
        })),
      ),
    onSuccess: (resposta) => {
      setMatriz(resposta.matriz)
      client.setQueryData(['admin-autoridades'], resposta)
    },
  })

  const editar = useMutation({
    mutationFn: (nome: string) => autoridadesApi.descrever(nome, descricao[nome] ?? ''),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin-autoridades'] }),
  })

  const perfis = lista.data?.perfis ?? []
  const linhas = useMemo(() => lista.data?.authorities ?? [], [lista.data])

  function alternar(perfilId: string, authority: string) {
    const atual = new Set(grade[perfilId] ?? [])
    if (atual.has(authority)) atual.delete(authority)
    else atual.add(authority)
    setMatriz({ ...grade, [perfilId]: [...atual] })
  }

  function perfisDaAuthority(nome: string) {
    return perfis.filter((perfil) => (grade[perfil.id] ?? []).includes(nome))
  }

  return (
    <section className="page" aria-labelledby="autoridades-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="autoridades-titulo">Autoridades</h1>
            <button type="button" onClick={() => salvar.mutate()} disabled={salvar.isPending || !lista.data}>
              {salvar.isPending ? 'Salvando…' : 'Salvar matriz'}
            </button>
          </div>
          <p className="muted">
            Veja cada autoridade e escolha em quais perfis ela vale. Nomes de sistema não podem ser
            alterados — só a descrição.
          </p>
        </div>
      </header>
      {salvar.isError && (
        <p className="banner danger" role="alert">
          {salvar.error instanceof ApiError ? salvar.error.message : 'Falha ao gravar a matriz.'}
        </p>
      )}
      {lista.isLoading && <p className="muted">Carregando authorities…</p>}
      {lista.isError && <p className="empty">Não foi possível carregar a matriz.</p>}
      {lista.data && (
        <table>
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Módulo</th>
              <th scope="col">Descrição</th>
              <th scope="col">Perfis</th>
              <th scope="col">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((authority) => {
              const vinculados = perfisDaAuthority(authority.nome)
              return (
                <tr key={authority.nome}>
                  <td>
                    <code>{authority.nome}</code>
                  </td>
                  <td>{authority.modulo}</td>
                  <td>
                    <input
                      aria-label={`Descrição ${authority.nome}`}
                      value={descricao[authority.nome] ?? authority.descricao}
                      onChange={(event) =>
                        setDescricao({ ...descricao, [authority.nome]: event.target.value })
                      }
                      onBlur={() => {
                        if ((descricao[authority.nome] ?? authority.descricao) !== authority.descricao) {
                          editar.mutate(authority.nome)
                        }
                      }}
                    />
                  </td>
                  <td>
                    {vinculados.length === 0 ? (
                      <span className="muted">Nenhum</span>
                    ) : (
                      <span title={vinculados.map((perfil) => perfil.nome).join(', ')}>
                        {vinculados.length === 1
                          ? vinculados[0].nome
                          : `${vinculados.length} perfis`}
                      </span>
                    )}
                  </td>
                  <td className="actions">
                    <button type="button" className="ghost" onClick={() => setEditando(authority)}>
                      Gerenciar perfis
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {editando && (
        <DrawerPerfisAuthority
          authority={editando}
          perfis={perfis}
          selecionados={perfisDaAuthority(editando.nome).map((perfil) => perfil.id)}
          onAlternar={(perfilId) => alternar(perfilId, editando.nome)}
          onFechar={() => setEditando(null)}
        />
      )}
    </section>
  )
}

function DrawerPerfisAuthority({
  authority,
  perfis,
  selecionados,
  onAlternar,
  onFechar,
}: {
  authority: AuthorityItem
  perfis: PerfilAcesso[]
  selecionados: string[]
  onAlternar: (perfilId: string) => void
  onFechar: () => void
}) {
  const tituloId = `authority-perfis-${authority.nome}`
  return (
    <div className="overlay" role="presentation" onClick={onFechar}>
      <aside
        className="assignment-board"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={tituloId}>Perfis com esta autoridade</h2>
        <p className="muted">
          Marque os perfis que devem ter <strong>{authority.nome}</strong>. As alterações entram na
          matriz e só são gravadas ao clicar em <strong>Salvar matriz</strong>.
        </p>
        {perfis.length === 0 ? (
          <p className="empty">Nenhum perfil cadastrado.</p>
        ) : (
          <ul className="assignment-list">
            {perfis.map((perfil) => (
              <li key={perfil.id}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={selecionados.includes(perfil.id)}
                    onChange={() => onAlternar(perfil.id)}
                    aria-label={`${perfil.nome} — ${authority.nome}`}
                  />
                  <span>
                    {perfil.nome}
                    {perfil.descricao ? ` — ${perfil.descricao}` : ''}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <div className="action-bar">
          <button type="button" onClick={onFechar}>
            Concluir
          </button>
        </div>
      </aside>
    </div>
  )
}
