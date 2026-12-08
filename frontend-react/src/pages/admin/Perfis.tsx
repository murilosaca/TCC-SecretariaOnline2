import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import {
  autoridadesApi,
  perfisApi,
  type AuthorityItem,
  type PerfilAcesso,
} from '../../api/perfis'
import { useActions } from '../../hooks/useActions'

type ModoDrawer = 'criar' | 'editar'

export function Perfis() {
  const [buscaDraft, setBuscaDraft] = useState('')
  const [filtro, setFiltro] = useState('')
  const [drawer, setDrawer] = useState<{ modo: ModoDrawer; perfil?: PerfilAcesso } | null>(null)
  const [confirmar, setConfirmar] = useState<PerfilAcesso | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)
  const client = useQueryClient()

  const lista = useQuery({
    queryKey: ['admin-perfis', filtro],
    queryFn: () => perfisApi.listar(filtro || undefined),
  })

  const excluir = useMutation({
    mutationFn: (path: string) => perfisApi.excluir(path),
    onSuccess: () => {
      setConfirmar(null)
      setErroAcao(null)
      setInfo('Perfil excluído.')
      client.invalidateQueries({ queryKey: ['admin-perfis'] })
    },
    onError: (error) => {
      setErroAcao(error instanceof ApiError ? error.message : 'Não foi possível excluir o perfil.')
    },
  })

  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  useEffect(() => {
    if (!drawer && !confirmar) return
    function fechar(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (confirmar) setConfirmar(null)
      else setDrawer(null)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [drawer, confirmar])

  function buscar(event: FormEvent) {
    event.preventDefault()
    setFiltro(buscaDraft.trim())
  }

  return (
    <section className="page" aria-labelledby="perfis-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="perfis-titulo">Perfis</h1>
            {colecao.can('criar') && (
              <button
                type="button"
                onClick={() => {
                  setErroAcao(null)
                  setDrawer({ modo: 'criar' })
                }}
              >
                Novo perfil
              </button>
            )}
          </div>
          <p className="muted">
            Defina papéis de acesso e quais authorities cada um carrega. Perfis de sistema
            (ALUNO, PROFESSOR…) não podem ser excluídos — só ajustados.
          </p>
        </div>
      </header>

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
          Você não tem permissão para gerenciar perfis.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os perfis.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {!forbidden && (
        <>
          <form className="filter-bar" onSubmit={buscar} aria-label="Filtros de perfis">
            <label htmlFor="perfil-busca">
              Busca
              <input
                id="perfil-busca"
                value={buscaDraft}
                onChange={(event) => setBuscaDraft(event.target.value)}
                placeholder="Nome ou descrição"
              />
            </label>
            <button type="submit">Filtrar</button>
          </form>

          {lista.isLoading && (
            <p className="muted" aria-busy="true">
              Carregando perfis…
            </p>
          )}
          {!lista.isLoading && lista.data && lista.data.content.length === 0 && (
            <p className="empty">
              Nenhum perfil{filtro ? ` para “${filtro}”` : ''}.
            </p>
          )}
          {!lista.isLoading && lista.data && lista.data.content.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Nome</th>
                  <th scope="col">Descrição</th>
                  <th scope="col">Authorities</th>
                  <th scope="col">Usuários</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.data.content.map((perfil) => (
                  <Linha
                    key={perfil.id}
                    perfil={perfil}
                    onEditar={() => {
                      setErroAcao(null)
                      setDrawer({ modo: 'editar', perfil })
                    }}
                    onExcluir={() => {
                      setErroAcao(null)
                      setConfirmar(perfil)
                    }}
                  />
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {drawer && (
        <DrawerPerfil
          modo={drawer.modo}
          perfil={drawer.perfil}
          onFechar={() => setDrawer(null)}
          onSucesso={(mensagem) => {
            setDrawer(null)
            setInfo(mensagem)
            client.invalidateQueries({ queryKey: ['admin-perfis'] })
          }}
        />
      )}

      {confirmar && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmar(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="excluir-perfil-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="excluir-perfil-titulo">Excluir perfil</h2>
            <p>
              Remover o perfil <strong>{confirmar.nome}</strong>?
              {confirmar.quantidadeUsuarios > 0
                ? ` Ele ainda está em ${confirmar.quantidadeUsuarios} ${
                    confirmar.quantidadeUsuarios === 1 ? 'usuário' : 'usuários'
                  } — a exclusão pode ser recusada.`
                : ' Esta ação não dá para desfazer.'}
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmar(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="danger"
                disabled={excluir.isPending}
                onClick={() => {
                  const path = confirmar._links?.excluir
                  if (path) excluir.mutate(path)
                }}
              >
                {excluir.isPending ? 'Excluindo…' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function Linha({
  perfil,
  onEditar,
  onExcluir,
}: {
  perfil: PerfilAcesso
  onEditar: () => void
  onExcluir: () => void
}) {
  const actions = useActions(perfil._links)
  const sistema = perfil.tipo === 'SYSTEM'
  return (
    <tr>
      <td>
        <strong>{perfil.nome}</strong>
      </td>
      <td>{perfil.descricao?.trim() ? perfil.descricao : '—'}</td>
      <td>{perfil.quantidadeAuthorities}</td>
      <td>{perfil.quantidadeUsuarios}</td>
      <td>
        <span className={sistema ? 'badge neutral' : 'badge'}>
          {sistema ? 'Sistema' : 'Customizado'}
        </span>
      </td>
      <td className="actions">
        {actions.can('atualizar') && (
          <button type="button" className="ghost" onClick={onEditar}>
            Editar
          </button>
        )}
        {actions.can('excluir') && (
          <button type="button" className="danger" onClick={onExcluir}>
            Excluir
          </button>
        )}
      </td>
    </tr>
  )
}

function DrawerPerfil({
  modo,
  perfil,
  onFechar,
  onSucesso,
}: {
  modo: ModoDrawer
  perfil?: PerfilAcesso
  onFechar: () => void
  onSucesso: (mensagem: string) => void
}) {
  const criando = modo === 'criar'
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState(perfil?.descricao ?? '')
  const [marcadas, setMarcadas] = useState<string[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const authoritiesQuery = useQuery({
    queryKey: ['admin-autoridades'],
    queryFn: () => autoridadesApi.listar(),
  })

  const selecionadas = marcadas ?? perfil?.authorities ?? []
  const tituloId = criando ? 'perfil-criar-titulo' : `perfil-editar-${perfil?.id ?? 'x'}`

  const grupos = useMemo(() => {
    const itens = authoritiesQuery.data?.authorities ?? []
    const mapa = new Map<string, AuthorityItem[]>()
    for (const item of itens) {
      const chave = item.modulo || 'Outros'
      const lista = mapa.get(chave) ?? []
      lista.push(item)
      mapa.set(chave, lista)
    }
    return [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
  }, [authoritiesQuery.data])

  const salvar = useMutation({
    mutationFn: async () => {
      if (criando) {
        return perfisApi.criar({
          nome: nome.trim(),
          descricao: descricao.trim() || undefined,
          authorities: selecionadas,
        })
      }
      if (!perfil) throw new Error('Perfil ausente')
      return perfisApi.atualizar(perfil.id, {
        descricao: descricao.trim() || undefined,
        authorities: selecionadas,
      })
    },
    onSuccess: (salvo) => {
      onSucesso(criando ? `Perfil “${salvo.nome}” criado.` : `Perfil “${salvo.nome}” atualizado.`)
    },
    onError: (error) => {
      setErro(error instanceof ApiError ? error.message : 'Não foi possível salvar o perfil.')
    },
  })

  function alternar(authority: string) {
    const atual = new Set(selecionadas)
    if (atual.has(authority)) atual.delete(authority)
    else atual.add(authority)
    setMarcadas([...atual])
  }

  return (
    <div className="overlay" role="presentation" onClick={onFechar}>
      <aside
        className="assignment-board"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={tituloId}>{criando ? 'Novo perfil' : `Editar ${perfil?.nome ?? 'perfil'}`}</h2>
        <p className="muted">
          {criando
            ? 'Nome técnico em minúsculas com underline (ex.: membro_caaf). Escolha as authorities iniciais.'
            : 'Ajuste a descrição e o conjunto de authorities. O nome técnico não muda.'}
        </p>

        {erro && (
          <div className="banner danger" role="alert">
            {erro}
          </div>
        )}

        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault()
            setErro(null)
            salvar.mutate()
          }}
        >
          {criando ? (
            <label htmlFor="perfil-nome">
              Nome técnico
              <input
                id="perfil-nome"
                value={nome}
                onChange={(event) => setNome(event.target.value)}
                placeholder="ex.: membro_caaf"
                required
                pattern="[a-z][a-z0-9_]*"
                title="Minúsculas, números e underline; começa com letra"
                autoComplete="off"
              />
            </label>
          ) : (
            <p>
              <strong>Nome:</strong> <code>{perfil?.nome}</code>
            </p>
          )}

          <label htmlFor="perfil-desc">
            Descrição
            <input
              id="perfil-desc"
              value={descricao}
              onChange={(event) => setDescricao(event.target.value)}
              placeholder="Para que serve este perfil"
            />
          </label>

          <fieldset className="authority-fieldset">
            <legend>Authorities ({selecionadas.length})</legend>
            {authoritiesQuery.isLoading && <p className="muted">Carregando authorities…</p>}
            {authoritiesQuery.isError && (
              <p className="empty">Não foi possível carregar a lista de authorities.</p>
            )}
            {!authoritiesQuery.isLoading && !authoritiesQuery.isError && grupos.length === 0 && (
              <p className="empty">Nenhuma authority disponível.</p>
            )}
            {grupos.map(([modulo, itens]) => (
              <div key={modulo} className="authority-group">
                <h3 className="authority-group-title">{modulo}</h3>
                <ul className="assignment-list">
                  {itens.map((item) => (
                    <li key={item.nome}>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={selecionadas.includes(item.nome)}
                          onChange={() => alternar(item.nome)}
                          disabled={salvar.isPending}
                        />
                        <span>
                          <code>{item.nome}</code>
                          {item.descricao ? (
                            <span className="muted caption"> — {item.descricao}</span>
                          ) : null}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </fieldset>

          <div className="action-bar">
            <button type="button" className="ghost" onClick={onFechar} disabled={salvar.isPending}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                salvar.isPending ||
                authoritiesQuery.isLoading ||
                (criando && !nome.trim())
              }
            >
              {salvar.isPending ? 'Salvando…' : criando ? 'Criar perfil' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}
