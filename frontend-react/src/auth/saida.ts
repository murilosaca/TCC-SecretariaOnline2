/** Clique em Sair: o login seguinte não retoma a rota em que a pessoa estava. */
let voluntaria = false

export function marcarSaidaVoluntaria(): void {
  voluntaria = true
}

export function saidaVoluntaria(): boolean {
  return voluntaria
}

export function limparSaidaVoluntaria(): void {
  voluntaria = false
}
