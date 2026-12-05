import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { academicoApi } from '../../api/academico'
import { iamApi } from '../../api/admin'
import { tccsApi } from '../../api/tccs'
import { TccFormulario } from './TccFormulario'

vi.mock('../../api/tccs', () => ({
  tccsApi: {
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

vi.mock('../../api/admin', () => ({
  iamApi: {
    buscarUsuarios: vi.fn(),
  },
}))

function renderNova() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/secretaria/tccs/nova']}>
        <Routes>
          <Route path="/secretaria/tccs/nova" element={<TccFormulario />} />
          <Route path="/secretaria/tccs" element={<p>Lista</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TccFormulario', () => {
  beforeEach(() => {
    vi.mocked(tccsApi.criar).mockReset()
    vi.mocked(academicoApi.listarAlunos).mockReset()
    vi.mocked(iamApi.buscarUsuarios).mockReset()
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
    vi.mocked(iamApi.buscarUsuarios).mockResolvedValue({
      content: [
        {
          id: 'prof-1',
          nome: 'Prof. Silva',
          emailInstitucional: 'prof@ufpr.br',
        },
      ],
      page: { number: 0, size: 8, totalElements: 1, totalPages: 1 },
      _links: {},
    })
  })

  it('busca aluno e orientador no combobox e volta para a lista ao salvar', async () => {
    vi.mocked(tccsApi.criar).mockResolvedValue({
      id: 't1',
      idAluno: 'aluno-1',
      idCurso: 'curso-1',
      titulo: 'TCC Novo',
      situacao: 'ATIVO',
      estado: 'EM_ELABORACAO',
      dataDefesa: '2026-11-12',
      dataEntrega: '2026-10-03',
      membros: [],
      avaliacoes: [],
    })
    renderNova()
    expect(screen.getByRole('link', { name: '← TCCs' }).getAttribute('href')).toBe('/secretaria/tccs')

    fireEvent.change(screen.getByRole('combobox', { name: 'Aluno *' }), {
      target: { value: 'Novo' },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Novo Dev — GRR20240002' }))

    fireEvent.change(screen.getByRole('combobox', { name: 'Orientador *' }), {
      target: { value: 'Silva' },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Prof. Silva — prof@ufpr.br' }))

    fireEvent.change(screen.getByLabelText('Título *'), { target: { value: 'TCC Novo' } })
    fireEvent.change(screen.getByLabelText('Limite de entrega *'), { target: { value: '2026-10-03' } })
    fireEvent.change(screen.getByLabelText('Data da defesa *'), { target: { value: '2026-11-12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => {
      expect(screen.getByText('Lista')).toBeTruthy()
    })
    expect(tccsApi.criar).toHaveBeenCalledWith({
      alunoId: 'aluno-1',
      titulo: 'TCC Novo',
      dataDefesa: '2026-11-12',
      dataEntrega: '2026-10-03',
      membros: [{ idUsuario: 'prof-1', papel: 'ORIENTADOR' }],
    })
  })
})
