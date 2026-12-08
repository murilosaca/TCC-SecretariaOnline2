/** Rótulos amigáveis para códigos de domínio (estado, situação, etc.). */
const ROTULOS: Record<string, string> = {
  // Solicitações
  ABERTA: 'Aberta',
  EM_ANALISE: 'Em análise',
  EM_AJUSTE: 'Em ajuste',
  DELIBERADA: 'Deliberada',
  DEFERIDA: 'Deferida',
  INDEFERIDA: 'Indeferida',
  CONCLUIDA: 'Concluída',
  CRIADA: 'Criada',
  TRANSICAO: 'Transição',
  ATRIBUICAO: 'Atribuição',
  // Eventos / presença
  AGENDADO: 'Agendado',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDO: 'Concluído',
  CANCELADO: 'Cancelado',
  PENDENTE: 'Pendente',
  PARCIAL: 'Parcial',
  COMPLETA: 'Completa',
  SECRET_SINGLE: 'PIN Único',
  SECRET_DUAL: 'PIN Duplo',
  QR_SINGLE: 'QR Único',
  QR_DUAL: 'QR Duplo',
  // Formativas
  PENDENTE_CONFIRMACAO: 'Aguardando confirmação',
  AGUARDANDO_CAAF: 'Aguardando CAAF',
  APROVADA: 'Aprovada',
  CANCELADA: 'Cancelada',
  // Tipos de solicitação (filtros / fallbacks)
  DECLARACAO_SIMPLES: 'Declaração simples',
  AUTORIZACAO_IMAGEM: 'Autorização de uso de imagem',
  SUPORTE_TECNICO: 'Suporte técnico',
  // SLA / misc
  ATRASADO: 'Atrasado',
  NO_PRAZO: 'No prazo',
  TODOS: 'Todos',
  // Jobs e tipos
  PENDING: 'Pendente',
  PROCESSING: 'Processando',
  SENT: 'Enviado',
  FAILED: 'Falhou',
  DEAD: 'Encerrado',
  FALHOU: 'Falhou',
  DRAFT: 'Rascunho',
  PUBLISHED: 'Publicado',
}

/**
 * Converte código de máquina (`EM_AJUSTE`) em texto para pessoa (`Em ajuste`).
 * Códigos desconhecidos: underscores viram espaço.
 */
export function rotuloCodigo(codigo: string | null | undefined): string {
  if (!codigo) {
    return '—'
  }
  const conhecido = ROTULOS[codigo]
  if (conhecido) {
    return conhecido
  }
  return codigo.replaceAll('_', ' ')
}

export function rotuloEstadoSolicitacao(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloSla(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloEstadoEvento(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloPresencaAluno(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloModoPresenca(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloStatusJob(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloStatusTipo(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloTipoEventoSolicitacao(codigo: string): string {
  return rotuloCodigo(codigo)
}

export function rotuloPrioridade(codigo: string): string {
  const prioridades: Record<string, string> = {
    CRITICAL: 'Crítica',
    HIGH: 'Alta',
    MEDIUM: 'Média',
    LOW: 'Baixa',
  }
  return prioridades[codigo] ?? rotuloCodigo(codigo)
}
