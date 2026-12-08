package br.ufpr.sept.so2.modules.formativas.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.academico.domain.Aluno
import br.ufpr.sept.so2.modules.arquivos.application.ports.ObjectStoragePort
import br.ufpr.sept.so2.modules.certificados.application.ports.CertificadoPorFormativaPort
import br.ufpr.sept.so2.modules.formativas.application.ports.ComissaoMembroPort
import br.ufpr.sept.so2.modules.formativas.application.ports.FormativaRepository
import br.ufpr.sept.so2.modules.formativas.application.ports.TipoAtividadeFormativaRepository
import br.ufpr.sept.so2.modules.formativas.domain.Formativa
import br.ufpr.sept.so2.modules.formativas.domain.FormativaEstado
import br.ufpr.sept.so2.modules.formativas.domain.TipoComissao
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.modules.presenca.application.ports.EventoRepository
import br.ufpr.sept.so2.modules.presenca.domain.Evento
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
import java.util.UUID

/**
 * Pool CAAF do TADS e formativas da demo, todas ancoradas em eventos reais do seed de presença:
 * - aluno principal: duas APROVADA com certificado (Semana de Tecnologia e Acessibilidade Web),
 *   PENDENTE_CONFIRMACAO e INDEFERIDA (comprovante);
 * - colegas: duas formativas AGUARDANDO_CAAF por presença validada (elegíveis a lote).
 */
