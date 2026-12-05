import { afterEach, describe, expect, it, vi } from 'vitest'
import { authApi } from './auth'

const sessao = {
  accessToken: 'tok-1',
  mustChangePassword: false,
  expiresIn: 900,
  tokenType: 'Bearer',
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('authApi.refresh', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('compartilha a chamada em andamento e só dispara outro POST depois', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls += 1
        await new Promise((resolve) => setTimeout(resolve, 20))
        return json(200, sessao)
      }),
    )

    const primeira = authApi.refresh()
    await Promise.resolve()
    const segunda = authApi.refresh()
    const [a, b] = await Promise.all([primeira, segunda])

    expect(calls).toBe(1)
    expect(a.accessToken).toBe('tok-1')
    expect(b).toEqual(a)

    await authApi.refresh()
    expect(calls).toBe(2)
  })

  it('um 401 da chamada única rejeita quem entrou na mesma promise', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls += 1
        await new Promise((resolve) => setTimeout(resolve, 20))
        return json(401, { detail: 'Credenciais inválidas' })
      }),
    )

    const primeira = authApi.refresh()
    const segunda = authApi.refresh()
    await expect(primeira).rejects.toMatchObject({ status: 401 })
    await expect(segunda).rejects.toMatchObject({ status: 401 })
    expect(calls).toBe(1)
  })
})
