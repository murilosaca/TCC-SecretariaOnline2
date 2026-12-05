import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { tccsApi } from '../../api/tccs'
import { TccsSecretaria } from './TccsSecretaria'

vi.mock('../../api/tccs', () => ({
  tccsApi: {
    listarDoEscopo: vi.fn(),
    criar: vi.fn(),
    atualizar: vi.fn(),
    obter: vi.fn(),
  },
}))

const paginaVazia = {
  content: [],
  page: { number: 0, size: 20, totalElements: 0, totalPages: 0 },
  _links: {},
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TccsSecretaria />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TccsSecretaria', () => {
  beforeEach(() => {
    vi.mocked(tccsApi.listarDoEscopo).mockReset()
  })

  it('sem o rel novo não oferece criar e não embute formulário', async () => {
    vi.mocked(tccsApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      content: [
        {
          id: 't1',
          idAluno: 'aluno-1',
          alunoNome: 'Novo Dev',
          idCurso: 'curso-1',
          titulo: 'TCC Concluído',
          situacao: 'CONCLUIDO',
          estado: 'APROVADO',
          dataDefesa: '2026-11-12',
          dataEntrega: '2026-10-03',
          orientadorRotulo: 'Prof. Silva',
          membros: [
            { id: 'm1', idUsuario: 'prof-1', rotulo: 'Prof. Silva', papel: 'ORIENTADOR' },
          ],
          avaliacoes: [],
          _links: { self: '/tccs/t1' },
        },
      ],
    })
    renderPage()
    await waitFor(() => {
      expect(screen.getByText('TCC Concluído')).toBeTruthy()
    })
    expect(screen.queryByRole('link', { name: 'Novo TCC' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Aluno' })).toBeNull()
    expect(screen.getByText('Prof. Silva')).toBeTruthy()
  })

  it('com novo e editar aponta para páginas dedicadas', async () => {
    vi.mocked(tccsApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      _links: { novo: '/tccs' },
      content: [
        {
          id: 't1',
          idAluno: 'aluno-1',
          alunoNome: 'Novo Dev',
          idCurso: 'curso-1',
          titulo: 'TCC Ativo',
          situacao: 'ATIVO',
          estado: 'EM_ELABORACAO',
          dataDefesa: '2026-11-12',
          dataEntrega: '2026-10-03',
          orientadorRotulo: 'Prof. Silva',
          membros: [
            { id: 'm1', idUsuario: 'prof-1', rotulo: 'Prof. Silva', papel: 'ORIENTADOR' },
          ],
          avaliacoes: [],
          _links: { self: '/tccs/t1', editar: '/tccs/t1' },
        },
      ],
    })
    renderPage()
    expect((await screen.findByRole('link', { name: 'Novo TCC' })).getAttribute('href')).toBe(
      '/secretaria/tccs/nova',
    )
    expect((await screen.findByRole('link', { name: 'Editar' })).getAttribute('href')).toBe(
      '/secretaria/tccs/t1',
    )
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
    expect(screen.getByText('Prof. Silva')).toBeTruthy()
  })

  it('mostra vazio, erro e 403', async () => {
    vi.mocked(tccsApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      _links: { novo: '/tccs' },
    })
    const { unmount } = renderPage()
    await waitFor(() => {
      expect(screen.getByText('Nenhum TCC registrado nos cursos da secretaria.')).toBeTruthy()
    })
    expect(screen.getByRole('link', { name: 'Novo TCC' })).toBeTruthy()
    unmount()

    vi.mocked(tccsApi.listarDoEscopo).mockRejectedValue(new Error('falha'))
    const erro = renderPage()
    await waitFor(() => {
      expect(screen.getByText(/Não foi possível carregar os TCCs/)).toBeTruthy()
    })
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy()
    erro.unmount()

    vi.mocked(tccsApi.listarDoEscopo).mockRejectedValue(new ApiError(403, 'sem permissão'))
    renderPage()
    await waitFor(() => {
      expect(screen.getByText('Você não tem permissão para registrar TCCs.')).toBeTruthy()
    })
    expect(screen.queryByRole('link', { name: 'Novo TCC' })).toBeNull()
  })
})
