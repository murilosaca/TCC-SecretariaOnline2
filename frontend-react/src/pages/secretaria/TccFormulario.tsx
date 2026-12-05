import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { iamApi } from '../../api/admin'
import { ApiError } from '../../api/client'
import { tccsApi } from '../../api/tccs'
import { UsuarioPicker } from '../../components/UsuarioPicker'
import type { Aluno } from '../../models/academico'
import type { UsuarioOpcao } from '../../models/iam'

const vazio = {
  titulo: '',
  dataDefesa: '',
  dataEntrega: '',
  bancaIds: [] as string[],
  bancaRotulos: {} as Record<string, string>,
}

export function TccFormulario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const editando = Boolean(id)
  const [form, setForm] = useState(vazio)
  const [termoAluno, setTermoAluno] = useState('')
  const [termoAlunoDebounced, setTermoAlunoDebounced] = useState('')
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [alunoRotulo, setAlunoRotulo] = useState('')
  const [termoOrientador, setTermoOrientador] = useState('')
  const [termoOrientadorDebounced, setTermoOrientadorDebounced] = useState('')
  const [orientador, setOrientador] = useState<UsuarioOpcao | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setTermoAlunoDebounced(termoAluno.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [termoAluno])

  useEffect(() => {
    const timer = window.setTimeout(() => setTermoOrientadorDebounced(termoOrientador.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [termoOrientador])

  const existente = useQuery({
    queryKey: ['tccs', id],
    queryFn: () => tccsApi.obter(id ?? ''),
    enabled: editando,
  })

  const buscaAluno = useQuery({
    queryKey: ['alunos', 'tcc-form', termoAlunoDebounced],
    queryFn: () => academicoApi.listarAlunos(undefined, termoAlunoDebounced, 0, 8),
    enabled: !editando && termoAlunoDebounced.length >= 2 && aluno == null,
  })

  const buscaOrientador = useQuery({
    queryKey: ['iam-usuarios', 'tcc-orientador', termoOrientadorDebounced],
    queryFn: () => iamApi.buscarUsuarios(termoOrientadorDebounced, 0, 8),
    enabled: termoOrientadorDebounced.length >= 2 && orientador == null,
  })

  useEffect(() => {
    if (!existente.data) {
      return
    }
    const membroOrientador = existente.data.membros.find((m) => m.papel === 'ORIENTADOR')
    const banca = existente.data.membros.filter((m) => m.papel !== 'ORIENTADOR')
    setForm({
      titulo: existente.data.titulo,
      dataDefesa: existente.data.dataDefesa.slice(0, 10),
      dataEntrega: existente.data.dataEntrega.slice(0, 10),
      bancaIds: banca.map((m) => m.idUsuario),
      bancaRotulos: Object.fromEntries(banca.map((m) => [m.idUsuario, m.rotulo ?? m.idUsuario])),
    })
    setAlunoRotulo(existente.data.alunoNome ?? 'Aluno do TCC')
    if (membroOrientador) {
      setOrientador({
        id: membroOrientador.idUsuario,
        nome: membroOrientador.rotulo || existente.data.orientadorRotulo || 'Orientador',
        emailInstitucional: '',
      })
    }
  }, [existente.data])

  const sugestoesAluno = buscaAluno.data?.content ?? []
  const listaAlunoAberta =
    !editando &&
    aluno == null &&
    termoAlunoDebounced.length >= 2 &&
    (buscaAluno.isFetching || buscaAluno.isSuccess || buscaAluno.isError)

  const sugestoesOrientador = buscaOrientador.data?.content ?? []
  const listaOrientadorAberta =
    orientador == null &&
    termoOrientadorDebounced.length >= 2 &&
    (buscaOrientador.isFetching || buscaOrientador.isSuccess || buscaOrientador.isError)

  const salvar = useMutation({
    mutationFn: () => {
      if (!orientador) {
        throw new ApiError(422, 'Selecione o orientador.')
      }
      const alunoId = editando ? existente.data!.idAluno : (aluno?.id ?? '')
      const membros = [
        { idUsuario: orientador.id, papel: 'ORIENTADOR' },
        ...form.bancaIds
          .filter((membroId) => membroId !== orientador.id)
          .map((membroId) => ({ idUsuario: membroId, papel: 'BANCA' })),
      ]
      const body = {
        alunoId,
        titulo: form.titulo,
        dataDefesa: form.dataDefesa,
        dataEntrega: form.dataEntrega,
        membros,
      }
      return editando ? tccsApi.atualizar(id!, body) : tccsApi.criar(body)
    },
    onSuccess: () => navigate('/secretaria/tccs', { replace: true }),
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao salvar o TCC.')
    },
  })

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    salvar.mutate()
  }

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <Link to="/secretaria/tccs" className="ghost-link">
            ← TCCs
          </Link>
          <h1>{editando ? 'Editar TCC' : 'Novo TCC'}</h1>
          <p className="muted">
            {editando
              ? 'Atualize título, prazos, orientador e banca do trabalho.'
              : 'Registre o TCC do aluno, com orientador e demais membros da banca.'}
          </p>
        </div>
      </header>

      {existente.isLoading && editando && (
        <p className="muted" aria-busy="true">
          Carregando TCC…
        </p>
      )}
      {existente.isError && (
        <div className="banner danger" role="alert">
          Não foi possível carregar o TCC.{' '}
          <button type="button" onClick={() => existente.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {erro && (
        <div className="banner danger" role="alert">
          {erro}
        </div>
      )}

      {(!editando || existente.data) && (
        <form className="panel aluno-form" onSubmit={onSubmit}>
          <fieldset className="aluno-form-fieldset" disabled={editando && existente.isLoading}>
            <div className="grid">
              {editando ? (
                <label>
                  Aluno
                  <input value={alunoRotulo} disabled readOnly />
                </label>
              ) : (
                <div className="busca-aluno-campo">
                  <label htmlFor="tcc-aluno">Aluno *</label>
                  <input
                    id="tcc-aluno"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={listaAlunoAberta}
                    aria-controls="tcc-aluno-lista"
                    placeholder="Nome ou GRR"
                    required={aluno == null}
                    value={aluno ? `${aluno.nome} — ${aluno.grr}` : termoAluno}
                    onChange={(event) => {
                      setAluno(null)
                      setTermoAluno(event.target.value)
                    }}
                  />
                  {listaAlunoAberta && (
                    <ul id="tcc-aluno-lista" className="combobox-sugestoes" role="listbox">
                      {sugestoesAluno.map((item) => (
                        <li key={item.id} role="option">
                          <button
                            type="button"
                            onClick={() => {
                              setAluno(item)
                              setTermoAluno('')
                            }}
                          >
                            {item.nome} — {item.grr}
                          </button>
                        </li>
                      ))}
                      {!buscaAluno.isFetching && sugestoesAluno.length === 0 && (
                        <li className="muted">Nenhum aluno encontrado.</li>
                      )}
                    </ul>
                  )}
                  {aluno == null && (
                    <p className="muted caption">Digite pelo menos 2 caracteres para buscar.</p>
                  )}
                </div>
              )}

              <div className="busca-aluno-campo">
                <label htmlFor="tcc-orientador">Orientador *</label>
                <input
                  id="tcc-orientador"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={listaOrientadorAberta}
                  aria-controls="tcc-orientador-lista"
                  placeholder="Nome, e-mail ou GRR"
                  required={orientador == null}
                  value={
                    orientador
                      ? orientador.emailInstitucional
                        ? `${orientador.nome} — ${orientador.emailInstitucional}`
                        : orientador.nome
                      : termoOrientador
                  }
                  onChange={(event) => {
                    setOrientador(null)
                    setTermoOrientador(event.target.value)
                  }}
                />
                {listaOrientadorAberta && (
                  <ul id="tcc-orientador-lista" className="combobox-sugestoes" role="listbox">
                    {sugestoesOrientador.map((item) => (
                      <li key={item.id} role="option">
                        <button
                          type="button"
                          onClick={() => {
                            setOrientador(item)
                            setTermoOrientador('')
                            setForm((atual) => ({
                              ...atual,
                              bancaIds: atual.bancaIds.filter((membroId) => membroId !== item.id),
                            }))
                          }}
                        >
                          {item.nome} — {item.emailInstitucional}
                          {item.grr ? ` — ${item.grr}` : ''}
                        </button>
                      </li>
                    ))}
                    {!buscaOrientador.isFetching && sugestoesOrientador.length === 0 && (
                      <li className="muted">Nenhum orientador encontrado.</li>
                    )}
                  </ul>
                )}
                {orientador == null && (
                  <p className="muted caption">Digite pelo menos 2 caracteres para buscar.</p>
                )}
              </div>

              <label>
                Título *
                <input
                  value={form.titulo}
                  onChange={(event) => setForm({ ...form, titulo: event.target.value })}
                  required
                  minLength={3}
                  maxLength={200}
                />
              </label>
              <label>
                Limite de entrega *
                <input
                  type="date"
                  value={form.dataEntrega}
                  onChange={(event) => setForm({ ...form, dataEntrega: event.target.value })}
                  required
                />
              </label>
              <label>
                Data da defesa *
                <input
                  type="date"
                  value={form.dataDefesa}
                  onChange={(event) => setForm({ ...form, dataDefesa: event.target.value })}
                  required
                />
              </label>
            </div>

            <UsuarioPicker
              multiple
              label="Demais membros da banca"
              values={form.bancaIds}
              selectedLabels={form.bancaRotulos}
              onChange={(ids, labels) =>
                setForm((atual) => ({
                  ...atual,
                  bancaIds: ids.filter((membroId) => membroId !== orientador?.id),
                  bancaRotulos: labels,
                }))
              }
            />

            <button
              type="submit"
              disabled={salvar.isPending || (!editando && !aluno) || !orientador}
            >
              {salvar.isPending ? 'Salvando…' : 'Salvar'}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  )
}
