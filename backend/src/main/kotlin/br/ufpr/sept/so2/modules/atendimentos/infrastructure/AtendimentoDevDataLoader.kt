package br.ufpr.sept.so2.modules.atendimentos.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.atendimentos.application.ports.AtendimentoRepository
import br.ufpr.sept.so2.modules.atendimentos.application.ports.CategoriaAtendimentoRepository
import br.ufpr.sept.so2.modules.atendimentos.domain.Atendimento
import br.ufpr.sept.so2.modules.atendimentos.domain.CategoriaAtendimento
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
import java.time.OffsetDateTime

/**
 * Categorias de atendimento são lista pequena de seed (RN-F5-007-03).
 * Não existe CRUD de categoria no admin nesta fatia.
 *
 * Com o seed da demo habilitado, registra 3 atendimentos presenciais (Matrícula, Documentação e
 * Estágio); o do aluno principal fica PENDENTE_CIENCIA.
 */
@Component
@Profile("dev")
@Order(70)
class AtendimentoDevDataLoader(
    private val properties: IamProperties,
    private val categoriaRepository: CategoriaAtendimentoRepository,
    private val atendimentoRepository: AtendimentoRepository,
    private val alunoRepository: AlunoRepository,
    private val usuarioRepository: UsuarioRepository,
) : ApplicationRunner {

    private data class Def(
        val aluno: DemoSeedCatalog.AlunoDemo,
        val categoria: String,
        val assunto: String,
        val resposta: String,
        val diasAtras: Long,
        val cienciaDada: Boolean,
    )

    override fun run(args: ApplicationArguments) {
        val agora = OffsetDateTime.now()
        val criadas = CATEGORIAS.count { nome -> garantirCategoria(nome, agora) }
        LOG.info("Categorias de atendimento prontas ({} novas de {}).", criadas, CATEGORIAS.size)
        if (properties.seed.enabled) {
            semearAtendimentos(agora)
        }
    }

    private fun garantirCategoria(nome: String, agora: OffsetDateTime): Boolean {
        if (categoriaRepository.findByNome(nome) != null) {
            return false
        }
        categoriaRepository.save(CategoriaAtendimento(Uuids.v7(), nome, true, agora, agora))
        return true
    }

    private fun semearAtendimentos(agora: OffsetDateTime) {
        val registrador = usuarioRepository.findByEmail(DemoSeedCatalog.SECRETARIA.email).orElse(null)
        if (registrador == null) {
            LOG.warn("Seed de atendimentos ignorado: secretaria ausente.")
            return
        }
        var criados = 0
        ATENDIMENTOS.forEach { def ->
            val aluno = alunoRepository.findByGrr(def.aluno.grr).orElse(null)
            val categoria = categoriaRepository.findByNome(def.categoria)
            if (aluno == null || categoria == null) {
                return@forEach
            }
            val jaExiste = atendimentoRepository.findByAluno(aluno.id, null, PageRequest.of(0, 50)).content
                .any { it.assunto == def.assunto }
            if (jaExiste) {
                return@forEach
            }
            val registro = Atendimento.registrar(
                Uuids.v7(),
                aluno.id,
                categoria.id,
                registrador.id,
                def.assunto,
                def.resposta,
                null,
                agora.minusDays(def.diasAtras),
            )
            if (def.cienciaDada) {
                registro.darCiencia("127.0.0.1", agora.minusDays(def.diasAtras).plusHours(3))
            }
            atendimentoRepository.save(registro)
            criados++
        }
        LOG.info("Atendimentos da demo prontos ({} novos de {}).", criados, ATENDIMENTOS.size)
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(AtendimentoDevDataLoader::class.java)

        private val CATEGORIAS = listOf(
            "Matrícula",
            "Documentação",
            "Estágio",
            "Formativas",
            "Outros",
        )

        private val ATENDIMENTOS = listOf(
            Def(
                DemoSeedCatalog.ALUNA_CAMILA,
                "Matrícula",
                "Dúvida sobre ajuste de matrícula em Banco de Dados",
                "Orientada a solicitar o ajuste pelo portal dentro do prazo do período 2026/2; " +
                    "há vagas na turma da tarde.",
                9,
                true,
            ),
            Def(
                DemoSeedCatalog.ALUNO_COE,
                "Documentação",
                "Retirada de histórico escolar parcial",
                "Histórico parcial emitido e entregue presencialmente; validade de 30 dias.",
                6,
                true,
            ),
            Def(
                DemoSeedCatalog.ALUNO_PRINCIPAL,
                "Estágio",
                "Orientação sobre o TCE e o relatório final de estágio",
                "O TCE foi recebido e segue para parecer da orientadora. O relatório final deve ser " +
                    "enviado pelo portal até o encerramento do estágio.",
                2,
                false,
            ),
        )
    }
}
