package br.ufpr.sept.so2.modules.presenca.infrastructure

import br.ufpr.sept.so2.modules.academico.application.ports.CursoRepository
import br.ufpr.sept.so2.modules.iam.application.ports.PasswordHasher
import br.ufpr.sept.so2.modules.iam.application.ports.UsuarioRepository
import br.ufpr.sept.so2.modules.presenca.application.ports.EventoRepository
import br.ufpr.sept.so2.modules.presenca.application.ports.HostPinPort
import br.ufpr.sept.so2.modules.presenca.application.ports.PresencaRepository
import br.ufpr.sept.so2.modules.presenca.domain.AttendanceMode
import br.ufpr.sept.so2.modules.presenca.domain.Evento
import br.ufpr.sept.so2.modules.presenca.domain.EventoEstado
import br.ufpr.sept.so2.modules.presenca.domain.FasePresenca
import br.ufpr.sept.so2.modules.presenca.domain.Presenca
import br.ufpr.sept.so2.shared.infrastructure.Uuids
import br.ufpr.sept.so2.shared.infrastructure.seed.DemoSeedCatalog
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import java.time.OffsetDateTime
import java.util.UUID

/**
 * Eventos da demo (Proof of Stay v4.1): AGENDADO, dois EM_ANDAMENTO com PIN único
 * (janela aberta agora; no segundo o aluno principal ainda não confirmou),
 * QR_SINGLE agendado e CONCLUIDO com presença registrada.
 * Anfitriã: professora do TADS. O PIN `EVENT_DEV_PIN` vale para os eventos SECRET_SINGLE da demo.
 */
