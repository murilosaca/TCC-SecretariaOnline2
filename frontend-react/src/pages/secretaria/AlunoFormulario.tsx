import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import type { AlunoSituacao } from '../../models/academico'

const situacoes: AlunoSituacao[] = ['MATRICULADO', 'TRANCADO', 'FORMANDO', 'EGRESSO', 'DESLIGADO']
const vazio = {
  nome: '',
  nomeSocial: '',
  grr: '',
  emailInstitucional: '',
  emailPessoal: '',
  telefone: '',
  idCurso: '',
  situacao: 'MATRICULADO' as AlunoSituacao,
}

export function AlunoFormulario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const editando = Boolean(id)
  const [form, setForm] = useState(vazio)
  const [erro, setErro] = useState<string | null>(null)

  const cursos = useQuery({
    queryKey: ['cursos', 'aluno-form'],
    queryFn: () => academicoApi.listarCursos(0, 100),
  })
  const existente = useQuery({
    queryKey: ['alunos', id],
    queryFn: () => academicoApi.obterAluno(id ?? ''),
    enabled: editando,
  })

  useEffect(() => {
    if (!existente.data) {
      return
    }
    setForm({
      nome: existente.data.nome,
      nomeSocial: existente.data.nomeSocial ?? '',
      grr: existente.data.grr,
      emailInstitucional: existente.data.emailInstitucional,
      emailPessoal: existente.data.emailPessoal ?? '',
      telefone: existente.data.telefone ?? '',
      idCurso: existente.data.idCurso,
      situacao: existente.data.situacao,
    })
  }, [existente.data])

  const salvar = useMutation({
    mutationFn: () => (editando ? academicoApi.atualizarAluno(id!, form) : academicoApi.criarAluno(form)),
    onSuccess: () => navigate('/secretaria/alunos', { replace: true }),
    onError: (error) => {
      setErro(error instanceof ApiError ? error.message : 'Falha ao salvar o aluno. Confira o GRR e o e-mail.')
    },
  })

  const cursosIndisponiveis = cursos.isError
  const grrInvalido = Boolean(erro?.toLowerCase().includes('grr'))

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    salvar.mutate()
  }

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <Link to="/secretaria/alunos" className="ghost-link">
            ← Alunos
          </Link>
          <h1>{editando ? 'Editar aluno' : 'Novo aluno'}</h1>
          <p className="muted">
            {editando
              ? 'Atualize os dados acadêmicos do aluno. A senha de acesso não é exibida para a secretaria.'
              : 'Cadastre o aluno com GRR e e-mail institucional. A senha de acesso não é definida nesta tela.'}
          </p>
        </div>
      </header>

      {existente.isLoading && editando && (
        <p className="muted" aria-busy="true">
          Carregando aluno…
        </p>
      )}
      {existente.isError && (
        <div className="banner danger" role="alert">
          Não foi possível carregar o aluno.{' '}
          <button type="button" onClick={() => existente.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {cursosIndisponiveis && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os cursos. Sem eles o cadastro de alunos fica indisponível.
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
            disabled={cursosIndisponiveis || (editando && existente.isLoading)}
          >
            <div className="grid">
              <label>
                Nome *
                <input
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  required
                />
              </label>
              <label>
                Nome social
                <input
                  value={form.nomeSocial}
                  onChange={(e) => setForm({ ...form, nomeSocial: e.target.value })}
                />
              </label>
              <label>
                GRR *
                <input
                  value={form.grr}
                  onChange={(e) => setForm({ ...form, grr: e.target.value })}
                  placeholder="GRR20241234"
                  aria-invalid={grrInvalido || undefined}
                  required
                />
              </label>
              <label>
                E-mail institucional *
                <input
                  value={form.emailInstitucional}
                  onChange={(e) => setForm({ ...form, emailInstitucional: e.target.value })}
                  required
                />
              </label>
              <label>
                E-mail pessoal
                <input
                  value={form.emailPessoal}
                  onChange={(e) => setForm({ ...form, emailPessoal: e.target.value })}
                />
              </label>
              <label>
                Telefone
                <input
                  value={form.telefone}
                  onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                />
              </label>
              <label>
                Curso *
                <select
                  value={form.idCurso}
                  onChange={(e) => setForm({ ...form, idCurso: e.target.value })}
                  required
                >
                  <option value="">Selecione</option>
                  {cursos.data?.content.map((curso) => (
                    <option key={curso.id} value={curso.id}>
                      {curso.sigla} — {curso.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Situação
                <select
                  value={form.situacao}
                  onChange={(e) => setForm({ ...form, situacao: e.target.value as AlunoSituacao })}
                >
                  {situacoes.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" disabled={salvar.isPending || cursosIndisponiveis}>
              {salvar.isPending ? 'Salvando…' : 'Salvar'}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  )
}
