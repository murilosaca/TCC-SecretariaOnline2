package br.ufpr.sept.so2.modules.iam.infrastructure

import br.ufpr.sept.so2.modules.iam.infrastructure.persistence.OutboxEventJpaEntity
import br.ufpr.sept.so2.modules.iam.infrastructure.persistence.OutboxEventJpaRepository
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.data.domain.PageRequest
import org.springframework.stereotype.Component

/**
 * Duas linhas de Outbox em FAILED para a tela de jobs/Outbox do admin (reentrega manual).
 * `OutboxPort.enqueue` devolve `Unit` e sempre cria PENDING; por isso o seed grava a entidade
 * direto e aplica `marcarFalha`. O dispatcher só reclama PENDING, então estas linhas ficam
 * paradas até o admin reentregar.
 */
@Component
@Profile("dev")
@Order(95)
class OutboxFailedDevDataLoader(
    private val properties: IamProperties,
    private val outboxRepository: OutboxEventJpaRepository,
    private val objectMapper: ObjectMapper,
) : ApplicationRunner {

    private data class Falha(
        val tipo: String,
        val chaveSolicitacao: String,
        val numeroProtocolo: Int,
        val estado: String,
        val tentativas: Int,
        val erro: String,
    )

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        var criadas = 0
        FALHAS.forEach { falha ->
            val solicitacaoId = DemoSeedCatalog.idDeterministico(falha.chaveSolicitacao).toString()
            val jaExiste = outboxRepository
                .filtrar(OutboxEventJpaEntity.STATUS_FAILED, falha.tipo, PageRequest.of(0, 50))
                .content
                .any { it.payload?.contains(solicitacaoId) == true }
            if (jaExiste) {
                return@forEach
            }
            val payload = objectMapper.writeValueAsString(
                mapOf(
                    "solicitacaoId" to solicitacaoId,
                    "protocolo" to "PROT-%d-%05d".format(
                        DemoSeedCatalog.ANO_PROTOCOLO,
                        DemoSeedCatalog.PROTOCOLO_BASE + falha.numeroProtocolo,
                    ),
                    "estado" to falha.estado,
                ),
            )
            val evento = OutboxEventJpaEntity(falha.tipo, payload)
            evento.marcarFalha(falha.tentativas, falha.erro)
            outboxRepository.save(evento)
            criadas++
        }
        LOG.info("Outbox da demo pronto ({} linhas FAILED novas de {}).", criadas, FALHAS.size)
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(OutboxFailedDevDataLoader::class.java)

        private val FALHAS = listOf(
            Falha(
                "solicitacao.deliberada",
                DemoSeedCatalog.CHAVE_SOLICITACAO_DELIBERADA,
                7,
                "DELIBERADA",
                3,
                "SMTP 451: caixa postal do destinatário temporariamente indisponível",
            ),
            Falha(
                "solicitacao.ajuste_solicitado",
                DemoSeedCatalog.CHAVE_SOLICITACAO_AJUSTE,
                5,
                "EM_AJUSTE",
                2,
                "SMTP 421: tempo esgotado ao conectar ao servidor de e-mail",
            ),
        )
    }
}
