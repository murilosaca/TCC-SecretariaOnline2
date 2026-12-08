package br.ufpr.sept.so2.shared.infrastructure.seed

import java.util.UUID

/**
 * Fonte única dos dados de demonstração (profile `dev`, `app.iam.seed.enabled=true`).
 * Todos os DevDataLoader leem e-mails, nomes, GRRs, códigos de curso e títulos daqui,
 * para os cadastros não divergirem entre módulos.
 *
 * Senha de todas as contas: `IAM_DEV_SEED_PASSWORD` (padrão local `TroqueEstaSenha1!`).
 *
 * Nota: EventoCalendario não existe no domínio; o seed de calendário se limita a `PeriodoLetivo`.
 */
object DemoSeedCatalog {

    data class Pessoa(val nome: String, val email: String, val grr: String? = null)

    data class AlunoDemo(
        val pessoa: Pessoa,
        /** Nome de `AlunoSituacao` (string para o catálogo não depender de módulo). */
        val situacao: String,
        val codigoCurso: String,
        /** `senhaAlterada = false`: demonstra `/primeiro-acesso`. */
        val primeiroAcesso: Boolean = false,
    ) {
        val nome: String get() = pessoa.nome
        val email: String get() = pessoa.email
        val grr: String get() = pessoa.grr!!
    }

    // ---- Cursos ----------------------------------------------------------------------------

    const val CODIGO_TADS = "TADS-SEPT"
    const val NOME_TADS = "Análise e Desenvolvimento de Sistemas"
    const val SIGLA_TADS = "TADS"
    const val HORAS_FORMATIVAS_TADS = 120

    const val CODIGO_GI = "GI-SEPT"
    const val NOME_GI = "Gestão da Informação"
    const val SIGLA_GI = "GI"
    const val HORAS_FORMATIVAS_GI = 100

    // ---- Funcionários ----------------------------------------------------------------------

    /** Professora e coordenadora do TADS; orientadora de estágio/TCC; membro da CAAF. Não é da COE. */
    val PROFESSORA_TADS = Pessoa("Marina Costa Ribeiro", "marina.costa@ufpr.br")
    val COORDENADOR_GI = Pessoa("Carlos Eduardo Mendes", "carlos.mendes@ufpr.br")
    val SECRETARIA = Pessoa("Patrícia Souza Lima", "patricia.souza@ufpr.br")
    val ADMIN = Pessoa("André Luiz Vieira", "andre.vieira@ufpr.br")
    val CAAF_1 = Pessoa("Helena Prado Martins", "helena.prado@ufpr.br")
    val CAAF_2 = Pessoa("Marcos Oliveira Nunes", "marcos.oliveira@ufpr.br")
    val COE = Pessoa("Sérgio Tavares Duarte", "sergio.tavares@ufpr.br")

    // ---- Alunos TADS (6 MATRICULADO, 1 TRANCADO, 1 FORMANDO) -------------------------------

    val ALUNO_PRINCIPAL = AlunoDemo(
        Pessoa("João Pedro Almeida", "joao.almeida@ufpr.br", "GRR20231045"),
        "MATRICULADO",
        CODIGO_TADS,
    )
    val ALUNA_COLEGA = AlunoDemo(
        Pessoa("Beatriz Nogueira Alves", "beatriz.nogueira@ufpr.br", "GRR20231112"),
        "MATRICULADO",
        CODIGO_TADS,
    )
    val ALUNO_COE = AlunoDemo(
        Pessoa("Lucas Ferreira Santos", "lucas.ferreira@ufpr.br", "GRR20231207"),
        "MATRICULADO",
        CODIGO_TADS,
    )
    val ALUNA_CAMILA = AlunoDemo(
        Pessoa("Camila Rocha Barros", "camila.rocha@ufpr.br", "GRR20232034"),
        "MATRICULADO",
        CODIGO_TADS,
    )
    val ALUNA_ISABELA = AlunoDemo(
        Pessoa("Isabela Lima Cardoso", "isabela.lima@ufpr.br", "GRR20232258"),
        "MATRICULADO",
        CODIGO_TADS,
    )