@Component
@Profile("dev")
@Order(26)
class CaafDevDataLoader(
    private val properties: IamProperties,
    private val cursoRepository: CursoRepository,
    private val alunoRepository: AlunoRepository,
    private val usuarioRepository: UsuarioRepository,
    private val eventoRepository: EventoRepository,
    private val comissaoMembroPort: ComissaoMembroPort,
    private val formativaRepository: FormativaRepository,
    private val tipoRepository: TipoAtividadeFormativaRepository,
    private val certificadoPorFormativaPort: CertificadoPorFormativaPort,
    private val objectStoragePort: ObjectStoragePort,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val curso = cursoRepository.findByCodigo(DemoSeedCatalog.CODIGO_TADS).orElse(null)
        if (curso == null) {
            LOG.warn("Seed CAAF ignorado: curso TADS ausente.")
            return
        }
        listOf(
            DemoSeedCatalog.CAAF_1.email,
            DemoSeedCatalog.CAAF_2.email,
            DemoSeedCatalog.PROFESSORA_TADS.email,
        ).forEach { email ->
            usuarioRepository.findByEmail(email).ifPresent { usuario ->
                comissaoMembroPort.adicionarSeAusente(curso.id, usuario.id, TipoComissao.CAAF)
            }
        }
        val revisor = usuarioRepository.findByEmail(DemoSeedCatalog.CAAF_1.email).orElse(null)
        val principal = alunoRepository.findByGrr(DemoSeedCatalog.ALUNO_PRINCIPAL.grr).orElse(null)
        if (revisor == null || principal == null) {
            LOG.warn("Seed de formativas ignorado: revisor CAAF ou aluno principal ausente.")
            return
        }
        val agora = OffsetDateTime.now()

        aprovadaComCertificado(principal, revisor.id, agora, DemoSeedCatalog.EVENTO_CONCLUIDO)
        aprovadaComCertificado(principal, revisor.id, agora, DemoSeedCatalog.EVENTO_CERTIFICADO_VERIFICAR)
        pendenteDeConfirmacao(principal, agora)
        indeferidaPorComprovante(principal, curso.id, revisor.id, agora)

        listOf(
            DemoSeedCatalog.ALUNA_COLEGA to DemoSeedCatalog.EVENTO_CONCLUIDO,
            DemoSeedCatalog.ALUNA_CAMILA to DemoSeedCatalog.EVENTO_CONCLUIDO_LGPD,
        ).forEach { (demo, tituloEvento) ->
            val aluno = alunoRepository.findByGrr(demo.grr).orElse(null)
            val evento = eventoPorTitulo(tituloEvento)
            if (aluno != null && evento != null) {
                garantirViaPresenca(aluno, evento, agora, confirmar = true)
            }
        }
        horasConcluidasDaEgressa(curso.id, revisor.id, agora)
        LOG.info("Pool CAAF e formativas da demo prontos (TADS, CAAF {} e {}).", DemoSeedCatalog.CAAF_1.email, DemoSeedCatalog.CAAF_2.email)
    }

    private fun aprovadaComCertificado(aluno: Aluno, revisorId: UUID, agora: OffsetDateTime, tituloEvento: String) {
        val evento = eventoPorTitulo(tituloEvento) ?: return
        val formativa = garantirViaPresenca(aluno, evento, agora, confirmar = true) ?: return
        if (formativa.estado == FormativaEstado.AGUARDANDO_CAAF) {
            formativa.aprovar(
                "Presença validada pelo sistema em evento do curso; carga horária reconhecida.",
                revisorId,
                agora,
            )
            formativaRepository.save(formativa)
        }
        if (formativa.estado == FormativaEstado.APROVADA) {
            certificadoPorFormativaPort.emitirSeAusente(
                formativa.id,
                aluno.id,
                evento.id,
                formativa.titulo,
                formativa.cargaHoraria,
                revisorId,
                null,
            )
        }
    }

    private fun pendenteDeConfirmacao(aluno: Aluno, agora: OffsetDateTime) {
        val evento = eventoPorTitulo(DemoSeedCatalog.EVENTO_CONCLUIDO_GIT) ?: return
        garantirViaPresenca(aluno, evento, agora, confirmar = false)
    }

    private fun indeferidaPorComprovante(aluno: Aluno, cursoId: UUID, revisorId: UUID, agora: OffsetDateTime) {
        val tipo = tipoRepository.findByCursoENome(cursoId, TipoAtividadeDevDataLoader.TIPO_CURSO_EXTENSAO) ?: return
        val jaExiste = formativaRepository.findByAluno(aluno.id, PageRequest.of(0, 100)).content
            .any { it.titulo == TITULO_INDEFERIDA }
        if (jaExiste) {
            return
        }
        val id = Uuids.v7()
        val chave = "formativas/$id/comprovante.pdf"
        objectStoragePort.putObject(chave, "application/pdf", DemoSeedCatalog.pdfDemo(TITULO_INDEFERIDA))
        val formativa = Formativa.viaComprovante(
            id,
            aluno.id,
            tipo.id,
            TITULO_INDEFERIDA,
            20,
            chave,
            agora.minusDays(10),
        )
        formativa.indeferir(
            "Comprovante ilegível e sem carga horária identificável. Reenvie o certificado completo.",
            revisorId,
            agora.minusDays(8),
        )
        formativaRepository.save(formativa)
    }

    /** Egressa do TADS concluiu as 120 h mínimas do curso; o painel soma só formativas APROVADA. */
    private fun horasConcluidasDaEgressa(cursoId: UUID, revisorId: UUID, agora: OffsetDateTime) {
        val aluna = alunoRepository.findByGrr(DemoSeedCatalog.EGRESSA_1.grr).orElse(null) ?: return
        val tipo = tipoRepository.findByCursoENome(cursoId, TipoAtividadeDevDataLoader.TIPO_CURSO_EXTENSAO) ?: return
        val jaExiste = formativaRepository.findByAluno(aluna.id, PageRequest.of(0, 100)).content
            .any { it.titulo == TITULO_HORAS_EGRESSA }
        if (jaExiste) {
            return
        }
        val id = Uuids.v7()
        val chave = "formativas/$id/comprovante.pdf"
        objectStoragePort.putObject(chave, "application/pdf", DemoSeedCatalog.pdfDemo(TITULO_HORAS_EGRESSA))
        val formativa = Formativa.viaComprovante(
            id,
            aluna.id,
            tipo.id,
            TITULO_HORAS_EGRESSA,
            DemoSeedCatalog.HORAS_FORMATIVAS_TADS,
            chave,
            agora.minusDays(40),
        )
        formativa.aprovar(
            "Carga horária formativa do curso reconhecida na colação.",
            revisorId,
            agora.minusDays(30),
        )
        formativaRepository.save(formativa)
    }

    /** Cria a formativa de presença se ausente; `confirmar` leva o estado a AGUARDANDO_CAAF. */
    private fun garantirViaPresenca(
        aluno: Aluno,
        evento: Evento,
        agora: OffsetDateTime,
        confirmar: Boolean,
    ): Formativa? {
        val existente = formativaRepository.findByEventoAndAluno(evento.id, aluno.id)
        if (existente != null) {
            return existente
        }
        val formativa = Formativa.viaPresenca(
            Uuids.v7(),
            aluno.id,
            evento.id,
            evento.titulo,
            evento.cargaHoraria,
            agora,
        )
        if (confirmar) {
            formativa.confirmar(agora)
        }
        return formativaRepository.save(formativa)
    }

    private fun eventoPorTitulo(titulo: String): Evento? =
        eventoRepository.findByTitulo(titulo).orElse(null).also {
            if (it == null) {
                LOG.warn("Seed de formativas: evento '{}' ausente.", titulo)
            }
        }

    companion object {
        private const val TITULO_INDEFERIDA = "Curso online de Python Avançado (certificado de terceiros)"
        private const val TITULO_HORAS_EGRESSA = "Horas formativas concluídas no TADS"
        private val LOG = LoggerFactory.getLogger(CaafDevDataLoader::class.java)
    }
}