@Component
@Profile("dev")
@Order(20)
class EventoDevDataLoader(
    private val properties: EventoProperties,
    private val eventoRepository: EventoRepository,
    private val presencaRepository: PresencaRepository,
    private val usuarioRepository: UsuarioRepository,
    private val cursoRepository: CursoRepository,
    private val passwordHasher: PasswordHasher,
    private val hostPinPort: HostPinPort,
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        var pin = properties.devPin
        if (pin.isBlank()) {
            pin = "123456"
        }
        val anfitriaoId = usuarioRepository.findByEmail(DemoSeedCatalog.PROFESSORA_TADS.email)
            .map { it.id }
            .orElse(null)
        if (anfitriaoId == null) {
            LOG.warn("Professora da demo ausente; eventos de presença sem anfitrião.")
        }
        val cursoId = cursoRepository.findByCodigo(DemoSeedCatalog.CODIGO_TADS).orElse(null)?.id
        val pinHash = passwordHasher.hash(pin)
        val agora = OffsetDateTime.now()

        garantir(
            Def(
                DemoSeedCatalog.EVENTO_AGENDADO,
                EventoEstado.AGENDADO,
                AttendanceMode.SECRET_SINGLE,
                inicio = diaAs(agora, 1, 19),
                fim = diaAs(agora, 1, 23),
            ),
            anfitriaoId,
            cursoId,
            null,
            agora,
        )
        val emAndamento = garantir(
            Def(
                DemoSeedCatalog.EVENTO_EM_ANDAMENTO,
                EventoEstado.EM_ANDAMENTO,
                AttendanceMode.SECRET_SINGLE,
                inicio = agora.minusMinutes(30),
                fim = agora.plusHours(3),
                entradaInicio = agora.minusMinutes(5),
                entradaFim = agora.plusHours(2),
            ),
            anfitriaoId,
            cursoId,
            pinHash,
            agora,
        )
        hostPinPort.guardar(emAndamento.id, pin)
        val pinAberto = garantir(
            Def(
                DemoSeedCatalog.EVENTO_PIN_ABERTO,
                EventoEstado.EM_ANDAMENTO,
                AttendanceMode.SECRET_SINGLE,
                inicio = agora.minusMinutes(20),
                fim = agora.plusHours(2),
                entradaInicio = agora.minusMinutes(10),
                entradaFim = agora.plusHours(1),
            ),
            anfitriaoId,
            cursoId,
            pinHash,
            agora,
        )
        hostPinPort.guardar(pinAberto.id, pin)
        garantir(
            Def(
                DemoSeedCatalog.EVENTO_QR_SINGLE,
                EventoEstado.AGENDADO,
                AttendanceMode.QR_SINGLE,
                inicio = diaAs(agora, 2, 14),
                fim = diaAs(agora, 2, 18),
            ),
            anfitriaoId,
            cursoId,
            null,
            agora,
        )
        val concluidoIa = garantirConcluido(DemoSeedCatalog.EVENTO_CONCLUIDO, 7, anfitriaoId, cursoId, agora)
        val concluidoGit = garantirConcluido(DemoSeedCatalog.EVENTO_CONCLUIDO_GIT, 14, anfitriaoId, cursoId, agora)
        val concluidoLgpd = garantirConcluido(DemoSeedCatalog.EVENTO_CONCLUIDO_LGPD, 21, anfitriaoId, cursoId, agora)
        val concluidoAcessibilidade = garantirConcluido(
            DemoSeedCatalog.EVENTO_CERTIFICADO_VERIFICAR,
            10,
            anfitriaoId,
            cursoId,
            agora,
        )

        registrarPresenca(concluidoIa, DemoSeedCatalog.ALUNO_PRINCIPAL.email)
        registrarPresenca(concluidoIa, DemoSeedCatalog.ALUNA_COLEGA.email)
        registrarPresenca(concluidoIa, DemoSeedCatalog.ALUNO_COE.email)
        registrarPresenca(concluidoGit, DemoSeedCatalog.ALUNO_PRINCIPAL.email)
        registrarPresenca(concluidoLgpd, DemoSeedCatalog.ALUNA_CAMILA.email)
        registrarPresenca(concluidoAcessibilidade, DemoSeedCatalog.ALUNO_PRINCIPAL.email)

        LOG.info(
            "Eventos de presença da demo prontos (anfitriã {}: AGENDADO, 2 EM_ANDAMENTO, QR_SINGLE, CONCLUIDO).",
            DemoSeedCatalog.PROFESSORA_TADS.email,
        )
    }

    private data class Def(
        val titulo: String,
        val estado: EventoEstado,
        val modo: AttendanceMode,
        val inicio: OffsetDateTime,
        val fim: OffsetDateTime,
        val entradaInicio: OffsetDateTime? = null,
        val entradaFim: OffsetDateTime? = null,
    )

    private fun garantirConcluido(
        titulo: String,
        diasAtras: Long,
        anfitriaoId: UUID?,
        cursoId: UUID?,
        agora: OffsetDateTime,
    ): Evento {
        val dia = diaAs(agora, -diasAtras, 14)
        return garantir(
            Def(
                titulo,
                EventoEstado.CONCLUIDO,
                AttendanceMode.SECRET_SINGLE,
                inicio = dia,
                fim = dia.plusHours(DemoSeedCatalog.EVENTO_CARGA_HORARIA.toLong()),
                entradaInicio = dia,
                entradaFim = dia.plusMinutes(30),
            ),
            anfitriaoId,
            cursoId,
            null,
            agora,
        )
    }

    private fun garantir(
        def: Def,
        anfitriaoId: UUID?,
        cursoId: UUID?,
        pinHash: String?,
        agora: OffsetDateTime,
    ): Evento {
        val evento = eventoRepository.findByTitulo(def.titulo).orElseGet {
            Evento(
                Uuids.v7(),
                anfitriaoId,
                def.titulo,
                def.inicio,
                def.fim,
                DemoSeedCatalog.EVENTO_CARGA_HORARIA,
                def.modo,
                def.estado,
                pinHash,
                def.entradaInicio,
                def.entradaFim,
                null,
                null,
                agora,
                agora,
                cursoId,
            )
        }
        evento.idAnfitriao = anfitriaoId
        evento.idCurso = cursoId
        evento.estado = def.estado
        evento.attendanceMode = def.modo
        evento.inicioEm = def.inicio
        evento.fimEm = def.fim
        evento.pinHash = pinHash
        evento.janelaEntradaInicio = def.entradaInicio
        evento.janelaEntradaFim = def.entradaFim
        evento.janelaSaidaInicio = null
        evento.janelaSaidaFim = null
        evento.updatedAt = agora
        return eventoRepository.save(evento)
    }

    private fun registrarPresenca(evento: Evento, email: String) {
        val usuarioId = usuarioRepository.findByEmail(email).orElse(null)?.id ?: return
        if (presencaRepository.existsByEventoUsuarioFase(evento.id, usuarioId, FasePresenca.ENTRADA)) {
            return
        }
        val instante = (evento.janelaEntradaInicio ?: evento.inicioEm).plusMinutes(7)
        presencaRepository.save(
            Presenca(
                Uuids.v7(),
                evento.id,
                usuarioId,
                FasePresenca.ENTRADA,
                "demo-device-${usuarioId.toString().take(8)}",
                instante,
                instante,
                instante,
            ),
        )
    }

    companion object {
        private val LOG = LoggerFactory.getLogger(EventoDevDataLoader::class.java)

        /** Hora cheia de `agora` deslocada em `dias` (negativo = passado). */
        private fun diaAs(agora: OffsetDateTime, dias: Long, hora: Int): OffsetDateTime =
            agora.toLocalDate().plusDays(dias).atTime(hora, 0).atOffset(agora.offset)
    }
}
