package br.ufpr.sept.so2.modules.comunicacao.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.comunicacao.application.TemplateComunicacaoRepository
import br.ufpr.sept.so2.modules.comunicacao.application.ports.ComunicacaoEntregaRepository
import br.ufpr.sept.so2.modules.comunicacao.application.ports.ComunicacaoRepository
import br.ufpr.sept.so2.modules.comunicacao.application.ports.TurmaAudienciaPort
import br.ufpr.sept.so2.modules.comunicacao.application.ports.TurmaGravada
import br.ufpr.sept.so2.modules.comunicacao.domain.Comunicacao
import br.ufpr.sept.so2.modules.comunicacao.domain.ComunicacaoEntrega
import br.ufpr.sept.so2.modules.comunicacao.domain.PrioridadeComunicacao
import br.ufpr.sept.so2.modules.comunicacao.domain.TipoAudiencia
import br.ufpr.sept.so2.modules.comunicacao.domain.TipoComunicacao
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.shared.infrastructure.Uuids
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import java.time.OffsetDateTime
import java.util.UUID

/**
 * Turma ADS 2026/2 da professora, comunicado de turma, inbox do aluno principal,
 * comunicado INSTITUCIONAL do curso TADS e dois templates de e-mail com `{{nome}}` e `{{protocolo}}`.
 */
