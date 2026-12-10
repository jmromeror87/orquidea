/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Agenda del personal                                  ║
 * ║  Archivo         : controllers/agenda.controller.js                     ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Cada persona ve y maneja su propia agenda. Gerencia (superadmin) ve la de
 * todos y agenda al personal sin usuario. Editar o eliminar una actividad es
 * solo de quien la creó. Todos ven la disponibilidad de los demás (como
 * "Ocupado" o "Ausente") para poder programar reuniones.
 */
import pool from '../config/database.js'
import * as A from '../services/agenda.service.js'

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const ids = q => (q.personas ? String(q.personas).split(',').map(s => s.trim()).filter(Boolean) : null)
const limpiar = ({ _ini, _fin, ...e }) => e

export async function catalogos(req, reply) {
  const [tipos, personas] = await Promise.all([A.tipos(), A.personas()])
  return reply.send({ data: { tipos, personas, yo: 'u:' + req.user.id, admin: A.ADMIN.includes(req.user.rol) } })
}

export async function listar(req, reply) {
  const { desde, hasta } = req.query
  if (!FECHA.test(desde || '') || !FECHA.test(hasta || '')) return reply.code(400).send({ error: 'Indique el rango de fechas (desde y hasta)' })
  const d = A.deLocal(desde), h = A.deLocal(hasta, '23:59')
  if ((h - d) / 864e5 > 400) return reply.code(400).send({ error: 'El rango no puede pasar de un año' })
  const data = await A.eventos(d, h, ids(req.query), req.user)
  return reply.send({ data: data.map(limpiar) })
}

export async function crear(req, reply) {
  const v = await A.validar(req.body || {}, req.user)
  if (v.error) return reply.code(400).send({ error: v.error })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const id = await A.guardar(client, v, req.body, req.user)
    await client.query('COMMIT')
    return reply.code(201).send({ data: { id }, mensaje: `${v.tipo.es_ausencia ? 'Ausencia registrada' : 'Actividad agendada'}: ${v.titulo}` })
  } catch (e) { await client.query('ROLLBACK'); throw e } finally { client.release() }
}

export async function actualizar(req, reply) {
  const { rows: [ex] } = await pool.query("SELECT * FROM agenda_eventos WHERE id = $1 AND estado = 'ACTIVO'", [req.params.id])
  if (!ex) return reply.code(404).send({ error: 'La actividad ya no existe' })
  const v = await A.validar(req.body || {}, req.user, ex)
  if (v.error) return reply.code(v.error.startsWith('Solo quien') ? 403 : 400).send({ error: v.error })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await A.guardar(client, v, req.body, req.user, ex.id)
    await client.query('COMMIT')
    return reply.send({ data: { id: ex.id }, mensaje: `Actividad actualizada: ${v.titulo}` })
  } catch (e) { await client.query('ROLLBACK'); throw e } finally { client.release() }
}

/** DELETE /eventos/:id            → borra la actividad (o toda la serie)
 *  DELETE /eventos/:id?fecha=AAAA-MM-DD → quita solo ese día de una serie */
export async function eliminar(req, reply) {
  const { rows: [ex] } = await pool.query("SELECT * FROM agenda_eventos WHERE id = $1 AND estado = 'ACTIVO'", [req.params.id])
  if (!ex) return reply.code(404).send({ error: 'La actividad ya no existe' })
  if (ex.creado_por !== req.user.id) return reply.code(403).send({ error: 'Solo quien creó la actividad puede eliminarla' })
  const { fecha } = req.query
  if (fecha && ex.recurrencia !== 'NINGUNA') {
    if (!FECHA.test(fecha)) return reply.code(400).send({ error: 'Fecha no válida' })
    await pool.query('UPDATE agenda_eventos SET excepciones = array_append(excepciones, $2::date), actualizado = NOW() WHERE id = $1', [ex.id, fecha])
    return reply.send({ data: { id: ex.id }, mensaje: `Se quitó solo el ${fecha.split('-').reverse().join('/')}` })
  }
  await pool.query("UPDATE agenda_eventos SET estado = 'CANCELADO', actualizado = NOW() WHERE id = $1", [ex.id])
  return reply.send({ data: { id: ex.id }, mensaje: 'Actividad eliminada' })
}

/** El participante acepta o rechaza la invitación */
export async function responder(req, reply) {
  const r = String(req.body?.respuesta || '').toUpperCase()
  if (!['ACEPTA', 'RECHAZA'].includes(r)) return reply.code(400).send({ error: 'Respuesta no válida' })
  const { rowCount } = await pool.query('UPDATE agenda_participantes SET respuesta = $3 WHERE evento_id = $1 AND usuario_id = $2', [req.params.id, req.user.id, r])
  if (!rowCount) return reply.code(404).send({ error: 'Usted no está invitado a esta actividad' })
  return reply.send({ data: { respuesta: r }, mensaje: r === 'ACEPTA' ? 'Asistencia confirmada' : 'Invitación rechazada' })
}

export async function disponibilidad(req, reply) {
  const q = req.query
  const personas = ids(q)
  if (!personas?.length) return reply.code(400).send({ error: 'Elija quiénes deben asistir' })
  if (!FECHA.test(q.desde || '') || !FECHA.test(q.hasta || '')) return reply.code(400).send({ error: 'Indique el rango de fechas' })
  if (q.hasta < q.desde) return reply.code(400).send({ error: 'La fecha final no puede ser antes de la inicial' })
  if ((A.deLocal(q.hasta) - A.deLocal(q.desde)) / 864e5 > 62) return reply.code(400).send({ error: 'Busque en máximo dos meses' })
  const hora = s => (/^\d{2}:\d{2}$/.test(s || '') ? s : null)
  const data = await A.disponibilidad({
    ids: personas, desde: q.desde, hasta: q.hasta, yo: req.user,
    duracion: Math.min(Math.max(+q.duracion || 60, 15), 600),
    horaIni: hora(q.hora_ini) || '08:00', horaFin: hora(q.hora_fin) || '18:00',
    dias: q.dias ? String(q.dias).split(',').map(Number).filter(n => n >= 0 && n <= 6) : [1, 2, 3, 4, 5, 6],
  })
  return reply.send({ data })
}

/** Cumpleaños y color de un usuario: él mismo o gerencia */
export async function actualizarPersona(req, reply) {
  const [t, id] = String(req.params.id).split(':')
  const esAdmin = A.ADMIN.includes(req.user.rol)
  const { fecha_nacimiento, color } = req.body || {}
  if (fecha_nacimiento && !FECHA.test(fecha_nacimiento)) return reply.code(400).send({ error: 'Fecha de nacimiento no válida' })
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) return reply.code(400).send({ error: 'Color no válido' })
  if (t === 'u') {
    if (!esAdmin && id !== req.user.id) return reply.code(403).send({ error: 'Solo puede cambiar sus propios datos' })
    await pool.query('UPDATE usuarios SET fecha_nacimiento = COALESCE($2::date, fecha_nacimiento), color_agenda = COALESCE($3, color_agenda) WHERE id = $1', [id, fecha_nacimiento || null, color || null])
  } else if (t === 't') {
    if (!esAdmin) return reply.code(403).send({ error: 'Los datos del personal los cambia gerencia' })
    if (fecha_nacimiento) await pool.query('UPDATE terceros SET fecha_nacimiento = $2, actualizado = NOW() WHERE id = $1', [id, fecha_nacimiento])
  } else return reply.code(400).send({ error: 'Persona no válida' })
  return reply.send({ data: { id: req.params.id }, mensaje: 'Datos guardados' })
}
