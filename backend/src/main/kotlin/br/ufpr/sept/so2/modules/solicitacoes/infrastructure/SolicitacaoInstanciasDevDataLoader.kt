package br.ufpr.sept.so2.modules.solicitacoes.infrastructure

import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.modules.solicitacoes.application.GerarProtocoloUseCase
import br.ufpr.sept.so2.modules.solicitacoes.application.WorkflowJsonParser
import br.ufpr.sept.so2.modules.solicitacoes.application.ports.SolicitacaoRepository
import br.ufpr.sept.so2.modules.solicitacoes.application.ports.TipoSolicitacaoRepository
import br.ufpr.sept.so2.modules.solicitacoes.domain.Protocolo
import br.ufpr.sept.so2.modules.solicitacoes.domain.Solicitacao
import br.ufpr.sept.so2.modules.solicitacoes.domain.SolicitacaoEvento
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import java.time.OffsetDateTime
import java.util.UUID

/**
 * Instâncias de solicitação da demo (motor genérico, sem tela por tipo):
 * - 7 DECLARACAO_SIMPLES: 4 EM_ANALISE (2 com prazo vencido), 1 EM_AJUSTE, 1 INDEFERIDA e
 *   1 DELIBERADA (com protocolo PDF emitido, verificável em /publico/verificar-protocolo);
 * - 3 AUTORIZACAO_IMAGEM: 2 ABERTA e 1 DEFERIDA.
 *
 * Usa o construtor de `Solicitacao` porque `prazoEm` é imutável e precisa ficar no passado
 * para os casos de atraso. Protocolos fixos (PROT-2026-9000N) e ids determinísticos garantem
 * idempotência.
 */
