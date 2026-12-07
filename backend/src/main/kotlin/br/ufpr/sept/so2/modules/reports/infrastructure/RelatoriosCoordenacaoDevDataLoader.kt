package br.ufpr.sept.so2.modules.reports.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.PeriodoLetivoRepository
import br.ufpr.sept.so2.modules.academico.domain.PeriodoLetivo
import br.ufpr.sept.so2.modules.arquivos.application.ports.ObjectStoragePort
import br.ufpr.sept.so2.modules.formativas.application.ports.FormativaRepository
import br.ufpr.sept.so2.modules.formativas.application.ports.TipoAtividadeFormativaRepository
import br.ufpr.sept.so2.modules.formativas.domain.Formativa
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.shared.infrastructure.Uuids
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.data.domain.PageRequest
import org.springframework.stereotype.Component
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneOffset

/**
 * Seed de demo para /coordenacao/relatorios: períodos letivos anteriores (o vigente 2026/2 nasce
 * no `AcademicoDevDataLoader`) e formativas por comprovante aprovadas/indeferidas e datadas, para
 * as séries históricas não ficarem vazias.
 */
@Component
@Profile("dev")
@Order(29)
class RelatoriosCoordenacaoDevDataLoader(
    private val properties: IamProperties,
    private val cursoRepository: CursoRepository,
    private val periodoRepository: PeriodoLetivoRepository,
    private val alunoRepository: AlunoRepository,
    private val usuarioRepository: UsuarioRepository,
    private val tipoRepository: TipoAtividadeFormativaRepository,
    private val formativaRepository: FormativaRepository,
    private val objectStoragePort: ObjectStoragePort,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val curso = cursoRepository.findByCodigo(DemoSeedCatalog.CODIGO_TADS).orElse(null)
        if (curso == null) {
            LOG.warn("Seed de relatórios ignorado: curso TADS ausente.")
            return
        }
        val aluno = alunoRepository.findByGrr(DemoSeedCatalog.ALUNO_PRINCIPAL.grr).orElse(null)
        val colega = alunoRepository.findByGrr(DemoSeedCatalog.ALUNA_COLEGA.grr).orElse(null)
        if (aluno == null) {
            LOG.warn("Seed de relatórios ignorado: aluno principal ausente.")
            return
        }
        val revisor = usuarioRepository.findByEmail(DemoSeedCatalog.CAAF_1.email).orElseGet {
            usuarioRepository.findByEmail(DemoSeedCatalog.PROFESSORA_TADS.email).orElse(null)
        }
        if (revisor == null) {
            LOG.warn("Seed de relatórios ignorado: revisor ausente.")
            return
        }
        val tipo = tipoRepository.findByCursoENome(curso.id, TIPO_NOME)
        if (tipo == null) {
            LOG.warn("Seed de relatórios ignorado: tipo de atividade ausente.")
            return
        }

        PERIODOS.forEach { def ->
            if (!periodoRepository.existsByAnoAndSemestre(def.ano, def.semestre)) {
                val agora = OffsetDateTime.now()
                periodoRepository.save(
                    PeriodoLetivo(Uuids.v7(), def.ano, def.semestre, def.inicio, def.fim, true, agora, agora),
                )
            }
        }

        val titulosSemeados = PERIODOS.flatMap { listOf(it.tituloAprovada, it.tituloIndeferida) }.toSet()
        val jaSemeado = formativaRepository.findByAluno(aluno.id, PageRequest.of(0, 100)).content
            .any { it.titulo in titulosSemeados }
        if (jaSemeado) {
            LOG.info("Histórico de formativas da demo já presente; períodos garantidos.")
            return
        }

        PERIODOS.forEachIndexed { indice, def ->
            val meio = def.inicio.plusDays(45).atStartOfDay().atOffset(ZoneOffset.UTC)
            val alvo = if (indice % 2 == 0) aluno else (colega ?: aluno)
            val aprovada = formativaComprovante(
                alvo.id,
                tipo.id,
                def.tituloAprovada,
                4 + indice * 2,
                meio.minusDays(3),
            )
            aprovada.aprovar(
                "Comprovante conferido: carga horária e emissor validados pela CAAF.",
                revisor.id,
                meio,
            )
            formativaRepository.save(aprovada)

            val indeferida = formativaComprovante(aluno.id, tipo.id, def.tituloIndeferida, 2, meio.minusDays(2))
            indeferida.indeferir(
                "Comprovante insuficiente: não consta a carga horária nem o emissor do curso.",
                revisor.id,
                meio.plusDays(1),
            )
            formativaRepository.save(indeferida)
        }

        LOG.info(
            "Relatórios de coordenação da demo prontos ({} períodos anteriores + formativas datadas).",
            PERIODOS.size,
        )
    }

    private fun formativaComprovante(
        alunoId: java.util.UUID,
        tipoId: java.util.UUID,
        titulo: String,
        carga: Int,
        enviadaEm: OffsetDateTime,
    ): Formativa {
        val id = Uuids.v7()
        val chave = "formativas/$id/comprovante.pdf"
        objectStoragePort.putObject(chave, "application/pdf", DemoSeedCatalog.pdfDemo(titulo))
        return Formativa.viaComprovante(id, alunoId, tipoId, titulo, carga, chave, enviadaEm)
    }

    private data class PeriodoDef(
        val ano: Int,
        val semestre: Int,
        val inicio: LocalDate,
        val fim: LocalDate,
        val tituloAprovada: String,
        val tituloIndeferida: String,
    )

    companion object {
        private const val TIPO_NOME = "Curso de extensão"
        private val PERIODOS = listOf(
            PeriodoDef(
                2025, 1, LocalDate.of(2025, 2, 17), LocalDate.of(2025, 6, 28),
                "Curso de extensão: Introdução ao Python para Análise de Dados",
                "Curso livre de Excel Avançado (sem emissor identificado)",
            ),
            PeriodoDef(
                2025, 2, LocalDate.of(2025, 8, 4), LocalDate.of(2025, 12, 13),
                "Curso de extensão: Fundamentos de Banco de Dados Relacionais",
                "Webinar de Marketing Digital (sem carga horária)",
            ),
            PeriodoDef(
                2026, 1, LocalDate.of(2026, 2, 16), LocalDate.of(2026, 6, 27),
                "Curso de extensão: Desenvolvimento Web com React e TypeScript",
                "Curso de Design Gráfico (fora da área do curso)",
            ),
        )
        private val LOG = LoggerFactory.getLogger(RelatoriosCoordenacaoDevDataLoader::class.java)
    }
}
