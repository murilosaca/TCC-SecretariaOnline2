import type { HateoasLinks } from '../models/academico'
import { inicioDaSessao, rotaExclusivaAluno } from '../auth/portal'

const ROTAS_PUBLICAS_AUTH = new Set(['/login', '/recuperar-senha', '/nova-senha', '/redefinir-senha'])

export function destinoPosLogin(
  mustChangePassword: boolean,
  from: unknown,
  links?: HateoasLinks | null,
): string {
  const home = inicioDaSessao(links)
  if (mustChangePassword) {
    return '/primeiro-acesso'
  }
  if (typeof from !== 'string') {
    return home
  }
  if (!from.startsWith('/') || from.startsWith('//')) {
    return home
  }
  const path = from.split('?')[0]
  if (ROTAS_PUBLICAS_AUTH.has(path)) {
    return home
  }
  if (rotaExclusivaAluno(path) && home.startsWith('/egresso')) {
    return home
  }
  if (!caminhoCobertoPelaSessao(from, links)) {
    return home
  }
  return from
}

/** A rota de retorno só vale se algum `_link` da sessão nova for ela ou um ancestral. */
function caminhoCobertoPelaSessao(from: string, links?: HateoasLinks | null): boolean {
  if (!links) {
    return false
  }
  const path = from.split('?')[0]
  return Object.values(links).some((href) => {
    if (!href?.startsWith('/')) {
      return false
    }
    const linkPath = href.split('?')[0]
    if (!linkPath || linkPath === '/') {
      return false
    }
    return path === linkPath || path.startsWith(`${linkPath}/`)
  })
}
