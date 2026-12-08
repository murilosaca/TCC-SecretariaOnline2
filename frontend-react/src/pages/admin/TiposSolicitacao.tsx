import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { erroJson, schemaDe, tiposSolicitacaoApi, type TipoEditor } from '../../api/tiposSolicitacao'
import { useActions } from '../../hooks/useActions'
import { fieldsFromSchema } from '../../lib/formSchema'

const FORM_VAZIO = '{\n  "type": "object",\n  "properties": {}\n}'
const FLUXO_VAZIO =
  '{\n  "initial": "EM_ANALISE",\n  "states": {\n    "EM_ANALISE": { "on": { "DEFER": "DELIBERADA" } },\n    "DELIBERADA": { "on": {} }\n  }\n}'

const ROTULO_STATUS: Record<string, string> = {
  DRAFT: 'Rascunho',
  PUBLISHED: 'Publicado',
}

export function TiposSolicitacao() {
  const client = useQueryClient()
  const [busca, setBusca] = useState('')
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [formSchema, setFormSchema] = useState(FORM_VAZIO)
  const [workflowJson, setWorkflowJson] = useState(FLUXO_VAZIO)
  const [criarAberto, setCriarAberto] = useState(false)
  const [confirmar, setConfirmar] = useState<TipoEditor | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  const lista = useQuery({
    queryKey: ['admin-tipos-solicitacao'],
    queryFn: () => tiposSolicitacaoApi.listar(),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  const tipo = lista.data?.content.find((item) => item.id === selecionado) ?? null
  const actions = useActions(tipo?._links)
  const erroForm = erroJson(formSchema)
  const erroFluxo = erroJson(workflowJson)
  const preview = useMemo(() => schemaDe(formSchema), [formSchema])
  const grafo = useMemo(() => nosDoFluxo(workflowJson), [workflowJson])
  const jsonInvalido = Boolean(erroForm || erroFluxo)

  const filtrados = useMemo(() => {
    const itens = lista.data?.content ?? []
    const termo = busca.trim().toLowerCase()
    if (!termo) return itens
    return itens.filter(
      (item) =>
        item.nome.toLowerCase().includes(termo) ||
        item.codigo.toLowerCase().includes(termo) ||
        (item.descricao ?? '').toLowerCase().includes(termo),
    )
  }, [lista.data, busca])

  useEffect(() => {
    if (selecionado || !lista.data?.content[0]) return
    carregar(lista.data.content[0])
  }, [lista.data, selecionado])

  useEffect(() => {
    if (!criarAberto && !confirmar) return
    function fechar(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (confirmar) setConfirmar(null)
      else setCriarAberto(false)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [criarAberto, confirmar])

  const publicar = useMutation({
    mutationFn: () => tiposSolicitacaoApi.publicar(tipo!.id, formSchema, workflowJson),
    onSuccess: (salvo) => {
      setErroAcao(null)
      setInfo(`Tipo “${salvo.nome}” publicado (v${salvo.versao}).`)
      client.invalidateQueries({ queryKey: ['admin-tipos-solicitacao'] })
    },
    onError: (error) => {
      setErroAcao(error instanceof ApiError ? error.message : 'Não foi possível publicar o tipo.')
    },
  })

  const salvarRascunho = useMutation({
    mutationFn: () =>
      tiposSolicitacaoApi.salvarRascunho(tipo!.id, {
        nome: tipo?.nome,
        descricao: tipo?.descricao ?? undefined,
        prazoDias: tipo?.prazoDias,
        formSchema,
        workflowJson,
      }),
    onSuccess: (salvo) => {
      setErroAcao(null)
      setInfo(`Rascunho de “${salvo.nome}” salvo.`)
      client.invalidateQueries({ queryKey: ['admin-tipos-solicitacao'] })
    },
    onError: (error) => {
      setErroAcao(error instanceof ApiError ? error.message : 'Não foi possível salvar o rascunho.')
    },
  })

  const excluir = useMutation({
    mutationFn: (path: string) => tiposSolicitacaoApi.excluir(path),
    onSuccess: () => {
      setConfirmar(null)
      setSelecionado(null)
      setErroAcao(null)
      setInfo('Tipo excluído.')
      client.invalidateQueries({ queryKey: ['admin-tipos-solicitacao'] })
    },
    onError: (error) => {
      setErroAcao(error instanceof ApiError ? error.message : 'Não foi possível excluir o tipo.')
    },
  })

  function carregar(item: TipoEditor) {
    setSelecionado(item.id)
    setFormSchema(JSON.stringify(item.formSchema, null, 2))
    setWorkflowJson(JSON.stringify(item.workflowJson, null, 2))
    setInfo(null)
    setErroAcao(null)
  }

  return (
    <section className="page" aria-labelledby="tipos-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="tipos-titulo">Tipos de solicitação</h1>
            {colecao.can('criar') && (
              <button
                type="button"
                onClick={() => {
                  setErroAcao(null)
                  setCriarAberto(true)
                }}
              >
                Novo tipo
              </button>
            )}
          </div>
          <p className="muted">
            Configure formulário (`form_schema`) e fluxo (`workflow_json`) do motor genérico. O
            preview e o grafo acompanham o texto — sem novo GET a cada tecla. Publicar cria versão
            imutável.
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
          Você não tem permissão para gerenciar tipos de solicitação.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os tipos.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {!forbidden && (
        <div className="editor-3 tipos-layout">
          <aside className="tipos-pane" aria-labelledby="tipos-lista-titulo">
            <h2 id="tipos-lista-titulo" className="section-title">
              Tipos
            </h2>
            <label htmlFor="tipo-busca" className="tipos-busca">
              Buscar
              <input
                id="tipo-busca"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Nome ou código"
              />
            </label>
            {lista.isLoading && (
              <p className="muted" aria-busy="true">
                Carregando…
              </p>
            )}
            {!lista.isLoading && filtrados.length === 0 && (
              <p className="empty">
                {busca.trim() ? `Nenhum tipo para “${busca.trim()}”.` : 'Nenhum tipo cadastrado.'}
              </p>
            )}
            {filtrados.length > 0 && (
              <ul className="tipos-list">
                {filtrados.map((item) => {
                  const ativo = item.id === selecionado
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={ativo ? 'tipos-list-item is-active' : 'tipos-list-item'}
                        aria-current={ativo ? 'true' : undefined}
                        onClick={() => carregar(item)}
                      >
                        <span className="tipos-list-row">
                          <strong>{item.nome}</strong>
                          <span className={badgeStatus(item.status)}>
                            {ROTULO_STATUS[item.status] ?? item.status}
                          </span>
                        </span>
                        <span className="muted caption">
                          {item.codigo}
                          {item.versao ? ` · v${item.versao}` : ''}
                          {item.prazoDias ? ` · ${item.prazoDias}d` : ''}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </aside>

          <div className="tipos-pane tipos-editor" aria-labelledby="tipos-editor-titulo">
            {!tipo && !lista.isLoading && (
              <p className="empty">Selecione um tipo à esquerda ou crie um novo.</p>
            )}
            {tipo && (
              <>
                <div className="tipos-editor-head">
                  <div>
                    <h2 id="tipos-editor-titulo" className="section-title">
                      {tipo.nome}
                    </h2>
                    <p className="muted caption">
                      <code>{tipo.codigo}</code>
                      {' · '}
                      {ROTULO_STATUS[tipo.status] ?? tipo.status}
                      {' · v'}
                      {tipo.versao}
                    </p>
                  </div>
                  <div className="action-bar">
                    {actions.can('salvar') && (
                      <button
                        type="button"
                        className="ghost"
                        disabled={jsonInvalido || salvarRascunho.isPending}
                        onClick={() => {
                          setErroAcao(null)
                          salvarRascunho.mutate()
                        }}
                      >
                        {salvarRascunho.isPending ? 'Salvando…' : 'Salvar rascunho'}
                      </button>
                    )}
                    {actions.can('publicar') && (
                      <button
                        type="button"
                        disabled={jsonInvalido || publicar.isPending}
                        onClick={() => {
                          setErroAcao(null)
                          publicar.mutate()
                        }}
                      >
                        {publicar.isPending ? 'Publicando…' : 'Publicar'}
                      </button>
                    )}
                    {actions.can('delete') && (
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          setErroAcao(null)
                          setConfirmar(tipo)
                        }}
                      >
                        Excluir
                      </button>
                    )}
                  </div>
                </div>

                <div className="tipos-field">
                  <label htmlFor="editor-form">form_schema</label>
                  <p className="muted caption">JSON Schema do formulário dinâmico</p>
                  <textarea
                    id="editor-form"
                    className={erroForm ? 'invalid comunicacao-editor' : 'comunicacao-editor'}
                    rows={12}
                    value={formSchema}
                    onChange={(event) => setFormSchema(event.target.value)}
                    spellCheck={false}
                  />
                </div>
                {erroForm && (
                  <p className="banner danger" role="alert">
                    {erroForm}
                  </p>
                )}

                <div className="tipos-field">
                  <label htmlFor="editor-fluxo">workflow_json</label>
                  <p className="muted caption">Máquina de estados do trâmite</p>
                  <textarea
                    id="editor-fluxo"
                    className={erroFluxo ? 'invalid comunicacao-editor' : 'comunicacao-editor'}
                    rows={12}
                    value={workflowJson}
                    onChange={(event) => setWorkflowJson(event.target.value)}
                    spellCheck={false}
                  />
                </div>
                {erroFluxo && (
                  <p className="banner danger" role="alert">
                    {erroFluxo}
                  </p>
                )}
              </>
            )}
          </div>

          <aside className="tipos-pane" aria-labelledby="tipos-preview-titulo">
            <h2 id="tipos-preview-titulo" className="section-title">
              Preview
            </h2>
            {!tipo && <p className="empty">Abra um tipo para ver o formulário e o fluxo.</p>}
            {tipo && (
              <>
                <h3 className="tipos-preview-subtitle">Campos do formulário</h3>
                {preview ? (
                  fieldsFromSchema(preview).length === 0 ? (
                    <p className="empty">Nenhum campo em `properties`.</p>
                  ) : (
                    <ul className="tipos-preview-fields">
                      {fieldsFromSchema(preview).map((campo) => (
                        <li key={campo.name}>
                          <strong>{campo.title}</strong>
                          <span className="muted caption">
                            {campo.name}
                            {campo.required ? ' · obrigatório' : ''}
                            {campo.type === 'string' && (campo.maxLength ?? 0) > 200
                              ? ' · textarea'
                              : ` · ${campo.type}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <p className="muted">Schema inválido — corrija o JSON à esquerda.</p>
                )}

                <h3 className="tipos-preview-subtitle">Workflow</h3>
                {grafo.length === 0 ? (
                  <p className="muted">Sem estados válidos no workflow.</p>
                ) : (
                  <ul className="tipos-workflow" aria-label="Grafo do workflow">
                    {grafo.map((no) => (
                      <li key={no.estado}>
                        <strong>{no.estado}</strong>
                        {no.arestas.length === 0 ? (
                          <span className="muted caption"> (estado final)</span>
                        ) : (
                          <ul className="tipos-workflow-edges">
                            {no.arestas.map((aresta) => (
                              <li key={aresta}>→ {aresta}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </aside>
        </div>
      )}

      {criarAberto && (
        <DrawerNovoTipo
          onFechar={() => setCriarAberto(false)}
          onSucesso={(criado) => {
            setCriarAberto(false)
            carregar(criado)
            setInfo(`Tipo “${criado.nome}” criado como rascunho.`)
            client.invalidateQueries({ queryKey: ['admin-tipos-solicitacao'] })
          }}
        />
      )}

      {confirmar && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmar(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="excluir-tipo-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="excluir-tipo-titulo">Excluir tipo</h2>
            <p>
              Remover o rascunho <strong>{confirmar.nome}</strong> ({confirmar.codigo})? Só é
              possível se ainda não houver versão publicada nem solicitações.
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
                  const path = confirmar._links?.delete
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

function DrawerNovoTipo({
  onFechar,
  onSucesso,
}: {
  onFechar: () => void
  onSucesso: (tipo: TipoEditor) => void
}) {
  const [codigo, setCodigo] = useState('')
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [prazoDias, setPrazoDias] = useState('15')
  const [erro, setErro] = useState<string | null>(null)

  const criar = useMutation({
    mutationFn: () =>
      tiposSolicitacaoApi.criar({
        codigo: codigo.trim().toUpperCase(),
        nome: nome.trim(),
        descricao: descricao.trim() || undefined,
        prazoDias: Number(prazoDias) || 15,
        formSchema: FORM_VAZIO,
        workflowJson: FLUXO_VAZIO,
      }),
    onSuccess: (criado) => onSucesso(criado),
    onError: (error) => {
      setErro(error instanceof ApiError ? error.message : 'Não foi possível criar o tipo.')
    },
  })

  function enviar(event: FormEvent) {
    event.preventDefault()
    setErro(null)
    criar.mutate()
  }

  return (
    <div className="overlay" role="presentation" onClick={onFechar}>
      <aside
        className="assignment-board"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tipo-criar-titulo"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="tipo-criar-titulo">Novo tipo de solicitação</h2>
        <p className="muted">
          Nasce como rascunho. Depois você edita o formulário e o fluxo e publica a primeira
          versão.
        </p>
        {erro && (
          <div className="banner danger" role="alert">
            {erro}
          </div>
        )}
        <form className="form-stack" onSubmit={enviar}>
          <label htmlFor="tipo-codigo">
            Código
            <input
              id="tipo-codigo"
              value={codigo}
              onChange={(event) => setCodigo(event.target.value)}
              placeholder="ex.: MONITORIA"
              required
              autoComplete="off"
            />
          </label>
          <label htmlFor="tipo-nome">
            Nome
            <input
              id="tipo-nome"
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              placeholder="ex.: Monitoria"
              required
            />
          </label>
          <label htmlFor="tipo-descricao">
            Descrição
            <input
              id="tipo-descricao"
              value={descricao}
              onChange={(event) => setDescricao(event.target.value)}
              placeholder="Opcional"
            />
          </label>
          <label htmlFor="tipo-prazo">
            Prazo (dias)
            <input
              id="tipo-prazo"
              type="number"
              min={1}
              value={prazoDias}
              onChange={(event) => setPrazoDias(event.target.value)}
            />
          </label>
          <div className="action-bar">
            <button type="button" className="ghost" onClick={onFechar} disabled={criar.isPending}>
              Cancelar
            </button>
            <button type="submit" disabled={criar.isPending || !codigo.trim() || !nome.trim()}>
              {criar.isPending ? 'Criando…' : 'Criar rascunho'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

function nosDoFluxo(texto: string): { estado: string; arestas: string[] }[] {
  const schema = schemaDe(texto) as { states?: Record<string, { on?: Record<string, string> }> } | null
  if (!schema?.states) return []
  return Object.entries(schema.states).map(([estado, valor]) => ({
    estado,
    arestas: Object.entries(valor.on ?? {}).map(([acao, destino]) => `${acao} ${destino}`),
  }))
}

function badgeStatus(status: string) {
  if (status === 'PUBLISHED') return 'badge'
  return 'badge warning'
}
