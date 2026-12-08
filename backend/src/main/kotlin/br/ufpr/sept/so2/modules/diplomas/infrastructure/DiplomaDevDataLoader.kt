package br.ufpr.sept.so2.modules.diplomas.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.PeriodoLetivoRepository
import br.ufpr.sept.so2.modules.arquivos.application.ports.ObjectStoragePort
import br.ufpr.sept.so2.modules.arquivos.domain.StorageKey
import br.ufpr.sept.so2.modules.diplomas.application.ports.DiplomaRepository
import br.ufpr.sept.so2.modules.diplomas.domain.Diploma
import br.ufpr.sept.so2.modules.diplomas.domain.MetodoEntregaDiploma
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
import java.time.ZoneOffset

/**
 * Diplomas da demo: egressa 1 com diploma registrado e PDF para download, e egresso 2 com diploma
 * ENTREGUE (retirada presencial, PDF anexado).
 */
@Component
@Profile("dev")
@Order(35)
class DiplomaDevDataLoader(
    private val properties: IamProperties,
    private val alunoRepository: AlunoRepository,
    private val periodoRepository: PeriodoLetivoRepository,
    private val diplomaRepository: DiplomaRepository,
    private val objectStoragePort: ObjectStoragePort,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val agora = OffsetDateTime.now()
        val periodoColacaoPendente = periodoRepository.findAll()
            .firstOrNull { it.ano == 2025 && it.semestre == 1 }
            ?.id

        val pendente = alunoRepository.findByGrr(DemoSeedCatalog.EGRESSA_1.grr).orElse(null)
        if (pendente != null) {
            val diploma = diplomaRepository.findByAluno(pendente.id)
                ?: diplomaRepository.save(
                    Diploma.registrar(
                        Uuids.v7(),
                        pendente.id,
                        pendente.idCurso,
                        periodoColacaoPendente,
                        "TADS-2025-0187",
                        LocalDate.of(2025, 7, 11).atTime(14, 0).atOffset(ZoneOffset.of("-03:00")),
                        "L-14",
                        "F-212",
                        "TADS 2025/1",
                        agora,
                    ),
                )
            if (!diploma.temPdf()) {
                val chave = StorageKey.diploma(diploma.id).value
                objectStoragePort.putObject(chave, "application/pdf", DemoSeedCatalog.pdfDemo("Diploma TADS-2025-0187"))
                diploma.anexarPdf(chave, agora)
                diplomaRepository.save(diploma)
            }
        }

        val entregue = alunoRepository.findByGrr(DemoSeedCatalog.EGRESSO_2.grr).orElse(null)
        if (entregue != null && !diplomaRepository.existsByAluno(entregue.id)) {
            val diploma = Diploma.registrar(
                Uuids.v7(),
                entregue.id,
                entregue.idCurso,
                null,
                "TADS-2022-0094",
                LocalDate.of(2022, 3, 18).atTime(10, 0).atOffset(ZoneOffset.of("-03:00")),
                "L-11",
                "F-087",
                "TADS 2021/2",
                agora,
            )
            val chave = StorageKey.diploma(diploma.id).value
            objectStoragePort.putObject(chave, "application/pdf", DemoSeedCatalog.pdfDemo("Diploma TADS-2022-0094"))
            diploma.anexarPdf(chave, agora)
            diploma.confirmarEntrega(
                MetodoEntregaDiploma.PRESENCIAL,
                LocalDate.of(2022, 5, 6).atTime(15, 30).atOffset(ZoneOffset.of("-03:00")),
                agora,
            )
            diplomaRepository.save(diploma)
        }
        LOG.info("Diplomas da demo prontos (egressa 1 com PDF, egresso 2 ENTREGUE).")
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(DiplomaDevDataLoader::class.java)
    }
}
