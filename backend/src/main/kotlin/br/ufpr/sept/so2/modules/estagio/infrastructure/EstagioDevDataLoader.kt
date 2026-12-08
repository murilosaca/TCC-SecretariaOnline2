package br.ufpr.sept.so2.modules.estagio.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.academico.domain.Aluno
import br.ufpr.sept.so2.modules.arquivos.application.ports.ObjectStoragePort
import br.ufpr.sept.so2.modules.arquivos.domain.StorageKey
import br.ufpr.sept.so2.modules.estagio.application.ports.EstagioRepository
import br.ufpr.sept.so2.modules.estagio.domain.DocumentoEstagio
import br.ufpr.sept.so2.modules.estagio.domain.EstadoDocumentoEstagio
import br.ufpr.sept.so2.modules.estagio.domain.Estagio
import br.ufpr.sept.so2.modules.estagio.domain.TipoDocumentoEstagio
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
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID

/**
 * Estágio do aluno principal: orientada pela professora do TADS, TCE já enviado (aguardando parecer)
 * e RELATORIO_FINAL ainda PENDENTE. O membro COE recebe outro estágio já atribuído, com TCE
 * aguardando parecer, para a fila de revisão. O pool sem orientador é do `CoeDevDataLoader`.
 */
@Component
@Profile("dev")
@Order(20)
class EstagioDevDataLoader(
    private val properties: IamProperties,
    private val alunoRepository: AlunoRepository,
    private val usuarioRepository: UsuarioRepository,
    private val estagioRepository: EstagioRepository,
    private val objectStoragePort: ObjectStoragePort,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        val aluno = alunoRepository.findByGrr(DemoSeedCatalog.ALUNO_PRINCIPAL.grr).orElse(null)
        if (aluno == null) {
            LOG.warn("Seed de estágio ignorado: cadastro do aluno principal ausente.")
            return
        }
        val orientador = usuarioRepository.findByEmail(DemoSeedCatalog.PROFESSORA_TADS.email).orElse(null)
        if (orientador == null) {
            LOG.warn("Seed de estágio ignorado: orientadora ausente.")
            return
        }
        val agora = OffsetDateTime.now()
        val estagio = estagioRepository.findByAluno(aluno.id, null, PageRequest.of(0, 1)).content.firstOrNull()
            ?: estagioRepository.save(
                Estagio.abrir(
                    Uuids.v7(),
                    aluno.id,
                    aluno.idCurso,
                    orientador.id,
                    DemoSeedCatalog.EMPRESA_ESTAGIO_PRINCIPAL,
                    DemoSeedCatalog.SUPERVISOR_ESTAGIO_PRINCIPAL,
                    LocalDate.of(2026, 3, 2),
                    LocalDate.of(2026, 11, 30),
                    agora,
                    listOf(
                        DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.TCE),
                        DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.RELATORIO_FINAL),
                    ),
                ),
            )
        val tce = estagio.documentos.firstOrNull { it.tipo == TipoDocumentoEstagio.TCE }
        if (tce != null && tce.estado == EstadoDocumentoEstagio.PENDENTE) {
            val key = StorageKey.estagioDocumento(estagio.id, tce.id).value
            val pdf = DemoSeedCatalog.pdfDemo("Termo de Compromisso de Estagio - ${aluno.grr.value}")
            estagio.enviarDocumento(TipoDocumentoEstagio.TCE, "tce-assinado.pdf", "application/pdf", pdf, key, agora)
            objectStoragePort.putObject(key, "application/pdf", pdf)
            estagioRepository.save(estagio)
        }
        garantirConcluido(aluno, orientador.id, agora)
        garantirRevisaoCoe(agora)
        LOG.info(
            "Estágio da demo pronto (aluno principal: TecnoPar em andamento e {} concluído).",
            DemoSeedCatalog.EMPRESA_ESTAGIO_CONCLUIDO,
        )
    }

    /** Estágio anterior do aluno principal: documentos aprovados e situação CONCLUIDO. */
    private fun garantirConcluido(aluno: Aluno, orientadorId: UUID, agora: OffsetDateTime) {
        val existentes = estagioRepository.findByAluno(aluno.id, null, PageRequest.of(0, 20)).content
        if (existentes.any { it.empresa == DemoSeedCatalog.EMPRESA_ESTAGIO_CONCLUIDO }) {
            return
        }
        val estagio = estagioRepository.save(
            Estagio.abrir(
                Uuids.v7(),
                aluno.id,
                aluno.idCurso,
                orientadorId,
                DemoSeedCatalog.EMPRESA_ESTAGIO_CONCLUIDO,
                DemoSeedCatalog.SUPERVISOR_ESTAGIO_CONCLUIDO,
                LocalDate.of(2025, 3, 3),
                LocalDate.of(2025, 11, 28),
                agora.minusDays(400),
                listOf(
                    DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.TCE),
                    DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.RELATORIO_FINAL),
                ),
            ),
        )
        aprovarDocumento(
            estagio,
            TipoDocumentoEstagio.TCE,
            "tce-lumina.pdf",
            "TCE conferido com a empresa e com o plano de estágio.",
            orientadorId,
            agora.minusDays(390),
        )
        aprovarDocumento(
            estagio,
            TipoDocumentoEstagio.RELATORIO_FINAL,
            "relatorio-final-lumina.pdf",
            "Relatório final aprovado. Carga horária cumprida.",
            orientadorId,
            agora.minusDays(380),
        )
        estagio.encerrar(agora.minusDays(370))
        estagioRepository.save(estagio)
    }

    private fun aprovarDocumento(
        estagio: Estagio,
        tipo: TipoDocumentoEstagio,
        nome: String,
        parecer: String,
        autorId: UUID,
        agora: OffsetDateTime,
    ) {
        val documento = estagio.documentos.first { it.tipo == tipo }
        val key = StorageKey.estagioDocumento(estagio.id, documento.id).value
        val pdf = DemoSeedCatalog.pdfDemo("$nome - ${estagio.empresa}")
        estagio.enviarDocumento(tipo, nome, "application/pdf", pdf, key, agora)
        objectStoragePort.putObject(key, "application/pdf", pdf)
        estagio.emitirParecer(documento.id, "APROVAR", parecer, autorId, Uuids.v7(), agora)
    }

    /** Fila de revisão do membro COE: estágio já atribuído, TCE enviado, relatório final ainda não enviado. */
    private fun garantirRevisaoCoe(agora: OffsetDateTime) {
        val aluno = alunoRepository.findByGrr(DemoSeedCatalog.ALUNA_ISABELA.grr).orElse(null)
        val orientador = usuarioRepository.findByEmail(DemoSeedCatalog.COE.email).orElse(null)
        if (aluno == null || orientador == null) {
            LOG.warn("Seed de revisão COE ignorado: aluna ou membro COE ausente.")
            return
        }
        if (estagioRepository.existsByAluno(aluno.id)) {
            return
        }
        val estagio = estagioRepository.save(
            Estagio.abrir(
                Uuids.v7(),
                aluno.id,
                aluno.idCurso,
                orientador.id,
                DemoSeedCatalog.EMPRESA_ESTAGIO_REVISAO_COE,
                DemoSeedCatalog.SUPERVISOR_ESTAGIO_REVISAO_COE,
                LocalDate.of(2026, 4, 6),
                LocalDate.of(2026, 12, 18),
                agora,
                listOf(
                    DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.TCE),
                    DocumentoEstagio.pendente(Uuids.v7(), TipoDocumentoEstagio.RELATORIO_FINAL),
                ),
            ),
        )
        val tce = estagio.documentos.first { it.tipo == TipoDocumentoEstagio.TCE }
        val key = StorageKey.estagioDocumento(estagio.id, tce.id).value
        val pdf = DemoSeedCatalog.pdfDemo("Termo de Compromisso de Estagio - ${aluno.grr.value}")
        estagio.enviarDocumento(TipoDocumentoEstagio.TCE, "tce-assinado.pdf", "application/pdf", pdf, key, agora)
        objectStoragePort.putObject(key, "application/pdf", pdf)
        estagioRepository.save(estagio)
        LOG.info("Revisão de estágios da COE pronta ({} orienta {}).", DemoSeedCatalog.COE.email, DemoSeedCatalog.ALUNA_ISABELA.nome)
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(EstagioDevDataLoader::class.java)
    }
}