@Component
@Profile("dev")
@Order(90)
class ComunicacaoDevDataLoader(
    private val properties: IamProperties,
    private val usuarioRepository: UsuarioRepository,
    private val cursoRepository: CursoRepository,
    private val alunoRepository: AlunoRepository,
    private val turmaPort: TurmaAudienciaPort,
    private val comunicacaoRepository: ComunicacaoRepository,
    private val entregaRepository: ComunicacaoEntregaRepository,
    private val templateRepository: TemplateComunicacaoRepository,
) : ApplicationRunner {
    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val professorId = usuarioRepository.findByEmail(DemoSeedCatalog.PROFESSORA_TADS.email).orElse(null)?.id
            ?: return
        val curso = cursoRepository.findByCodigo(DemoSeedCatalog.CODIGO_TADS).orElse(null) ?: return
        val agora = OffsetDateTime.now()
        val turma = turmaPort.findByProfessorECodigo(professorId, DemoSeedCatalog.CODIGO_TURMA)
            ?: turmaPort.salvar(
                TurmaGravada(
                    Uuids.v7(),
                    curso.id,
                    professorId,
                    DemoSeedCatalog.CODIGO_TURMA,
                    DemoSeedCatalog.NOME_TURMA,
                ),
            )
        val emailsTurma = EMAILS_TURMA
        emailsTurma.mapNotNull { email -> alunoRepository.findByEmailInstitucional(email).orElse(null) }
            .forEach { turmaPort.matricularSeAusente(turma.id, it.id) }
        semearTurma(professorId, turma.id, emailsTurma, agora)
        semearInbox(professorId, agora)
        semearInstitucional(curso.id, emailsTurma, agora)
        semearTemplates()
        LOG.info(
            "Comunicação da demo pronta (turma {}, inbox, 1 institucional, 2 templates).",
            DemoSeedCatalog.NOME_TURMA,
        )
    }

    private fun semearTurma(professorId: UUID, turmaId: UUID, destinatarios: List<String>, agora: OffsetDateTime) {
        if (comunicacaoRepository.findByTitulo(DemoSeedCatalog.TITULO_COMUNICADO_TURMA) != null) {
            return
        }
        val comunicacao = comunicacaoRepository.save(
            Comunicacao(
                Uuids.v7(),
                TipoComunicacao.TURMA,
                DemoSeedCatalog.TITULO_COMUNICADO_TURMA,
                "A aula de reposição de **Engenharia de Software** será na **quinta-feira**, às 19h, no laboratório 3.",
                PrioridadeComunicacao.MEDIUM,
                professorId,
                TipoAudiencia.TURMA,
                turmaId,
                null,
                agora,
            ),
        )
        destinatarios.forEach { entregar(comunicacao.id, it, null, agora) }
    }

    private fun semearInbox(professorId: UUID, agora: OffsetDateTime) {
        if (comunicacaoRepository.findByTitulo(DemoSeedCatalog.TITULO_COMUNICADO_INBOX) != null) {
            return
        }
        val comunicacao = comunicacaoRepository.save(
            Comunicacao(
                Uuids.v7(),
                TipoComunicacao.INBOX,
                DemoSeedCatalog.TITULO_COMUNICADO_INBOX,
                "Confira telefone e preferências de notificação.",
                PrioridadeComunicacao.HIGH,
                professorId,
                TipoAudiencia.TURMA,
                Uuids.v7(),
                null,
                agora,
            ),
        )
        entregar(comunicacao.id, DemoSeedCatalog.ALUNO_PRINCIPAL.email, "/perfil", agora)
    }

    private fun semearInstitucional(cursoId: UUID, destinatarios: List<String>, agora: OffsetDateTime) {
        if (comunicacaoRepository.findByTitulo(DemoSeedCatalog.TITULO_COMUNICADO_INSTITUCIONAL) != null) {
            return
        }
        val autorId = usuarioRepository.findByEmail(DemoSeedCatalog.SECRETARIA.email).orElse(null)?.id ?: return
        val comunicacao = comunicacaoRepository.save(
            Comunicacao(
                Uuids.v7(),
                TipoComunicacao.INSTITUCIONAL,
                DemoSeedCatalog.TITULO_COMUNICADO_INSTITUCIONAL,
                "O período letivo **2026/2** termina em **12 de dezembro**. Regularize pendências de " +
                    "estágio, TCC e horas formativas com a secretaria até o encerramento.",
                PrioridadeComunicacao.HIGH,
                autorId,
                TipoAudiencia.CURSO,
                cursoId,
                null,
                agora,
            ),
        )
        destinatarios.forEach { entregar(comunicacao.id, it, null, agora) }
    }

    private fun semearTemplates() {
        val autorId = usuarioRepository.findByEmail(DemoSeedCatalog.ADMIN.email).orElse(null)?.id ?: return
        if (!templateRepository.existeNome(DemoSeedCatalog.TEMPLATE_BOAS_VINDAS_EGRESSO)) {
            templateRepository.criar(
                DemoSeedCatalog.TEMPLATE_BOAS_VINDAS_EGRESSO,
                "Bem-vindo(a) ao portal de egressos, {{nome}}",
                "Olá, {{nome}}!\n\nSeu acesso ao portal de egressos da UFPR/SEPT está ativo. " +
                    "Aqui você consulta seu diploma e reemite certificados.\n\n" +
                    "Em caso de dúvida, cite o protocolo {{protocolo}} ao falar com a secretaria.",
                autorId,
            )
        }
        if (!templateRepository.existeNome(DemoSeedCatalog.TEMPLATE_PROTOCOLO_EMITIDO)) {
            templateRepository.criar(
                DemoSeedCatalog.TEMPLATE_PROTOCOLO_EMITIDO,
                "Protocolo {{protocolo}} emitido",
                "Olá, {{nome}}.\n\nO protocolo {{protocolo}} da sua solicitação foi emitido e pode ser " +
                    "verificado publicamente em /publico/verificar-protocolo/{{protocolo}}.",
                autorId,
            )
        }
    }

    private fun entregar(comunicacaoId: UUID, email: String, acao: String?, agora: OffsetDateTime) {
        val usuarioId = usuarioRepository.findByEmail(email).orElse(null)?.id ?: return
        if (entregaRepository.findByComunicacaoEDestinatario(comunicacaoId, usuarioId) != null) {
            return
        }
        entregaRepository.save(
            ComunicacaoEntrega(
                Uuids.v7(),
                comunicacaoId,
                usuarioId,
                null,
                acao,
                true,
                true,
                agora,
            ),
        )
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(ComunicacaoDevDataLoader::class.java)

        /** Alunos matriculados na turma ADS 2026/2 (inclui o usuário em primeiro acesso). */
        private val EMAILS_TURMA: List<String> = listOf(
            DemoSeedCatalog.ALUNO_PRINCIPAL,
            DemoSeedCatalog.ALUNA_COLEGA,
            DemoSeedCatalog.ALUNO_COE,
            DemoSeedCatalog.ALUNA_CAMILA,
            DemoSeedCatalog.ALUNA_ISABELA,
            DemoSeedCatalog.ALUNO_PRIMEIRO_ACESSO,
        ).map { it.email }
    }
}
