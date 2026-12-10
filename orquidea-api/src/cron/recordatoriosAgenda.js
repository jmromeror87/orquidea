/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Agenda — recordatorios antes de cada actividad       ║
 * ║  Archivo         : cron/recordatoriosAgenda.js                          ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Cada minuto: a cada usuario invitado (que no haya dicho "no asistiré") le
 * llega el recordatorio a la campanita y al correo, los minutos antes que se
 * eligieron al crear la actividad. La referencia rec:<evento>:<fecha> evita
 * mandarlo dos veces (también en las actividades que se repiten).
 */
import { recordatoriosPorEnviar, cuandoTexto } from '../services/agenda.service.js'
import { avisar } from '../services/avisos.service.js'

const antes = min => min === 0 ? 'ahora' : min < 60 ? `en ${min} minutos` : min < 1440 ? `en ${Math.round(min / 60)} hora${min >= 120 ? 's' : ''}` : `en ${Math.round(min / 1440)} día${min >= 2880 ? 's' : ''}`

let corriendo = false
export async function ejecutarRecordatoriosAgenda() {
  if (corriendo) return
  corriendo = true
  try {
    const lista = await recordatoriosPorEnviar()
    for (const e of lista) {
      const falta = Math.max(0, Math.round((e.ini - Date.now()) / 60e3))
      for (const u of e.usuarios) {
        await avisar({
          usuarioId: u, tipo: 'AGENDA_RECORDATORIO', correo: true, referencia: `rec:${e.id}:${e.fecha}`, enlace: '/agenda',
          titulo: `Recordatorio: ${e.titulo} ${e.todo_el_dia ? 'hoy' : antes(falta)}`,
          mensaje: [cuandoTexto(e.ini, e.todo_el_dia), e.tipo_nombre, e.ubicacion ? `Lugar: ${e.ubicacion}` : null].filter(Boolean).join(' · '),
        })
      }
    }
  } catch (err) {
    console.error('[CRON agenda] Error en recordatorios:', err.message)
  } finally { corriendo = false }
}
