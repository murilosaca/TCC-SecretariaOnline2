import { describe, expect, it } from 'vitest'
import { destinoPosLogin } from './destinoPosLogin'

describe('destinoPosLogin', () => {
  it('primeiro acesso ignora from e vai para /primeiro-acesso', () => {
    expect(destinoPosLogin(true, '/eventos/1/presenca')).toBe('/primeiro-acesso')
  })

  it('volta para rota interna segura após login quando a sessão cobre o caminho', () => {
    expect(destinoPosLogin(false, '/eventos/abc/presenca', { eventos: '/eventos' })).toBe(
      '/eventos/abc/presenca',
    )
    expect(
      destinoPosLogin(false, '/solicitacoes/abc/deliberar?token=jwt', {
        deliberar: '/solicitacoes?to=me',
      }),
    ).toBe('/solicitacoes/abc/deliberar?token=jwt')
  })

  it('não reabre a tela do aluno se a sessão nova não tem esse _link', () => {
    const admin = { inicio: '/inicio', usuarios: '/admin/usuarios', perfil: '/perfil' }
    expect(destinoPosLogin(false, '/eventos', admin)).toBe('/inicio')
    expect(destinoPosLogin(false, '/eventos/abc/presenca', admin)).toBe('/inicio')
  })

  it('egresso cai no próprio início e ignora rota de aluno', () => {
    const links = { 'egresso-inicio': '/egresso/inicio', contato: '/contato' }
    expect(destinoPosLogin(false, undefined, links)).toBe('/egresso/inicio')
    expect(destinoPosLogin(false, '/inicio', links)).toBe('/egresso/inicio')
    expect(destinoPosLogin(false, '/eventos/1/presenca', links)).toBe('/egresso/inicio')
    expect(destinoPosLogin(false, '/contato', links)).toBe('/contato')
    expect(destinoPosLogin(true, '/inicio', links)).toBe('/primeiro-acesso')
  })

  it('recusa from inseguro e cai em /inicio', () => {
    expect(destinoPosLogin(false, undefined)).toBe('/inicio')
    expect(destinoPosLogin(false, '//evil.example')).toBe('/inicio')
    expect(destinoPosLogin(false, '/login')).toBe('/inicio')
    expect(destinoPosLogin(false, '/recuperar-senha')).toBe('/inicio')
    expect(destinoPosLogin(false, '/nova-senha')).toBe('/inicio')
    expect(destinoPosLogin(false, 'https://evil.example')).toBe('/inicio')
  })
})
