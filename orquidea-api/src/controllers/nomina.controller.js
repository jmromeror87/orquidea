/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina                                               ║
 * ║  Archivo         : controllers/nomina.controller.js                     ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import pool from '../config/database.js'
import * as N from '../services/nomina/nomina.service.js'
import { TIPOS_NOVEDAD, HORAS, DIAS, VALORES, parametrosEn } from '../services/nomina/motor.js'

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const enTx = async (fn) => {
  const client = await pool.connect()
  try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r }
  catch (e) { await client.query('ROLLBACK'); throw e } finally { client.release() }
}
const falla = (reply, e) => { if (e.httpCode) return reply.code(e.httpCode).send({ error: e.message }); throw e }
const num = v => (v === '' || v == null ? null : Number(v))

// ── Catálogos y resumen ──────────────────────────────────────────────────────
export async function catalogos(req, reply) {
  const [tipos, params, cuentas, bancos] = await Promise.all([
    pool.query('SELECT * FROM nomina_tipos_contrato ORDER BY orden'),
    pool.query('SELECT * FROM nomina_parametros ORDER BY vigente_desde DESC'),
    pool.query(`SELECT c.*, p.nombre AS cuenta_nombre, p.origen FROM nomina_cuentas c LEFT JOIN contabilidad_puc p ON p.codigo = c.cuenta_codigo ORDER BY c.orden`),
    pool.query(`SELECT id, nombre, banco, cuenta_contable_codigo FROM tesoreria_cuentas WHERE activa ORDER BY nombre`),
  ])
  const novedades = [
    ...Object.entries(HORAS).map(([k, v]) => ({ codigo: k, nombre: v.nombre, unidad: 'HORAS', grupo: 'Horas extra y recargos' })),
    ...Object.entries(DIAS).map(([k, v]) => ({ codigo: k, nombre: v.nombre, unidad: 'DIAS', grupo: 'Ausencias, licencias e incapacidades' })),
    ...Object.entries(VALORES).map(([k, v]) => ({ codigo: k, nombre: v.nombre, unidad: v.porDias ? 'DIAS' : 'VALOR', grupo: v.tipo === 'DEDUCCION' ? 'Descuentos' : 'Pagos adicionales', salarial: v.salarial })),
  ]
  let vigente = null
  try { vigente = parametrosEn(params.rows, new Date()) } catch { /* sin parámetros */ }
  return reply.send({ data: { tipos_contrato: tipos.rows, parametros: params.rows, vigente, cuentas: cuentas.rows, cuentas_pago: bancos.rows, novedades } })
}

export async function resumen(req, reply) {
  const { rows: [r] } = await pool.query(`
    SELECT (SELECT COUNT(*) FROM nomina_empleados e JOIN nomina_contratos c ON c.empleado_id = e.id AND c.estado = 'VIGENTE' JOIN nomina_tipos_contrato t ON t.id = c.tipo_contrato_id WHERE t.clase = 'LABORAL')::int AS empleados,
           (SELECT COUNT(*) FROM nomina_empleados e JOIN nomina_contratos c ON c.empleado_id = e.id AND c.estado = 'VIGENTE' JOIN nomina_tipos_contrato t ON t.id = c.tipo_contrato_id WHERE t.clase = 'SERVICIOS')::int AS personal_servicio,
           (SELECT COUNT(*) FROM nomina_novedades WHERE estado = 'PENDIENTE')::int AS novedades_pendientes,
           (SELECT COUNT(*) FROM nomina_periodos WHERE estado IN ('BORRADOR','APROBADO'))::int AS periodos_abiertos,
           (SELECT COALESCE(SUM(saldo),0) FROM nomina_prestamos WHERE estado = 'ACTIVO') AS prestamos_saldo,
           (SELECT row_to_json(x) FROM (SELECT p.numero, p.fecha_inicio, p.fecha_fin, SUM(l.neto_pagar) AS neto, SUM(l.costo_total) AS costo, COUNT(l.id) AS personas
              FROM nomina_periodos p JOIN nomina_liquidaciones l ON l.periodo_id = p.id WHERE p.estado IN ('APROBADO','PAGADO')
             GROUP BY p.id ORDER BY p.fecha_fin DESC LIMIT 1) x) AS ultimo`)
  return reply.send({ data: r })
}

