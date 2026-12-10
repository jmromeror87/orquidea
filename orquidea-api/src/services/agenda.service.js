/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Agenda del personal                                  ║
 * ║  Archivo         : services/agenda.service.js                           ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Personas de la agenda: "u:<id>" = usuario del sistema, "t:<id>" = personal
 * de servicios (tercero con rol EMPLEADO). Las actividades y ausencias se
 * guardan en agenda_eventos; velaciones, exequias, últimas noches, rutas y
 * citas de cobro y cumpleaños se leen de sus módulos al consultar.
 * Colombia no tiene horario de verano: la hora local es UTC−5 siempre.
 */
import pool from '../config/database.js'

// Gerencia y administradores: ven la agenda de todos, agendan al personal sin
// usuario y pueden cambiar o eliminar cualquier actividad.
export const ADMIN = ['superadmin', 'administrador']
const OFF = '-05:00'
const H = 3600e3, DIA = 24 * H

// ── Fechas en hora de Colombia ───────────────────────────────────────────────
const loc = d => new Date(new Date(d).getTime() - 5 * H)          // Date cuyos getUTC* son la hora local
const p2 = n => String(n).padStart(2, '0')
export const isoLocal = d => { const x = loc(d); return `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}T${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}:00${OFF}` }
export const fechaLocal = d => { const x = loc(d); return `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}` }
export const deLocal = (fecha, hora = '00:00') => new Date(`${fecha}T${hora}:00${OFF}`)
const sumarDias = (fecha, n) => fechaLocal(new Date(deLocal(fecha).getTime() + n * DIA))
// Columnas DATE: node-pg las entrega como Date a medianoche del servidor
export const soloFecha = x => x == null ? null : x instanceof Date ? fechaLocal(new Date(x.getTime() + 12 * H)) : String(x).slice(0, 10)
const diaSemana = fecha => new Date(`${fecha}T12:00:00Z`).getUTCDay()

const PALETA = ['#4F46E5', '#0891B2', '#DB2777', '#059669', '#D97706', '#7C3AED', '#2563EB', '#DC2626', '#0D9488', '#9333EA', '#EA580C', '#65A30D']
const colorDe = s => PALETA[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETA.length]
const partir = id => { const [t, v] = String(id).split(':'); return t === 'u' || t === 't' ? { t, v } : null }

// ── Catálogos ────────────────────────────────────────────────────────────────
export async function tipos() {
  const { rows } = await pool.query('SELECT * FROM agenda_tipos WHERE activo ORDER BY orden')
  return rows
}

export async function personas() {
  const [u, t] = await Promise.all([
    pool.query(`SELECT id, nombre, rol, foto_url, fecha_nacimiento, color_agenda FROM usuarios WHERE activo AND NOT COALESCE(oculto, false) ORDER BY nombre`),
    pool.query(`SELECT t.id, concat_ws(' ', t.nombres, t.apellidos) AS nombre, t.fecha_nacimiento,
                       (SELECT string_agg(DISTINCT sp.rol_servicio, ', ') FROM servicio_personal sp WHERE sp.tercero_id = t.id) AS roles
                  FROM terceros t JOIN tercero_roles r ON r.tercero_id = t.id AND r.rol = 'EMPLEADO' AND r.activo
                 ORDER BY 2`),
  ])
  return [
    ...u.rows.map(r => ({ id: 'u:' + r.id, tipo: 'USUARIO', nombre: r.nombre, cargo: r.rol, foto: r.foto_url, nacimiento: r.fecha_nacimiento, color: r.color_agenda || colorDe(r.id) })),
    ...t.rows.map(r => ({ id: 't:' + r.id, tipo: 'PERSONAL', nombre: r.nombre, cargo: r.roles || 'Personal de servicios', nacimiento: r.fecha_nacimiento, color: colorDe(r.id) })),
  ]
}

