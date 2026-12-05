package br.ufpr.sept.so2.modules.academico.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoSecretarioRepository
import br.ufpr.sept.so2.modules.academico.application.ports.DisciplinaRepository
import br.ufpr.sept.so2.modules.academico.application.ports.PeriodoLetivoRepository
import br.ufpr.sept.so2.modules.academico.domain.Aluno
import br.ufpr.sept.so2.modules.academico.domain.AlunoSituacao
import br.ufpr.sept.so2.modules.academico.domain.Curso
import br.ufpr.sept.so2.modules.academico.domain.Disciplina
import br.ufpr.sept.so2.modules.academico.domain.PeriodoLetivo
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.shared.domain.valueobject.Email
import br.ufpr.sept.so2.shared.domain.valueobject.Grr
import br.ufpr.sept.so2.shared.infrastructure.Uuids
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID

@Component
@Profile("dev")
@Order(15)
class AcademicoDevDataLoader(
    private val properties: IamProperties,
    private val cursoRepository: CursoRepository,
    private val alunoRepository: AlunoRepository,
    private val cursoSecretarioRepository: CursoSecretarioRepository,
    private val periodoLetivoRepository: PeriodoLetivoRepository,
    private val disciplinaRepository: DisciplinaRepository,
    private val usuarioRepository: UsuarioRepository,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val agora = OffsetDateTime.now()
        val professorId = usuarioRepository.findByEmail("professor.dev@ufpr.br").orElse(null)?.id
        var curso = cursoRepository.findByCodigo(CODIGO_TADS).orElseGet {
            cursoRepository.save(
                Curso(
                    Uuids.v7(),
                    "Análise e Desenvolvimento de Sistemas",
                    "TADS",
                    CODIGO_TADS,
                    professorId,
                    120,
                    true,
                    agora,
                    agora,
                ),
            )
        }
        if (curso.idCoordenador == null && professorId != null) {
            curso.atualizar(null, null, null, professorId, null, null)
            curso = cursoRepository.save(curso)
        }
        usuarioRepository.findByEmail("secretaria.dev@ufpr.br").ifPresent { secretaria ->
            cursoSecretarioRepository.adicionarSeAusente(curso.id, secretaria.id)
        }
        garantirPeriodoVigente(agora)
        DISCIPLINAS_SEED.forEach { def ->
            criarDisciplinaSeAusente(curso.id, def, agora)
        }
        criarAlunoSeAusente("Aluno Dev", "GRR20240001", "aluno.dev@ufpr.br", curso.id, agora)
        criarAlunoSeAusente("Novo Dev", "GRR20240002", "novo.dev@ufpr.br", curso.id, agora)
        criarAlunoSeAusente(
            "Egresso Dev",
            "GRR20240006",
            "egresso.dev@ufpr.br",
            curso.id,
            agora,
            AlunoSituacao.EGRESSO,
        )
        LOG.info(
            "Cadastro acadêmico de desenvolvimento pronto (TADS, período vigente, disciplinas, aluno.dev, novo.dev, egresso.dev).",
        )
    }

    private fun garantirPeriodoVigente(agora: OffsetDateTime) {
        if (periodoLetivoRepository.existsByAnoAndSemestre(ANO_VIGENTE, SEMESTRE_VIGENTE)) {
            return
        }
        periodoLetivoRepository.save(
            PeriodoLetivo(
                Uuids.v7(),
                ANO_VIGENTE,
                SEMESTRE_VIGENTE,
                LocalDate.of(ANO_VIGENTE, 8, 3),
                LocalDate.of(ANO_VIGENTE, 12, 12),
                true,
                agora,
                agora,
            ),
        )
    }

    private fun criarDisciplinaSeAusente(idCurso: UUID, def: DisciplinaSeed, agora: OffsetDateTime) {
        if (disciplinaRepository.existsByCursoAndCodigo(idCurso, def.codigo)) {
            return
        }
        disciplinaRepository.save(
            Disciplina(
                Uuids.v7(),
                idCurso,
                def.codigo,
                def.nome,
                def.periodo,
                def.carga,
                def.creditos,
                true,
                agora,
                agora,
                def.vagas,
            ),
        )
    }

    private fun criarAlunoSeAusente(
        nome: String,
        grr: String,
        email: String,
        idCurso: UUID,
        agora: OffsetDateTime,
        situacao: AlunoSituacao = AlunoSituacao.MATRICULADO,
    ) {
        val usuarioId = usuarioRepository.findByEmail(email).orElse(null)?.id
        val existente = alunoRepository.findByGrr(grr)
        if (existente.isPresent) {
            val aluno = existente.get()
            if (aluno.idUsuario == null && usuarioId != null) {
                aluno.vincularUsuario(usuarioId)
                alunoRepository.save(aluno)
            }
            return
        }
        alunoRepository.save(
            Aluno(
                Uuids.v7(),
                nome,
                null,
                Grr.of(grr),
                Email.of(email),
                null,
                null,
                idCurso,
                situacao,
                true,
                agora,
                agora,
                usuarioId,
            ),
        )
    }

    private data class DisciplinaSeed(
        val codigo: String,
        val nome: String,
        val periodo: Int,
        val carga: Int,
        val creditos: Int,
        val vagas: Int,
    )

    companion object {
        const val CODIGO_TADS = "TADS-SEPT"
        private const val ANO_VIGENTE = 2026
        private const val SEMESTRE_VIGENTE = 2
        private val DISCIPLINAS_SEED = listOf(
            DisciplinaSeed("DS101", "Algoritmos e Programação", 1, 60, 4, 40),
            DisciplinaSeed("DS201", "Banco de Dados", 2, 60, 4, 35),
            DisciplinaSeed("DS301", "Engenharia de Software", 3, 60, 4, 30),
            DisciplinaSeed("DS302", "Sistemas Distribuídos", 3, 45, 3, 0),
        )
        private val LOG = LoggerFactory.getLogger(AcademicoDevDataLoader::class.java)
    }
}
