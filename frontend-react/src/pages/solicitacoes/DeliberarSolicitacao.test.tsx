import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DeliberarSolicitacao } from './DeliberarSolicitacao'

let status: 'anonymous' | 'authenticated' = 'anonymous'

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    status,
    mustChangePassword: false,
    authorities: [],
    links: {},
    login: vi.fn(),
    logout: vi.fn(),
    completeFirstAccess: vi.fn(),
  }),
}))

const obter = vi.fn()
vi.mock('../../api/solicitacoes', () => ({
  solicitacoesApi: {
    obter: (...args: unknown[]) => obter(...args),
    transicionar: vi.fn(),
  },
}))

function renderDeliberar(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/solicitacoes/:id/deliberar" element={<DeliberarSolicitacao />} />
          <Route path="/login" element={<p>pagina-login</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DeliberarSolicitacao', () => {
  beforeEach(() => {
    status = 'anonymous'
    obter.mockReset()
  })

  it('mostra banner de login quando há token e não há sessão', () => {
    renderDeliberar('/solicitacoes/abc/deliberar?token=jwt-deeplink')
    expect(screen.getByRole('status').textContent).toMatch(/Entre com sua conta institucional/i)
    expect(screen.getByRole('link', { name: 'Fazer login' })).toBeTruthy()
    expect(obter).not.toHaveBeenCalled()
  })

  it('rotula chave sem title, preserva o title e mostra Sim', async () => {
    status = 'authenticated'
    obter.mockResolvedValue({
      id: 'abc',
      protocolo: 'PROT-2026-00008',
      tipoCodigo: 'DECLARACAO_SIMPLES',
      tipoNome: 'Declaração simples',
      tipoVersao: 1,
      estado: 'EM_ANALISE',
      payload: { comprovacaoVinculo: true, finalidade: 'vinculo academico' },
      formSchema: {
        type: 'object',
        properties: {
          comprovacaoVinculo: { type: 'boolean' },
          finalidade: { type: 'string', title: 'Finalidade da declaração' },
        },
      },
      prazoEm: '2026-12-01T00:00:00Z',
      prazoVencido: false,
      sla: 'NO_PRAZO',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
      eventos: [
        {
          id: 'ev1',
          tipo: 'CRIADA',
          estadoPara: 'ABERTA',
          parecer: 'Registro inicial',
          createdAt: '2026-11-01T12:00:00Z',
        },
      ],
      _links: { self: '/requests/abc' },
    })
    renderDeliberar('/solicitacoes/abc/deliberar')
    expect(await screen.findByText('Comprovacao vinculo')).toBeTruthy()
    expect(screen.getByText('Sim')).toBeTruthy()
    expect(screen.getByText('Finalidade da declaração')).toBeTruthy()
    expect(screen.getByText('vinculo academico')).toBeTruthy()
    expect(screen.getByText('Criada')).toBeTruthy()
    expect(screen.getByText('Registro inicial')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Deferir' })).toBeNull()
  })
})
