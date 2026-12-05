import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { solicitacoesApi } from '../../api/solicitacoes'
import { useAuth } from '../../auth/AuthContext'
import { DynamicForm } from '../../components/DynamicForm'
import { useActions } from '../../hooks/useActions'
import { fieldsFromSchema, validateAgainstSchema } from '../../lib/formSchema'
import type { Aluno } from '../../models/academico'
import type { RequestType } from '../../models/solicitacao'

export function NovaSolicitacao() {
  const navigate = useNavigate()
  const { links } = useAuth()
  const menu = useActions(links)
  const interna = menu.can('nova-interna')
  const [passo, setPasso] = useState(1)
  const [tipoCodigo, setTipoCodigo] = useState<string | null>(null)
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [termoAluno, setTermoAluno] = useState('')
  const [termoDebounced, setTermoDebounced] = useState('')
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [erroArquivo, setErroArquivo] = useState<string | null>(null)

  const tipos = useQuery({
    queryKey: ['request-types'],
    queryFn: () => solicitacoesApi.listarTipos(),
  })

  const publicados = useMemo(
    () => (tipos.data?.content ?? []).filter((tipo) => tipo.status !== 'DRAFT'),
    [tipos.data],
  )
  const tipoSelecionado = useMemo(
    () => publicados.find((tipo) => tipo.codigo === tipoCodigo) ?? null,
    [publicados, tipoCodigo],
  )
  const fields = fieldsFromSchema(tipoSelecionado?.formSchema).map((field) =>
    field.name === 'declaracao' ? { ...field, title: 'Solicitação' } : field,
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setTermoDebounced(termoAluno.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [termoAluno])

  const buscaAluno = useQuery({
    queryKey: ['alunos', 'interna', termoDebounced],
    queryFn: () => academicoApi.listarAlunos(undefined, termoDebounced, 0, 8),
    enabled: interna && termoDebounced.length >= 2 && aluno == null,
  })
  const sugestoesAluno = buscaAluno.data?.content ?? []
  const listaAlunoAberta =
    interna &&
    aluno == null &&
    termoDebounced.length >= 2 &&
    (buscaAluno.isFetching || buscaAluno.isSuccess || buscaAluno.isError)

  const criar = useMutation({
    mutationFn: async () => {
      const titular = interna ? aluno?.id : undefined
      if (!arquivo || !tipoCodigo) {
        return solicitacoesApi.criar(tipoCodigo as string, values, titular)
      }
      const hash = await sha256Hex(await arquivo.arrayBuffer())
      const form = new FormData()
      form.append(
        'solicitacao',
        new Blob([JSON.stringify({ tipoCodigo, payload: values, onBehalfOf: titular })], {
          type: 'application/json',
        }),
      )
      form.append('anexo', arquivo)
      form.append('sha256', hash)
      return solicitacoesApi.criarComAnexo(form)
    },
    onSuccess: (criada) => navigate(`/solicitacoes/${criada.id}`, { replace: true }),
  })

  function aoArquivo(file: File | undefined) {
    if (!file) {
      setArquivo(null)
      setErroArquivo(null)
      return
    }
    const pdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    if (!pdf) {
      setArquivo(null)
      setErroArquivo('O anexo deve ser um PDF.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setArquivo(null)
      setErroArquivo('O arquivo excede o tamanho máximo de 10 MB.')
      return
    }
    setErroArquivo(null)
    setArquivo(file)
  }

  function escolherTipo(tipo: RequestType) {
    if (interna && aluno == null) {
      return
    }
    setTipoCodigo(tipo.codigo)
    setValues({})
    setErrors({})
    setPasso(2)
  }

  const podeEscolherTipo = !interna || aluno != null

  function continuarFormulario() {
    if (!tipoSelecionado) {
      return
    }
    const atuais = validateAgainstSchema(tipoSelecionado.formSchema, values)
    setErrors(atuais)
    if (Object.keys(atuais).length === 0) {
      setPasso(3)
    }
  }

  return (
    <section className="page wizard">
      <p>
        <Link to="/solicitacoes" className="ghost-link">
          ← Solicitações
        </Link>
      </p>
      <header className="page-head">
        <div>
          <h1>Nova solicitação</h1>
          <p className="muted">Escolha o tipo, preencha o formulário e revise antes de confirmar.</p>
        </div>
      </header>

      <ol className="stepper" aria-label="Passos do wizard">
        <li aria-current={passo === 1 ? 'step' : undefined} className={passo === 1 ? 'atual' : undefined}>
          1. Tipo
        </li>
        <li aria-current={passo === 2 ? 'step' : undefined} className={passo === 2 ? 'atual' : undefined}>
          2. Formulário
        </li>
        <li aria-current={passo === 3 ? 'step' : undefined} className={passo === 3 ? 'atual' : undefined}>
          3. Revisar
        </li>
      </ol>

      {tipos.isError && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os tipos.{' '}
          <button type="button" onClick={() => tipos.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {criar.isError && (
        <div className="banner danger" role="alert">
          {criar.error instanceof ApiError ? criar.error.message : 'Falha ao abrir a solicitação.'}
        </div>
      )}

      {passo === 1 && (
        <div>
          {interna && (
            <div className="panel busca-aluno-panel">
              <div className="busca-aluno-campo">
                <label htmlFor="em-nome-de">Em nome de</label>
                <input
                  id="em-nome-de"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={listaAlunoAberta}
                  aria-controls="em-nome-de-lista"
                  placeholder="Nome ou GRR"
                  value={aluno ? `${aluno.nome} — ${aluno.grr}` : termoAluno}
                  onChange={(event) => {
                    setAluno(null)
                    setTermoAluno(event.target.value)
                  }}
                />
                {listaAlunoAberta && (
                  <ul id="em-nome-de-lista" className="combobox-sugestoes" role="listbox">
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
                  <p className="muted caption">
                    Digite pelo menos 2 caracteres para buscar. Selecione o aluno antes de escolher o tipo.
                  </p>
                )}
              </div>
            </div>
          )}
          {tipos.isLoading && <p className="muted">Carregando tipos…</p>}
          {tipos.data && publicados.length === 0 && (
            <p className="empty">Nenhum tipo de solicitação disponível para você.</p>
          )}
          <div className={`cards${podeEscolherTipo ? '' : ' cards-bloqueados'}`} aria-disabled={!podeEscolherTipo}>
            {publicados.map((tipo) => (
              <button
                key={tipo.id}
                type="button"
                className="card tipo-card"
                disabled={!podeEscolherTipo}
                onClick={() => escolherTipo(tipo)}
              >
                <h2>{tipo.nome}</h2>
                <p>{tipo.descricao ?? 'Sem descrição.'}</p>
                <p className="muted">Prazo: {tipo.prazoDias} dias</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {passo === 2 && tipoSelecionado && (
        <div className="panel">
          <h2>{tipoSelecionado.nome}</h2>
          <DynamicForm
            fields={fields}
            values={values}
            errors={errors}
            onChange={(name, value) => setValues((atual) => ({ ...atual, [name]: value }))}
          />
          <label>
            Anexo PDF
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => aoArquivo(event.target.files?.[0])}
            />
          </label>
          {erroArquivo && (
            <p className="field-error" role="alert">
              {erroArquivo}
            </p>
          )}
          {arquivo && <p className="muted">{arquivo.name}</p>}
          <div className="wizard-actions">
            <button type="button" className="ghost" onClick={() => setPasso(1)}>
              Voltar
            </button>
            <button type="button" onClick={continuarFormulario}>
              Continuar
            </button>
          </div>
        </div>
      )}

      {passo === 3 && tipoSelecionado && (
        <div className="panel">
          <h2>Revisar</h2>
          <p>
            <strong>Tipo:</strong> {tipoSelecionado.nome}
          </p>
          <dl className="resumo">
            {fields.map((field) => (
              <div key={field.name}>
                <dt>{field.title}</dt>
                <dd>{formatar(values[field.name])}</dd>
              </div>
            ))}
          </dl>
          {arquivo && (
            <p>
              <strong>Anexo:</strong> {arquivo.name}
            </p>
          )}
          <div className="wizard-actions">
            <button type="button" className="ghost" onClick={() => setPasso(2)}>
              Voltar
            </button>
            <button
              type="button"
              disabled={criar.isPending || (interna && aluno == null)}
              onClick={() => criar.mutate()}
            >
              {criar.isPending ? 'Confirmando…' : 'Confirmar'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function formatar(valor: unknown): string {
  if (valor === undefined || valor === null || valor === '') {
    return '—'
  }
  if (typeof valor === 'boolean') {
    return valor ? 'Sim' : 'Não'
  }
  return String(valor)
}
