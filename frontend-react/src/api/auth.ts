import type { HateoasLinks } from '../models/academico'
import { api } from './client'

export type LoginResponse = {
  accessToken: string
  mustChangePassword: boolean
  expiresIn: number
  tokenType: string
}

export type Sessao = {
  id: string
  mustChangePassword: boolean
  authorities: string[]
  _links?: HateoasLinks
}

let refreshInFlight: Promise<LoginResponse> | null = null

export const authApi = {
  login: (identificador: string, senha: string) =>
    api.post<LoginResponse>('/auth/login', { identificador, senha }),
  refresh: () => {
    if (!refreshInFlight) {
      refreshInFlight = api.post<LoginResponse>('/auth/refresh').finally(() => {
        refreshInFlight = null
      })
    }
    return refreshInFlight
  },
  logout: () => api.post<void>('/auth/logout'),
  me: () => api.get<Sessao>('/auth/me'),
  recuperarSenha: (email: string) => api.post<void>('/auth/recuperar-senha', { email }),
  validarTokenRedefinicao: (token: string) => api.get<void>('/auth/redefinir-senha', { token }),
  redefinirSenha: (token: string, novaSenha: string) =>
    api.post<void>('/auth/redefinir-senha', { token, novaSenha }),
  primeiroAcesso: (novaSenha: string, aceiteTermos: boolean) =>
    api.post<void>('/auth/primeiro-acesso', { novaSenha, aceiteTermos }),
}
