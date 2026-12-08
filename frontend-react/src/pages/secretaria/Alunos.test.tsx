import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { Alunos } from './Alunos'

const listarAlunos = vi.fn()
const excluirAluno = vi.fn()
const resetSenhaAluno = vi.fn()
const opcoesMatricula = vi.fn()
const matricularAluno = vi.fn()

vi.mock('../../api/academico', () => ({
  academicoApi: {
    listarCursos: vi.fn(),
    listarAlunos: (...args: unknown[]) => listarAlunos(...args),
    criarAluno: vi.fn(),
    atualizarAluno: vi.fn(),
    excluirAluno: (...args: unknown[]) => excluirAluno(...args),
    resetSenhaAluno: (...args: unknown[]) => resetSenhaAluno(...args),
    opcoesMatricula: (...args: unknown[]) => opcoesMatricula(...args),
    matricularAluno: (...args: unknown[]) => matricularAluno(...args),
  },
}))

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Alunos />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Alunos', () => {
  it('mostra Novo aluno só com o link criar e não embute o formulário na lista', async () => {
    listarAlunos.mockResolvedValue({
      content: [],
      page: { number: 0, size: 20, totalElements: 0, totalPages: 0 },
      _links: { criar: '/academico/alunos' },
    })
    renderPage()
    expect((await screen.findByRole('link', { name: 'Novo aluno' })).getAttribute('href')).toBe(
      '/secretaria/alunos/nova',
    )
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
    expect(screen.queryByText('Novo aluno', { selector: 'h2' })).toBeNull()
  })

  it('não mostra Novo aluno sem o link criar', async () => {
    listarAlunos.mockResolvedValue({
      content: [],
      page: { number: 0, size: 20, totalElements: 0, totalPages: 0 },
      _links: {},
    })
    renderPage()
    await screen.findByRole('heading', { name: 'Alunos' })
    expect(screen.queryByRole('link', { name: 'Novo aluno' })).toBeNull()
  })

  it('mostra editar, reset e matrícula só quando o _link existe', async () => {
    listarAlunos.mockResolvedValue({
      content: [
        aluno('a1', {
          edit: '/academico/alunos/a1',
          'reset-password': '/academico/alunos/a1/reset-senha',
          matricula: '/academico/alunos/a1/matriculas',
        }),
        aluno('a2', { self: '/academico/alunos/a2' }),
      ],
      page: { number: 0, size: 20, totalElements: 2, totalPages: 1 },
      _links: {},
    })
    renderPage()
    expect((await screen.findByRole('link', { name: 'Editar' })).getAttribute('href')).toBe(
      '/secretaria/alunos/a1',
    )
    expect(screen.getByRole('button', { name: 'Reset senha' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Matricular' })).toBeTruthy()
    expect(screen.getByText('Sem permissão para este curso')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Editar' })).toHaveLength(1)
  })

  it('pede confirmação antes de excluir e mostra o detalhe do 409', async () => {
    listarAlunos.mockResolvedValue({
      content: [aluno('a1', { excluir: '/academico/alunos/a1' })],
      page: { number: 0, size: 20, totalElements: 1, totalPages: 1 },
      _links: {},
    })
    excluirAluno.mockRejectedValue(
      new ApiError(409, 'Aluno possui histórico vinculado (formativas, matrículas ou outros registros) e não pode ser excluído.'),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }))
    expect(await screen.findByRole('dialog', { name: 'Excluir aluno' })).toBeTruthy()
    expect(excluirAluno).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
    expect((await screen.findByRole('alert')).textContent).toContain('histórico vinculado')
    expect(excluirAluno).toHaveBeenCalledWith('a1')
  })

  it('permite reset e exclusão em lote pela barra superior', async () => {
    listarAlunos.mockResolvedValue({
      content: [
        aluno('a1', {
          excluir: '/academico/alunos/a1',
          'reset-password': '/academico/alunos/a1/reset-senha',
        }),
        aluno('a2', {
          excluir: '/academico/alunos/a2',
          'reset-password': '/academico/alunos/a2/reset-senha',
        }),
      ],
      page: { number: 0, size: 20, totalElements: 2, totalPages: 1 },
      _links: {},
    })
    resetSenhaAluno.mockResolvedValue(undefined)
    renderPage()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Selecionar todos' }))
    expect(screen.getByRole('region', { name: 'Ações em lote' })).toBeTruthy()
    const barra = screen.getByRole('region', { name: 'Ações em lote' })
    fireEvent.click(within(barra).getByRole('button', { name: 'Reset senha' }))
    const dialog = await screen.findByRole('dialog', { name: 'Redefinir senha' })
    expect(within(dialog).getByText(/2 alunos/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar envio' }))
    expect(await screen.findByRole('checkbox', { name: 'Selecionar todos' })).toBeTruthy()
    expect(resetSenhaAluno).toHaveBeenCalledTimes(2)
  })

  it('matricula em lote as mesmas disciplinas para alunos do mesmo curso', async () => {
    listarAlunos.mockResolvedValue({
      content: [
        aluno('a1', { matricula: '/academico/alunos/a1/matriculas' }),
        { ...aluno('a2', { matricula: '/academico/alunos/a2/matriculas' }), nome: 'Bia' },
      ],
      page: { number: 0, size: 20, totalElements: 2, totalPages: 1 },
      _links: {},
    })
    opcoesMatricula.mockResolvedValue({
      periodoId: 'p1',
      periodoRotulo: '2026/2',
      disciplinas: [{ id: 'd1', codigo: 'BDD01', nome: 'Banco', vagas: 3 }],
    })
    matricularAluno.mockResolvedValue({ periodoId: 'p1', disciplinaIds: ['d1'] })
    renderPage()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Selecionar todos' }))
    const barra = screen.getByRole('region', { name: 'Ações em lote' })
    fireEvent.click(within(barra).getByRole('button', { name: 'Matricular' }))
    expect(await screen.findByRole('dialog', { name: 'Matricular 2 alunos' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'BDD01 — Banco' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar matrículas' }))
    expect(await screen.findByRole('checkbox', { name: 'Selecionar todos' })).toBeTruthy()
    expect(matricularAluno).toHaveBeenCalledTimes(2)
    expect(matricularAluno).toHaveBeenCalledWith('/academico/alunos/a1/matriculas', ['d1'])
    expect(matricularAluno).toHaveBeenCalledWith('/academico/alunos/a2/matriculas', ['d1'])
  })

  it('mantém o drawer de matrícula aberto no 422', async () => {
    listarAlunos.mockResolvedValue({
      content: [aluno('a1', { matricula: '/academico/alunos/a1/matriculas' })],
      page: { number: 0, size: 20, totalElements: 1, totalPages: 1 },
      _links: {},
    })
    opcoesMatricula.mockResolvedValue({
      periodoId: 'p1',
      periodoRotulo: '2026/2',
      disciplinas: [{ id: 'd1', codigo: 'BDD01', nome: 'Banco', vagas: 3 }],
    })
    matricularAluno.mockRejectedValue(
      new ApiError(422, 'A disciplina Banco não tem vagas disponíveis.', undefined, undefined, 'no-vacancies', 'd1'),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Matricular' }))
    expect(await screen.findByRole('dialog', { name: 'Matricular Ana' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'BDD01 — Banco' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar matrícula' }))
    expect((await screen.findByRole('alert')).textContent).toContain('não tem vagas')
    expect(screen.getByRole('dialog', { name: 'Matricular Ana' })).toBeTruthy()
  })
})

function aluno(id: string, links: Record<string, string>) {
  return {
    id,
    nome: 'Ana',
    grr: 'GRR20240001',
    emailInstitucional: 'ana@ufpr.br',
    idCurso: 'c1',
    situacao: 'MATRICULADO',
    ativo: true,
    _links: links,
  }
}