// ── Empleados ────────────────────────────────────────────────────────────────
const SELECT_EMPLEADO = `
  SELECT e.*, t.numero_documento, concat_ws(' ', t.nombres, t.apellidos) AS nombre, t.telefono, t.email, t.fecha_nacimiento,
         c.id AS contrato_id, c.numero AS contrato_numero, c.cargo, c.salario_base, c.periodicidad, c.fecha_inicio AS contrato_inicio, c.fecha_fin AS contrato_fin,
         c.auxilio_transporte, c.salario_integral, c.jornada, tc.codigo AS tipo_contrato, tc.nombre AS tipo_contrato_nombre, tc.clase, tc.modalidad_pago
    FROM nomina_empleados e JOIN terceros t ON t.id = e.tercero_id
    LEFT JOIN nomina_contratos c ON c.empleado_id = e.id AND c.estado = 'VIGENTE'
    LEFT JOIN nomina_tipos_contrato tc ON tc.id = c.tipo_contrato_id`

export async function listarEmpleados(req, reply) {
  const { q, estado = 'ACTIVO', clase } = req.query
  const { rows } = await pool.query(`${SELECT_EMPLEADO}
     WHERE ($1::text IS NULL OR e.estado = $1) AND ($2::text IS NULL OR tc.clase = $2)
       AND ($3::text IS NULL OR busca(concat_ws(' ', t.nombres, t.apellidos, t.numero_documento, e.codigo, c.cargo), $3))
     ORDER BY tc.clase NULLS LAST, nombre`, [estado === 'TODOS' ? null : estado, clase || null, q || null]).catch(async e => {
    if (!/busca/.test(e.message)) throw e
    return pool.query(`${SELECT_EMPLEADO} WHERE ($1::text IS NULL OR e.estado = $1) AND ($2::text IS NULL OR tc.clase = $2)
      AND ($3::text IS NULL OR concat_ws(' ', t.nombres, t.apellidos, t.numero_documento, e.codigo, c.cargo) ILIKE '%' || $3 || '%') ORDER BY nombre`, [estado === 'TODOS' ? null : estado, clase || null, q || null])
  })
  return reply.send({ data: rows })
}

export async function obtenerEmpleado(req, reply) {
  const { rows: [e] } = await pool.query(`${SELECT_EMPLEADO} WHERE e.id = $1`, [req.params.id])
  if (!e) return reply.code(404).send({ error: 'Empleado no encontrado' })
  const [contratos, novedades, prestamos, liquidaciones] = await Promise.all([
    pool.query(`SELECT c.*, t.nombre AS tipo_nombre, t.clase FROM nomina_contratos c JOIN nomina_tipos_contrato t ON t.id = c.tipo_contrato_id WHERE c.empleado_id = $1 ORDER BY c.fecha_inicio DESC`, [e.id]),
    pool.query(`SELECT * FROM nomina_novedades WHERE empleado_id = $1 ORDER BY fecha_inicio DESC LIMIT 50`, [e.id]),
    pool.query(`SELECT * FROM nomina_prestamos WHERE empleado_id = $1 ORDER BY creado_en DESC`, [e.id]),
    pool.query(`SELECT l.id, l.neto_pagar, l.total_devengado, l.total_deducciones, p.numero, p.fecha_inicio, p.fecha_fin, p.estado
                  FROM nomina_liquidaciones l JOIN nomina_periodos p ON p.id = l.periodo_id WHERE l.empleado_id = $1 ORDER BY p.fecha_fin DESC LIMIT 24`, [e.id]),
  ])
  return reply.send({ data: { ...e, contratos: contratos.rows, novedades: novedades.rows, prestamos: prestamos.rows, liquidaciones: liquidaciones.rows } })
}

const CAMPOS_EMPLEADO = ['usuario_id', 'eps', 'afp', 'arl', 'clase_riesgo_arl', 'ccf', 'fondo_cesantias', 'banco', 'tipo_cuenta', 'numero_cuenta', 'forma_pago',
  'tiene_dependientes', 'intereses_vivienda_mes', 'medicina_prepagada_mes', 'aportes_voluntarios_mes', 'declarante_renta', 'sede_id', 'observaciones']
const valorCampo = (k, v) => (['clase_riesgo_arl', 'intereses_vivienda_mes', 'medicina_prepagada_mes', 'aportes_voluntarios_mes'].includes(k) ? (num(v) ?? 0)
  : ['tiene_dependientes', 'declarante_renta'].includes(k) ? !!v : (v === '' ? null : v))

