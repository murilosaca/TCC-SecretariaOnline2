package br.ufpr.sept.so2.modules.tcc.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.domain.Aluno
import br.ufpr.sept.so2.modules.arquivos.application.ports.ObjectStoragePort
import br.ufpr.sept.so2.modules.arquivos.domain.StorageKey
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.domain.Usuario
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.modules.tcc.application.ports.TccRepository
import br.ufpr.sept.so2.modules.tcc.domain.MembroBancaTcc
import br.ufpr.sept.so2.modules.tcc.domain.PapelBancaTcc
import br.ufpr.sept.so2.modules.tcc.domain.Tcc
import br.ufpr.sept.so2.shared.infrastructure.Uuids
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.data.domain.PageRequest
import org.springframework.stereotype.Component
import java.math.BigDecimal
import java.time.LocalDate
import java.time.OffsetDateTime

/**
 * TCC do aluno principal SUBMETIDO (aguardando nota da orientadora) e TCC da colega já
 * avaliado (APROVADO com nota).
 */
@Component
@Profile("dev")
@Order(21)
class TccDevDataLoader(
    private val properties: IamProperties,
    private val alunoRepository: AlunoRepository,
    private val usuarioRepository: UsuarioRepository,
    private val tccRepository: TccRepository,
    private val objectStoragePort: ObjectStoragePort,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val orientadora = usuarioRepository.findByEmail(DemoSeedCatalog.PROFESSORA_TADS.email).orElse(null)
        if (orientadora == null) {
            LOG.warn("Seed de TCC ignorado: orientadora ausente.")
            return
        }
        val aluno = alunoRepository.findByGrr(DemoSeedCatalog.ALUNO_PRINCIPAL.grr).orElse(null)
        val colega = alunoRepository.findByGrr(DemoSeedCatalog.ALUNA_COLEGA.grr).orElse(null)
        if (aluno == null && colega == null) {
            LOG.warn("Seed de TCC ignorado: cadastro dos alunos da demo ausente.")
            return
        }
        if (aluno != null) {
            garantirSubmetido(
                aluno,
                orientadora,
                DemoSeedCatalog.TCC_TITULO_PRINCIPAL,
                LocalDate.of(2026, 12, 18),
                LocalDate.of(2026, 12, 4),
            )
        }
        if (colega != null) {
            val tcc = garantirSubmetido(
                colega,
                orientadora,
                DemoSeedCatalog.TCC_TITULO_COLEGA,
                LocalDate.of(2026, 11, 12),
                LocalDate.of(2026, 10, 3),
            )
            if (tcc.estado.podeAvaliar()) {
                tcc.avaliar(
                    "APROVAR",
                    BigDecimal("8.5"),
                    "Trabalho aprovado: boa fundamentação, implementação consistente e defesa clara.",
                    orientadora.id,
                    Uuids.v7(),
                    OffsetDateTime.now(),
                )
                tccRepository.save(tcc)
            }
        }
        LOG.info(
            "TCCs da demo prontos (aluno principal SUBMETIDO; colega APROVADO; orientadora {}).",
            DemoSeedCatalog.PROFESSORA_TADS.email,
        )
    }

    private fun garantirSubmetido(
        aluno: Aluno,
        orientador: Usuario,
        titulo: String,
        defesa: LocalDate,
        entrega: LocalDate,
    ): Tcc {
        val existente = tccRepository.findByAluno(aluno.id, null, PageRequest.of(0, 1)).content.firstOrNull()
        val tcc = existente ?: tccRepository.save(
            Tcc.abrir(
                Uuids.v7(),
                aluno.id,
                aluno.idCurso,
                titulo,
                defesa,
                entrega,
                OffsetDateTime.now(),
                listOf(MembroBancaTcc(Uuids.v7(), orientador.id, PapelBancaTcc.ORIENTADOR)),
            ),
        )
        if (!tcc.podeEnviar()) {
            return tcc
        }
        val agora = OffsetDateTime.now()
        val pdf = DemoSeedCatalog.pdfDemo("TCC - ${tcc.titulo}")
        val storageKey = StorageKey.tccVersaoFinal(tcc.id).value
        tcc.enviarVersaoFinal(NOME_ARQUIVO, "application/pdf", pdf, storageKey, agora)
        objectStoragePort.putObject(storageKey, "application/pdf", pdf)
        return tccRepository.save(tcc)
    }

    companion object {
        private const val NOME_ARQUIVO = "tcc-versao-final.pdf"
        private val LOG = LoggerFactory.getLogger(TccDevDataLoader::class.java)
    }
}