// ── Repetición de eventos ────────────────────────────────────────────────────
function ocurrencias(ev, desde, hasta) {
  const dur = new Date(ev.fin) - new Date(ev.inicio)
  if (ev.recurrencia === 'NINGUNA') return new Date(ev.fin) >= desde && new Date(ev.inicio) <= hasta ? [{ ini: new Date(ev.inicio), fin: new Date(ev.fin) }] : []
  const out = [], base = loc(ev.inicio), exc = new Set((ev.excepciones || []).map(soloFecha))
  const limite = ev.recurrencia_hasta ? deLocal(soloFecha(ev.recurrencia_hasta), '23:59') : hasta
  for (let i = 0; i < 2000; i++) {
    const x = new Date(base)
    if (ev.recurrencia === 'DIARIA') x.setUTCDate(x.getUTCDate() + i)
    else if (ev.recurrencia === 'SEMANAL') x.setUTCDate(x.getUTCDate() + 7 * i)
    else if (ev.recurrencia === 'MENSUAL') { x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + i); const ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); if (base.getUTCDate() > ult) continue; x.setUTCDate(base.getUTCDate()) }
    else if (ev.recurrencia === 'ANUAL') { x.setUTCFullYear(base.getUTCFullYear() + i); if (x.getUTCMonth() !== base.getUTCMonth()) continue }
    const ini = new Date(x.getTime() + 5 * H)
    if (ini > hasta || ini > limite) break
    const fin = new Date(ini.getTime() + dur)
    if (fin < desde || exc.has(fechaLocal(ini))) continue
    out.push({ ini, fin })
  }
  return out
}

// ── Eventos de un rango ──────────────────────────────────────────────────────
/**
 * @param {Date} desde, hasta
 * @param {string[]|null} ids  personas a mostrar ("u:…", "t:…"); null = todas
 * @param {{id, rol}} yo       usuario que consulta (privacidad)
 */
