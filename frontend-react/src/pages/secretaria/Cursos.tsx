import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { UsuarioPicker } from '../../components/UsuarioPicker'
import { useActions } from '../../hooks/useActions'
import type { Curso } from '../../models/academico'

type FormCurso = {
  nome: string
  sigla: string
  codigo: string
  horasFormativasMinimas: number
  idCoordenador: string | null
  coordenadorRotulo: string
  secretariosIds: string[]
  secretariosRotulos: Record<string, string>
}

const vazio: FormCurso = {
  nome: '',
  sigla: '',
  codigo: '',
  horasFormativasMinimas: 120,
  idCoordenador: null,
  coordenadorRotulo: '',
  secretariosIds: [],
  secretariosRotulos: {},
}

type Confirmacao =
  | { tipo: 'excluir'; curso: Curso }
  | { tipo: 'desativar'; curso: Curso }

export function Cursos() {
  const queryClient = useQueryClient()
  const [busca, setBusca] = useState('')
  const [drawer, setDrawer] = useState<{ modo: 'criar' | 'editar'; curso?: Curso } | null>(null)
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const lista = useQuery({
    queryKey: ['cursos', 0, 20],
    queryFn: () => academicoApi.listarCursos(0, 20),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  const filtrados = useMemo(() => {
    const itens = lista.data?.content ?? []
    const termo = busca.trim().toLowerCase()
    if (!termo) return itens
    return itens.filter(
      (curso) =>
        curso.nome.toLowerCase().includes(termo) ||
        curso.sigla.toLowerCase().includes(termo) ||
        curso.codigo.toLowerCase().includes(termo),
    )
  }, [lista.data, busca])

  useEffect(() => {
    if (!drawer && !confirmacao) return
    function fechar(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (confirmacao) setConfirmacao(null)
      else setDrawer(null)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [drawer, confirmacao])

  const excluir = useMutation({
    mutationFn: (id: string) => academicoApi.excluirCurso(id),
    onSuccess: () => {
      setConfirmacao(null)
      setErro(null)
      setInfo('Curso excluído.')
      queryClient.invalidateQueries({ queryKey: ['cursos'] })
    },
    onError: (err) => {
      setErro(err instanceof ApiError ? err.message : 'Falha ao excluir o curso.')
    },
  })

  const desativar = useMutation({
    mutationFn: (id: string) => academicoApi.definirAtivoCurso(id, false),
    onSuccess: () => {
      setConfirmacao(null)
      setErro(null)
      setInfo('Curso desativado.')
      queryClient.invalidateQueries({ queryKey: ['cursos'] })
    },
    onError: (err) => {
      setErro(err instanceof ApiError ? err.message : 'Falha ao desativar o curso.')
    },
  })

  return (
    <section className="page" aria-labelledby="cursos-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="cursos-titulo">Cursos</h1>
            {colecao.can('criar') && (
              <button
                type="button"
                onClick={() => {
                  setErro(null)
                  setDrawer({ modo: 'criar' })
                }}
              >
                Novo curso
              </button>
            )}
          </div>
          <p className="muted">
            Cadastre cursos do SEPT, defina coordenador, secretários e a carga mínima de horas
            formativas.
          </p>
        </div>
      </header>

      {info && (
        <div className="banner info" role="status">
          {info}
        </div>
      )}
      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para gerenciar cursos.
        </p>
      )}
      {(erro || (lista.isError && !forbidden)) && (
        <div className="banner danger" role="alert">
          {erro ?? 'Não foi possível carregar os cursos.'}{' '}
          {lista.isError && !forbidden && (
            <button type="button" onClick={() => lista.refetch()}>
              Tentar de novo
            </button>
          )}
        </div>
      )}

      {!forbidden && (
        <>
          <form
            className="filter-bar"
            onSubmit={(event) => event.preventDefault()}
            aria-label="Filtros de cursos"
          >
            <label htmlFor="curso-busca">
              Busca
              <input
                id="curso-busca"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Nome, sigla ou código"
              />
            </label>
          </form>

          {lista.isLoading && (
            <p className="muted" aria-busy="true">
              Carregando cursos…
            </p>
          )}
          {!lista.isLoading && filtrados.length === 0 && (
            <p className="empty">
              {busca.trim() ? `Nenhum curso para “${busca.trim()}”.` : 'Nenhum curso cadastrado.'}
            </p>
          )}
          {!lista.isLoading && filtrados.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Sigla</th>
                  <th scope="col">Nome</th>
                  <th scope="col">Código</th>
                  <th scope="col">Horas</th>
                  <th scope="col">Secretários</th>
                  <th scope="col">Situação</th>
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((curso) => (
                  <CursoLinha
                    key={curso.id}
                    curso={curso}
                    onEditar={() => {
                      setErro(null)
                      setDrawer({ modo: 'editar', curso })
                    }}
                    onExcluir={() => {
                      setErro(null)
                      setConfirmacao({ tipo: 'excluir', curso })
                    }}
                    onDesativar={() => {
                      setErro(null)
                      setConfirmacao({ tipo: 'desativar', curso })
                    }}
                  />
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {drawer && (
        <DrawerCurso
          modo={drawer.modo}
          curso={drawer.curso}
          onFechar={() => setDrawer(null)}
          onSucesso={(mensagem) => {
            setDrawer(null)
            setInfo(mensagem)
            queryClient.invalidateQueries({ queryKey: ['cursos'] })
          }}
        />
      )}

      {confirmacao && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmacao(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="curso-confirm-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="curso-confirm-titulo">
              {confirmacao.tipo === 'excluir' ? 'Excluir curso' : 'Desativar curso'}
            </h2>
            <p>
              {confirmacao.tipo === 'excluir' ? (
                <>
                  Remover <strong>{confirmacao.curso.nome}</strong> ({confirmacao.curso.sigla})?
                  Só é possível se não houver alunos ou disciplinas vinculados.
                </>
              ) : (
                <>
                  Desativar <strong>{confirmacao.curso.nome}</strong>? O curso deixa de aparecer
                  para novos vínculos, mas o histórico permanece.
                </>
              )}
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmacao(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="danger"
                disabled={excluir.isPending || desativar.isPending}
                onClick={() => {
                  if (confirmacao.tipo === 'excluir') excluir.mutate(confirmacao.curso.id)
                  else desativar.mutate(confirmacao.curso.id)
                }}
              >
                {confirmacao.tipo === 'excluir'
                  ? excluir.isPending
                    ? 'Excluindo…'
                    : 'Confirmar exclusão'
                  : desativar.isPending
                    ? 'Desativando…'
                    : 'Confirmar desativação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function CursoLinha({
  curso,
  onEditar,
  onExcluir,
  onDesativar,
}: {
  curso: Curso
  onEditar: () => void
  onExcluir: () => void
  onDesativar: () => void
}) {
  const actions = useActions(curso._links)
  const secretarios = curso.secretariosIds?.length ?? 0
  return (
    <tr>
      <td>
        <strong>{curso.sigla}</strong>
      </td>
      <td>{curso.nome}</td>
      <td>{curso.codigo}</td>
      <td>{curso.horasFormativasMinimas}</td>
      <td>{secretarios}</td>
      <td>
        <span className={curso.ativo ? 'badge' : 'badge neutral'}>
          {curso.ativo ? 'Ativo' : 'Inativo'}
        </span>
      </td>
      <td className="actions">
        <div className="actions-stack" aria-label={`Ações de ${curso.sigla}`}>
          <div className="actions-stack-row">
            {actions.can('atualizar') && (
              <button type="button" className="ghost" onClick={onEditar}>
                Editar
              </button>
            )}
            {actions.can('desativar') && (
              <button type="button" className="ghost" onClick={onDesativar}>
                Desativar
              </button>
            )}
          </div>
          {actions.can('excluir') && (
            <div className="actions-stack-row">
              <button type="button" className="danger" onClick={onExcluir}>
                Excluir
              </button>
            </div>
          )}
        </div>
      </td>
    </tr>
  )
}

function DrawerCurso({
  modo,
  curso,
  onFechar,
  onSucesso,
}: {
  modo: 'criar' | 'editar'
  curso?: Curso
  onFechar: () => void
  onSucesso: (mensagem: string) => void
}) {
  const [form, setForm] = useState<FormCurso>(() => (curso ? formDeCurso(curso) : vazio))
  const [erro, setErro] = useState<string | null>(null)
  const editando = modo === 'editar' && curso

  const salvar = useMutation({
    mutationFn: () => {
      const body = {
        nome: form.nome.trim(),
        sigla: form.sigla.trim(),
        codigo: form.codigo.trim(),
        horasFormativasMinimas: form.horasFormativasMinimas,
        idCoordenador: form.idCoordenador,
        secretariosIds: form.secretariosIds,
      }
      return editando ? academicoApi.atualizarCurso(curso.id, body) : academicoApi.criarCurso(body)
    },
    onSuccess: (salvo) => {
      onSucesso(editando ? `Curso “${salvo.nome}” atualizado.` : `Curso “${salvo.nome}” criado.`)
    },
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao salvar o curso.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    salvar.mutate()
  }

  return (
    <div className="overlay" role="presentation" onClick={onFechar}>
      <aside
        className="assignment-board"
        role="dialog"
        aria-modal="true"
        aria-labelledby="curso-drawer-titulo"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="curso-drawer-titulo">{editando ? 'Editar curso' : 'Novo curso'}</h2>
        <p className="muted">
          Informe identificação do curso e quem coordena ou secretaria. A carga mínima de formativas
          vale para o acompanhamento do aluno.
        </p>
        {erro && (
          <div className="banner danger" role="alert">
            {erro}
          </div>
        )}
        <form className="form-stack" onSubmit={onSubmit}>
          <label htmlFor="curso-nome">
            Nome
            <input
              id="curso-nome"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              required
            />
          </label>
          <label htmlFor="curso-sigla">
            Sigla
            <input
              id="curso-sigla"
              value={form.sigla}
              onChange={(e) => setForm({ ...form, sigla: e.target.value })}
              required
            />
          </label>
          <label htmlFor="curso-codigo">
            Código
            <input
              id="curso-codigo"
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              required
            />
          </label>
          <label htmlFor="curso-horas">
            Horas formativas mínimas
            <input
              id="curso-horas"
              type="number"
              min={0}
              value={form.horasFormativasMinimas}
              onChange={(e) => setForm({ ...form, horasFormativasMinimas: Number(e.target.value) })}
            />
          </label>
          <UsuarioPicker
            label="Coordenador"
            value={form.idCoordenador}
            selectedLabel={form.coordenadorRotulo}
            onChange={(id, opcao) =>
              setForm({
                ...form,
                idCoordenador: id,
                coordenadorRotulo: opcao ? `${opcao.nome} · ${opcao.emailInstitucional}` : '',
              })
            }
          />
          <UsuarioPicker
            multiple
            label="Secretários"
            values={form.secretariosIds}
            selectedLabels={form.secretariosRotulos}
            onChange={(ids, labels) =>
              setForm((atual) => ({
                ...atual,
                secretariosIds: ids,
                secretariosRotulos: labels,
              }))
            }
          />
          <div className="action-bar">
            <button type="button" className="ghost" onClick={onFechar} disabled={salvar.isPending}>
              Cancelar
            </button>
            <button type="submit" disabled={salvar.isPending}>
              {salvar.isPending ? 'Salvando…' : editando ? 'Salvar alterações' : 'Criar curso'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

function formDeCurso(curso: Curso): FormCurso {
  const secretarios = curso.secretariosIds ?? []
  return {
    nome: curso.nome,
    sigla: curso.sigla,
    codigo: curso.codigo,
    horasFormativasMinimas: curso.horasFormativasMinimas,
    idCoordenador: curso.idCoordenador ?? null,
    coordenadorRotulo: curso.idCoordenador ? `Coordenador · ${curso.idCoordenador.slice(0, 8)}` : '',
    secretariosIds: secretarios,
    secretariosRotulos: Object.fromEntries(secretarios.map((id) => [id, id.slice(0, 8)])),
  }
}
