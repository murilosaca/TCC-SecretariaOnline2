import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Login } from './Login'

const login = vi.fn()

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ login }),
}))

function renderLogin(from?: string) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: from ? { from } : undefined }]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/inicio" element={<p>destino-inicio</p>} />
        <Route path="/egresso/inicio" element={<p>destino-egresso</p>} />
        <Route path="/primeiro-acesso" element={<p>destino-primeiro</p>} />
        <Route path="/eventos/:id/presenca" element={<p>destino-presenca</p>} />
        <Route path="/solicitacoes/:id/deliberar" element={<p>destino-deliberar</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Login', () => {
  beforeEach(() => {
    login.mockReset()
  })

  it('navega para from após login com senha já alterada', async () => {
    login.mockResolvedValue({ mustChangePassword: false, accessToken: 'x', expiresIn: 900, tokenType: 'Bearer' })
    renderLogin('/eventos/abc/presenca')
    fireEvent.change(screen.getByLabelText('E-mail ou GRR'), { target: { value: 'aluno.dev@ufpr.br' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'TroqueEstaSenha1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => {
      expect(screen.getByText('destino-presenca')).toBeTruthy()
    })
  })

  it('preserva returnUrl do deep-link de deliberação', async () => {
    login.mockResolvedValue({ mustChangePassword: false, accessToken: 'x', expiresIn: 900, tokenType: 'Bearer' })
    renderLogin('/solicitacoes/abc/deliberar?token=jwt')
    fireEvent.change(screen.getByLabelText('E-mail ou GRR'), { target: { value: 'professor.dev@ufpr.br' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'TroqueEstaSenha1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => {
      expect(screen.getByText('destino-deliberar')).toBeTruthy()
    })
  })

  it('egresso vai para /egresso/inicio e ignora rota de aluno', async () => {
    login.mockResolvedValue({
      mustChangePassword: false,
      accessToken: 'x',
      expiresIn: 900,
      tokenType: 'Bearer',
      links: { 'egresso-inicio': '/egresso/inicio' },
    })
    renderLogin('/inicio')
    fireEvent.change(screen.getByLabelText('E-mail ou GRR'), { target: { value: 'egresso.dev@ufpr.br' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'TroqueEstaSenha1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => {
      expect(screen.getByText('destino-egresso')).toBeTruthy()
    })
  })

  it('mostra o título do portal e deixa a consulta de protocolo fora do cartão', () => {
    renderLogin()
    expect(screen.getByRole('heading', { name: 'Secretaria Online 2' }).textContent).toBe('Secretaria Online 2')
    expect(screen.queryByRole('button', { name: 'Consultar protocolo' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Verificar protocolo' }).getAttribute('href')).toBe(
      '/publico/verificar-protocolo',
    )
    expect(
      screen.getAllByRole('link').some((link) => link.getAttribute('href') === '/publico/verificar-certificado/demo'),
    ).toBe(false)
  })

  it('primeiro acesso ignora from', async () => {
    login.mockResolvedValue({ mustChangePassword: true, accessToken: 'x', expiresIn: 900, tokenType: 'Bearer' })
    renderLogin('/eventos/abc/presenca')
    fireEvent.change(screen.getByLabelText('E-mail ou GRR'), { target: { value: 'novo.dev@ufpr.br' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'TroqueEstaSenha1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => {
      expect(screen.getByText('destino-primeiro')).toBeTruthy()
    })
  })
})