export async function eventos(desde, hasta, ids, yo) {
  const filtroU = ids ? ids.map(partir).filter(x => x?.t === 'u').map(x => x.v) : null
  const filtroT = ids ? ids.map(partir).filter(x => x?.t === 't').map(x => x.v) : null
  const esAdmin = ADMIN.includes(yo.rol)
  const fd = fechaLocal(desde), fh = fechaLocal(hasta)
  const [man, srv, citas, rutas, cumple] = await Promise.all([
    pool.query(`
      SELECT e.*, t.codigo, t.nombre AS tipo_nombre, t.color, t.es_ausencia, t.bloquea, u.nombre AS creador,
             COALESCE(json_agg(json_build_object('id', CASE WHEN p.usuario_id IS NOT NULL THEN 'u:' || p.usuario_id ELSE 't:' || p.tercero_id END, 'respuesta', p.respuesta, 'respuesta_en', p.respuesta_en)) FILTER (WHERE p.id IS NOT NULL), '[]') AS participantes
        FROM agenda_eventos e JOIN agenda_tipos t ON t.id = e.tipo_id
        LEFT JOIN usuarios u ON u.id = e.creado_por
        LEFT JOIN agenda_participantes p ON p.evento_id = e.id
       WHERE e.estado = 'ACTIVO' AND e.inicio <= $2 AND (e.fin >= $1 OR (e.recurrencia <> 'NINGUNA' AND (e.recurrencia_hasta IS NULL OR e.recurrencia_hasta >= $1::date)))
       GROUP BY e.id, t.id, u.nombre`, [desde, hasta]),
    // Servicios con fechas: velación, exequias y última noche de su personal
    pool.query(`
      SELECT s.id, s.codigo, s.numero, s.fecha_velacion_ini, s.fecha_velacion_fin, s.fecha_disposicion, s.tipo_disposicion,
             s.lugar_disposicion, s.iglesia, sv.nombre AS sala, concat_ws(' ', d.nombres, d.apellidos) AS difunto,
             COALESCE(json_agg(json_build_object('id', CASE WHEN sp.usuario_id IS NOT NULL THEN 'u:' || sp.usuario_id ELSE 't:' || sp.tercero_id END, 'rol', sp.rol_servicio, 'turno', sp.turno)) FILTER (WHERE sp.id IS NOT NULL), '[]') AS personal
        FROM servicios_funerarios s
        LEFT JOIN terceros d ON d.id = s.difunto_id
        LEFT JOIN salas_velacion sv ON sv.id = s.sala_id
        LEFT JOIN servicio_personal sp ON sp.servicio_id = s.id
       WHERE s.estado <> 'CANCELADO'
         AND ((s.fecha_disposicion BETWEEN $1::timestamptz - INTERVAL '1 day' AND $2::timestamptz + INTERVAL '1 day')
           OR (s.fecha_velacion_ini <= $2 AND s.fecha_velacion_fin >= $1))
       GROUP BY s.id, sv.nombre, d.nombres, d.apellidos`, [desde, hasta]),
    pool.query(`
      SELECT a.id, a.fecha, a.hora, a.tipo, a.nota, a.recaudador_id, p.numero, p.numero_legado,
             concat_ws(' ', t.nombres, t.apellidos) AS titular, t.direccion
        FROM recaudo_agenda a JOIN polizas p ON p.id = a.poliza_id JOIN terceros t ON t.id = p.titular_id
       WHERE a.estado = 'PENDIENTE' AND a.fecha BETWEEN $1::date AND $2::date AND a.recaudador_id IS NOT NULL`, [fd, fh]),
    pool.query(`SELECT r.id, r.nombre, r.dias_mes, r.recaudador_id, z.nombre AS zona, z.tipo AS zona_tipo
                  FROM rutas_recaudo r LEFT JOIN zonas_recaudo z ON z.id = r.zona_id
                 WHERE r.activa AND r.recaudador_id IS NOT NULL AND cardinality(r.dias_mes) > 0`),
    personas(),
  ])

  const visible = id => !ids || ids.includes(id)
  const out = []
  // Manuales (con repetición)
  for (const e of man.rows) {
    const part = e.participantes.map(p => p.id)
    if (ids && !part.some(visible)) continue
    const mio = e.creado_por === yo.id || part.includes('u:' + yo.id)
    const oculto = e.privado && !mio && !esAdmin
    for (const o of ocurrencias(e, desde, hasta)) {
      out.push({
        id: e.recurrencia === 'NINGUNA' ? e.id : `${e.id}@${fechaLocal(o.ini)}`, evento_id: e.id, origen: 'MANUAL',
        titulo: oculto ? 'Ocupado' : e.titulo, descripcion: oculto ? null : e.descripcion, ubicacion: oculto ? null : e.ubicacion,
        inicio: e.todo_el_dia ? fechaLocal(o.ini) : isoLocal(o.ini), fin: e.todo_el_dia ? fechaLocal(o.fin) : isoLocal(o.fin), todo_el_dia: e.todo_el_dia,
        tipo: e.codigo, tipo_nombre: e.tipo_nombre, color: e.color, es_ausencia: e.es_ausencia, bloquea: e.bloquea,
        participantes: part, respuestas: e.participantes, recurrencia: e.recurrencia, recurrencia_hasta: soloFecha(e.recurrencia_hasta),
        fecha_ocurrencia: fechaLocal(o.ini), privado: e.privado,
        serie_inicio: e.todo_el_dia ? fechaLocal(e.inicio) : isoLocal(e.inicio), serie_fin: e.todo_el_dia ? fechaLocal(e.fin) : isoLocal(e.fin), creador: e.creador, creado_por: e.creado_por,
        editable: esAdmin || e.creado_por === yo.id, recordatorio_min: e.recordatorio_min, _ini: o.ini, _fin: o.fin,
      })
    }
  }
  // Servicios
  for (const s of srv.rows) {
    const nombre = s.difunto || 'Servicio'
    const todos = s.personal.map(p => p.id)
    const ref = s.codigo?.startsWith('PISCO-') ? `Servicio Pisco N° ${s.codigo.slice(6)}` : (s.codigo || `Servicio #${s.numero}`)
    const base = { origen: 'SERVICIO', origen_id: s.id, ref, editable: false, todo_el_dia: false }
    if (s.fecha_velacion_ini && s.fecha_velacion_fin) {
      const part = s.personal.filter(p => p.rol !== 'Última Noche').map(p => p.id)
      if (!ids || part.some(visible) || !part.length)
        out.push({ ...base, id: `srv-vel-${s.id}`, titulo: `Velación · ${nombre}`, ubicacion: s.sala, inicio: isoLocal(s.fecha_velacion_ini), fin: isoLocal(s.fecha_velacion_fin), tipo: 'VELACION', participantes: part, _ini: new Date(s.fecha_velacion_ini), _fin: new Date(s.fecha_velacion_fin) })
    }
    if (s.fecha_disposicion) {
      const ini = new Date(s.fecha_disposicion), fin = new Date(ini.getTime() + 2 * H)
      if (!ids || todos.some(visible) || !todos.length)
        out.push({ ...base, id: `srv-exq-${s.id}`, titulo: `Exequias · ${nombre}`, ubicacion: [s.iglesia, s.lugar_disposicion].filter(Boolean).join(' · ') || null, inicio: isoLocal(ini), fin: isoLocal(fin), tipo: 'EXEQUIAS', participantes: todos, _ini: ini, _fin: fin })
      const un = s.personal.filter(p => p.rol === 'Última Noche').map(p => p.id)
      if (un.length && (!ids || un.some(visible))) {
        const dia = sumarDias(fechaLocal(ini), -1), i2 = deLocal(dia, '19:00'), f2 = deLocal(fechaLocal(ini), '06:00')
        out.push({ ...base, id: `srv-un-${s.id}`, titulo: `Última noche · ${nombre}`, ubicacion: s.sala, inicio: isoLocal(i2), fin: isoLocal(f2), tipo: 'ULTIMA_NOCHE', participantes: un, _ini: i2, _fin: f2 })
      }
    }
  }
  // Citas de cobro
  for (const c of citas.rows) {
    const id = 'u:' + c.recaudador_id
    if (!visible(id)) continue
    const f = soloFecha(c.fecha)
    const ini = c.hora ? deLocal(f, String(c.hora).slice(0, 5)) : deLocal(f), fin = c.hora ? new Date(ini.getTime() + H / 2) : deLocal(sumarDias(f, 1))
    out.push({ id: `cita-${c.id}`, origen: 'RECAUDO', origen_id: c.id, editable: false, tipo: 'COBRO_CITA', todo_el_dia: !c.hora,
      titulo: `${c.tipo === 'PROMESA' ? 'Promesa de pago' : 'Volver a cobrar'} · póliza ${c.numero_legado || c.numero}`, descripcion: [c.titular, c.nota].filter(Boolean).join(' · '), ubicacion: c.direccion,
      inicio: c.hora ? isoLocal(ini) : f, fin: c.hora ? isoLocal(fin) : sumarDias(f, 1), participantes: [id], _ini: ini, _fin: fin })
  }
  // Rutas de cobro: los días del mes configurados en cada ruta
  for (const r of rutas.rows) {
    const id = 'u:' + r.recaudador_id
    if (!visible(id)) continue
    for (let f = fd; f <= fh; f = sumarDias(f, 1)) {
      if (!r.dias_mes.includes(+f.slice(8, 10))) continue
      const rural = /rural/i.test(`${r.zona_tipo || ''} ${r.zona || ''} ${r.nombre}`)
      out.push({ id: `ruta-${r.id}-${f}`, origen: 'RECAUDO', origen_id: r.id, editable: false, tipo: 'COBRO_RUTA', todo_el_dia: true,
        titulo: `${rural ? 'Ruta rural' : 'Ruta de cobro'} · ${r.nombre.trim()}`, descripcion: r.zona ? `Zona ${r.zona}` : null,
        inicio: f, fin: sumarDias(f, 1), participantes: [id], _ini: deLocal(f), _fin: deLocal(sumarDias(f, 1)) })
    }
  }
  // Cumpleaños
  for (const p of cumple) {
    if (!p.nacimiento || !visible(p.id)) continue
    const n = soloFecha(p.nacimiento)
    for (let a = +fd.slice(0, 4); a <= +fh.slice(0, 4); a++) {
      const f = `${a}${n.slice(4)}`
      if (f < fd || f > fh || f.slice(5) === '02-29' && new Date(Date.UTC(a, 1, 29)).getUTCMonth() !== 1) continue
      out.push({ id: `cumple-${p.id}-${a}`, origen: 'CUMPLEANOS', editable: false, tipo: 'CUMPLEANOS', todo_el_dia: true,
        titulo: `Cumpleaños de ${p.nombre}`, inicio: f, fin: sumarDias(f, 1), participantes: [p.id], _ini: deLocal(f), _fin: deLocal(sumarDias(f, 1)) })
    }
  }
  // Gerencia y administradores ven la agenda de todos. Cualquier otro usuario ve solo la
  // suya: lo que creó, aquello a lo que está invitado y lo que le asignaron.
  if (esAdmin) return out
  const yoId = 'u:' + yo.id
  return out.filter(e => e.creado_por === yo.id || (e.participantes || []).includes(yoId))
}

