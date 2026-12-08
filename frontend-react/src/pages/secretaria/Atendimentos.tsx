import { FormEvent, useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { atendimentosApi } from '../../api/atendimentos'
import { ApiError } from '../../api/client'
import { useActions } from '../../hooks/useActions'
import type { Aluno } from '../../models/academico'

const LIMITE_MB = 10
const LIMITE_BYTES = LIMITE_MB * 1024 * 1024

const vazio = {
  categoriaId: '',
  assunto: '',
  resposta: '',
}

export function Atendimentos() {
  const [form, setForm] = useState(vazio)
  const [termo, setTermo] = useState('')
  const [termoDebounced, setTermoDebounced] = useState('')
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [anexo, setAnexo] = useState<File | null>(null)
  const [erroArquivo, setErroArquivo] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setTermoDebounced(termo.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [termo])

  const categorias = useQuery({
    queryKey: ['atendimentos', 'categorias'],
    queryFn: atendimentosApi.categorias,
    staleTime: 5 * 60 * 1000,
  })
  const colecao = useActions(categorias.data?._links)
  const forbidden = categorias.isError && categorias.error instanceof ApiError && categorias.error.status === 403

  const buscaAluno = useQuery({
    queryKey: ['alunos', 'atendimento', termoDebounced],
    queryFn: () => academicoApi.listarAlunos(undefined, termoDebounced, 0, 8),
    enabled: (colecao.can('registrar') || Boolean(categorias.data)) && termoDebounced.length >= 2 && aluno == null,
  })

  const sugestoes = buscaAluno.data?.content ?? []
  const listaAberta =
    aluno == null &&
    termoDebounced.length >= 2 &&
    (buscaAluno.isFetching || buscaAluno.isSuccess || buscaAluno.isError)
  const categoriaSelecionada = categorias.data?.content.find((item) => item.id === form.categoriaId)

  const registrar = useMutation({
    mutationFn: () =>
      atendimentosApi.registrar({
        alunoId: aluno?.id ?? '',
        categoriaId: form.categoriaId,
        assunto: form.assunto,
        resposta: form.resposta,
        anexo,
      }),
    onSuccess: () => {
      setForm(vazio)
      setTermo('')
      setTermoDebounced('')
      setAluno(null)
      setAnexo(null)
      setErroArquivo(null)
      setSucesso('Atendimento registrado')
    },
  })

  function onArquivo(file: File | null) {
    setErroArquivo(null)
    if (!file) {
      setAnexo(null)
      return
    }
    if (file.size > LIMITE_BYTES) {
      setAnexo(null)
      setErroArquivo('Arquivo excede 10 MB')
      return
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setAnexo(null)
      setErroArquivo('Envie um PDF de até 10 MB.')
      return
    }
    setAnexo(file)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSucesso(null)
    registrar.mutate()
  }

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Registrar atendimento</h1>
          <p className="muted">
            Use esta tela para registrar o atendimento presencial. O aluno recebe o resumo e confirma a
            ciência depois, em Meus atendimentos.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para registrar atendimentos.
        </p>
      )}
      {categorias.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar as categorias.{' '}
          <button type="button" onClick={() => categorias.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {sucesso && (
        <div className="banner" role="status">
          {sucesso}
        </div>
      )}
      {registrar.isError && (
        <div className="banner danger" role="alert">
          {registrar.error instanceof ApiError ? registrar.error.message : 'Falha ao registrar o atendimento.'}
        </div>
      )}

      {colecao.can('registrar') && (
        <form className="panel atendimento-form" onSubmit={onSubmit}>
          <div className="atendimento-dupla">
            <div className="atendimento-aluno-campo busca-aluno-campo">
              <label htmlFor="atendimento-aluno">Aluno</label>
              <input
                id="atendimento-aluno"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={listaAberta}
                aria-controls="atendimento-aluno-lista"
                placeholder="Nome ou GRR"
                required={aluno == null}
                value={aluno ? `${aluno.nome} — ${aluno.grr}` : termo}
                onChange={(event) => {
                  setAluno(null)
                  setTermo(event.target.value)
                }}
              />
              {listaAberta && (
                <ul id="atendimento-aluno-lista" className="combobox-sugestoes" role="listbox">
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
                  {!buscaAluno.isFetching && sugestoes.length === 0 && termoDebounced.length >= 2 && (
                    <li className="muted">Nenhum aluno encontrado.</li>
                  )}
                </ul>
              )}
              {aluno == null && <p className="muted caption">Digite pelo menos 2 caracteres para buscar.</p>}
            </div>
            <label>
              Categoria
              <select
                required
                value={form.categoriaId}
                onChange={(event) => setForm({ ...form, categoriaId: event.target.value })}
              >
                <option value="">Selecione</option>
                {(categorias.data?.content ?? []).map((categoria) => (
                  <option key={categoria.id} value={categoria.id}>
                    {categoria.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Assunto
            <input
              required
              maxLength={200}
              value={form.assunto}
              onChange={(event) => setForm({ ...form, assunto: event.target.value })}
            />
          </label>
          <label>
            Resposta
            <textarea
              required
              rows={5}
              value={form.resposta}
              onChange={(event) => setForm({ ...form, resposta: event.target.value })}
            />
          </label>
          <aside className="atendimento-preview" aria-live="polite">
            <h2>Preview da notificação</h2>
            <p>
              <strong>{aluno?.nome ?? 'Aluno'}</strong>
              {categoriaSelecionada ? ` · ${categoriaSelecionada.nome}` : ''}
            </p>
            <p>{form.assunto || 'Assunto'}</p>
            <p>{form.resposta || 'A resposta aparecerá aqui.'}</p>
            <p className="muted">Este e-mail será enviado ao aluno ao confirmar</p>
          </aside>
          <div className="arquivo-campo">
            <span className="arquivo-campo-rotulo">Anexo (PDF, até 10 MB)</span>
            <label className="arquivo-picker">
              <input
                type="file"
                className="sr-only"
                accept="application/pdf,.pdf"
                onChange={(event) => onArquivo(event.target.files?.[0] ?? null)}
              />
              <span className="arquivo-picker-btn">Escolher arquivo</span>
            </label>
            <span className={`arquivo-nome${anexo ? '' : ' muted'}`}>
              {anexo ? anexo.name : 'Nenhum arquivo selecionado.'}
            </span>
          </div>
          {erroArquivo && (
            <p className="field-error" role="alert">
              {erroArquivo}
            </p>
          )}
          <button type="submit" disabled={registrar.isPending || !aluno || Boolean(erroArquivo)}>
            {registrar.isPending ? 'Registrando…' : 'Registrar'}
          </button>
        </form>
      )}
    </section>
  )
}
