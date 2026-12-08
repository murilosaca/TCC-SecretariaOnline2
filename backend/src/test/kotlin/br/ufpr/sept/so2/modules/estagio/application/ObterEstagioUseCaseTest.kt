package br.ufpr.sept.so2.modules.estagio.application

import br.ufpr.sept.so2.modules.estagio.application.ports.AlunoEstagioPort
import br.ufpr.sept.so2.modules.estagio.application.ports.CoeMembroPort
import br.ufpr.sept.so2.modules.estagio.application.ports.EstagioRepository
import br.ufpr.sept.so2.modules.estagio.domain.DocumentoEstagio
import br.ufpr.sept.so2.modules.estagio.domain.Estagio
import br.ufpr.sept.so2.modules.estagio.domain.EstagioSituacao
import br.ufpr.sept.so2.modules.estagio.domain.TipoDocumentoEstagio
import br.ufpr.sept.so2.shared.domain.exception.RecursoNaoEncontradoException
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.StringSpec
import io.kotest.matchers.shouldBe
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID

class ObterEstagioUseCaseTest : StringSpec({
    val agora = OffsetDateTime.parse("2026-09-21T15:00:00Z")
    val cursoId = UUID.fromString("01800000-0000-7000-8000-00000000e001")
    val membroId = UUID.fromString("01800000-0000-7000-8000-00000000e002")
    val outroId = UUID.fromString("01800000-0000-7000-8000-00000000e003")
    val alunoId = UUID.fromString("01800000-0000-7000-8000-00000000e004")
    val estagio = Estagio.abrir(
        UUID.fromString("01800000-0000-7000-8000-00000000e005"),
        alunoId,
        cursoId,
        null,
        "Vértice Dados",
        "Juliana",
        LocalDate.parse("2026-08-17"),
        LocalDate.parse("2027-02-12"),
        agora,
        listOf(DocumentoEstagio.pendente(UUID.randomUUID(), TipoDocumentoEstagio.TCE)),
    )

    fun caso(membros: Set<UUID>) = ObterEstagioUseCase(
        object : AlunoEstagioPort {
            override fun resolver(usuarioId: UUID) = null
            override fun nomeDe(alunoId: UUID) = null
            override fun cadastro(alunoId: UUID) = null
        },
        RepositorioDoEstagio(estagio),
        object : CoeMembroPort {
            override fun cursosDoMembro(usuarioId: UUID) = if (usuarioId in membros) setOf(cursoId) else emptySet()
            override fun membrosDosCursos(cursoIds: Collection<UUID>) = membros.filter { cursoId in cursoIds }
            override fun ehMembro(usuarioId: UUID, curso: UUID) = usuarioId in membros && curso == cursoId
            override fun adicionarSeAusente(cursoId: UUID, usuarioId: UUID) = Unit
            override fun removerSePresente(cursoId: UUID, usuarioId: UUID) = Unit
        },
    )

    "membro da COE do curso abre estágio ainda sem orientador" {
        caso(setOf(membroId)).execute(estagio.id, membroId, listOf(EstagioAcesso.REVIEW)).id shouldBe estagio.id
    }

    "quem tem internship.review mas não é da COE do curso não abre estágio de outro" {
        shouldThrow<RecursoNaoEncontradoException> {
            caso(emptySet()).execute(estagio.id, outroId, listOf(EstagioAcesso.REVIEW))
        }
    }
})

private class RepositorioDoEstagio(private val estagio: Estagio) : EstagioRepository {
    override fun save(estagio: Estagio) = estagio
    override fun findById(id: UUID) = if (id == estagio.id) estagio else null
    override fun findByAluno(alunoId: UUID, situacao: EstagioSituacao?, pageable: Pageable): Page<Estagio> = vazio()
    override fun findParaRevisao(orientadorId: UUID, situacao: EstagioSituacao?, pageable: Pageable): Page<Estagio> =
        vazio()
    override fun findByCursos(cursoIds: Collection<UUID>, situacao: EstagioSituacao?, pageable: Pageable): Page<Estagio> =
        vazio()
    override fun findPoolCoe(cursoIds: Collection<UUID>, usuarioId: UUID): List<Estagio> = emptyList()
    override fun countSemOrientador(cursoIds: Collection<UUID>) = 0L
    override fun countAtribuidosAtivos(cursoIds: Collection<UUID>, orientadorId: UUID) = 0L
    override fun countConcluidosDesde(cursoIds: Collection<UUID>, inicio: OffsetDateTime) = 0L
    override fun countCargaAtiva(cursoIds: Collection<UUID>, orientadorIds: Collection<UUID>): Map<UUID, Long> =
        emptyMap()
    override fun existsByAluno(alunoId: UUID) = false
    override fun existsSemOrientador(cursoId: UUID) = false

    private fun vazio(): Nothing = throw UnsupportedOperationException()
}
