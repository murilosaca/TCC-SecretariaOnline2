package br.ufpr.sept.so2.modules.estagio.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.estagio.application.ports.CoeMembroPort
import br.ufpr.sept.so2.modules.estagio.application.ports.EstagioRepository
import br.ufpr.sept.so2.modules.estagio.domain.DocumentoEstagio
import br.ufpr.sept.so2.modules.estagio.domain.Estagio
import br.ufpr.sept.so2.modules.estagio.domain.TipoDocumentoEstagio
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
import java.time.LocalDate
import java.time.OffsetDateTime

/**
 * Pool COE do TADS: só o membro dedicado (`sergio.tavares`) e um estágio ABERTO sem orientador
 * de outro aluno (o aluno principal já tem estágio orientado em `EstagioDevDataLoader`).
 * A professora do TADS orienta, mas não entra na comissão. O seed também desfaz esse vínculo
 * se uma subida anterior a tiver gravado.
 */
@Component
@Profile("dev")
@Order(25)
class CoeDevDataLoader(
    private val properties: IamProperties,
    private val cursoRepository: CursoRepository,
    private val alunoRepository: AlunoRepository,
    private val usuarioRepository: UsuarioRepository,
    private val coeMembroPort: CoeMembroPort,
    private val estagioRepository: EstagioRepository,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val curso = cursoRepository.findByCodigo(DemoSeedCatalog.CODIGO_TADS).orElse(null)
        if (curso == null) {
            LOG.warn("Seed COE ignorado: curso TADS ausente.")
            return
        }
        usuarioRepository.findByEmail(DemoSeedCatalog.PROFESSORA_TADS.email).ifPresent { professora ->
            coeMembroPort.removerSePresente(curso.id, professora.id)
        }
        usuarioRepository.findByEmail(DemoSeedCatalog.COE.email).ifPresent { membro ->
            coeMembroPort.adicionarSeAusente(curso.id, membro.id)
        }
        val aluno = alunoRepository.findByGrr(DemoSeedCatalog.ALUNO_COE.grr).orElse(null)
        if (aluno == null) {
            LOG.warn("Seed do pool COE sem estágio: aluno do pool ausente.")
            return
        }
        if (estagioRepository.existsByAluno(aluno.id)) {
            LOG.info("Pool COE da demo pronto (TADS, estágio de {} já existe).", DemoSeedCatalog.ALUNO_COE.nome)
            return
        }
        val agora = OffsetDateTime.now()
        estagioRepository.save(
            Estagio.abrir(
                Uuids.v7(),
                aluno.id,
                aluno.idCurso,
                null,
                DemoSeedCatalog.EMPRESA_ESTAGIO_COE,
                DemoSeedCatalog.SUPERVISOR_ESTAGIO_COE,
                LocalDate.of(2026, 8, 17),
                LocalDate.of(2027, 2, 12),
                agora,
                listOf(
                    DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.TCE),
                    DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.RELATORIO_FINAL),
                ),
            ),
        )
        LOG.info("Pool COE da demo pronto (TADS, estágio sem orientador para {}).", DemoSeedCatalog.ALUNO_COE.nome)
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(CoeDevDataLoader::class.java)
    }
}
