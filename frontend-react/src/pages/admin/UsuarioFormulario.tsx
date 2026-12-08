import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { adminApi } from '../../api/admin'
import { ApiError } from '../../api/client'

const vazio = { nome: '', emailInstitucional: '', emailPessoal: '', grr: '' }

export function UsuarioFormulario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const editando = Boolean(id)
  const [form, setForm] = useState(vazio)
  const [erro, setErro] = useState<string | null>(null)

  const existente = useQuery({
    queryKey: ['admin-usuarios', id],
    queryFn: () => adminApi.obterUsuario(id ?? ''),
    enabled: editando,
  })

  useEffect(() => {
    if (!existente.data) {
      return
    }
    setForm({
      nome: existente.data.nome,
      emailInstitucional: existente.data.emailInstitucional,
      emailPessoal: existente.data.emailPessoal ?? '',
      grr: existente.data.grr ?? '',
    })
  }, [existente.data])

  const salvar = useMutation({
    mutationFn: () => {
      const body = {
        nome: form.nome,
        emailInstitucional: form.emailInstitucional,
        emailPessoal: form.emailPessoal || null,
        grr: form.grr || null,
      }
      return editando ? adminApi.atualizarUsuario(id!, body) : adminApi.criarUsuario(body)
    },
    onSuccess: () =>
      navigate('/admin/usuarios', {
        replace: true,
        state: {
          info: editando
            ? 'Usuário atualizado.'
            : 'Usuário criado. Um e-mail com link para definir a senha foi enviado.',
        },
      }),
    onError: (falha) => {
      setErro(falha instanceof ApiError ? falha.message : 'Falha ao salvar o usuário.')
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
          <Link to="/admin/usuarios" className="ghost-link">
            ← Usuários
          </Link>
          <h1>{editando ? 'Editar usuário' : 'Novo usuário'}</h1>
          <p className="muted">
            {editando
              ? 'Atualize os dados cadastrais. A senha continua sendo definida pelo próprio usuário.'
              : 'Informe os dados básicos. O sistema envia um link para a pessoa criar a própria senha.'}
          </p>
        </div>
      </header>

      {existente.isLoading && editando && (
        <p className="muted" aria-busy="true">
          Carregando usuário…
        </p>
      )}
      {existente.isError && (
        <div className="banner danger" role="alert">
          Não foi possível carregar o usuário.{' '}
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
        <form className="panel" onSubmit={onSubmit}>
          <div className="grid">
            <label>
              Nome
              <input
                value={form.nome}
                onChange={(event) => setForm({ ...form, nome: event.target.value })}
                required
                maxLength={200}
              />
            </label>
            <label>
              E-mail institucional
              <input
                type="email"
                value={form.emailInstitucional}
                onChange={(event) => setForm({ ...form, emailInstitucional: event.target.value })}
                required
              />
            </label>
            <label>
              E-mail pessoal
              <input
                type="email"
                value={form.emailPessoal}
                onChange={(event) => setForm({ ...form, emailPessoal: event.target.value })}
              />
            </label>
            <label>
              GRR
              <input
                value={form.grr}
                onChange={(event) => setForm({ ...form, grr: event.target.value })}
                placeholder="GRR + 8 dígitos"
              />
            </label>
          </div>
          <div className="action-bar">
            <Link to="/admin/usuarios" className="button-link ghost">
              Cancelar
            </Link>
            <button type="submit" disabled={salvar.isPending || (editando && existente.isLoading)}>
              {salvar.isPending ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
