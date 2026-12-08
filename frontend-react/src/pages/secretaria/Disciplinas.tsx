import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { useActions } from '../../hooks/useActions'
import type { Disciplina } from '../../models/academico'

type FormDisciplina = {
  idCurso: string
  codigo: string
  nome: string
  periodo: number
  cargaHorariaTotal: number
  creditos: number
  vagas: number
}

const vazio: FormDisciplina = {
  idCurso: '',
  codigo: '',
  nome: '',
  periodo: 1,
  cargaHorariaTotal: 60,
  creditos: 4,
  vagas: 0,
}

export function Disciplinas() {
  const queryClient = useQueryClient()
  const [cursoFiltro, setCursoFiltro] = useState('')
  const [busca, setBusca] = useState('')
  const [drawer, setDrawer] = useState<{ modo: 'criar' | 'editar'; disciplina?: Disciplina } | null>(
    null,
  )
  const [confirmar, setConfirmar] = useState<Disciplina | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const cursos = useQuery({
    queryKey: ['cursos', 0, 100],
    queryFn: () => academicoApi.listarCursos(0, 100),
  })
  const lista = useQuery({
    queryKey: ['disciplinas', cursoFiltro || 'todos'],
    queryFn: () => academicoApi.listarDisciplinas(cursoFiltro || undefined, 0, 100),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403
  const cursosIndisponiveis = cursos.isError

  const cursoPorId = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const curso of cursos.data?.content ?? []) {
      mapa.set(curso.id, curso.sigla)
    }
    return mapa
  }, [cursos.data])

  const filtradas = useMemo(() => {
    const itens = lista.data?.content ?? []
    const termo = busca.trim().toLowerCase()
    if (!termo) return itens
    return itens.filter(
      (disciplina) =>
        disciplina.nome.toLowerCase().includes(termo) ||
        disciplina.codigo.toLowerCase().includes(termo),
    )
  }, [lista.data, busca])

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

  const excluir = useMutation({
    mutationFn: (id: string) => academicoApi.excluirDisciplina(id),
    onSuccess: () => {
      setConfirmar(null)
      setErro(null)
      setInfo('Disciplina excluída.')
      queryClient.invalidateQueries({ queryKey: ['disciplinas'] })
    },
    onError: (err) => {
      setErro(err instanceof ApiError ? err.message : 'Falha ao excluir a disciplina.')
    },
  })

  return (
    <section className="page" aria-labelledby="disciplinas-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="disciplinas-titulo">Disciplinas</h1>
            {colecao.can('criar') && (
              <button
                type="button"
                disabled={cursosIndisponiveis}
                title={
                  cursosIndisponiveis
                    ? 'Cadastro indisponível enquanto os cursos não carregarem'
                    : undefined
                }
                onClick={() => {
                  setErro(null)
                  setDrawer({ modo: 'criar' })
                }}
              >
                Nova disciplina
              </button>
            )}
          </div>
          <p className="muted">
            Cadastre as disciplinas de cada curso. O código é único dentro do curso.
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
          Você não tem permissão para gerenciar disciplinas.
        </p>
      )}
      {cursosIndisponiveis && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os cursos. Sem eles o cadastro de disciplinas fica
          indisponível.
        </div>
      )}
      {(erro || (lista.isError && !forbidden)) && (
        <div className="banner danger" role="alert">
          {erro ?? 'Não foi possível carregar as disciplinas.'}{' '}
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
            aria-label="Filtros de disciplinas"
          >
            <label htmlFor="disciplina-curso-filtro">
              Curso
              <select
                id="disciplina-curso-filtro"
                value={cursoFiltro}
                onChange={(event) => setCursoFiltro(event.target.value)}
              >
                <option value="">Todos</option>
                {(cursos.data?.content ?? []).map((curso) => (
                  <option key={curso.id} value={curso.id}>
                    {curso.sigla} — {curso.nome}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="disciplina-busca">
              Busca
              <input
                id="disciplina-busca"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Código ou nome"
              />
            </label>
          </form>

          {lista.isLoading && (
            <p className="muted" aria-busy="true">
              Carregando disciplinas…
            </p>
          )}
          {!lista.isLoading && filtradas.length === 0 && (
            <p className="empty">
              {busca.trim() || cursoFiltro
                ? 'Nenhuma disciplina para os filtros atuais.'
                : 'Nenhuma disciplina cadastrada.'}
            </p>
          )}
          {!lista.isLoading && filtradas.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Nome</th>
                  <th scope="col">Curso</th>
                  <th scope="col">Período</th>
                  <th scope="col">CH</th>
                  <th scope="col">Créditos</th>
                  <th scope="col">Vagas</th>
                  <th scope="col">Situação</th>
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map((disciplina) => (
                  <DisciplinaLinha
                    key={disciplina.id}
                    disciplina={disciplina}
                    cursoSigla={cursoPorId.get(disciplina.idCurso) ?? '—'}
                    onEditar={() => {
                      setErro(null)
                      setDrawer({ modo: 'editar', disciplina })
                    }}
                    onExcluir={() => {
                      setErro(null)
                      setConfirmar(disciplina)
                    }}
                  />
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {drawer && (
        <DrawerDisciplina
          modo={drawer.modo}
          disciplina={drawer.disciplina}
          cursoInicial={cursoFiltro}
          cursosIndisponiveis={cursosIndisponiveis}
          cursos={cursos.data?.content ?? []}
          onFechar={() => setDrawer(null)}
          onSucesso={(mensagem) => {
            setDrawer(null)
            setInfo(mensagem)
            queryClient.invalidateQueries({ queryKey: ['disciplinas'] })
          }}
        />
      )}

      {confirmar && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmar(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="excluir-disciplina-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="excluir-disciplina-titulo">Excluir disciplina</h2>
            <p>
              Remover <strong>{confirmar.nome}</strong> ({confirmar.codigo})? Só é possível se não
              houver matrículas vinculadas.
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmar(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="danger"
                disabled={excluir.isPending}
                onClick={() => excluir.mutate(confirmar.id)}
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

function DisciplinaLinha({
  disciplina,
  cursoSigla,
  onEditar,
  onExcluir,
}: {
  disciplina: Disciplina
  cursoSigla: string
  onEditar: () => void
  onExcluir: () => void
}) {
  const actions = useActions(disciplina._links)
  return (
    <tr>
      <td>
        <strong>{disciplina.codigo}</strong>
      </td>
      <td>{disciplina.nome}</td>
      <td>{cursoSigla}</td>
      <td>{disciplina.periodo}</td>
      <td>{disciplina.cargaHorariaTotal}</td>
      <td>{disciplina.creditos}</td>
      <td>{disciplina.vagas}</td>
      <td>
        <span className={disciplina.ativa ? 'badge' : 'badge neutral'}>
          {disciplina.ativa ? 'Ativa' : 'Inativa'}
        </span>
      </td>
      <td className="actions">
        <div className="actions-stack" aria-label={`Ações de ${disciplina.codigo}`}>
          <div className="actions-stack-row">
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
          </div>
        </div>
      </td>
    </tr>
  )
}

function DrawerDisciplina({
  modo,
  disciplina,
  cursoInicial,
  cursosIndisponiveis,
  cursos,
  onFechar,
  onSucesso,
}: {
  modo: 'criar' | 'editar'
  disciplina?: Disciplina
  cursoInicial: string
  cursosIndisponiveis: boolean
  cursos: Array<{ id: string; sigla: string; nome: string }>
  onFechar: () => void
  onSucesso: (mensagem: string) => void
}) {
  const [form, setForm] = useState<FormDisciplina>(() =>
    disciplina
      ? formDeDisciplina(disciplina)
      : { ...vazio, idCurso: cursoInicial || '' },
  )
  const [erro, setErro] = useState<string | null>(null)
  const editando = modo === 'editar' && disciplina

  const salvar = useMutation({
    mutationFn: () => {
      const body = {
        idCurso: form.idCurso,
        codigo: form.codigo.trim(),
        nome: form.nome.trim(),
        periodo: form.periodo,
        cargaHorariaTotal: form.cargaHorariaTotal,
        creditos: form.creditos,
        vagas: form.vagas,
      }
      return editando
        ? academicoApi.atualizarDisciplina(disciplina.id, body)
        : academicoApi.criarDisciplina(body)
    },
    onSuccess: (salva) => {
      onSucesso(
        editando ? `Disciplina “${salva.nome}” atualizada.` : `Disciplina “${salva.nome}” criada.`,
      )
    },
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao salvar a disciplina.')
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
        aria-labelledby="disciplina-drawer-titulo"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="disciplina-drawer-titulo">
          {editando ? 'Editar disciplina' : 'Nova disciplina'}
        </h2>
        <p className="muted">
          Informe curso, código e carga. O código precisa ser único dentro do curso escolhido.
        </p>
        {erro && (
          <div className="banner danger" role="alert">
            {erro}
          </div>
        )}
        <form className="form-stack" onSubmit={onSubmit}>
          <label htmlFor="disciplina-curso">
            Curso
            <select
              id="disciplina-curso"
              value={form.idCurso}
              onChange={(e) => setForm({ ...form, idCurso: e.target.value })}
              required
              disabled={Boolean(editando) || cursosIndisponiveis || salvar.isPending}
            >
              <option value="">Selecione…</option>
              {cursos.map((curso) => (
                <option key={curso.id} value={curso.id}>
                  {curso.sigla} — {curso.nome}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="disciplina-codigo">
            Código
            <input
              id="disciplina-codigo"
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              required
              disabled={salvar.isPending}
            />
          </label>
          <label htmlFor="disciplina-nome">
            Nome
            <input
              id="disciplina-nome"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              required
              disabled={salvar.isPending}
            />
          </label>
          <div className="grid">
            <label htmlFor="disciplina-periodo">
              Período
              <input
                id="disciplina-periodo"
                type="number"
                min={1}
                value={form.periodo}
                onChange={(e) => setForm({ ...form, periodo: Number(e.target.value) })}
                disabled={salvar.isPending}
              />
            </label>
            <label htmlFor="disciplina-ch">
              Carga horária
              <input
                id="disciplina-ch"
                type="number"
                min={0}
                value={form.cargaHorariaTotal}
                onChange={(e) => setForm({ ...form, cargaHorariaTotal: Number(e.target.value) })}
                disabled={salvar.isPending}
              />
            </label>
            <label htmlFor="disciplina-creditos">
              Créditos
              <input
                id="disciplina-creditos"
                type="number"
                min={0}
                value={form.creditos}
                onChange={(e) => setForm({ ...form, creditos: Number(e.target.value) })}
                disabled={salvar.isPending}
              />
            </label>
            <label htmlFor="disciplina-vagas">
              Vagas
              <input
                id="disciplina-vagas"
                type="number"
                min={0}
                value={form.vagas}
                onChange={(e) => setForm({ ...form, vagas: Number(e.target.value) })}
                disabled={salvar.isPending}
              />
            </label>
          </div>
          <div className="action-bar">
            <button type="button" className="ghost" onClick={onFechar} disabled={salvar.isPending}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvar.isPending || cursosIndisponiveis || !form.idCurso.trim()}
            >
              {salvar.isPending ? 'Salvando…' : editando ? 'Salvar alterações' : 'Criar disciplina'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

function formDeDisciplina(disciplina: Disciplina): FormDisciplina {
  return {
    idCurso: disciplina.idCurso,
    codigo: disciplina.codigo,
    nome: disciplina.nome,
    periodo: disciplina.periodo,
    cargaHorariaTotal: disciplina.cargaHorariaTotal,
    creditos: disciplina.creditos,
    vagas: disciplina.vagas,
  }
}
