import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { academicoApi } from '../../api/academico'
import { estagiosApi } from '../../api/estagios'
import { EstagioFormulario } from './EstagioFormulario'

vi.mock('../../api/estagios', () => ({
  estagiosApi: {
    criar: vi.fn(),
    atualizar: vi.fn(),
    obter: vi.fn(),
  },
}))

vi.mock('../../api/academico', () => ({
  academicoApi: {
    listarAlunos: vi.fn(),
  },
}))

function renderNova() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/secretaria/estagios/nova']}>
        <Routes>
          <Route path="/secretaria/estagios/nova" element={<EstagioFormulario />} />
          <Route path="/secretaria/estagios" element={<p>Lista</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('EstagioFormulario', () => {
  beforeEach(() => {
    vi.mocked(estagiosApi.criar).mockReset()
    vi.mocked(academicoApi.listarAlunos).mockReset()
    vi.mocked(academicoApi.listarAlunos).mockResolvedValue({
      content: [
        {
          id: 'aluno-1',
          nome: 'Novo Dev',
          grr: 'GRR20240002',
          emailInstitucional: 'novo.dev@ufpr.br',
          idCurso: 'curso-1',
          situacao: 'MATRICULADO',
          ativo: true,
        },
      ],
      page: { number: 0, size: 8, totalElements: 1, totalPages: 1 },
      _links: {},
    })
  })

  it('busca aluno no combobox e volta para a lista ao salvar', async () => {
    vi.mocked(estagiosApi.criar).mockResolvedValue({
      id: 'e1',
      idAluno: 'aluno-1',
      idCurso: 'curso-1',
      empresa: 'Empresa Nova',
      supervisor: 'Ana',
      inicio: '2026-04-01',
      fim: '2026-10-30',
      situacao: 'ATIVO',
      documentos: [],
      pareceres: [],
    })
    renderNova()
    expect(screen.getByRole('link', { name: '← Estágios' }).getAttribute('href')).toBe(
      '/secretaria/estagios',
    )
    expect(academicoApi.listarAlunos).not.toHaveBeenCalled()

    fireEvent.change(screen.getByRole('combobox', { name: 'Aluno *' }), {
      target: { value: 'Novo' },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Novo Dev — GRR20240002' }))
    fireEvent.change(screen.getByLabelText('Empresa *'), { target: { value: 'Empresa Nova' } })
    fireEvent.change(screen.getByLabelText('Supervisor *'), { target: { value: 'Ana' } })
    fireEvent.change(screen.getByLabelText('Início *'), { target: { value: '2026-04-01' } })
    fireEvent.change(screen.getByLabelText('Fim *'), { target: { value: '2026-10-30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => {
      expect(screen.getByText('Lista')).toBeTruthy()
    })
    expect(estagiosApi.criar).toHaveBeenCalledWith({
      alunoId: 'aluno-1',
      empresa: 'Empresa Nova',
      supervisor: 'Ana',
      inicio: '2026-04-01',
      fim: '2026-10-30',
    })
  })
})