@Component
@Profile("dev")
@Order(30)
class SolicitacaoInstanciasDevDataLoader(
    private val properties: IamProperties,
    private val tipoRepository: TipoSolicitacaoRepository,
    private val solicitacaoRepository: SolicitacaoRepository,
    private val usuarioRepository: UsuarioRepository,
    private val gerarProtocoloUseCase: GerarProtocoloUseCase,
    private val workflowJsonParser: WorkflowJsonParser,
    private val objectMapper: ObjectMapper,
) : ApplicationRunner {

    private data class Passo(
        val de: String,
        val para: String,
        val ator: DemoSeedCatalog.Pessoa,
        val parecer: String,
        val diasAposCriacao: Long,
    )

    private data class Def(
        val chave: String,
        val tipoCodigo: String,
        val solicitante: DemoSeedCatalog.AlunoDemo,
        val numeroProtocolo: Int,
        val diasAtras: Long,
        val payload: Map<String, String>,
        val passos: List<Passo> = emptyList(),
        val gerarPdfProtocolo: Boolean = false,
    )

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val agora = OffsetDateTime.now()
        var criadas = 0
        definicoes().forEach { def ->
            if (semear(def, agora)) {
                criadas++
            }
        }
        LOG.info("Solicitações da demo prontas ({} novas de {}).", criadas, definicoes().size)
    }

    private fun semear(def: Def, agora: OffsetDateTime): Boolean {
        val id = DemoSeedCatalog.idDeterministico(def.chave)
        val existente = solicitacaoRepository.findById(id)
        if (existente.isPresent) {
            emitirProtocoloSeNecessario(def, existente.get())
            return false
        }
        val tipo = tipoRepository.findByCodigo(def.tipoCodigo).orElse(null)
        if (tipo == null) {
            LOG.warn("Seed de solicitações: tipo {} ausente; instância {} ignorada.", def.tipoCodigo, def.chave)
            return false
        }
        val solicitante = usuarioRepository.findByEmail(def.solicitante.email).orElse(null)
        if (solicitante == null) {
            LOG.warn("Seed de solicitações: solicitante {} ausente.", def.solicitante.email)
            return false
        }
        val workflow = workflowJsonParser.parse(tipo.workflowJson).inicial
        val criadaEm = agora.minusDays(def.diasAtras)
        val payloadJson = objectMapper.writeValueAsString(def.payload)
        val eventos = mutableListOf(
            SolicitacaoEvento(
                DemoSeedCatalog.idDeterministico("${def.chave}:criada"),
                Solicitacao.EVENTO_CRIADA,
                null,
                workflow,
                solicitante.id,
                null,
                payloadJson,
                criadaEm,
            ),
        )
        var estado = workflow
        var atualizadaEm = criadaEm
        var deliberadorId: UUID? = null
        def.passos.forEachIndexed { indice, passo ->
            val ator = usuarioRepository.findByEmail(passo.ator.email).orElse(null)
            val quando = criadaEm.plusDays(passo.diasAposCriacao)
            eventos += SolicitacaoEvento(
                DemoSeedCatalog.idDeterministico("${def.chave}:passo$indice"),
                Solicitacao.EVENTO_TRANSICAO,
                passo.de,
                passo.para,
                ator?.id,
                passo.parecer,
                null,
                quando,
            )
            estado = passo.para
            atualizadaEm = quando
            deliberadorId = ator?.id
        }
        val salva = solicitacaoRepository.save(
            Solicitacao(
                id,
                tipo.id,
                tipo.codigo,
                tipo.nome,
                tipo.versao,
                solicitante.id,
                Protocolo.formatar(DemoSeedCatalog.ANO_PROTOCOLO, DemoSeedCatalog.PROTOCOLO_BASE + def.numeroProtocolo),
                estado,
                payloadJson,
                tipo.formSchema,
                tipo.workflowJson,
                criadaEm.plusDays(tipo.prazoDias.toLong()),
                null,
                deliberadorId,
                eventos,
                criadaEm,
                atualizadaEm,
            ),
        )
        emitirProtocoloSeNecessario(def, salva)
        return true
    }

    /** Protocolo PDF real (hash + storage) para a solicitação DELIBERADA, como no fluxo do aluno. */
    private fun emitirProtocoloSeNecessario(def: Def, solicitacao: Solicitacao) {
        if (!def.gerarPdfProtocolo || solicitacao.estado != GerarProtocoloUseCase.ESTADO) {
            return
        }
        if (!solicitacao.hashSha256.isNullOrBlank()) {
            return
        }
        try {
            gerarProtocoloUseCase.execute(solicitacao.id, solicitacao.solicitanteId)
        } catch (e: Exception) {
            LOG.warn("Seed de solicitações: protocolo PDF de {} não gerado ({}).", solicitacao.protocolo, e.javaClass.simpleName)
        }
    }

    private fun definicoes(): List<Def> {
        val marina = DemoSeedCatalog.PROFESSORA_TADS
        val secretaria = DemoSeedCatalog.SECRETARIA
        val decl = DeclaracaoSimplesSeed.CODIGO
        val img = AutorizacaoImagemSeed.CODIGO
        return listOf(
            Def(
                "decl-joao-analise", decl, DemoSeedCatalog.ALUNO_PRINCIPAL, 1, 3,
                mapOf(
                    "finalidade" to "Comprovação de matrícula para renovação de estágio",
                    "observacao" to "Necessária até o dia 15 para entrega na empresa.",
                ),
            ),
            Def(
                "decl-beatriz-vencida", decl, DemoSeedCatalog.ALUNA_COLEGA, 2, 20,
                mapOf("finalidade" to "Declaração de vínculo para solicitação de bolsa de pesquisa"),
            ),
            Def(
                "decl-lucas-vencida", decl, DemoSeedCatalog.ALUNO_COE, 3, 24,
                mapOf(
                    "finalidade" to "Declaração de carga horária cursada para validação de estágio",
                    "observacao" to "A empresa exige o documento com assinatura digital.",
                ),
            ),
            Def(
                "decl-camila-analise", decl, DemoSeedCatalog.ALUNA_CAMILA, 4, 2,
                mapOf("finalidade" to "Comprovante de matrícula para meia-entrada no transporte"),
            ),
            Def(
                DemoSeedCatalog.CHAVE_SOLICITACAO_AJUSTE, decl, DemoSeedCatalog.ALUNA_ISABELA, 5, 9,
                mapOf("finalidade" to "Declaração de aluno regular"),
                passos = listOf(
                    Passo(
                        "EM_ANALISE", "EM_AJUSTE", marina,
                        "Informe o órgão destinatário e o período de validade desejado para emitir a declaração.",
                        2,
                    ),
                ),
            ),
            Def(
                "decl-joao-indeferida", decl, DemoSeedCatalog.ALUNO_PRINCIPAL, 6, 16,
                mapOf("finalidade" to "Declaração de conclusão de curso para processo seletivo"),
                passos = listOf(
                    Passo(
                        "EM_ANALISE", "INDEFERIDA", marina,
                        "Indeferido: o aluno ainda não concluiu o curso. Solicite declaração de aluno regular.",
                        3,
                    ),
                ),
            ),
            Def(
                DemoSeedCatalog.CHAVE_SOLICITACAO_DELIBERADA, decl, DemoSeedCatalog.ALUNA_FORMANDA, 7, 6,
                mapOf(
                    "finalidade" to "Comprovação de situação de formanda para colação de grau",
                    "observacao" to "Previsão de colação em fevereiro de 2027.",
                ),
                passos = listOf(
                    Passo(
                        "EM_ANALISE", "DELIBERADA", marina,
                        "Deferido: situação de formanda confirmada no cadastro acadêmico.",
                        2,
                    ),
                ),
                gerarPdfProtocolo = true,
            ),
            Def(
                "img-camila-aberta", img, DemoSeedCatalog.ALUNA_CAMILA, 8, 4,
                mapOf("declaracao" to "Autorizo o uso da minha imagem em materiais institucionais do SEPT/UFPR."),
            ),
            Def(
                "img-isabela-aberta", img, DemoSeedCatalog.ALUNA_ISABELA, 9, 1,
                mapOf("declaracao" to "Autorizo o uso da minha imagem na divulgação da Semana de Tecnologia."),
            ),
            Def(
                "img-beatriz-deferida", img, DemoSeedCatalog.ALUNA_COLEGA, 10, 12,
                mapOf("declaracao" to "Autorizo o uso da minha imagem em registros fotográficos de eventos do curso."),
                passos = listOf(
                    Passo("ABERTA", "DEFERIDA", secretaria, "Autorização conferida e arquivada.", 1),
                ),
            ),
        )
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(SolicitacaoInstanciasDevDataLoader::class.java)
    }
}
