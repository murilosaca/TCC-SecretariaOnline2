import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { estagiosApi } from '../../api/estagios'
import { EstagiosSecretaria } from './EstagiosSecretaria'

vi.mock('../../api/estagios', () => ({
  estagiosApi: {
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
        <EstagiosSecretaria />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('EstagiosSecretaria', () => {
  beforeEach(() => {
    vi.mocked(estagiosApi.listarDoEscopo).mockReset()
  })

  it('sem o rel novo não oferece criar e não embute formulário', async () => {
    vi.mocked(estagiosApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      content: [
        {
          id: 'e1',
          idAluno: 'aluno-1',
          alunoNome: 'Novo Dev',
          idCurso: 'curso-1',
          empresa: 'Empresa Fictícia',
          supervisor: 'Ana',
          inicio: '2026-04-01',
          fim: '2026-10-30',
          situacao: 'CONCLUIDO',
          documentos: [],
          pareceres: [],
          _links: { self: '/estagios/e1' },
        },
      ],
    })
    renderPage()
    await waitFor(() => {
      expect(screen.getByText('Empresa Fictícia')).toBeTruthy()
    })
    expect(screen.queryByRole('link', { name: 'Novo estágio' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Aluno' })).toBeNull()
    expect(within(screen.getByRole('table')).getByText('Sem orientador')).toBeTruthy()
  })

  it('com novo e editar aponta para páginas dedicadas', async () => {
    vi.mocked(estagiosApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      _links: { novo: '/estagios' },
      content: [
        {
          id: 'e1',
          idAluno: 'aluno-1',
          alunoNome: 'Novo Dev',
          idCurso: 'curso-1',
          empresa: 'Empresa Nova',
          supervisor: 'Ana',
          inicio: '2026-04-01',
          fim: '2026-10-30',
          situacao: 'ATIVO',
          documentos: [],
          pareceres: [],
          _links: { self: '/estagios/e1', editar: '/estagios/e1' },
        },
      ],
    })
    renderPage()
    expect((await screen.findByRole('link', { name: 'Novo estágio' })).getAttribute('href')).toBe(
      '/secretaria/estagios/nova',
    )
    expect((await screen.findByRole('link', { name: 'Editar' })).getAttribute('href')).toBe(
      '/secretaria/estagios/e1',
    )
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
    expect(within(screen.getByRole('table')).getByText('Sem orientador')).toBeTruthy()
  })

  it('mostra vazio, erro e 403', async () => {
    vi.mocked(estagiosApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      _links: { novo: '/estagios' },
    })
    const { unmount } = renderPage()
    await waitFor(() => {
      expect(screen.getByText('Nenhum estágio registrado nos cursos da secretaria.')).toBeTruthy()
    })
    expect(screen.getByRole('link', { name: 'Novo estágio' })).toBeTruthy()
    unmount()

    vi.mocked(estagiosApi.listarDoEscopo).mockRejectedValue(new Error('falha'))
    const erro = renderPage()
    await waitFor(() => {
      expect(screen.getByText(/Não foi possível carregar os estágios/)).toBeTruthy()
    })
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy()
    erro.unmount()

    vi.mocked(estagiosApi.listarDoEscopo).mockRejectedValue(new ApiError(403, 'sem permissão'))
    renderPage()
    await waitFor(() => {
      expect(screen.getByText('Você não tem permissão para registrar estágios.')).toBeTruthy()
    })
    expect(screen.queryByRole('link', { name: 'Novo estágio' })).toBeNull()
  })

  it('filtra por busca e orientador sem nova chamada ao backend', async () => {
    vi.mocked(estagiosApi.listarDoEscopo).mockResolvedValue({
      ...paginaVazia,
      _links: { novo: '/estagios' },
      content: [
        {
          id: 'e1',
          idAluno: 'aluno-1',
          alunoNome: 'Novo Dev',
          idCurso: 'curso-1',
          empresa: 'Empresa Nova',
          supervisor: 'Ana',
          inicio: '2026-04-01',
          fim: '2026-10-30',
          situacao: 'ATIVO',
          documentos: [],
          pareceres: [],
          _links: { self: '/estagios/e1' },
        },
        {
          id: 'e2',
          idAluno: 'aluno-2',
          alunoNome: 'Outro Aluno',
          idCurso: 'curso-1',
          idOrientador: 'prof-1',
          orientadorRotulo: 'Prof. Silva',
          empresa: 'Acme',
          supervisor: 'Bruno',
          inicio: '2026-03-01',
          fim: '2026-09-30',
          situacao: 'ATIVO',
          documentos: [],
          pareceres: [],
          _links: { self: '/estagios/e2' },
        },
      ],
    })
    renderPage()
    await screen.findByText('Empresa Nova')
    expect(estagiosApi.listarDoEscopo).toHaveBeenCalledTimes(1)

    const filtros = screen.getByRole('form', { name: 'Filtros de estágios' })
    fireEvent.change(within(filtros).getByLabelText('Busca'), { target: { value: 'Acme' } })
    fireEvent.change(within(filtros).getByLabelText('Orientador'), { target: { value: 'com' } })
    fireEvent.click(within(filtros).getByRole('button', { name: 'Filtrar' }))

    expect(await screen.findByText('Acme')).toBeTruthy()
    expect(screen.queryByText('Empresa Nova')).toBeNull()
    expect(estagiosApi.listarDoEscopo).toHaveBeenCalledTimes(1)
  })
})
