import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { templatesApi, type RevisaoTemplate, type TemplateResumo } from '../../api/templates'
import { useActions } from '../../hooks/useActions'
import { partesDoPreview, VARIAVEIS_TEMPLATE } from '../../lib/templatePreview'

const ROTULO_STATUS: Record<string, string> = {
  CURRENT: 'Atual',
  ARCHIVED: 'Arquivada',
}

export function TemplatesComunicacao() {
  const client = useQueryClient()
  const [busca, setBusca] = useState('')
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [versaoVista, setVersaoVista] = useState<number | null>(null)
  const [assunto, setAssunto] = useState('')
  const [corpo, setCorpo] = useState('')
  const [criarAberto, setCriarAberto] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  const lista = useQuery({
    queryKey: ['admin-templates'],
    queryFn: () => templatesApi.listar(),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403

  const detalhe = useQuery({
    queryKey: ['admin-template', selecionado],
    queryFn: () => templatesApi.buscar(selecionado!),
    enabled: Boolean(selecionado),
  })
  const actions = useActions(detalhe.data?._links)

  const revisao = useMemo(() => {
    const itens = detalhe.data?.revisoes ?? []
    return itens.find((item) => item.versao === versaoVista) ?? itens.find((item) => item.status === 'CURRENT')
  }, [detalhe.data, versaoVista])
  const somenteLeitura = revisao?.status === 'ARCHIVED'
  const sugestao = sugestaoAberta(corpo)

  const filtrados = useMemo(() => {
    const itens = lista.data?.content ?? []
    const termo = busca.trim().toLowerCase()
    if (!termo) return itens
    return itens.filter(
      (item) =>
        item.nome.toLowerCase().includes(termo) || item.assunto.toLowerCase().includes(termo),
    )
  }, [lista.data, busca])

  useEffect(() => {
    if (!selecionado && lista.data?.content[0]) {
      setSelecionado(lista.data.content[0].id)
    }
  }, [lista.data, selecionado])

  useEffect(() => {
    if (!revisao) return
    setAssunto(revisao.assunto)
    setCorpo(revisao.corpo)
  }, [revisao])

  useEffect(() => {
    if (!criarAberto) return
    function fechar(event: KeyboardEvent) {
      if (event.key === 'Escape') setCriarAberto(false)
    }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [criarAberto])

  const salvar = useMutation({
    mutationFn: () => templatesApi.salvar(selecionado!, { assunto, corpo }),
    onSuccess: (salvo) => {
      setVersaoVista(null)
      setErroAcao(null)
      setInfo(`Nova revisão salva (v${revisaoAtual(salvo.revisoes)?.versao ?? '—'}).`)
      void client.invalidateQueries({ queryKey: ['admin-template', selecionado] })
      void client.invalidateQueries({ queryKey: ['admin-templates'] })
    },
    onError: (error) => setErroAcao(mensagem(error)),
  })

  function escolher(item: TemplateResumo) {
    setSelecionado(item.id)
    setVersaoVista(null)
    setInfo(null)
    setErroAcao(null)
  }

  function inserirVariavel(variavel: string) {
    setCorpo((atual) => atual.replace(/\{\{[a-zA-Z0-9_]*$/, `{{${variavel}}}`))
  }

  function inserirChip(variavel: string) {
    setCorpo((atual) => `${atual}{{${variavel}}}`)
  }

  return (
    <section className="page" aria-labelledby="templates-titulo">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1 id="templates-titulo">Templates de comunicação</h1>
            {colecao.can('criar') && (
              <button
                type="button"
                onClick={() => {
                  setErroAcao(null)
                  setCriarAberto(true)
                }}
              >
                Novo template
              </button>
            )}
          </div>
          <p className="muted">
            Textos de e-mail em Markdown com variáveis. Cada salvamento cria uma revisão nova; as
            antigas ficam só para consulta. O preview atualiza enquanto você digita.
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
          Você não tem permissão para gerenciar templates.
        </p>
      )}
      {lista.isError && !forbidden && (
        <div className="banner danger" role="alert">
          Não foi possível carregar os templates.{' '}
          <button type="button" onClick={() => lista.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}

      {!forbidden && (
        <div className="editor-3 templates-layout">
          <aside className="templates-pane" aria-labelledby="templates-lista-titulo">
            <h2 id="templates-lista-titulo" className="section-title">
              Templates
            </h2>
            <label htmlFor="template-busca" className="templates-busca">
              Buscar
              <input
                id="template-busca"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Nome ou assunto"
              />
            </label>
            {lista.isLoading && (
              <p className="muted" aria-busy="true">
                Carregando…
              </p>
            )}
            {!lista.isLoading && filtrados.length === 0 && (
              <p className="empty">
                {busca.trim() ? `Nenhum template para “${busca.trim()}”.` : 'Nenhum template ainda.'}
              </p>
            )}
            {filtrados.length > 0 && (
              <ul className="templates-list">
                {filtrados.map((item) => {
                  const ativo = item.id === selecionado
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={ativo ? 'templates-list-item is-active' : 'templates-list-item'}
                        aria-current={ativo ? 'true' : undefined}
                        onClick={() => escolher(item)}
                      >
                        <strong>{item.nome}</strong>
                        <span className="muted caption">{item.assunto || 'Sem assunto'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </aside>

          <div className="templates-pane templates-editor" aria-labelledby="templates-editor-titulo">
            {!selecionado && !lista.isLoading && (
              <p className="empty">Selecione um template à esquerda ou crie um novo.</p>
            )}
            {selecionado && detalhe.isLoading && (
              <p className="muted" aria-busy="true">
                Carregando editor…
              </p>
            )}
            {selecionado && detalhe.isError && (
              <div className="banner danger" role="alert">
                Não foi possível abrir este template.
              </div>
            )}
            {selecionado && detalhe.data && (
              <>
                <div className="templates-editor-head">
                  <div>
                    <h2 id="templates-editor-titulo" className="section-title">
                      {detalhe.data.nome}
                    </h2>
                    <p className="muted caption">
                      Variáveis: {VARIAVEIS_TEMPLATE.map((item) => `{{${item}}}`).join(', ')}
                    </p>
                  </div>
                  {actions.can('salvar') && (
                    <button
                      type="button"
                      disabled={somenteLeitura || salvar.isPending}
                      onClick={() => {
                        setErroAcao(null)
                        salvar.mutate()
                      }}
                    >
                      {salvar.isPending ? 'Salvando…' : 'Salvar'}
                    </button>
                  )}
                </div>

                {somenteLeitura && revisao && (
                  <p className="banner info" role="status">
                    Versão {revisao.versao} — somente leitura
                  </p>
                )}

                <label htmlFor="template-assunto">
                  Assunto
                  <input
                    id="template-assunto"
                    value={assunto}
                    readOnly={somenteLeitura}
                    onChange={(event) => setAssunto(event.target.value)}
                  />
                </label>

                <div className="templates-chips" aria-label="Inserir variável">
                  {VARIAVEIS_TEMPLATE.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="ghost"
                      disabled={somenteLeitura}
                      onClick={() => inserirChip(item)}
                    >
                      {`{{${item}}}`}
                    </button>
                  ))}
                </div>

                <label htmlFor="template-corpo">
                  Markdown
                  <textarea
                    id="template-corpo"
                    className="comunicacao-editor"
                    value={corpo}
                    readOnly={somenteLeitura}
                    onChange={(event) => setCorpo(event.target.value)}
                  />
                </label>

                {sugestao !== null && (
                  <ul className="templates-suggest" role="listbox" aria-label="Variáveis">
                    {VARIAVEIS_TEMPLATE.filter((item) => item.startsWith(sugestao)).map((item) => (
                      <li key={item} role="option">
                        <button type="button" onClick={() => inserirVariavel(item)}>
                          {`{{${item}}}`}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="templates-preview-title">Pré-visualização</h3>
                <div className="markdown-preview" aria-label="Pré-visualização">
                  {partesDoPreview(corpo).map((parte, index) =>
                    parte.tipo === 'variavel' && parte.desconhecida ? (
                      <span
                        key={index}
                        className="danger"
                        title="Variável não reconhecida — use: nome, protocolo, curso, link, data"
                      >
                        {parte.bruto}
                      </span>
                    ) : (
                      <span key={index}>{parte.texto}</span>
                    ),
                  )}
                </div>
              </>
            )}
          </div>

          <aside className="templates-pane" aria-labelledby="templates-historico-titulo">
            <h2 id="templates-historico-titulo" className="section-title">
              Histórico
            </h2>
            {!selecionado && <p className="empty">Abra um template para ver as revisões.</p>}
            {selecionado && detalhe.isLoading && (
              <p className="muted" aria-busy="true">
                Carregando histórico…
              </p>
            )}
            {selecionado && detalhe.data && (detalhe.data.revisoes ?? []).length === 0 && (
              <p className="empty">Nenhuma revisão registrada.</p>
            )}
            {selecionado && detalhe.data && (detalhe.data.revisoes ?? []).length > 0 && (
              <ul className="templates-history">
                {(detalhe.data.revisoes ?? []).map((item) => {
                  const ativa = (versaoVista ?? revisao?.versao) === item.versao
                  return (
                    <li key={item.versao}>
                      <button
                        type="button"
                        className={
                          ativa ? 'templates-history-item is-active' : 'templates-history-item'
                        }
                        aria-current={ativa ? 'true' : undefined}
                        onClick={() => setVersaoVista(item.versao)}
                      >
                        <span className="templates-history-row">
                          <strong>Versão {item.versao}</strong>
                          <span className={badgeStatus(item.status)}>
                            {ROTULO_STATUS[item.status] ?? item.status}
                          </span>
                        </span>
                        <span className="muted caption">{formatarQuando(item.criadoEm)}</span>
                        {item.autorNome && (
                          <span className="muted caption">{item.autorNome}</span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </aside>
        </div>
      )}

      {criarAberto && (
        <DrawerNovoTemplate
          onFechar={() => setCriarAberto(false)}
          onSucesso={(id, nomeCriado) => {
            setCriarAberto(false)
            setSelecionado(id)
            setVersaoVista(null)
            setInfo(`Template “${nomeCriado}” criado.`)
            void client.invalidateQueries({ queryKey: ['admin-templates'] })
          }}
        />
      )}
    </section>
  )
}

function DrawerNovoTemplate({
  onFechar,
  onSucesso,
}: {
  onFechar: () => void
  onSucesso: (id: string, nome: string) => void
}) {
  const [nome, setNome] = useState('')
  const [assunto, setAssunto] = useState('')
  const [corpo, setCorpo] = useState('Olá {{nome}},\n\n')
  const [erro, setErro] = useState<string | null>(null)

  const criar = useMutation({
    mutationFn: () =>
      templatesApi.criar({
        nome: nome.trim(),
        assunto: assunto.trim(),
        corpo,
      }),
    onSuccess: (criado) => onSucesso(criado.id, criado.nome),
    onError: (error) => setErro(mensagem(error)),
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
        aria-labelledby="template-criar-titulo"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="template-criar-titulo">Novo template</h2>
        <p className="muted">
          Nome em notação com pontos (ex.: <code>boas-vindas.egresso</code>). A primeira revisão
          já nasce como atual.
        </p>
        {erro && (
          <div className="banner danger" role="alert">
            {erro}
          </div>
        )}
        <form className="form-stack" onSubmit={enviar}>
          <label htmlFor="template-novo-nome">
            Nome técnico
            <input
              id="template-novo-nome"
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              placeholder="ex.: aproveitamento.deferido"
              required
              autoComplete="off"
            />
          </label>
          <label htmlFor="template-novo-assunto">
            Assunto
            <input
              id="template-novo-assunto"
              value={assunto}
              onChange={(event) => setAssunto(event.target.value)}
              required
            />
          </label>
          <label htmlFor="template-novo-corpo">
            Corpo (Markdown)
            <textarea
              id="template-novo-corpo"
              className="comunicacao-editor"
              value={corpo}
              onChange={(event) => setCorpo(event.target.value)}
              required
            />
          </label>
          <div className="action-bar">
            <button type="button" className="ghost" onClick={onFechar} disabled={criar.isPending}>
              Cancelar
            </button>
            <button type="submit" disabled={criar.isPending || !nome.trim() || !assunto.trim()}>
              {criar.isPending ? 'Criando…' : 'Criar template'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  )
}

function sugestaoAberta(corpo: string): string | null {
  const match = corpo.match(/\{\{([a-zA-Z0-9_]*)$/)
  return match ? match[1] : null
}

function mensagem(erro: unknown): string {
  if (erro instanceof ApiError) return erro.message
  return 'Não foi possível gravar o template.'
}

function formatarQuando(valor: string) {
  const data = new Date(valor)
  if (Number.isNaN(data.getTime())) return valor
  return data.toLocaleString('pt-BR')
}

function badgeStatus(status: string) {
  if (status === 'CURRENT') return 'badge'
  return 'badge neutral'
}

function revisaoAtual(revisoes: RevisaoTemplate[]) {
  return revisoes.find((item) => item.status === 'CURRENT') ?? revisoes[0]
}