async function validarContrato(client, b) {
  const { rows: [t] } = await client.query('SELECT * FROM nomina_tipos_contrato WHERE id::text = $1 OR codigo = $1', [String(b.tipo_contrato || b.tipo_contrato_id || '')])
  if (!t) throw Object.assign(new Error('Elija el tipo de contrato'), { httpCode: 400 })
  if (!b.cargo?.trim()) throw Object.assign(new Error('Escriba el cargo'), { httpCode: 400 })
  if (!FECHA.test(b.fecha_inicio || '')) throw Object.assign(new Error('Indique la fecha de inicio del contrato'), { httpCode: 400 })
  if (t.modalidad_pago !== 'POR_SERVICIO' && !(Number(b.salario_base) > 0)) throw Object.assign(new Error(t.clase === 'LABORAL' ? 'Indique el salario' : 'Indique el valor de los honorarios'), { httpCode: 400 })
  if (t.codigo === 'FIJO' && !FECHA.test(b.fecha_fin || '')) throw Object.assign(new Error('Un contrato a término fijo necesita fecha de terminación'), { httpCode: 400 })
  return t
}
async function insertarContrato(client, empleadoId, b, t, usuarioId) {
  const { rows: [{ n }] } = await client.query("SELECT nextval('seq_nomina_contrato') AS n")
  const { rows: [c] } = await client.query(`
    INSERT INTO nomina_contratos (numero, empleado_id, tipo_contrato_id, cargo, salario_base, salario_integral, auxilio_transporte, periodicidad, jornada, fecha_inicio, fecha_fin, observaciones, creado_por)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [`CTL-${String(n).padStart(4, '0')}`, empleadoId, t.id, b.cargo.trim(), Number(b.salario_base) || 0, t.clase === 'LABORAL' && !!b.salario_integral,
      t.clase === 'LABORAL' && b.auxilio_transporte !== false, b.periodicidad === 'QUINCENAL' ? 'QUINCENAL' : 'MENSUAL',
      ['MEDIO_TIEMPO', 'POR_HORAS'].includes(b.jornada) ? b.jornada : 'COMPLETA', b.fecha_inicio, b.fecha_fin || null, b.observaciones || null, usuarioId])
  return c
}

export async function crearEmpleado(req, reply) {
  const b = req.body || {}
  try {
    const r = await enTx(async client => {
      if (!b.tercero_id) throw Object.assign(new Error('Elija la persona (debe estar registrada en Terceros)'), { httpCode: 400 })
      const { rows: [ya] } = await client.query('SELECT id FROM nomina_empleados WHERE tercero_id = $1', [b.tercero_id])
      if (ya) throw Object.assign(new Error('Esta persona ya está en la nómina'), { httpCode: 409 })
      const t = await validarContrato(client, b.contrato || {})
      const { rows: [{ n }] } = await client.query("SELECT nextval('seq_nomina_empleado') AS n")
      const cols = CAMPOS_EMPLEADO.filter(k => b[k] !== undefined)
      const { rows: [e] } = await client.query(
        `INSERT INTO nomina_empleados (tercero_id, codigo${cols.map(k => ', ' + k).join('')}) VALUES ($1, $2${cols.map((_, i) => `, $${i + 3}`).join('')}) RETURNING *`,
        [b.tercero_id, `EMP-${String(n).padStart(4, '0')}`, ...cols.map(k => valorCampo(k, b[k]))])
      await client.query("INSERT INTO tercero_roles (tercero_id, rol) VALUES ($1, 'EMPLEADO') ON CONFLICT (tercero_id, rol) DO UPDATE SET activo = TRUE", [b.tercero_id])
      await insertarContrato(client, e.id, b.contrato, t, req.user.id)
      return e
    })
    return reply.code(201).send({ data: r, mensaje: 'Empleado agregado a la nómina' })
  } catch (e) { return falla(reply, e) }
}

export async function actualizarEmpleado(req, reply) {
  const b = req.body || {}
  const cols = CAMPOS_EMPLEADO.filter(k => b[k] !== undefined)
  if (!cols.length) return reply.code(400).send({ error: 'Nada que actualizar' })
  const { rowCount } = await pool.query(`UPDATE nomina_empleados SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, actualizado = NOW() WHERE id = $1`,
    [req.params.id, ...cols.map(k => valorCampo(k, b[k]))])
  if (!rowCount) return reply.code(404).send({ error: 'Empleado no encontrado' })
  return reply.send({ data: { id: req.params.id }, mensaje: 'Datos del empleado guardados' })
}

/** Todo el personal de servicio (terceros EMPLEADO con turnos asignados) entra como "Personal por servicio" */
export async function importarPersonalServicio(req, reply) {
  try {
    const r = await enTx(async client => {
      const { rows: [t] } = await client.query("SELECT * FROM nomina_tipos_contrato WHERE codigo = 'POR_SERVICIO'")
      const { rows } = await client.query(`
        SELECT DISTINCT sp.tercero_id, (SELECT rol_servicio FROM servicio_personal x WHERE x.tercero_id = sp.tercero_id GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1) AS cargo
          FROM servicio_personal sp WHERE sp.tercero_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM nomina_empleados e WHERE e.tercero_id = sp.tercero_id)`)
      for (const x of rows) {
        const { rows: [{ n }] } = await client.query("SELECT nextval('seq_nomina_empleado') AS n")
        const { rows: [e] } = await client.query('INSERT INTO nomina_empleados (tercero_id, codigo) VALUES ($1,$2) RETURNING id', [x.tercero_id, `EMP-${String(n).padStart(4, '0')}`])
        await insertarContrato(client, e.id, { cargo: x.cargo || 'Personal de servicio', fecha_inicio: new Date().toISOString().slice(0, 10), periodicidad: req.body?.periodicidad || 'QUINCENAL' }, t, req.user.id)
      }
      return rows.length
    })
    return reply.send({ data: { importados: r }, mensaje: r ? `${r} persona(s) del personal de servicio quedaron en la nómina` : 'Todo el personal de servicio ya estaba en la nómina' })
  } catch (e) { return falla(reply, e) }
}

// ── Contratos ────────────────────────────────────────────────────────────────
export async function crearContrato(req, reply) {
  try {
    const c = await enTx(async client => {
      const { rows: [v] } = await client.query("SELECT id FROM nomina_contratos WHERE empleado_id = $1 AND estado = 'VIGENTE'", [req.params.id])
      if (v) throw Object.assign(new Error('Termine el contrato vigente antes de crear uno nuevo'), { httpCode: 409 })
      const t = await validarContrato(client, req.body || {})
      await client.query("UPDATE nomina_empleados SET estado = 'ACTIVO', actualizado = NOW() WHERE id = $1", [req.params.id])
      return insertarContrato(client, req.params.id, req.body, t, req.user.id)
    })
    return reply.code(201).send({ data: c, mensaje: `Contrato ${c.numero} creado` })
  } catch (e) { return falla(reply, e) }
}

export async function actualizarContrato(req, reply) {
  const b = req.body || {}
  try {
    const r = await enTx(async client => {
      const { rows: [c] } = await client.query('SELECT * FROM nomina_contratos WHERE id = $1', [req.params.id])
      if (!c) throw Object.assign(new Error('Contrato no encontrado'), { httpCode: 404 })
      const t = await validarContrato(client, { ...c, tipo_contrato_id: c.tipo_contrato_id, fecha_inicio: String(c.fecha_inicio).slice(0, 10), ...b,
        fecha_inicio: b.fecha_inicio || (c.fecha_inicio instanceof Date ? c.fecha_inicio.toISOString().slice(0, 10) : c.fecha_inicio) })
      await client.query(`UPDATE nomina_contratos SET tipo_contrato_id=$2, cargo=$3, salario_base=$4, salario_integral=$5, auxilio_transporte=$6, periodicidad=$7, jornada=$8,
                            fecha_inicio=COALESCE($9::date, fecha_inicio), fecha_fin=$10, observaciones=$11, actualizado=NOW() WHERE id=$1`,
        [c.id, t.id, (b.cargo ?? c.cargo).trim(), Number(b.salario_base ?? c.salario_base) || 0, t.clase === 'LABORAL' && !!(b.salario_integral ?? c.salario_integral),
          t.clase === 'LABORAL' && (b.auxilio_transporte ?? c.auxilio_transporte) !== false, (b.periodicidad ?? c.periodicidad) === 'QUINCENAL' ? 'QUINCENAL' : 'MENSUAL',
          b.jornada ?? c.jornada, b.fecha_inicio || null, b.fecha_fin === undefined ? c.fecha_fin : (b.fecha_fin || null), b.observaciones ?? c.observaciones])
      return c.numero
    })
    return reply.send({ data: { id: req.params.id }, mensaje: `Contrato ${r} actualizado` })
  } catch (e) { return falla(reply, e) }
}

export async function terminarContrato(req, reply) {
  const { fecha, motivo } = req.body || {}
  if (!FECHA.test(fecha || '')) return reply.code(400).send({ error: 'Indique la fecha de terminación' })
  const { rows: [c] } = await pool.query(`UPDATE nomina_contratos SET estado = 'TERMINADO', fecha_terminacion = $2, motivo_terminacion = $3, actualizado = NOW()
                                           WHERE id = $1 AND estado = 'VIGENTE' RETURNING *`, [req.params.id, fecha, motivo || null])
  if (!c) return reply.code(409).send({ error: 'El contrato no está vigente' })
  await pool.query("UPDATE nomina_empleados SET estado = 'RETIRADO', actualizado = NOW() WHERE id = $1", [c.empleado_id])
  return reply.send({ data: c, mensaje: `Contrato ${c.numero} terminado el ${fecha.split('-').reverse().join('/')}. Recuerde liquidar el periodo que incluye esa fecha.` })
}

// ── Novedades ────────────────────────────────────────────────────────────────
export async function listarNovedades(req, reply) {
  const { estado = 'PENDIENTE', empleado_id } = req.query
  const { rows } = await pool.query(`
    SELECT n.*, concat_ws(' ', t.nombres, t.apellidos) AS empleado, e.codigo AS empleado_codigo, u.nombre AS creador
      FROM nomina_novedades n JOIN nomina_empleados e ON e.id = n.empleado_id JOIN terceros t ON t.id = e.tercero_id LEFT JOIN usuarios u ON u.id = n.creado_por
     WHERE ($1::text IS NULL OR n.estado = $1) AND ($2::uuid IS NULL OR n.empleado_id = $2)
     ORDER BY n.fecha_inicio DESC LIMIT 300`, [estado === 'TODAS' ? null : estado, empleado_id || null])
  return reply.send({ data: rows })
}

export async function crearNovedad(req, reply) {
  const b = req.body || {}
  if (!TIPOS_NOVEDAD.includes(b.tipo)) return reply.code(400).send({ error: 'Elija el tipo de novedad' })
  if (!b.empleado_id) return reply.code(400).send({ error: 'Elija el empleado' })
  if (!FECHA.test(b.fecha_inicio || '')) return reply.code(400).send({ error: 'Indique la fecha' })
  const fin = FECHA.test(b.fecha_fin || '') ? b.fecha_fin : b.fecha_inicio
  if (fin < b.fecha_inicio) return reply.code(400).send({ error: 'La fecha final no puede ser antes de la inicial' })
  const unidad = HORAS[b.tipo] ? 'HORAS' : (DIAS[b.tipo] || VALORES[b.tipo]?.porDias) ? 'DIAS' : 'VALOR'
  if (unidad === 'HORAS' && !(Number(b.cantidad) > 0)) return reply.code(400).send({ error: 'Indique cuántas horas' })
  if (unidad === 'VALOR' && !(Number(b.valor) > 0)) return reply.code(400).send({ error: 'Indique el valor' })
  if (VALORES[b.tipo]?.porDias && !(Number(b.cantidad) > 0)) return reply.code(400).send({ error: 'Indique cuántos días' })
  const { rows: [c] } = await pool.query("SELECT id FROM nomina_contratos WHERE empleado_id = $1 AND estado = 'VIGENTE'", [b.empleado_id])
  if (!c) return reply.code(409).send({ error: 'El empleado no tiene un contrato vigente' })
  const { rows: [n] } = await pool.query(`
    INSERT INTO nomina_novedades (empleado_id, contrato_id, tipo, fecha_inicio, fecha_fin, cantidad, valor, descripcion, creado_por)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [b.empleado_id, c.id, b.tipo, b.fecha_inicio, fin, num(b.cantidad), num(b.valor), b.descripcion || null, req.user.id])
  return reply.code(201).send({ data: n, mensaje: 'Novedad registrada: se aplicará en la próxima liquidación del periodo' })
}