// ── Disponibilidad: días y horas en que TODAS las personas están libres ─────
/**
 * @param ids        personas que deben asistir
 * @param duracion   minutos que dura la reunión
 * @param horaIni/horaFin  jornada ("08:00"–"18:00")
 * @param dias       días de la semana laborables (0 = domingo)
 */
export async function disponibilidad({ ids, desde, hasta, duracion = 60, horaIni = '08:00', horaFin = '18:00', dias = [1, 2, 3, 4, 5, 6], yo }) {
  const verDetalle = ADMIN.includes(yo.rol)
  const ini = deLocal(desde), fin = deLocal(sumarDias(hasta, 1))
  const [evs, tps, gente] = await Promise.all([eventos(ini, fin, ids, { ...yo, rol: 'superadmin' }), tipos(), personas()])
  const bloquea = Object.fromEntries(tps.map(t => [t.codigo, t]))
  const nom = Object.fromEntries(gente.map(p => [p.id, p.nombre]))
  const out = []
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const j0 = deLocal(f, horaIni), j1 = deLocal(f, horaFin)
    const ausentes = [], ocupados = []
    let libres = [[j0.getTime(), j1.getTime()]]
    for (const e of evs) {
      const t = bloquea[e.tipo]
      if (!t?.bloquea) continue
      const a = Math.max(e._ini.getTime(), j0.getTime()), b = Math.min(e._fin.getTime(), j1.getTime())
      if (a >= b) continue
      const quienes = e.participantes.filter(p => ids.includes(p))
      if (!quienes.length) continue
      for (const q of quienes) (t.es_ausencia ? ausentes : ocupados).push({ persona: nom[q] || q, que: q === 'u:' + yo.id || verDetalle ? (t.es_ausencia ? t.nombre : e.titulo) : (t.es_ausencia ? 'Ausente' : 'Ocupado'), desde: isoLocal(e._ini), hasta: isoLocal(e._fin), todo_el_dia: !!e.todo_el_dia })
      libres = libres.flatMap(([x, y]) => (b <= x || a >= y) ? [[x, y]] : [[x, a], [b, y]].filter(([p, q]) => q - p > 0))
    }
    const huecos = libres.filter(([x, y]) => y - x >= duracion * 60e3).map(([x, y]) => ({ desde: isoLocal(x), hasta: isoLocal(y) }))
    const laborable = dias.includes(diaSemana(f))
    out.push({ fecha: f, laborable, huecos: laborable ? huecos : [], ausentes: dedup(ausentes), ocupados: dedup(ocupados),
      estado: !laborable ? 'NO_LABORABLE' : huecos.length ? (ausentes.length || ocupados.length ? 'PARCIAL' : 'LIBRE') : 'SIN_ESPACIO' })
  }
  return out
}
const dedup = L => [...new Map(L.map(x => [`${x.persona}|${x.que}|${x.desde}`, x])).values()]

