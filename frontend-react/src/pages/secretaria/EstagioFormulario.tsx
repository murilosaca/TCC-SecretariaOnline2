import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { estagiosApi } from '../../api/estagios'
import type { Aluno } from '../../models/academico'

const vazio = {
  empresa: '',
  supervisor: '',
  inicio: '',
  fim: '',
}

export function EstagioFormulario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const editando = Boolean(id)
  const [form, setForm] = useState(vazio)
  const [termo, setTermo] = useState('')
  const [termoDebounced, setTermoDebounced] = useState('')
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [alunoRotulo, setAlunoRotulo] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setTermoDebounced(termo.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [termo])

  const existente = useQuery({
    queryKey: ['estagios', id],
    queryFn: () => estagiosApi.obter(id ?? ''),
    enabled: editando,
  })

  const buscaAluno = useQuery({
    queryKey: ['alunos', 'estagio-form', termoDebounced],
    queryFn: () => academicoApi.listarAlunos(undefined, termoDebounced, 0, 8),
    enabled: !editando && termoDebounced.length >= 2 && aluno == null,
  })

  useEffect(() => {
    if (!existente.data) {
      return
    }
    setForm({
      empresa: existente.data.empresa,
      supervisor: existente.data.supervisor,
      inicio: existente.data.inicio.slice(0, 10),
      fim: existente.data.fim.slice(0, 10),
    })
    setAlunoRotulo(existente.data.alunoNome ?? 'Aluno do estágio')
  }, [existente.data])

  const sugestoes = buscaAluno.data?.content ?? []
  const listaAberta =
    !editando &&
    aluno == null &&
    termoDebounced.length >= 2 &&
    (buscaAluno.isFetching || buscaAluno.isSuccess || buscaAluno.isError)

  const salvar = useMutation({
    mutationFn: () => {
      const body = {
        alunoId: editando ? existente.data!.idAluno : (aluno?.id ?? ''),
        empresa: form.empresa,
        supervisor: form.supervisor,
        inicio: form.inicio,
        fim: form.fim,
      }
      return editando ? estagiosApi.atualizar(id!, body) : estagiosApi.criar(body)
    },
    onSuccess: () => navigate('/secretaria/estagios', { replace: true }),
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao salvar o estágio.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    salvar.mutate()
  }

  const alunosIndisponiveis = !editando && buscaAluno.isError && termoDebounced.length >= 2

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <Link to="/secretaria/estagios" className="ghost-link">
            ← Estágios
          </Link>
          <h1>{editando ? 'Editar estágio' : 'Novo estágio'}</h1>
          <p className="muted">
            {editando
              ? 'Atualize empresa, supervisor e vigência. O orientador continua a cargo da COE.'
              : 'Registre o estágio do aluno. O orientador será definido depois pela COE.'}
          </p>
        </div>
      </header>

      {existente.isLoading && editando && (
        <p className="muted" aria-busy="true">
          Carregando estágio…
        </p>
      )}
      {existente.isError && (
        <div className="banner danger" role="alert">
          Não foi possível carregar o estágio.{' '}
          <button type="button" onClick={() => existente.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {alunosIndisponiveis && (
        <div className="banner danger" role="alert">
          Não foi possível buscar alunos. Tente novamente em instantes.
        </div>
      )}
      {erro && (
        <div className="banner danger" role="alert">
          {erro}
        </div>
      )}

      {(!editando || existente.data) && (
        <form className="panel aluno-form" onSubmit={onSubmit}>
          <fieldset
            className="aluno-form-fieldset"
            disabled={editando && existente.isLoading}
          >
            <div className="grid">
              {editando ? (
                <label>
                  Aluno
                  <input value={alunoRotulo} disabled readOnly />
                </label>
              ) : (
                <div className="busca-aluno-campo">
                  <label htmlFor="estagio-aluno">Aluno *</label>
                  <input
                    id="estagio-aluno"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={listaAberta}
                    aria-controls="estagio-aluno-lista"
                    placeholder="Nome ou GRR"
                    required={aluno == null}
                    value={aluno ? `${aluno.nome} — ${aluno.grr}` : termo}
                    onChange={(event) => {
                      setAluno(null)
                      setTermo(event.target.value)
                    }}
                  />
                  {listaAberta && (
                    <ul id="estagio-aluno-lista" className="combobox-sugestoes" role="listbox">
                      {sugestoes.map((item) => (
                        <li key={item.id} role="option">
                          <button
                            type="button"
                            onClick={() => {
                              setAluno(item)
                              setTermo('')
                            }}
                          >
                            {item.nome} — {item.grr}
                          </button>
                        </li>
                      ))}
                      {!buscaAluno.isFetching && sugestoes.length === 0 && (
                        <li className="muted">Nenhum aluno encontrado.</li>
                      )}
                    </ul>
                  )}
                  {aluno == null && (
                    <p className="muted caption">Digite pelo menos 2 caracteres para buscar.</p>
                  )}
                </div>
              )}
              <label>
                Empresa *
                <input
                  value={form.empresa}
                  onChange={(event) => setForm({ ...form, empresa: event.target.value })}
                  required
                  maxLength={200}
                />
              </label>
              <label>
                Supervisor *
                <input
                  value={form.supervisor}
                  onChange={(event) => setForm({ ...form, supervisor: event.target.value })}
                  required
                  maxLength={200}
                />
              </label>
              <label>
                Início *
                <input
                  type="date"
                  value={form.inicio}
                  onChange={(event) => setForm({ ...form, inicio: event.target.value })}
                  required
                />
              </label>
              <label>
                Fim *
                <input
                  type="date"
                  value={form.fim}
                  onChange={(event) => setForm({ ...form, fim: event.target.value })}
                  required
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={salvar.isPending || (!editando && !aluno)}
            >
              {salvar.isPending ? 'Salvando…' : 'Salvar'}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  )
}