export async function anularNovedad(req, reply) {
  const { rows: [n] } = await pool.query("UPDATE nomina_novedades SET estado = 'ANULADA' WHERE id = $1 AND estado = 'PENDIENTE' RETURNING id", [req.params.id])
  if (!n) return reply.code(409).send({ error: 'Solo se anulan novedades pendientes. Si ya se aplicó, reabra y vuelva a liquidar el periodo.' })
  return reply.send({ data: n, mensaje: 'Novedad anulada' })
}

// ── Préstamos ────────────────────────────────────────────────────────────────
export async function listarPrestamos(req, reply) {
  const { rows } = await pool.query(`
    SELECT p.*, concat_ws(' ', t.nombres, t.apellidos) AS empleado
      FROM nomina_prestamos p JOIN nomina_empleados e ON e.id = p.empleado_id JOIN terceros t ON t.id = e.tercero_id
     WHERE ($1::text IS NULL OR p.estado = $1) ORDER BY p.creado_en DESC`, [req.query.estado === 'TODOS' ? null : (req.query.estado || 'ACTIVO')])
  return reply.send({ data: rows })
}
export async function crearPrestamo(req, reply) {
  const b = req.body || {}
  if (!b.empleado_id) return reply.code(400).send({ error: 'Elija el empleado' })
  if (!(Number(b.valor_total) > 0) || !(Number(b.valor_cuota) > 0)) return reply.code(400).send({ error: 'Indique el valor total y la cuota por pago' })
  if (Number(b.valor_cuota) > Number(b.valor_total)) return reply.code(400).send({ error: 'La cuota no puede ser mayor que el total' })
  const { rows: [p] } = await pool.query(`
    INSERT INTO nomina_prestamos (empleado_id, tipo, descripcion, valor_total, valor_cuota, saldo, fecha_inicio, creado_por)
    VALUES ($1,$2,$3,$4,$5,$4,$6,$7) RETURNING *`,
    [b.empleado_id, ['LIBRANZA', 'EMBARGO', 'ANTICIPO'].includes(b.tipo) ? b.tipo : 'PRESTAMO', b.descripcion || null, Number(b.valor_total), Number(b.valor_cuota),
      FECHA.test(b.fecha_inicio || '') ? b.fecha_inicio : new Date().toISOString().slice(0, 10), req.user.id])
  return reply.code(201).send({ data: p, mensaje: 'Descuento registrado: se aplicará en cada pago hasta saldar' })
}
export async function anularPrestamo(req, reply) {
  const { rows: [p] } = await pool.query("UPDATE nomina_prestamos SET estado = 'ANULADO' WHERE id = $1 AND estado = 'ACTIVO' RETURNING id", [req.params.id])
  if (!p) return reply.code(409).send({ error: 'Solo se anulan descuentos activos' })
  return reply.send({ data: p, mensaje: 'Descuento anulado' })
}