// ── Crear / modificar ────────────────────────────────────────────────────────
export async function validar(body, yo, existente = null) {
  const esAdmin = ADMIN.includes(yo.rol)
  const { rows: [tipo] } = await pool.query('SELECT * FROM agenda_tipos WHERE id::text = $1 OR codigo = $1', [String(body.tipo_id || body.tipo || '')])
  if (!tipo) return { error: 'Elija el tipo de actividad o ausencia' }
  if (tipo.automatico) return { error: `"${tipo.nombre}" se llena sola desde su módulo; no se crea a mano` }
  const part = [...new Set((body.participantes || []).map(String))].filter(partir)
  if (!part.length) return { error: 'Agregue al menos una persona' }
  if (!esAdmin) {
    if (!part.includes('u:' + yo.id)) return { error: 'Usted debe estar entre las personas de la actividad. Para la agenda de otros, pídale a gerencia.' }
    if (tipo.es_ausencia && part.length > 1) return { error: 'Cada persona registra su propia ausencia; las de otros las registra gerencia.' }
  }
  if (existente && !esAdmin && existente.creado_por !== yo.id) return { error: 'Solo quien creó la actividad (o gerencia) puede cambiarla' }
  if (!body.inicio || !body.fin) return { error: 'Indique cuándo empieza y cuándo termina' }
  const todo = !!body.todo_el_dia
  const ini = todo ? deLocal(String(body.inicio).slice(0, 10)) : new Date(body.inicio)
  const fin = todo ? deLocal(String(body.fin).slice(0, 10)) : new Date(body.fin)
  if (isNaN(ini) || isNaN(fin)) return { error: 'Fecha u hora no válida' }
  if (fin < ini) return { error: 'La hora final no puede ser antes de la inicial' }
  const rec = ['DIARIA', 'SEMANAL', 'MENSUAL', 'ANUAL'].includes(body.recurrencia) ? body.recurrencia : 'NINGUNA'
  return {
    tipo, part, ini, fin: todo && +fin === +ini ? new Date(+ini + DIA) : fin, todo, rec,
    titulo: String(body.titulo || '').trim().slice(0, 200) || tipo.nombre,
    hasta: rec !== 'NINGUNA' && body.recurrencia_hasta ? String(body.recurrencia_hasta).slice(0, 10) : null,
    recordatorio: body.recordatorio_min === null || body.recordatorio_min === '' ? null : Math.min(Math.max(parseInt(body.recordatorio_min ?? 10) || 0, 0), 10080),
  }
}

