package br.ufpr.sept.so2.modules.egresso.infrastructure

import br.ufpr.sept.so2.modules.arquivos.application.ports.ObjectStoragePort
import br.ufpr.sept.so2.modules.arquivos.domain.StorageKey
import br.ufpr.sept.so2.modules.academico.application.ports.AlunoRepository
import br.ufpr.sept.so2.modules.certificados.application.ports.CertificadoRepository
import br.ufpr.sept.so2.modules.certificados.application.ports.CertificadoSigner
import br.ufpr.sept.so2.modules.certificados.application.ports.PdfCertificadoRenderer
import br.ufpr.sept.so2.modules.certificados.application.ports.PdfCertificadoRenderer.Dados
import br.ufpr.sept.so2.modules.certificados.domain.Certificado
import br.ufpr.sept.so2.modules.certificados.domain.CertificadoTipo
import br.ufpr.sept.so2.modules.iam.infrastructure.IamProperties
import br.ufpr.sept.so2.shared.infrastructure.Uuids
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.data.domain.PageRequest
import org.springframework.stereotype.Component
import java.security.MessageDigest
import java.time.OffsetDateTime
import java.util.HexFormat
import java.util.UUID

/**
 * Emissão original de um certificado de evento para cada egresso da demo. A reemissão do portal
 * não passa por aqui: ela só gera URL pré-assinada do artefato já gravado (mesmo hash/assinatura).
 */
@Component
@Profile("dev")
@Order(22)
class EgressoDevDataLoader(
    private val properties: IamProperties,
    private val alunoRepository: AlunoRepository,
    private val certificadoRepository: CertificadoRepository,
    private val renderer: PdfCertificadoRenderer,
    private val signer: CertificadoSigner,
    private val objectStoragePort: ObjectStoragePort,
    @Value("\${app.iam.frontend-base-url:http://localhost:5174}")
    private val frontendBaseUrl: String,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        CERTIFICADOS.forEach { item ->
            val aluno = alunoRepository.findByGrr(item.egresso.grr).orElse(null)
            if (aluno == null) {
                LOG.warn("Seed de certificado do egresso ignorado: cadastro acadêmico ausente.")
                return@forEach
            }
            val jaExiste = certificadoRepository
                .findByAluno(aluno.id, PageRequest.of(0, 20))
                .content
                .any { it.titulo == item.titulo }
            if (!jaExiste) {
                emitir(aluno.id, nome(aluno.nomeSocial, aluno.nome), item.titulo, item.cargaHoraria)
                LOG.info("Certificado da demo emitido para o egresso {}.", item.egresso.email)
            }
        }
    }

    private fun emitir(alunoId: UUID, nome: String, titulo: String, cargaHoraria: Int) {
        val agora = OffsetDateTime.now()
        val id = Uuids.v7()
        val dados = Dados(nome, titulo, cargaHoraria, agora, null)
        val canonico = renderer.render(dados, null)
        val hashBytes = MessageDigest.getInstance("SHA-256").digest(canonico)
        val hashHex = HEX.formatHex(hashBytes)
        val qr = "${frontendBaseUrl.trimEnd('/')}/publico/verificar-certificado/$hashHex"
        val pdf = renderer.render(dados.copy(hashSha256 = hashHex), qr)
        val assinatura = signer.sign(hashBytes)
        val storageKey = StorageKey.certificado(id).value
        objectStoragePort.putObject(storageKey, "application/pdf", pdf)
        certificadoRepository.save(
            Certificado(
                id,
                alunoId,
                null,
                null,
                CertificadoTipo.EVENTO,
                titulo,
                cargaHoraria,
                nome,
                hashHex,
                assinatura,
                storageKey,
                agora,
                agora,
                agora,
            ),
        )
    }

    private data class CertificadoEgresso(
        val egresso: DemoSeedCatalog.AlunoDemo,
        val titulo: String,
        val cargaHoraria: Int,
    )

    companion object {
        private val CERTIFICADOS = listOf(
            CertificadoEgresso(DemoSeedCatalog.EGRESSA_1, "Seminário de Extensão SEPT: Inovação em Sistemas", 8),
            CertificadoEgresso(DemoSeedCatalog.EGRESSO_2, "Semana Acadêmica de Informática da UFPR", 12),
        )
        private val HEX = HexFormat.of()
        private val LOG = LoggerFactory.getLogger(EgressoDevDataLoader::class.java)

        private fun nome(nomeSocial: String?, nome: String): String {
            val social = nomeSocial?.trim().orEmpty()
            if (social.isNotEmpty()) {
                return social
            }
            return nome.trim().ifEmpty { "Egresso" }
        }
    }
}
