import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequireAuth } from './guards'
import { limparSaidaVoluntaria, marcarSaidaVoluntaria } from './saida'

const auth = {
  status: 'anonymous' as const,
  mustChangePassword: false,
  links: {},
}

vi.mock('./AuthContext', () => ({
  useAuth: () => auth,
}))

function Destino() {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  return <p>{from ? `from:${from}` : 'sem-from'}</p>
}

function renderEm(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/suporte" element={<p>suporte</p>} />
        </Route>
        <Route path="/login" element={<Destino />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('RequireAuth', () => {
  beforeEach(() => {
    limparSaidaVoluntaria()
  })

  it('sessão encerrada no meio da tela guarda a rota para o login', () => {
    renderEm('/suporte')
    expect(screen.getByText('from:/suporte')).toBeTruthy()
  })

  it('Sair abre o login sem retomar Suporte', () => {
    marcarSaidaVoluntaria()
    renderEm('/suporte')
    expect(screen.getByText('sem-from')).toBeTruthy()
  })
})