export async function guardar(client, v, body, yo, id = null) {
  const vals = [v.tipo.id, v.titulo, body.descripcion || null, body.ubicacion || null, v.ini, v.fin, v.todo, v.rec, v.hasta, !!body.privado, v.recordatorio]
  let eid = id, antes = []
  if (id) {
    await client.query(`UPDATE agenda_eventos SET tipo_id=$1, titulo=$2, descripcion=$3, ubicacion=$4, inicio=$5, fin=$6, todo_el_dia=$7, recurrencia=$8, recurrencia_hasta=$9, privado=$10, recordatorio_min=$11, actualizado=NOW() WHERE id=$12`, [...vals, id])
    const { rows } = await client.query(`SELECT CASE WHEN usuario_id IS NOT NULL THEN 'u:' || usuario_id ELSE 't:' || tercero_id END AS id FROM agenda_participantes WHERE evento_id = $1`, [id])
    antes = rows.map(r => r.id)
    const quitar = antes.filter(x => !v.part.includes(x))
    for (const q of quitar) { const { t, v: pid } = partir(q); await client.query(`DELETE FROM agenda_participantes WHERE evento_id = $1 AND ${t === 'u' ? 'usuario_id' : 'tercero_id'} = $2`, [id, pid]) }
  } else {
    const { rows } = await client.query(`INSERT INTO agenda_eventos (tipo_id, titulo, descripcion, ubicacion, inicio, fin, todo_el_dia, recurrencia, recurrencia_hasta, privado, recordatorio_min, creado_por)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`, [...vals, yo.id])
    eid = rows[0].id
  }
  const nuevos = v.part.filter(x => !antes.includes(x))
  for (const p of nuevos) {
    const { t, v: pid } = partir(p)
    const propio = t === 'u' && pid === yo.id
    await client.query(`INSERT INTO agenda_participantes (evento_id, ${t === 'u' ? 'usuario_id' : 'tercero_id'}, respuesta, respuesta_en) VALUES ($1, $2, $3, $4)`,
      [eid, pid, propio ? 'ACEPTA' : 'PENDIENTE', propio ? new Date() : null])
  }
  // A quién avisar: invitados nuevos y, si se cambió, los que ya estaban (usuarios, sin contarse a sí mismo)
  const usuarios = l => l.filter(x => x.startsWith('u:') && x !== 'u:' + yo.id).map(x => x.slice(2))
  return { id: eid, invitados: usuarios(nuevos), avisarCambio: id ? usuarios(antes.filter(x => v.part.includes(x))) : [] }
}

