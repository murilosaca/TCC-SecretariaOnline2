package br.ufpr.sept.so2.modules.academico.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoSecretarioRepository
import br.ufpr.sept.so2.modules.academico.application.ports.PeriodoLetivoRepository
import br.ufpr.sept.so2.modules.academico.domain.Aluno
import br.ufpr.sept.so2.modules.academico.domain.AlunoSituacao
import br.ufpr.sept.so2.modules.academico.domain.Curso
import br.ufpr.sept.so2.modules.academico.domain.PeriodoLetivo
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.shared.domain.valueobject.Email
import br.ufpr.sept.so2.shared.domain.valueobject.Grr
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
import java.util.UUID

/**
 * Cursos TADS e GI (coordenação + secretaria), alunos da demo e período letivo vigente 2026/2.
 *
 * EventoCalendario não existe no domínio: não há seed de calendário além de `PeriodoLetivo`.
 */
@Component
@Profile("dev")
@Order(15)
class AcademicoDevDataLoader(
    private val properties: IamProperties,
    private val cursoRepository: CursoRepository,
    private val alunoRepository: AlunoRepository,
    private val cursoSecretarioRepository: CursoSecretarioRepository,
    private val periodoRepository: PeriodoLetivoRepository,
    private val usuarioRepository: UsuarioRepository,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val agora = OffsetDateTime.now()
        val coordenadorTads = idUsuario(DemoSeedCatalog.PROFESSORA_TADS.email)
        val coordenadorGi = idUsuario(DemoSeedCatalog.COORDENADOR_GI.email)
        val secretariaId = idUsuario(DemoSeedCatalog.SECRETARIA.email)

        val tads = garantirCurso(
            DemoSeedCatalog.NOME_TADS,
            DemoSeedCatalog.SIGLA_TADS,
            DemoSeedCatalog.CODIGO_TADS,
            coordenadorTads,
            DemoSeedCatalog.HORAS_FORMATIVAS_TADS,
            agora,
        )
        val gi = garantirCurso(
            DemoSeedCatalog.NOME_GI,
            DemoSeedCatalog.SIGLA_GI,
            DemoSeedCatalog.CODIGO_GI,
            coordenadorGi,
            DemoSeedCatalog.HORAS_FORMATIVAS_GI,
            agora,
        )
        if (secretariaId != null) {
            cursoSecretarioRepository.adicionarSeAusente(tads.id, secretariaId)
            cursoSecretarioRepository.adicionarSeAusente(gi.id, secretariaId)
        }
        val cursosPorCodigo = mapOf(tads.codigo to tads.id, gi.codigo to gi.id)
        DemoSeedCatalog.TODOS_ALUNOS.forEach { demo ->
            val cursoId = cursosPorCodigo.getValue(demo.codigoCurso)
            criarAlunoSeAusente(demo, cursoId, agora)
        }
        garantirPeriodoVigente(agora)
        LOG.info(
            "Cadastro acadêmico da demo pronto (TADS + GI, {} alunos, secretaria nos dois cursos, período 2026/2).",
            DemoSeedCatalog.TODOS_ALUNOS.size,
        )
    }

    private fun idUsuario(email: String): UUID? = usuarioRepository.findByEmail(email).orElse(null)?.id

    private fun garantirCurso(
        nome: String,
        sigla: String,
        codigo: String,
        coordenadorId: UUID?,
        horasFormativas: Int,
        agora: OffsetDateTime,
    ): Curso {
        var curso = cursoRepository.findByCodigo(codigo).orElseGet {
            cursoRepository.save(
                Curso(Uuids.v7(), nome, sigla, codigo, coordenadorId, horasFormativas, true, agora, agora),
            )
        }
        if (coordenadorId != null && curso.idCoordenador != coordenadorId) {
            curso.atualizar(null, null, null, coordenadorId, null, null)
            curso = cursoRepository.save(curso)
        }
        return curso
    }

    /** Período vigente 2026/2 (3 ago – 12 dez 2026); períodos anteriores vêm do seed de relatórios. */
    private fun garantirPeriodoVigente(agora: OffsetDateTime) {
        val ano = DemoSeedCatalog.PERIODO_ANO
        val semestre = DemoSeedCatalog.PERIODO_SEMESTRE
        if (periodoRepository.existsByAnoAndSemestre(ano, semestre)) {
            return
        }
        periodoRepository.save(
            PeriodoLetivo(
                Uuids.v7(),
                ano,
                semestre,
                LocalDate.of(2026, 8, 3),
                LocalDate.of(2026, 12, 12),
                true,
                agora,
                agora,
            ),
        )
    }

    private fun criarAlunoSeAusente(
        demo: DemoSeedCatalog.AlunoDemo,
        idCurso: UUID,
        agora: OffsetDateTime,
    ) {
        val situacao = AlunoSituacao.valueOf(demo.situacao)
        val usuarioId = idUsuario(demo.email)
        val existente = alunoRepository.findByGrr(demo.grr)
        if (existente.isPresent) {
            val aluno = existente.get()
            var mudou = false
            if (aluno.idUsuario == null && usuarioId != null) {
                aluno.vincularUsuario(usuarioId)
                mudou = true
            }
            if (aluno.situacao != situacao || aluno.nome != demo.nome) {
                aluno.nome = demo.nome
                aluno.situacao = situacao
                mudou = true
            }
            if (mudou) {
                alunoRepository.save(aluno)
            }
            return
        }
        alunoRepository.save(
            Aluno(
                Uuids.v7(),
                demo.nome,
                null,
                Grr.of(demo.grr),
                Email.of(demo.email),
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

    companion object {
        const val CODIGO_TADS = DemoSeedCatalog.CODIGO_TADS
        private val LOG = LoggerFactory.getLogger(AcademicoDevDataLoader::class.java)
    }
}
