import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { academicoApi } from '../../api/academico'
import { ApiError } from '../../api/client'
import { useActions } from '../../hooks/useActions'
import type { Aluno } from '../../models/academico'

type ConfirmacaoLote = { tipo: 'reset' | 'excluir'; alunos: Aluno[] }

export function Alunos() {
  const queryClient = useQueryClient()
  const [termo, setTermo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [confirmacao, setConfirmacao] = useState<ConfirmacaoLote | null>(null)
  const [matriculaAlunos, setMatriculaAlunos] = useState<Aluno[] | null>(null)

  const lista = useQuery({
    queryKey: ['alunos', termo],
    queryFn: () => academicoApi.listarAlunos(undefined, termo || undefined),
  })
  const colecao = useActions(lista.data?._links)
  const forbidden = lista.isError && lista.error instanceof ApiError && lista.error.status === 403
  const conteudo = lista.data?.content ?? []
  const selecionaveis = useMemo(() => conteudo.filter(alunoSelecionavel).map((aluno) => aluno.id), [conteudo])
  const alunosSelecionados = useMemo(
    () => conteudo.filter((aluno) => selecionados.includes(aluno.id)),
    [conteudo, selecionados],
  )
  const podeResetLote =
    alunosSelecionados.length > 0 && alunosSelecionados.every((aluno) => Boolean(aluno._links?.['reset-password']))
  const podeExcluirLote =
    alunosSelecionados.length > 0 && alunosSelecionados.every((aluno) => Boolean(aluno._links?.excluir))
  const podeMatriculaLote =
    alunosSelecionados.length > 0 &&
    alunosSelecionados.every((aluno) => Boolean(aluno._links?.matricula)) &&
    alunosSelecionados.every((aluno) => aluno.idCurso === alunosSelecionados[0].idCurso)

  const excluir = useMutation({
    mutationFn: async (alunos: Aluno[]) => {
      const resultados = await Promise.allSettled(alunos.map((aluno) => academicoApi.excluirAluno(aluno.id)))
      const falhas = resultados.filter((item) => item.status === 'rejected')
      if (falhas.length > 0) {
        const detalhe =
          falhas[0].status === 'rejected' && falhas[0].reason instanceof ApiError
            ? falhas[0].reason.message
            : 'Falha ao excluir aluno.'
        throw new Error(
          falhas.length === alunos.length
            ? detalhe
            : `${falhas.length} de ${alunos.length} exclusões falharam. ${detalhe}`,
        )
      }
    },
    onSuccess: () => {
      setConfirmacao(null)
      setSelecionados([])
      setErro(null)
      queryClient.invalidateQueries({ queryKey: ['alunos'] })
    },
    onError: (error) => {
      setErro(error instanceof Error ? error.message : 'Falha ao excluir o aluno.')
    },
  })

  const resetSenha = useMutation({
    mutationFn: async (alunos: Aluno[]) => {
      const resultados = await Promise.allSettled(
        alunos.map((aluno) => academicoApi.resetSenhaAluno(aluno._links?.['reset-password'] ?? '')),
      )
      const falhas = resultados.filter((item) => item.status === 'rejected')
      if (falhas.length > 0) {
        const detalhe =
          falhas[0].status === 'rejected' && falhas[0].reason instanceof ApiError
            ? falhas[0].reason.message
            : 'Falha ao enviar o link de redefinição.'
        throw new Error(
          falhas.length === alunos.length
            ? detalhe
            : `${falhas.length} de ${alunos.length} resets falharam. ${detalhe}`,
        )
      }
    },
    onSuccess: () => {
      setConfirmacao(null)
      setSelecionados([])
      setErro(null)
    },
    onError: (error) => {
      setErro(error instanceof Error ? error.message : 'Falha ao enviar o link de redefinição.')
    },
  })

  function alternar(id: string, marcado: boolean) {
    setSelecionados((atual) => (marcado ? [...new Set([...atual, id])] : atual.filter((item) => item !== id)))
  }

  function alternarTodos(marcado: boolean) {
    setSelecionados(marcado ? selecionaveis : [])
  }

  const lotePendente = excluir.isPending || resetSenha.isPending

  return (
    <section className="page">
      <header className="page-head">
        <div className="page-head-lead">
          <div className="page-head-title-row">
            <h1>Alunos</h1>
            {colecao.can('criar') && (
              <Link to="/secretaria/alunos/nova" className="button-link">
                Novo aluno
              </Link>
            )}
          </div>
          <p className="muted">
            Consulte e gerencie o cadastro acadêmico dos alunos. Use a busca por nome, GRR ou e-mail.
            Selecione vários do mesmo curso para matricular, resetar senha ou excluir em lote.
          </p>
        </div>
      </header>

      {forbidden && (
        <p className="empty" role="status">
          Você não tem permissão para gerenciar alunos.
        </p>
      )}
      {(erro || (lista.isError && !forbidden)) && (
        <div className="banner danger" role="alert">
          {erro ?? 'Não foi possível carregar os alunos.'}
        </div>
      )}

      <label className="filter">
        Busca
        <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Nome, GRR ou e-mail" />
      </label>
      {lista.isLoading && (
        <p className="muted" aria-busy="true">
          Carregando alunos…
        </p>
      )}
      {lista.data && lista.data.content.length === 0 && (
        <p className="empty" role="status">
          Nenhum aluno encontrado.
        </p>
      )}
      {lista.data && lista.data.content.length > 0 && (
        <>
          {selecionados.length > 0 && (
            <div className="bulk-bar bulk-bar-top" role="region" aria-label="Ações em lote">
              <p>
                {selecionados.length}{' '}
                {selecionados.length === 1 ? 'aluno selecionado' : 'alunos selecionados'}
              </p>
              <div className="bulk-bar-actions">
                <button
                  type="button"
                  className="ghost"
                  disabled={!podeMatriculaLote || lotePendente}
                  title={
                    podeMatriculaLote
                      ? undefined
                      : 'Selecione alunos do mesmo curso com permissão de matrícula'
                  }
                  onClick={() => setMatriculaAlunos(alunosSelecionados)}
                >
                  Matricular
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={!podeResetLote || lotePendente}
                  onClick={() => setConfirmacao({ tipo: 'reset', alunos: alunosSelecionados })}
                >
                  Reset senha
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={!podeExcluirLote || lotePendente}
                  onClick={() => setConfirmacao({ tipo: 'excluir', alunos: alunosSelecionados })}
                >
                  Excluir
                </button>
              </div>
            </div>
          )}
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">
                  {selecionaveis.length > 0 ? (
                    <input
                      type="checkbox"
                      checked={selecionados.length === selecionaveis.length && selecionaveis.length > 0}
                      onChange={(event) => alternarTodos(event.target.checked)}
                      aria-label="Selecionar todos"
                    />
                  ) : null}
                </th>
                <th scope="col">GRR</th>
                <th scope="col">Nome</th>
                <th scope="col">E-mail</th>
                <th scope="col">Situação</th>
                <th scope="col" className="col-acoes">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.data.content.map((aluno) => (
                <AlunoLinha
                  key={aluno.id}
                  aluno={aluno}
                  selecionado={selecionados.includes(aluno.id)}
                  pending={lotePendente}
                  onAlternar={alternar}
                  onExcluir={() => setConfirmacao({ tipo: 'excluir', alunos: [aluno] })}
                  onReset={() => setConfirmacao({ tipo: 'reset', alunos: [aluno] })}
                  onMatricula={() => setMatriculaAlunos([aluno])}
                />
              ))}
            </tbody>
          </table>
        </>
      )}
      {confirmacao?.tipo === 'reset' && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmacao(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-aluno-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="reset-aluno-titulo">Redefinir senha</h2>
            <p>
              {confirmacao.alunos.length === 1 ? (
                <>
                  Enviar link de redefinição para <strong>{confirmacao.alunos[0].nome}</strong>? A senha
                  não será exibida nesta tela.
                </>
              ) : (
                <>
                  Enviar link de redefinição para <strong>{confirmacao.alunos.length} alunos</strong>? A
                  senha não será exibida nesta tela.
                </>
              )}
            </p>
            <div className="action-bar">
              <button type="button" className="ghost" onClick={() => setConfirmacao(null)}>
                Cancelar
              </button>
              <button
                type="button"
                disabled={resetSenha.isPending}
                onClick={() => resetSenha.mutate(confirmacao.alunos)}
              >
                {resetSenha.isPending ? 'Enviando…' : 'Confirmar envio'}
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmacao?.tipo === 'excluir' && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmacao(null)}>
          <div
            className="panel confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="excluir-aluno-titulo"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="excluir-aluno-titulo">
              {confirmacao.alunos.length === 1 ? 'Excluir aluno' : 'Excluir alunos'}
            </h2>
            <p>
              {confirmacao.alunos.length === 1 ? (
                <>
                  Excluir o cadastro de <strong>{confirmacao.alunos[0].nome}</strong> (
                  {confirmacao.alunos[0].grr})? Alunos com histórico vinculado não podem ser removidos.
                </>
              ) : (
                <>
                  Excluir <strong>{confirmacao.alunos.length} alunos</strong> selecionados? Alunos com
                  histórico vinculado não podem ser removidos.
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
                disabled={excluir.isPending}
                onClick={() => excluir.mutate(confirmacao.alunos)}
              >
                {excluir.isPending ? 'Excluindo…' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
      {matriculaAlunos && matriculaAlunos.length > 0 && (
        <DrawerMatricula
          alunos={matriculaAlunos}
          onClose={() => setMatriculaAlunos(null)}
          onConcluido={() => setSelecionados([])}
        />
      )}
    </section>
  )
}

function alunoSelecionavel(aluno: Aluno) {
  return Boolean(aluno._links?.excluir || aluno._links?.['reset-password'] || aluno._links?.matricula)
}

function AlunoLinha({
  aluno,
  selecionado,
  pending,
  onAlternar,
  onExcluir,
  onReset,
  onMatricula,
}: {
  aluno: Aluno
  selecionado: boolean
  pending: boolean
  onAlternar: (id: string, marcado: boolean) => void
  onExcluir: () => void
  onReset: () => void
  onMatricula: () => void
}) {
  const actions = useActions(aluno._links)
  const podeSelecionar = alunoSelecionavel(aluno)
  const semAcao =
    !actions.can('edit') && !actions.can('reset-password') && !actions.can('matricula') && !actions.can('excluir')
  return (
    <tr>
      <td>
        {podeSelecionar ? (
          <input
            type="checkbox"
            checked={selecionado}
            disabled={pending}
            onChange={(event) => onAlternar(aluno.id, event.target.checked)}
            aria-label={`Selecionar ${aluno.nomeSocial || aluno.nome}`}
          />
        ) : null}
      </td>
      <td>{aluno.grr}</td>
      <td>{aluno.nomeSocial || aluno.nome}</td>
      <td>{aluno.emailInstitucional}</td>
      <td>{aluno.situacao}</td>
      <td className="col-acoes">
        <div className="actions actions-centered">
          {actions.can('edit') && (
            <Link to={`/secretaria/alunos/${aluno.id}`} className="button-link ghost">
              Editar
            </Link>
          )}
          {actions.can('reset-password') && (
            <button type="button" className="ghost" disabled={pending} onClick={onReset}>
              Reset senha
            </button>
          )}
          {actions.can('matricula') && (
            <button type="button" className="ghost" disabled={pending} onClick={onMatricula}>
              Matricular
            </button>
          )}
          {actions.can('excluir') && (
            <button type="button" className="danger" disabled={pending} onClick={onExcluir}>
              Excluir
            </button>
          )}
          {semAcao && <span title="Sem permissão para este curso">Sem permissão para este curso</span>}
        </div>
      </td>
    </tr>
  )
}

function DrawerMatricula({
  alunos,
  onClose,
  onConcluido,
}: {
  alunos: Aluno[]
  onClose: () => void
  onConcluido?: () => void
}) {
  const queryClient = useQueryClient()
  const referencia = alunos[0]
  const lote = alunos.length > 1
  const [selecionadas, setSelecionadas] = useState<string[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const opcoes = useQuery({
    queryKey: ['matricula-opcoes', referencia.id],
    queryFn: () => academicoApi.opcoesMatricula(referencia.id),
  })
  const matricular = useMutation({
    mutationFn: async () => {
      const resultados = await Promise.allSettled(
        alunos.map((aluno) => academicoApi.matricularAluno(aluno._links?.matricula ?? '', selecionadas)),
      )
      const falhas = resultados
        .map((item, indice) =>
          item.status === 'rejected'
            ? {
                nome: alunos[indice].nome,
                detalhe: item.reason instanceof ApiError ? item.reason.message : 'Falha ao matricular.',
              }
            : null,
        )
        .filter((item): item is { nome: string; detalhe: string } => item != null)
      if (falhas.length > 0) {
        const detalhe = falhas.map((item) => `${item.nome}: ${item.detalhe}`).join(' ')
        throw new Error(
          falhas.length === alunos.length
            ? detalhe
            : `${falhas.length} de ${alunos.length} matrículas falharam. ${detalhe}`,
        )
      }
    },
    onSuccess: () => {
      setErro(null)
      queryClient.invalidateQueries({ queryKey: ['matricula-opcoes'] })
      onConcluido?.()
      onClose()
    },
    onError: (error) => {
      setErro(error instanceof Error ? error.message : 'Falha ao matricular.')
    },
  })
  const semPeriodo = opcoes.data != null && !opcoes.data.periodoId
  const semDisciplina = opcoes.data != null && opcoes.data.disciplinas.length === 0

  function alternar(id: string) {
    setSelecionadas((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]))
  }

  const titulo = lote ? `Matricular ${alunos.length} alunos` : `Matricular ${referencia.nome}`

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer drawer-matricula" role="dialog" aria-modal="true" aria-labelledby="matricula-titulo">
        <header className="drawer-matricula-cabecalho">
          <h2 id="matricula-titulo">{titulo}</h2>
          <p className="muted">
            {lote
              ? 'As mesmas disciplinas do período vigente serão aplicadas a todos os selecionados. Sem vaga, a matrícula daquele aluno falha.'
              : 'Selecione disciplinas do período vigente. Sem vaga, nada é gravado no lote.'}
          </p>
          {lote && (
            <p className="drawer-matricula-periodo">
              Alunos: <strong>{alunos.map((aluno) => aluno.nome).join(', ')}</strong>
            </p>
          )}
          {opcoes.data?.periodoRotulo && (
            <p className="drawer-matricula-periodo">
              Período <strong>{opcoes.data.periodoRotulo}</strong>
            </p>
          )}
        </header>

        {opcoes.isLoading && <p className="muted">Carregando disciplinas…</p>}
        {opcoes.isError && (
          <div className="banner danger" role="alert">
            Não foi possível carregar as disciplinas para matrícula.
          </div>
        )}
        {erro && (
          <div className="banner danger" role="alert">
            {erro}
          </div>
        )}
        {semPeriodo && <p className="empty">Não há período letivo vigente.</p>}
        {!semPeriodo && semDisciplina && <p className="empty">Nenhuma disciplina ativa neste curso.</p>}

        {opcoes.data && opcoes.data.disciplinas.length > 0 && (
          <ul className="matricula-lista">
            {opcoes.data.disciplinas.map((disciplina) => {
              const semVaga = disciplina.vagas <= 0
              const marcada = selecionadas.includes(disciplina.id)
              return (
                <li key={disciplina.id}>
                  <label
                    className={`matricula-opcao${marcada ? ' is-selected' : ''}${semVaga ? ' is-disabled' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={marcada}
                      disabled={semVaga}
                      onChange={() => alternar(disciplina.id)}
                      aria-label={`${disciplina.codigo} — ${disciplina.nome}`}
                    />
                    <span className="matricula-opcao-texto">
                      <span className="matricula-opcao-titulo">
                        {disciplina.codigo} — {disciplina.nome}
                      </span>
                      <span className={`matricula-opcao-meta${semVaga ? ' is-danger' : ''}`}>
                        {semVaga ? 'Sem vagas' : `${disciplina.vagas} vagas`}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}

        <div className="drawer-matricula-acoes">
          <button type="button" className="ghost" onClick={onClose}>
            Fechar
          </button>
          <button
            type="button"
            disabled={matricular.isPending || selecionadas.length === 0 || semPeriodo}
            onClick={() => matricular.mutate()}
          >
            {matricular.isPending ? 'Matriculando…' : lote ? 'Confirmar matrículas' : 'Confirmar matrícula'}
          </button>
        </div>
      </aside>
    </>
  )
}