// ── Periodos ─────────────────────────────────────────────────────────────────
export async function listarPeriodos(req, reply) {
  const { rows } = await pool.query(`
    SELECT p.*, COUNT(l.id)::int AS personas, COALESCE(SUM(l.neto_pagar),0) AS neto, COALESCE(SUM(l.total_devengado),0) AS devengado,
           COALESCE(SUM(l.costo_total),0) AS costo, cc.numero AS comprobante_causacion, cp.numero AS comprobante_pago
      FROM nomina_periodos p LEFT JOIN nomina_liquidaciones l ON l.periodo_id = p.id
      LEFT JOIN comprobantes_contables cc ON cc.id = p.comprobante_causacion_id LEFT JOIN comprobantes_contables cp ON cp.id = p.comprobante_pago_id
     WHERE p.estado <> 'ANULADO' GROUP BY p.id, cc.numero, cp.numero ORDER BY p.fecha_fin DESC, p.creado_en DESC LIMIT 60`)
  return reply.send({ data: rows })
}

export async function crearPeriodo(req, reply) {
  const { periodicidad, fecha_inicio, fecha_fin, fecha_pago, observaciones } = req.body || {}
  if (!['MENSUAL', 'QUINCENAL'].includes(periodicidad)) return reply.code(400).send({ error: 'Elija si es mensual o quincenal' })
  if (!FECHA.test(fecha_inicio || '') || !FECHA.test(fecha_fin || '') || fecha_fin < fecha_inicio) return reply.code(400).send({ error: 'Revise las fechas del periodo' })
  const { rows: [cruce] } = await pool.query(`SELECT numero FROM nomina_periodos WHERE estado <> 'ANULADO' AND periodicidad = $1 AND fecha_inicio <= $3 AND fecha_fin >= $2`, [periodicidad, fecha_inicio, fecha_fin])
  if (cruce) return reply.code(409).send({ error: `Ya existe el periodo ${cruce.numero} en esas fechas` })
  const { rows: [{ n }] } = await pool.query("SELECT nextval('seq_nomina_periodo') AS n")
  const { rows: [p] } = await pool.query(`INSERT INTO nomina_periodos (numero, periodicidad, fecha_inicio, fecha_fin, fecha_pago, observaciones, creado_por)
                                           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [`NOM-${fecha_fin.slice(0, 4)}-${String(n).padStart(3, '0')}`, periodicidad, fecha_inicio, fecha_fin, FECHA.test(fecha_pago || '') ? fecha_pago : null, observaciones || null, req.user.id])
  return reply.code(201).send({ data: p, mensaje: `Periodo ${p.numero} creado` })
}

export async function obtenerPeriodo(req, reply) {
  const { rows: [p] } = await pool.query(`
    SELECT p.*, cc.numero AS comprobante_causacion, cp.numero AS comprobante_pago, u.nombre AS aprobado_por_nombre
      FROM nomina_periodos p LEFT JOIN comprobantes_contables cc ON cc.id = p.comprobante_causacion_id
      LEFT JOIN comprobantes_contables cp ON cp.id = p.comprobante_pago_id LEFT JOIN usuarios u ON u.id = p.aprobado_por WHERE p.id = $1`, [req.params.id])
  if (!p) return reply.code(404).send({ error: 'Periodo no encontrado' })
  const { rows: liqs } = await pool.query(`
    SELECT l.*, concat_ws(' ', t.nombres, t.apellidos) AS empleado, t.numero_documento, e.codigo AS empleado_codigo, c.cargo, tc.nombre AS tipo_contrato,
           COALESCE((SELECT json_agg(k ORDER BY k.orden) FROM nomina_liquidacion_conceptos k WHERE k.liquidacion_id = l.id), '[]') AS conceptos
      FROM nomina_liquidaciones l JOIN nomina_empleados e ON e.id = l.empleado_id JOIN terceros t ON t.id = e.tercero_id
      JOIN nomina_contratos c ON c.id = l.contrato_id JOIN nomina_tipos_contrato tc ON tc.id = c.tipo_contrato_id
     WHERE l.periodo_id = $1 ORDER BY l.clase, empleado`, [p.id])
  return reply.send({ data: { ...p, liquidaciones: liqs } })
}

export async function liquidarPeriodo(req, reply) {
  try {
    const r = await enTx(client => N.liquidarPeriodo(client, req.params.id))
    return reply.send({ data: r, mensaje: r.liquidados ? `Liquidadas ${r.liquidados} persona(s)` : 'No hay contratos con valores para este periodo (revise la periodicidad de los contratos)' })
  } catch (e) { return falla(reply, e) }
}
export async function aprobarPeriodo(req, reply) {
  try {
    const c = await enTx(client => N.aprobarPeriodo(client, req.params.id, req.user))
    return reply.send({ data: { comprobante: c.numero }, mensaje: `Nómina aprobada y contabilizada (comprobante ${c.numero})` })
  } catch (e) { return falla(reply, e) }
}
export async function reabrirPeriodo(req, reply) {
  try {
    await enTx(client => N.reabrirPeriodo(client, req.params.id, req.user, req.body?.motivo))
    return reply.send({ data: { id: req.params.id }, mensaje: 'Nómina reabierta: se reversó la contabilización' })
  } catch (e) { return falla(reply, e) }
}
export async function pagarPeriodo(req, reply) {
  try {
    const c = await enTx(client => N.pagarPeriodo(client, req.params.id, req.user, req.body || {}))
    return reply.send({ data: { comprobante: c.numero }, mensaje: `Pago registrado (comprobante de egreso ${c.numero})` })
  } catch (e) { return falla(reply, e) }
}
export async function anularPeriodo(req, reply) {
  try {
    await enTx(async client => {
      const { rows: [p] } = await client.query('SELECT * FROM nomina_periodos WHERE id = $1 FOR UPDATE', [req.params.id])
      if (!p) throw Object.assign(new Error('Periodo no encontrado'), { httpCode: 404 })
      if (p.estado !== 'BORRADOR') throw Object.assign(new Error('Solo se elimina un periodo en borrador'), { httpCode: 409 })
      const { rows } = await client.query('SELECT id FROM nomina_liquidaciones WHERE periodo_id = $1', [p.id])
      const ids = rows.map(r => r.id)
      if (ids.length) {
        await client.query("UPDATE nomina_novedades SET estado = 'PENDIENTE', liquidacion_id = NULL WHERE liquidacion_id = ANY($1)", [ids])
        await client.query('UPDATE servicio_personal SET nomina_liquidacion_id = NULL WHERE nomina_liquidacion_id = ANY($1)', [ids])
        await client.query('DELETE FROM nomina_liquidaciones WHERE id = ANY($1)', [ids])
      }
      await client.query("UPDATE nomina_periodos SET estado = 'ANULADO' WHERE id = $1", [p.id])
    })
    return reply.send({ data: { id: req.params.id }, mensaje: 'Periodo eliminado' })
  } catch (e) { return falla(reply, e) }
}

/** Datos del desprendible de pago */
export async function desprendible(req, reply) {
  const { rows: [l] } = await pool.query(`
    SELECT l.*, p.numero AS periodo_numero, p.fecha_inicio, p.fecha_fin, p.fecha_pago, p.estado AS periodo_estado,
           concat_ws(' ', t.nombres, t.apellidos) AS empleado, t.numero_documento, t.email, t.telefono, e.codigo AS empleado_codigo, e.eps, e.afp, e.banco, e.numero_cuenta,
           c.cargo, c.numero AS contrato_numero, tc.nombre AS tipo_contrato,
           COALESCE((SELECT json_agg(k ORDER BY k.orden) FROM nomina_liquidacion_conceptos k WHERE k.liquidacion_id = l.id), '[]') AS conceptos,
           (SELECT row_to_json(x) FROM (SELECT razon_social, nombre_comercial, nit, digito_verificador, direccion, telefono_1, logo_url FROM empresa LIMIT 1) x) AS empresa
      FROM nomina_liquidaciones l JOIN nomina_periodos p ON p.id = l.periodo_id JOIN nomina_empleados e ON e.id = l.empleado_id
      JOIN terceros t ON t.id = e.tercero_id JOIN nomina_contratos c ON c.id = l.contrato_id JOIN nomina_tipos_contrato tc ON tc.id = c.tipo_contrato_id
     WHERE l.id = $1`, [req.params.id])
  if (!l) return reply.code(404).send({ error: 'Liquidación no encontrada' })
  return reply.send({ data: l })
}

// ── Configuración ────────────────────────────────────────────────────────────
const CAMPOS_PARAM = ['descripcion', 'smmlv', 'auxilio_transporte', 'uvt', 'tope_auxilio_smmlv', 'horas_semanales', 'pct_hora_extra_diurna', 'pct_hora_extra_nocturna',
  'pct_recargo_nocturno', 'pct_recargo_dominical', 'pct_salud_empleado', 'pct_pension_empleado', 'pct_salud_empleador', 'pct_pension_empleador', 'pct_ccf', 'pct_sena', 'pct_icbf',
  'tarifas_arl', 'exonerado_114_1', 'tope_ibc_smmlv', 'pct_limite_no_salarial', 'pct_cesantias', 'pct_intereses_cesantias', 'pct_prima', 'pct_vacaciones']
export async function guardarParametros(req, reply) {
  const b = req.body || {}
  if (!FECHA.test(b.vigente_desde || '')) return reply.code(400).send({ error: 'Indique desde qué fecha rigen' })
  for (const k of ['smmlv', 'auxilio_transporte', 'uvt', 'horas_semanales', 'pct_recargo_dominical']) if (!(Number(b[k]) > 0)) return reply.code(400).send({ error: `Falta el valor de ${k.replace(/_/g, ' ')}` })
  const cols = CAMPOS_PARAM.filter(k => b[k] !== undefined && b[k] !== '')
  const vals = cols.map(k => (k === 'tarifas_arl' ? JSON.stringify(b[k]) : k === 'exonerado_114_1' ? !!b[k] : k === 'descripcion' ? b[k] : Number(b[k])))
  await pool.query(`INSERT INTO nomina_parametros (vigente_desde, ${cols.join(', ')}) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')})
                    ON CONFLICT (vigente_desde) DO UPDATE SET ${cols.map(k => `${k} = EXCLUDED.${k}`).join(', ')}`, [b.vigente_desde, ...vals])
  return reply.send({ data: { vigente_desde: b.vigente_desde }, mensaje: `Parámetros vigentes desde el ${b.vigente_desde.split('-').reverse().join('/')} guardados` })
}
export async function guardarTipoContrato(req, reply) {
  const b = req.body || {}
  if (!b.nombre?.trim() || !['LABORAL', 'SERVICIOS'].includes(b.clase)) return reply.code(400).send({ error: 'Indique nombre y clase del tipo de contrato' })
  const modalidad = b.clase === 'LABORAL' ? 'SALARIO' : (['POR_SERVICIO', 'HONORARIO_FIJO'].includes(b.modalidad_pago) ? b.modalidad_pago : 'HONORARIO_FIJO')
  const vals = [b.nombre.trim(), b.clase, modalidad, Number(b.retencion_pct) || 0, Number(b.retencion_base_uvt) || 0, num(b.dian_tipo_contrato), b.dian_tipo_trabajador || null, b.descripcion || null, b.activo !== false]
  if (req.params.id) await pool.query(`UPDATE nomina_tipos_contrato SET nombre=$2, clase=$3, modalidad_pago=$4, retencion_pct=$5, retencion_base_uvt=$6, dian_tipo_contrato=$7, dian_tipo_trabajador=$8, descripcion=$9, activo=$10 WHERE id=$1`, [req.params.id, ...vals])
  else {
    const codigo = String(b.codigo || b.nombre).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30)
    await pool.query(`INSERT INTO nomina_tipos_contrato (codigo, nombre, clase, modalidad_pago, retencion_pct, retencion_base_uvt, dian_tipo_contrato, dian_tipo_trabajador, descripcion, activo, orden)
                      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, 50)`, [codigo, ...vals])
  }
  return reply.send({ data: {}, mensaje: 'Tipo de contrato guardado' })
}
export async function guardarCuenta(req, reply) {
  const { cuenta_codigo } = req.body || {}
  if (cuenta_codigo) {
    const { rows: [c] } = await pool.query('SELECT acepta_movimiento FROM contabilidad_puc WHERE codigo = $1 AND activa', [cuenta_codigo])
    if (!c) return reply.code(400).send({ error: 'Esa cuenta no existe en el plan de cuentas' })
    if (!c.acepta_movimiento) return reply.code(400).send({ error: 'Elija una subcuenta que acepte movimiento' })
  }
  const { rowCount } = await pool.query('UPDATE nomina_cuentas SET cuenta_codigo = $2 WHERE clave = $1', [req.params.clave, cuenta_codigo || null])
  if (!rowCount) return reply.code(404).send({ error: 'Concepto no encontrado' })
  return reply.send({ data: {}, mensaje: 'Cuenta contable guardada' })
}