    /** Único usuário em primeiro acesso do seed. */
    val ALUNO_PRIMEIRO_ACESSO = AlunoDemo(
        Pessoa("Rafael Martins Pereira", "rafael.martins@ufpr.br", "GRR20242001"),
        "MATRICULADO",
        CODIGO_TADS,
        primeiroAcesso = true,
    )
    val ALUNO_TRANCADO = AlunoDemo(
        Pessoa("Pedro Henrique Gomes", "pedro.gomes@ufpr.br", "GRR20221876"),
        "TRANCADO",
        CODIGO_TADS,
    )
    val ALUNA_FORMANDA = AlunoDemo(
        Pessoa("Fernanda Ribeiro Dias", "fernanda.ribeiro@ufpr.br", "GRR20221340"),
        "FORMANDO",
        CODIGO_TADS,
    )

    val ALUNOS_TADS: List<AlunoDemo> = listOf(
        ALUNO_PRINCIPAL,
        ALUNA_COLEGA,
        ALUNO_COE,
        ALUNA_CAMILA,
        ALUNA_ISABELA,
        ALUNO_PRIMEIRO_ACESSO,
        ALUNO_TRANCADO,
        ALUNA_FORMANDA,
    )

    // ---- Alunos GI -------------------------------------------------------------------------

    val ALUNA_GI_1 = AlunoDemo(
        Pessoa("Ana Paula Ferraz", "ana.ferraz@ufpr.br", "GRR20241501"),
        "MATRICULADO",
        CODIGO_GI,
    )
    val ALUNO_GI_2 = AlunoDemo(
        Pessoa("Thiago Barbosa Moreira", "thiago.barbosa@ufpr.br", "GRR20241588"),
        "MATRICULADO",
        CODIGO_GI,
    )
    val ALUNOS_GI: List<AlunoDemo> = listOf(ALUNA_GI_1, ALUNO_GI_2)

    // ---- Egressos (TADS) -------------------------------------------------------------------

    /** Diploma PENDENTE. */
    val EGRESSA_1 = AlunoDemo(
        Pessoa("Mariana Duarte Campos", "mariana.duarte@ufpr.br", "GRR20191234"),
        "EGRESSO",
        CODIGO_TADS,
    )

    /** Diploma ENTREGUE. */
    val EGRESSO_2 = AlunoDemo(
        Pessoa("Ricardo Teixeira Neves", "ricardo.teixeira@ufpr.br", "GRR20181876"),
        "EGRESSO",
        CODIGO_TADS,
    )
    val EGRESSOS: List<AlunoDemo> = listOf(EGRESSA_1, EGRESSO_2)

    val TODOS_ALUNOS: List<AlunoDemo> = ALUNOS_TADS + ALUNOS_GI + EGRESSOS

    // ---- Calendário ------------------------------------------------------------------------

    const val PERIODO_ANO = 2026
    const val PERIODO_SEMESTRE = 2

    // ---- Disciplinas TADS ------------------------------------------------------------------

    data class DisciplinaDemo(
        val codigo: String,
        val nome: String,
        val periodo: Int,
        val cargaHoraria: Int,
        val creditos: Int,
        val vagas: Int,
    )

    val DISCIPLINAS_TADS: List<DisciplinaDemo> = listOf(
        DisciplinaDemo("DS101", "Programação Orientada a Objetos", 2, 60, 4, 40),
        DisciplinaDemo("DS102", "Banco de Dados", 3, 60, 4, 40),
        DisciplinaDemo("DS103", "Engenharia de Software", 3, 60, 4, 35),
        DisciplinaDemo("DS104", "Redes de Computadores", 4, 45, 3, 40),
        DisciplinaDemo("DS105", "Interface e Experiência do Usuário", 4, 45, 3, 30),
        DisciplinaDemo("DS106", "Projeto Integrador", 5, 90, 6, 25),
    )

    // ---- Eventos de presença ---------------------------------------------------------------