// ── Textos de los avisos ─────────────────────────────────────────────────────
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export function cuandoTexto(ini, todo) {
  const x = loc(ini)
  const f = `${DIAS[x.getUTCDay()]} ${x.getUTCDate()} de ${MESES[x.getUTCMonth()]}`
  if (todo) return `${f} (todo el día)`
  const h = x.getUTCHours(), m = p2(x.getUTCMinutes())
  return `${f}, ${h % 12 || 12}:${m} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/**
 * Recordatorios que ya toca enviar: actividades manuales (también las que se
 * repiten) que empiezan en las próximas horas y cuyo aviso ya debió salir.
 */
export async function recordatoriosPorEnviar(ahora = new Date()) {
  const hasta = new Date(ahora.getTime() + 7 * DIA + H)
  const { rows } = await pool.query(`
    SELECT e.id, e.titulo, e.ubicacion, e.inicio, e.fin, e.todo_el_dia, e.recurrencia, e.recurrencia_hasta, e.excepciones, e.recordatorio_min,
           t.nombre AS tipo_nombre, t.es_ausencia,
           COALESCE(array_agg(p.usuario_id) FILTER (WHERE p.usuario_id IS NOT NULL AND p.respuesta <> 'RECHAZA'), '{}') AS usuarios
      FROM agenda_eventos e JOIN agenda_tipos t ON t.id = e.tipo_id
      LEFT JOIN agenda_participantes p ON p.evento_id = e.id
     WHERE e.estado = 'ACTIVO' AND e.recordatorio_min IS NOT NULL AND NOT t.es_ausencia
       AND e.inicio <= $2 AND (e.fin >= $1 OR e.recurrencia <> 'NINGUNA')
     GROUP BY e.id, t.nombre, t.es_ausencia`, [ahora, hasta])
  const out = []
  for (const e of rows) {
    for (const o of ocurrencias(e, ahora, hasta)) {
      const aviso = new Date(o.ini.getTime() - e.recordatorio_min * 60e3)
      // Ya es hora de avisar y la actividad no ha empezado (todo el día: hasta el final del día)
      if (aviso <= ahora && (e.todo_el_dia ? o.fin > ahora : o.ini > ahora)) out.push({ ...e, ini: o.ini, fecha: fechaLocal(o.ini) })
    }
  }
  return out
}
