package br.ufpr.sept.so2.modules.iam.infrastructure

import br.ufpr.sept.so2.modules.comunicacao.application.EmailMascarado
import br.ufpr.sept.so2.modules.iam.application.CatalogoPapeis
import br.ufpr.sept.so2.modules.iam.application.ports.PerfilAcessoPort
import br.ufpr.sept.so2.modules.iam.application.ports.PasswordHasher
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.iam.domain.Usuario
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
import java.time.OffsetDateTime

@Component
@Profile("dev")
@Order(10)
class IamDevDataLoader(
    private val properties: IamProperties,
    private val usuarioRepository: UsuarioRepository,
    private val passwordHasher: PasswordHasher,
    private val perfilAcessoPort: PerfilAcessoPort,
) : ApplicationRunner {
    override fun run(args: ApplicationArguments) {
        if (!properties.seed.enabled) {
            return
        }
        var senha = properties.seed.password
        if (senha.isBlank()) {
            senha = "TroqueEstaSenha1!"
            LOG.warn("IAM_DEV_SEED_PASSWORD ausente; usando senha local de bootstrap (apenas profile=dev).")
        }
        val hash = passwordHasher.hash(senha)
        val agora = OffsetDateTime.now()

        // Funcionários: login por e-mail institucional (sem GRR).
        val docente = CatalogoPapeis.uniao(CatalogoPapeis.professor, CatalogoPapeis.coordenador)
        val perfisDocente = listOf(CatalogoPapeis.PROFESSOR, CatalogoPapeis.COORDENADOR)
        semear(
            DemoSeedCatalog.PROFESSORA_TADS,
            null,
            hash,
            true,
            agora,
            CatalogoPapeis.uniao(docente, CatalogoPapeis.caaf),
            perfisDocente,
        )
        semear(DemoSeedCatalog.COORDENADOR_GI, null, hash, true, agora, docente, perfisDocente)
        semear(
            DemoSeedCatalog.SECRETARIA,
            null,
            hash,
            true,
            agora,
            CatalogoPapeis.secretaria,
            listOf(CatalogoPapeis.SECRETARIA),
        )
        semear(DemoSeedCatalog.ADMIN, null, hash, true, agora, CatalogoPapeis.admin, listOf(CatalogoPapeis.ADMIN))
        semear(DemoSeedCatalog.CAAF_1, null, hash, true, agora, CatalogoPapeis.caaf, emptyList())
        semear(DemoSeedCatalog.CAAF_2, null, hash, true, agora, CatalogoPapeis.caaf, emptyList())
        semear(DemoSeedCatalog.COE, null, hash, true, agora, AUTHORITIES_COE, emptyList())

        // Alunos TADS, GI e egressos: login por e-mail ou GRR.
        DemoSeedCatalog.TODOS_ALUNOS.forEach { aluno ->
            val egresso = aluno.situacao == "EGRESSO"
            semear(
                aluno.pessoa,
                aluno.grr,
                hash,
                !aluno.primeiroAcesso,
                agora,
                if (egresso) CatalogoPapeis.egresso else CatalogoPapeis.aluno,
                listOf(if (egresso) CatalogoPapeis.EGRESSO else CatalogoPapeis.ALUNO),
            )
        }
        registrarFolhaDeLogin()
    }

    /** Folha de login da demonstração, uma vez por subida e sem senha no log. */
    private fun registrarFolhaDeLogin() {
        val folha = StringBuilder("Folha de login da demo SO2 (senha = IAM_DEV_SEED_PASSWORD):")
        fun linha(papel: String, pessoa: DemoSeedCatalog.Pessoa, extra: String = "") {
            folha.append("\n  ").append(papel.padEnd(26)).append(pessoa.email)
            if (pessoa.grr != null) {
                folha.append(" / ").append(pessoa.grr)
            }
            folha.append("  ").append(pessoa.nome).append(extra)
        }
        linha("Professora + Coord. TADS", DemoSeedCatalog.PROFESSORA_TADS, " (orientadora, membro COE e CAAF)")
        linha("Coordenador GI", DemoSeedCatalog.COORDENADOR_GI)
        linha("Secretaria (TADS + GI)", DemoSeedCatalog.SECRETARIA)
        linha("Admin", DemoSeedCatalog.ADMIN)
        linha("CAAF", DemoSeedCatalog.CAAF_1)
        linha("CAAF", DemoSeedCatalog.CAAF_2)
        linha("COE (internship.review)", DemoSeedCatalog.COE)
        DemoSeedCatalog.TODOS_ALUNOS.forEach { aluno ->
            val extra = buildString {
                append(" [").append(aluno.codigoCurso).append(", ").append(aluno.situacao).append(']')
                if (aluno.primeiroAcesso) {
                    append(" PRIMEIRO ACESSO")
                }
                if (aluno == DemoSeedCatalog.ALUNO_PRINCIPAL) {
                    append(" ALUNO PRINCIPAL")
                }
            }
            linha(if (aluno.situacao == "EGRESSO") "Egresso" else "Aluno", aluno.pessoa, extra)
        }
        LOG.info(folha.toString())
    }

    private fun semear(
        pessoa: DemoSeedCatalog.Pessoa,
        grr: String?,
        hash: String,
        senhaAlterada: Boolean,
        agora: OffsetDateTime,
        authorities: List<String>,
        perfis: List<String>,
    ) {
        val lgpd = if (senhaAlterada) agora else null
        val usuario = criarSeAusente(pessoa, grr, hash, senhaAlterada, lgpd, agora, authorities)
        if (perfis.isNotEmpty()) {
            perfilAcessoPort.garantirVinculo(usuario.id, perfis)
        }
    }

    private fun criarSeAusente(
        pessoa: DemoSeedCatalog.Pessoa,
        grr: String?,
        hash: String,
        senhaAlterada: Boolean,
        lgpd: OffsetDateTime?,
        agora: OffsetDateTime,
        authorities: List<String>,
    ): Usuario {
        val email = pessoa.email
        val existente = usuarioRepository.findByEmail(email)
        if (existente.isPresent) {
            val usuario = existente.get()
            val extras = usuario.authorities.filter { it !in authorities }
            val authoritiesMudaram = usuario.substituirAuthorities(authorities, agora)
            usuario.nome = pessoa.nome
            alinharCredencialDev(usuario, hash, senhaAlterada, agora)
            val salvo = usuarioRepository.save(usuario)
            if (authoritiesMudaram) {
                if (extras.isNotEmpty()) {
                    LOG.info(
                        "Seed IAM (profile=dev) revogou authorities extras de {}: {}",
                        EmailMascarado.de(email),
                        extras.joinToString(", "),
                    )
                } else {
                    LOG.info("Seed IAM (profile=dev) alinhou authorities de {}.", EmailMascarado.de(email))
                }
            }
            return salvo
        }
        val usuario = Usuario(
            Uuids.v7(),
            pessoa.nome,
            Email.of(email),
            null,
            grr?.let { Grr.of(it) },
            hash,
            senhaAlterada,
            lgpd,
            if (lgpd == null) null else "127.0.0.1",
            if (lgpd == null) null else "so2-dev-seed",
            true,
            0,
            null,
            authorities,
            agora,
            agora,
        )
        return usuarioRepository.save(usuario)
    }

    /**
     * No profile dev, a senha de bootstrap e o gate de primeiro acesso voltam
     * ao valor do seed a cada subida. Contas que já trocaram a senha no
     * Postgres deixariam o smoke sem /primeiro-acesso.
     */
    private fun alinharCredencialDev(
        usuario: Usuario,
        hash: String,
        senhaAlterada: Boolean,
        agora: OffsetDateTime,
    ) {
        usuario.senhaHash = hash
        usuario.senhaAlterada = senhaAlterada
        if (!senhaAlterada) {
            usuario.lgpdAceiteEm = null
            usuario.lgpdAceiteIp = null
            usuario.lgpdAceiteUserAgent = null
        }
        usuario.falhasConsecutivas = 0
        usuario.bloqueadoAte = null
        usuario.updatedAt = agora
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(IamDevDataLoader::class.java)

        /** Membro COE: parecer individual de estágio (`internship.review`), sem perfil de sistema. */
        private val AUTHORITIES_COE: List<String> = listOf(
            "dashboard.view_own",
            "internship.review",
            CatalogoPapeis.PERFIL,
        )
    }
}