    const val EVENTO_AGENDADO = "Workshop de Testes Automatizados com JUnit e Kotest"
    const val EVENTO_EM_ANDAMENTO = "Oficina de Docker para Aplicações Web"
    const val EVENTO_QR_SINGLE = "Palestra: Carreira em Tecnologia e Ciência de Dados"
    const val EVENTO_CONCLUIDO = "Semana de Tecnologia SEPT: Inteligência Artificial Aplicada"
    const val EVENTO_CONCLUIDO_GIT = "Minicurso de Git e GitHub para Projetos Acadêmicos"
    const val EVENTO_CONCLUIDO_LGPD = "Palestra: Segurança da Informação e LGPD na Prática"

    /** EM_ANDAMENTO, SECRET_SINGLE, janela aberta. O aluno principal ainda não registrou presença. */
    const val EVENTO_PIN_ABERTO = "Roda de conversa: primeiro emprego em tecnologia"

    /** CONCLUIDO, presença do aluno principal já registrada e certificado emitido para a verificação pública. */
    const val EVENTO_CERTIFICADO_VERIFICAR = "Workshop de Acessibilidade Web no SEPT"

    const val EVENTO_CARGA_HORARIA = 4

    // ---- Estágio / TCC ---------------------------------------------------------------------

    const val EMPRESA_ESTAGIO_PRINCIPAL = "TecnoPar Soluções em Software Ltda"
    const val SUPERVISOR_ESTAGIO_PRINCIPAL = "Fábio Henrique Lopes"
    const val EMPRESA_ESTAGIO_COE = "Vértice Dados e Analytics S.A."
    const val SUPERVISOR_ESTAGIO_COE = "Juliana Amaral Vasconcelos"
    const val EMPRESA_ESTAGIO_REVISAO_COE = "Nimbus Sistemas Educacionais Ltda"
    const val SUPERVISOR_ESTAGIO_REVISAO_COE = "Renata Pires Albuquerque"

    /** Estágio anterior do aluno principal, já encerrado (TCE e relatório aprovados). */
    const val EMPRESA_ESTAGIO_CONCLUIDO = "Lumina Interfaces Ltda"
    const val SUPERVISOR_ESTAGIO_CONCLUIDO = "Paulo Henrique Vasques"

    const val TCC_TITULO_PRINCIPAL =
        "Plataforma web de secretaria acadêmica com trilha de auditoria para o SEPT/UFPR"
    const val TCC_TITULO_COLEGA =
        "Automação de trâmites de requerimentos acadêmicos com motor de workflow configurável"

    // ---- Comunicação -----------------------------------------------------------------------

    const val CODIGO_TURMA = "ADS20262"
    const val NOME_TURMA = "ADS 2026/2"
    const val TITULO_COMUNICADO_TURMA = "Aula de reposição de Engenharia de Software — quinta-feira"
    const val TITULO_COMUNICADO_INBOX = "Atualize seu perfil e preferências de notificação"
    const val TITULO_COMUNICADO_INSTITUCIONAL = "Calendário de encerramento do período letivo 2026/2"

    const val TEMPLATE_BOAS_VINDAS_EGRESSO = "boas-vindas.egresso"
    const val TEMPLATE_PROTOCOLO_EMITIDO = "solicitacao.protocolo-emitido"

    // ---- Solicitações (protocolos fixos para a verificação pública) --------------------------

    const val ANO_PROTOCOLO = 2026
    const val PROTOCOLO_BASE = 90001

    /** Id estável por chave: permite semear solicitações de forma idempotente. */
    fun idDeterministico(chave: String): UUID =
        UUID.nameUUIDFromBytes("so2-demo-seed:$chave".toByteArray(Charsets.UTF_8))

    const val CHAVE_SOLICITACAO_DELIBERADA = "solicitacao-declaracao-deliberada"
    const val CHAVE_SOLICITACAO_AJUSTE = "solicitacao-declaracao-ajuste"

    /** Bytes mínimos de um PDF válido (cabeçalho `%PDF`) para anexos de demonstração. */
    fun pdfDemo(titulo: String): ByteArray =
        ("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% $titulo\ntrailer<</Root 1 0 R>>\n%%EOF\n")
            .toByteArray(Charsets.ISO_8859_1)
}
