import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { SolicitacaoDetalhe } from './SolicitacaoDetalhe'

const obter = vi.fn()

vi.mock('../../api/solicitacoes', () => ({
  solicitacoesApi: {
    obter: (...args: unknown[]) => obter(...args),
    editarPayload: vi.fn(),
    reenviar: vi.fn(),
    gerarProtocolo: vi.fn(),
  },
}))

function renderDetalhe() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/solicitacoes/s1']}>
        <Routes>
          <Route path="/solicitacoes/:id" element={<SolicitacaoDetalhe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const base = {
  id: 's1',
  protocolo: 'PROT-2026-00008',
  tipoCodigo: 'DECLARACAO_SIMPLES',
  tipoNome: 'Declaração simples',
  tipoVersao: 1,
  estado: 'DELIBERADA',
  payload: { finalidade: 'vinculo academico' },
  formSchema: null,
  prazoEm: '2026-12-01T00:00:00Z',
  prazoVencido: false,
  sla: 'NO_PRAZO' as const,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
  eventos: [],
}

describe('SolicitacaoDetalhe', () => {
  it('não oferece gerar protocolo sem o link', async () => {
    obter.mockResolvedValue({
      ...base,
      prazoVencido: true,
      sla: 'ATRASADO',
      slaStatus: 'danger',
      _links: { self: '/requests/s1' },
    })
    renderDetalhe()
    expect(await screen.findByRole('heading', { name: 'PROT-2026-00008' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Gerar protocolo' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reenviar' })).toBeNull()
    expect(screen.queryByText('Atrasado')).toBeNull()
    expect(document.querySelector('.sla-danger')).toBeNull()
    expect(screen.getByText('Prazo:').parentElement?.textContent).toMatch(/\d/)
  })

  it('oferece editar, reenviar e protocolo só pelos links', async () => {
    obter.mockResolvedValue({
      ...base,
      estado: 'EM_AJUSTE',
      _links: {
        self: '/requests/s1',
        editar: '/requests/s1',
        reenviar: '/requests/s1/reenviar',
        'gerar-protocolo': '/requests/s1/protocolo',
      },
    })
    renderDetalhe()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Editar' })).toBeTruthy()
    })
    const protocolo = screen.getByRole('button', { name: 'Gerar protocolo' })
    expect((protocolo as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Reenviar' })).toBeTruthy()
  })

  it('rotula chave sem title, preserva o title e mostra Sim', async () => {
    obter.mockResolvedValue({
      ...base,
      payload: {
        comprovacaoVinculo: true,
        finalidade: 'vinculo academico',
        observacao: '',
      },
      formSchema: {
        type: 'object',
        properties: {
          comprovacaoVinculo: { type: 'boolean' },
          finalidade: { type: 'string', title: 'Finalidade da declaração' },
          observacao: { type: 'string', title: 'Observação' },
        },
      },
      eventos: [
        {
          id: 'ev1',
          tipo: 'CRIADA',
          estadoPara: 'ABERTA',
          parecer: 'Aberta pelo aluno',
          createdAt: '2026-11-01T12:00:00Z',
        },
        {
          id: 'ev2',
          tipo: 'TRANSICAO',
          estadoDe: 'ABERTA',
          estadoPara: 'EM_ANALISE',
          createdAt: '2026-11-02T12:00:00Z',
        },
        {
          id: 'ev3',
          tipo: 'ATRIBUICAO',
          estadoDe: 'EM_ANALISE',
          estadoPara: 'EM_ANALISE',
          createdAt: '2026-11-03T12:00:00Z',
        },
        {
          id: 'ev4',
          tipo: 'CODIGO_NOVO',
          estadoPara: 'EM_ANALISE',
          createdAt: '2026-11-04T12:00:00Z',
        },
      ],
      _links: { self: '/requests/s1' },
    })
    renderDetalhe()
    expect(await screen.findByText('Comprovacao vinculo')).toBeTruthy()
    expect(screen.getByText('Sim')).toBeTruthy()
    expect(screen.getByText('Finalidade da declaração')).toBeTruthy()
    expect(screen.getByText('vinculo academico')).toBeTruthy()
    expect(screen.getByText('Observação').parentElement?.querySelector('dd')?.textContent).toBe('—')
    expect(screen.getByText('Criada')).toBeTruthy()
    expect(screen.getByText('Transição')).toBeTruthy()
    expect(screen.getByText('Atribuição')).toBeTruthy()
    expect(screen.getByText('CODIGO_NOVO')).toBeTruthy()
    expect(screen.getByText('Aberta pelo aluno')).toBeTruthy()
    expect(screen.getAllByText('Aberta').length).toBeGreaterThan(0)
  })
})
