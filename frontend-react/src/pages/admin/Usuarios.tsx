import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '../../api/admin'
import { ApiError } from '../../api/client'
import { perfisApi } from '../../api/perfis'
import { useActions } from '../../hooks/useActions'
import type { AdminUsuario } from '../../models/iam'

type LocationState = { info?: string }

export function Usuarios() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [termo, setTermo] = useState('')
  const [debounced, setDebounced] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState<AdminUsuario | null>(null)
  const [confirmDesativar, setConfirmDesativar] = useState<AdminUsuario | null>(null)
  const cancelarDesativarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(termo.trim()), 300)
    return () => window.clearTimeout(t)
  }, [termo])

  useEffect(() => {
    const mensagem = (location.state as LocationState | null)?.info
    if (!mensagem) {
      return
    }
    setInfo(mensagem)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  useLayoutEffect(() => {
    if (!confirmDesativar) return
    cancelarDesativarRef.current?.focus()
    function fechar(event: KeyboardEvent) {
      if (event.key === 'Escape') setConfirmDesativar(null)
    }
    document.addEventListener('keydown', fechar)
    return () => document.removeEventListener('keydown', fechar)
  }, [confirmDesativar])

  const lista = useQuery({
    queryKey: ['admin-usuarios', debounced],
    queryFn: () => adminApi.listarUsuarios(debounced || undefined),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  const desativar = useMutation({
    mutationFn: (id: string) => adminApi.desativarUsuario(id),
    onSuccess: () => {
      setConfirmDesativar(null)
      setInfo('Usuário desativado.')
      queryClient.invalidateQueries({ queryKey: ['admin-usuarios'] })
    },
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao desativar.')
    },
  })

  const resetSenha = useMutation({
    mutationFn: (usuario: AdminUsuario) => adminApi.resetSenha(usuario.id),
    onSuccess: (_data, usuario) => {
      setConfirmReset(null)
      setInfo(`Link de redefinição enviado para ${usuario.emailInstitucional}.`)
      queryClient.invalidateQueries({ queryKey: ['admin-usuarios'] })
    },
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao disparar o reset.')
    },
  })

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1>Usuários</h1>
            {colecao.can('criar') && (
              <Link to="/admin/usuarios/nova" className="button-link">
                Novo usuário
              </Link>
            )}
          </div>
          <p className="muted">
            Cadastre pessoas do SEPT, ajuste dados e envie link para criar ou redefinir a senha.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para gerenciar usuários.
        </p>
      )}
      {(erro || (lista.isError && !forbidden)) && (
        <div className="banner danger" role="alert">
          {erro ?? 'Não foi possível carregar os usuários.'}{' '}
          {lista.isError && !forbidden && (
            <button type="button" onClick={() => lista.refetch()}>
              Tentar de novo
            </button>
          )}
        </div>
      )}
      {info && (
        <div className="banner info" role="status">
          {info}
        </div>
      )}

      {!forbidden && (
        <label>
          Buscar
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Nome, e-mail ou GRR"
          />
        </label>
      )}

      {lista.isLoading && <p className="muted">Carregando usuários…</p>}
      {lista.data && lista.data.content.length === 0 && (
        <p className="empty">Nenhum usuário encontrado.</p>
      )}
      {lista.data && lista.data.content.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>GRR</th>
              <th>Situação</th>
              <th>Atualizado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lista.data.content.map((usuario) => (
              <UsuarioLinha
                key={usuario.id}
                usuario={usuario}
                onDesativar={() => setConfirmDesativar(usuario)}
                onReset={() => setConfirmReset(usuario)}
              />
            ))}
          </tbody>
        </table>
      )}

      {confirmDesativar && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmDesativar(null)}>
          <div
            className="panel confirm-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="desativar-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="desativar-titulo">Desativar usuário</h2>
            <p>
              Desativar <strong>{confirmDesativar.nome}</strong>? Sessões ativas serão encerradas.
            </p>
            <div className="action-bar">
              <button
                type="button"
                className="ghost"
                ref={cancelarDesativarRef}
                onClick={() => setConfirmDesativar(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger"
                disabled={desativar.isPending}
                onClick={() => desativar.mutate(confirmDesativar.id)}
              >
                {desativar.isPending ? 'Desativando…' : 'Confirmar desativação'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmReset && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmReset(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="reset-titulo">Redefinir senha</h2>
            <p>
              Enviar link de redefinição para <strong>{confirmReset.nome}</strong> (
              {confirmReset.emailInstitucional})? O link e a senha não serão exibidos aqui.
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmReset(null)}>
                Cancelar
              </button>
              <button
                type="button"
                disabled={resetSenha.isPending}
                onClick={() => resetSenha.mutate(confirmReset)}
              >
                {resetSenha.isPending ? 'Enviando…' : 'Confirmar envio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function UsuarioLinha({
  usuario,
  onDesativar,
  onReset,
}: {
  usuario: AdminUsuario
  onDesativar: () => void
  onReset: () => void
}) {
  const actions = useActions(usuario._links)
  return (
    <tr>
      <td>{usuario.nome}</td>
      <td>{usuario.emailInstitucional}</td>
      <td>{usuario.grr ?? '—'}</td>
      <td>{usuario.ativo ? 'Ativo' : 'Inativo'}</td>
      <td>{new Date(usuario.updatedAt).toLocaleString('pt-BR')}</td>
      <td className="actions">
        <div className="actions-stack" aria-label="Ações do usuário">
          <div className="actions-stack-row">
            {actions.can('atualizar') && (
              <Link to={`/admin/usuarios/${usuario.id}`} className="button-link ghost">
                Editar
              </Link>
            )}
            {actions.can('gerenciar-perfis') && (
              <PerfisDoUsuario usuarioId={usuario.id} usuarioNome={usuario.nome} />
            )}
          </div>
          <div className="actions-stack-row">
            {actions.can('reset-senha') && (
              <button type="button" className="ghost" onClick={onReset}>
                Reset senha
              </button>
            )}
            {actions.can('desativar') && (
              <button type="button" className="ghost" onClick={onDesativar}>
                Desativar
              </button>
            )}
          </div>
        </div>
      </td>
    </tr>
  )
}

function PerfisDoUsuario({ usuarioId, usuarioNome }: { usuarioId: string; usuarioNome: string }) {
  const [aberto, setAberto] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const client = useQueryClient()
  const atribuicao = useQuery({
    queryKey: ['admin-usuario-perfis', usuarioId],
    queryFn: () => perfisApi.atribuicao(usuarioId),
    enabled: aberto,
  })
  const [marcados, setMarcados] = useState<string[] | null>(null)
  const selecionados = marcados ?? atribuicao.data?.selecionados ?? []
  const tituloId = `perfis-usuario-${usuarioId}`

  function fechar() {
    setAberto(false)
    setMarcados(null)
    setErro(null)
  }

  const salvar = useMutation({
    mutationFn: () => perfisApi.substituir(usuarioId, selecionados),
    onSuccess: () => {
      fechar()
      client.invalidateQueries({ queryKey: ['admin-usuarios'] })
      client.invalidateQueries({ queryKey: ['admin-usuario-perfis', usuarioId] })
    },
    onError: (error) => {
      setErro(error instanceof ApiError ? error.message : 'Não foi possível salvar os perfis.')
    },
  })

  function alternar(perfilId: string) {
    const atual = new Set(selecionados)
    if (atual.has(perfilId)) atual.delete(perfilId)
    else atual.add(perfilId)
    setMarcados([...atual])
  }

  return (
    <div className="actions-stack-cell">
      <button type="button" className="ghost" onClick={() => setAberto(true)}>
        Gerenciar perfis
      </button>
      {aberto && (
        <div className="overlay" role="presentation" onClick={fechar}>
          <aside
            className="assignment-board"
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id={tituloId}>Gerenciar perfis</h2>
            <p className="muted">
              Selecione os perfis de acesso de <strong>{usuarioNome}</strong>. A troca substitui o conjunto
              atual.
            </p>
            {atribuicao.isLoading && <p className="muted">Carregando perfis…</p>}
            {atribuicao.isError && (
              <div className="banner danger" role="alert">
                Não foi possível carregar os perfis deste usuário.
              </div>
            )}
            {erro && (
              <div className="banner danger" role="alert">
                {erro}
              </div>
            )}
            {(atribuicao.data?.perfis ?? []).length > 0 && (
              <ul className="assignment-list">
                {(atribuicao.data?.perfis ?? []).map((perfil) => (
                  <li key={perfil.id}>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={selecionados.includes(perfil.id)}
                        onChange={() => alternar(perfil.id)}
                        disabled={salvar.isPending}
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
            {!atribuicao.isLoading && !atribuicao.isError && (atribuicao.data?.perfis ?? []).length === 0 && (
              <p className="empty">Nenhum perfil cadastrado.</p>
            )}
            <div className="action-bar">
              <button type="button" className="ghost" onClick={fechar} disabled={salvar.isPending}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setErro(null)
                  salvar.mutate()
                }}
                disabled={salvar.isPending || atribuicao.isLoading || atribuicao.isError}
              >
                {salvar.isPending ? 'Salvando…' : 'Salvar perfis'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
