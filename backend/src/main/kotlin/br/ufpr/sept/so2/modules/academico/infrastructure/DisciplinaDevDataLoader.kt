package br.ufpr.sept.so2.modules.academico.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.DisciplinaRepository
import br.ufpr.sept.so2.modules.academico.domain.Disciplina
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

/** Grade da demo: 6 disciplinas do TADS com código, período, carga, créditos e vagas. */
@Component
@Profile("dev")
@Order(16)
class DisciplinaDevDataLoader(
    private val properties: IamProperties,
    private val cursoRepository: CursoRepository,
    private val disciplinaRepository: DisciplinaRepository,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val curso = cursoRepository.findByCodigo(DemoSeedCatalog.CODIGO_TADS).orElse(null)
        if (curso == null) {
            LOG.warn("Seed de disciplinas ignorado: curso TADS ausente.")
            return
        }
        val agora = OffsetDateTime.now()
        val criadas = DemoSeedCatalog.DISCIPLINAS_TADS.count { demo ->
            if (disciplinaRepository.existsByCursoAndCodigo(curso.id, demo.codigo)) {
                return@count false
            }
            disciplinaRepository.save(
                Disciplina(
                    Uuids.v7(),
                    curso.id,
                    demo.codigo,
                    demo.nome,
                    demo.periodo,
                    demo.cargaHoraria,
                    demo.creditos,
                    true,
                    agora,
                    agora,
                    demo.vagas,
                ),
            )
            true
        }
        LOG.info(
            "Disciplinas da demo prontas (TADS, {} novas de {}).",
            criadas,
            DemoSeedCatalog.DISCIPLINAS_TADS.size,
        )
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(DisciplinaDevDataLoader::class.java)
    }
}
