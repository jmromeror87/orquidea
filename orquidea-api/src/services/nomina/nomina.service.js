/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — liquidar, aprobar (causar) y pagar          ║
 * ║  Archivo         : services/nomina/nomina.service.js                    ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Ciclo de un periodo:
 *   BORRADOR → (liquidar, se puede repetir) → APROBADO (comprobante NM de
 *   causación: gasto contra pasivos) → PAGADO (comprobante de egreso: salarios
 *   por pagar contra caja/banco). Reabrir un aprobado sin pagar reversa la
 *   causación. Las novedades, cuotas de préstamos y turnos de servicio quedan
 *   amarrados a la liquidación que los usó, para no pagarlos dos veces.
 */
import { liquidar } from './motor.js'
import { crearComprobanteNomina, crearComprobanteManual, reversarComprobante } from '../contabilidad.service.js'

const err = (msg, httpCode = 409) => Object.assign(new Error(msg), { httpCode })
const ymd = d => (d instanceof Date ? new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10) : String(d).slice(0, 10))

// Concepto → claves del mapa contable [débito, crédito]
const CUENTA_DEVENGADO = {
  BASICO: 'GASTO_SUELDOS', LICENCIA_REMUNERADA: 'GASTO_SUELDOS', LICENCIA_MATERNIDAD: 'GASTO_SUELDOS', LICENCIA_PATERNIDAD: 'GASTO_SUELDOS',
  AUXILIO_DE_TRANSPORTE: 'GASTO_AUX_TRANSPORTE', COMISION: 'GASTO_COMISIONES', BONIFICACION: 'GASTO_BONIFICACIONES', AUXILIO: 'GASTO_BONIFICACIONES',
  OTRO_CONCEPTO: 'GASTO_BONIFICACIONES', INCAPACIDAD: 'GASTO_INCAPACIDADES', VACACION: 'GASTO_VACACIONES', VACACION_COMPENSADA: 'GASTO_VACACIONES',
  VIATICO: 'GASTO_VIATICOS', PAGO_SERVICIO: 'GASTO_PERSONAL_SERVICIO', HONORARIOS: 'GASTO_PERSONAL_SERVICIO', OTRO_PAGO: 'GASTO_PERSONAL_SERVICIO',
}
const CUENTA_DEDUCCION = {
  SALUD: 'PASIVO_SALUD', FONDO_PENSION: 'PASIVO_PENSION', FONDO_SOLIDARIDAD_PENSIONAL: 'PASIVO_FSP', RETENCION_FUENTE: 'PASIVO_RETEFUENTE',
  RETENCION_SERVICIOS: 'PASIVO_RETE_SERVICIOS', LIBRANZA: 'PASIVO_LIBRANZAS', EMBARGO_FISCAL: 'PASIVO_EMBARGOS', ANTICIPO: 'PASIVO_OTRAS_DED', OTRA_DEDUCCION: 'PASIVO_OTRAS_DED',
}
const CUENTA_APORTE = {
  APORTE_SALUD: ['GASTO_SALUD', 'PASIVO_SALUD'], APORTE_PENSION: ['GASTO_PENSION', 'PASIVO_PENSION'], APORTE_ARL: ['GASTO_ARL', 'PASIVO_ARL'],
  APORTE_CCF: ['GASTO_CCF', 'PASIVO_CCF'], APORTE_SENA: ['GASTO_SENA_ICBF', 'PASIVO_CCF'], APORTE_ICBF: ['GASTO_SENA_ICBF', 'PASIVO_CCF'],
  PROVISION_CESANTIAS: ['GASTO_CESANTIAS', 'PASIVO_CESANTIAS'], PROVISION_INT_CESANTIAS: ['GASTO_INT_CESANTIAS', 'PASIVO_INT_CESANTIAS'],
  PROVISION_PRIMA: ['GASTO_PRIMA', 'PASIVO_PRIMA'], PROVISION_VACACIONES: ['GASTO_VACACIONES', 'PASIVO_VACACIONES'],
}
const cuentaDevengado = c => CUENTA_DEVENGADO[c.codigo] || (c.codigo.startsWith('HORA_') ? 'GASTO_HORAS_EXTRAS' : 'GASTO_BONIFICACIONES')

// ── Liquidar ─────────────────────────────────────────────────────────────────
export async function liquidarPeriodo(client, periodoId) {
  const { rows: [per] } = await client.query('SELECT * FROM nomina_periodos WHERE id = $1 FOR UPDATE', [periodoId])
  if (!per) throw err('Periodo no encontrado', 404)
  if (per.estado !== 'BORRADOR') throw err('Solo se liquida un periodo en borrador. Si ya está aprobado, reábralo primero.')
  const periodo = { ...per, fecha_inicio: ymd(per.fecha_inicio), fecha_fin: ymd(per.fecha_fin) }

  // Volver a empezar: libera lo que se había amarrado a este periodo
  const { rows: viejas } = await client.query('SELECT id FROM nomina_liquidaciones WHERE periodo_id = $1', [periodoId])
  const ids = viejas.map(v => v.id)
  if (ids.length) {
    await client.query("UPDATE nomina_novedades SET estado = 'PENDIENTE', liquidacion_id = NULL WHERE liquidacion_id = ANY($1)", [ids])
    await client.query('UPDATE servicio_personal SET nomina_liquidacion_id = NULL WHERE nomina_liquidacion_id = ANY($1)', [ids])
    await client.query('DELETE FROM nomina_liquidaciones WHERE id = ANY($1)', [ids])
  }

  const { rows: parametros } = await client.query('SELECT * FROM nomina_parametros ORDER BY vigente_desde')
  const { rows: contratos } = await client.query(`
    SELECT c.*, row_to_json(t) AS tipo, row_to_json(e) AS empleado
      FROM nomina_contratos c JOIN nomina_tipos_contrato t ON t.id = c.tipo_contrato_id JOIN nomina_empleados e ON e.id = c.empleado_id
     WHERE c.periodicidad = $3 AND c.fecha_inicio <= $2
       AND ((c.estado = 'VIGENTE' AND (c.fecha_fin IS NULL OR c.fecha_fin >= $1)) OR (c.estado = 'TERMINADO' AND c.fecha_terminacion >= $1))`,
    [periodo.fecha_inicio, periodo.fecha_fin, periodo.periodicidad])

  const resumen = { liquidados: 0, sin_valor: 0 }
  for (const c of contratos) {
    const contrato = { ...c, fecha_inicio: ymd(c.fecha_inicio), fecha_fin: c.fecha_fin && ymd(c.fecha_fin), fecha_terminacion: c.fecha_terminacion && ymd(c.fecha_terminacion) }
    const { rows: novedades } = await client.query(`SELECT * FROM nomina_novedades WHERE contrato_id = $1 AND estado = 'PENDIENTE' AND fecha_inicio <= $3 AND fecha_fin >= $2`,
      [c.id, periodo.fecha_inicio, periodo.fecha_fin])
    for (const n of novedades) { n.fecha_inicio = ymd(n.fecha_inicio); n.fecha_fin = ymd(n.fecha_fin) }
    const { rows: prestamos } = await client.query(`SELECT * FROM nomina_prestamos WHERE empleado_id = $1 AND estado = 'ACTIVO' AND saldo > 0 AND fecha_inicio <= $2`, [c.empleado_id, periodo.fecha_fin])
    let servicios = []
    if (c.tipo.modalidad_pago === 'POR_SERVICIO') {
      const { rows } = await client.query(`
        SELECT sp.id, sp.valor, sp.rol_servicio AS rol, s.codigo, COALESCE(s.fecha_disposicion, s.creado_en)::date AS fecha
          FROM servicio_personal sp JOIN servicios_funerarios s ON s.id = sp.servicio_id
         WHERE sp.tercero_id = $1 AND sp.nomina_liquidacion_id IS NULL AND NOT sp.migrado_pisco AND sp.valor > 0
           AND s.estado <> 'CANCELADO' AND COALESCE(s.fecha_disposicion, s.creado_en)::date BETWEEN $2 AND $3
         ORDER BY 5`, [c.empleado.tercero_id, periodo.fecha_inicio, periodo.fecha_fin])
      servicios = rows
    }
    // Segunda quincena: lo ya liquidado en el mismo mes para el mismo contrato
    let previo = null
    if (periodo.periodicidad === 'QUINCENAL' && c.tipo.clase === 'LABORAL') {
      const { rows: [pv] } = await client.query(`
        WITH l AS (
          SELECT l.id, l.ibc, l.total_devengado FROM nomina_liquidaciones l JOIN nomina_periodos pp ON pp.id = l.periodo_id
           WHERE l.contrato_id = $1 AND pp.estado <> 'ANULADO' AND pp.id <> $2
             AND date_trunc('month', pp.fecha_fin) = date_trunc('month', $3::date) AND pp.fecha_fin < $4
        ), k AS (
          SELECT codigo, tipo, SUM(valor) AS valor FROM nomina_liquidacion_conceptos WHERE liquidacion_id IN (SELECT id FROM l) GROUP BY 1, 2
        )
        SELECT (SELECT COALESCE(SUM(ibc),0) FROM l) AS ibc, (SELECT COALESCE(SUM(total_devengado),0) FROM l) AS devengado,
               (SELECT COALESCE(SUM(valor),0) FROM k WHERE codigo = 'SALUD') AS salud,
               (SELECT COALESCE(SUM(valor),0) FROM k WHERE codigo = 'FONDO_PENSION') AS pension,
               (SELECT COALESCE(SUM(valor),0) FROM k WHERE codigo = 'FONDO_SOLIDARIDAD_PENSIONAL') AS fsp,
               (SELECT COALESCE(SUM(valor),0) FROM k WHERE codigo = 'RETENCION_FUENTE') AS retencion,
               (SELECT COALESCE(jsonb_object_agg(codigo, valor), '{}') FROM k WHERE tipo = 'APORTE') AS aportes,
               (SELECT COUNT(*) FROM l) AS n`,
        [c.id, periodoId, periodo.fecha_fin, periodo.fecha_inicio])
      if (+pv.n > 0) previo = pv
    }
    const r = liquidar({ contrato, empleado: c.empleado, periodo, novedades, prestamos, servicios, parametros, previo })
    if (!r.total_devengado && !r.total_deducciones) { resumen.sin_valor++; continue }

    const { rows: [liq] } = await client.query(`
      INSERT INTO nomina_liquidaciones (periodo_id, empleado_id, contrato_id, clase, dias, salario_base, ibc, total_devengado, total_deducciones, neto_pagar,
        total_aportes, total_provisiones, costo_total, parametros, notas)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [periodoId, c.empleado_id, c.id, r.clase, r.dias, r.salario_base, r.ibc, r.total_devengado, r.total_deducciones, r.neto_pagar,
        r.total_aportes, r.total_provisiones, r.costo_total, JSON.stringify(r.parametros), JSON.stringify(r.notas)])
    for (const k of r.conceptos)
      await client.query(`INSERT INTO nomina_liquidacion_conceptos (liquidacion_id, tipo, codigo, nombre, cantidad, porcentaje, base, valor, salarial, orden)
                          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [liq.id, k.tipo, k.codigo, String(k.nombre).slice(0, 150), k.cantidad ?? null, k.porcentaje ?? null, k.base ?? null, k.valor, k.salarial !== false, k.orden])
    const novIds = novedades.map(n => n.id)
    if (novIds.length) await client.query("UPDATE nomina_novedades SET estado = 'APLICADA', liquidacion_id = $2 WHERE id = ANY($1)", [novIds, liq.id])
    if (servicios.length) await client.query('UPDATE servicio_personal SET nomina_liquidacion_id = $2 WHERE id = ANY($1)', [servicios.map(s => s.id), liq.id])
    for (const k of r.conceptos.filter(k => k.prestamo_id))
      await client.query('INSERT INTO nomina_prestamo_cuotas (prestamo_id, liquidacion_id, valor) VALUES ($1,$2,$3)', [k.prestamo_id, liq.id, k.valor])
    resumen.liquidados++
  }
  return resumen
}

// ── Aprobar: comprobante de causación ────────────────────────────────────────
export async function aprobarPeriodo(client, periodoId, usuario) {
  const { rows: [per] } = await client.query('SELECT * FROM nomina_periodos WHERE id = $1 FOR UPDATE', [periodoId])
  if (!per) throw err('Periodo no encontrado', 404)
  if (per.estado !== 'BORRADOR') throw err('Este periodo ya fue aprobado')
  const { rows: liqs } = await client.query(`
    SELECT l.*, e.tercero_id, e.sede_id, concat_ws(' ', t.nombres, t.apellidos) AS nombre
      FROM nomina_liquidaciones l JOIN nomina_empleados e ON e.id = l.empleado_id JOIN terceros t ON t.id = e.tercero_id
     WHERE l.periodo_id = $1`, [periodoId])
  if (!liqs.length) throw err('Liquide el periodo antes de aprobarlo')
  const { rows: mapa } = await client.query('SELECT clave, cuenta_codigo, nombre FROM nomina_cuentas')
  const cta = Object.fromEntries(mapa.map(m => [m.clave, m]))
  const cuenta = clave => {
    if (!cta[clave]?.cuenta_codigo) throw err(`Falta la cuenta contable de "${cta[clave]?.nombre || clave}". Configúrela en Nómina → Configuración → Cuentas contables.`)
    return cta[clave].cuenta_codigo
  }
  const { rows: conceptos } = await client.query('SELECT * FROM nomina_liquidacion_conceptos WHERE liquidacion_id = ANY($1)', [liqs.map(l => l.id)])
  const porLiq = new Map()
  for (const k of conceptos) { if (!porLiq.has(k.liquidacion_id)) porLiq.set(k.liquidacion_id, []); porLiq.get(k.liquidacion_id).push(k) }

  // Líneas agrupadas por cuenta, tercero y lado
  const acc = new Map()
  const linea = (clave, lado, valor, tercero, desc) => {
    const v = Math.round(Number(valor) * 100) / 100
    if (!v) return
    const c = cuenta(clave), k = `${c}|${tercero}|${lado}`
    const x = acc.get(k) || { cuenta: c, tercero_id: tercero, debe: 0, haber: 0, descripcion: desc }
    if (lado === 'D') x.debe += v; else x.haber += v
    acc.set(k, x)
  }
  for (const l of liqs) {
    for (const k of porLiq.get(l.id) || []) {
      const d = `${k.nombre} · ${l.nombre}`
      if (k.tipo === 'DEVENGADO') linea(cuentaDevengado(k), 'D', k.valor, l.tercero_id, d)
      else if (k.tipo === 'DEDUCCION') linea(CUENTA_DEDUCCION[k.codigo] || 'PASIVO_OTRAS_DED', 'H', k.valor, l.tercero_id, d)
      else { const [g, p] = CUENTA_APORTE[k.codigo]; linea(g, 'D', k.valor, l.tercero_id, d); linea(p, 'H', k.valor, l.tercero_id, d) }
    }
    linea(l.clase === 'SERVICIOS' ? 'PASIVO_SERVICIOS' : 'PASIVO_SALARIOS', 'H', l.neto_pagar, l.tercero_id, `Neto a pagar · ${l.nombre}`)
  }
  const fecha = ymd(per.fecha_fin)
  const comp = await crearComprobanteNomina(client, {
    lineas: [...acc.values()], concepto: `Causación nómina ${per.numero} (${ymd(per.fecha_inicio)} a ${fecha})`, referencia: per.numero,
    fecha, usuario_id: usuario.id, documento_origen_id: per.id,
  })
  // Préstamos: se descuenta la cuota del saldo
  await client.query(`UPDATE nomina_prestamos p SET saldo = GREATEST(0, p.saldo - q.valor), estado = CASE WHEN p.saldo - q.valor <= 0 THEN 'PAGADO' ELSE p.estado END
                        FROM (SELECT prestamo_id, SUM(valor) AS valor FROM nomina_prestamo_cuotas WHERE liquidacion_id = ANY($1) GROUP BY 1) q
                       WHERE p.id = q.prestamo_id`, [liqs.map(l => l.id)])
  await client.query(`UPDATE nomina_periodos SET estado = 'APROBADO', comprobante_causacion_id = $2, aprobado_por = $3, aprobado_en = NOW() WHERE id = $1`, [periodoId, comp.id, usuario.id])
  return comp
}

// ── Reabrir un periodo aprobado y sin pagar ──────────────────────────────────
export async function reabrirPeriodo(client, periodoId, usuario, motivo) {
  const { rows: [per] } = await client.query('SELECT * FROM nomina_periodos WHERE id = $1 FOR UPDATE', [periodoId])
  if (!per) throw err('Periodo no encontrado', 404)
  if (per.estado !== 'APROBADO') throw err(per.estado === 'PAGADO' ? 'El periodo ya está pagado: anule primero el pago en Tesorería.' : 'Solo se reabre un periodo aprobado')
  if (per.comprobante_causacion_id) await reversarComprobante(client, per.comprobante_causacion_id, { motivo: motivo || `Reapertura de la nómina ${per.numero}`, usuario_id: usuario.id })
  await client.query(`UPDATE nomina_prestamos p SET saldo = p.saldo + q.valor, estado = 'ACTIVO'
                        FROM (SELECT c.prestamo_id, SUM(c.valor) AS valor FROM nomina_prestamo_cuotas c JOIN nomina_liquidaciones l ON l.id = c.liquidacion_id WHERE l.periodo_id = $1 GROUP BY 1) q
                       WHERE p.id = q.prestamo_id`, [periodoId])
  await client.query(`UPDATE nomina_periodos SET estado = 'BORRADOR', comprobante_causacion_id = NULL, aprobado_por = NULL, aprobado_en = NULL WHERE id = $1`, [periodoId])
}

// ── Pagar: comprobante de egreso (salarios por pagar contra caja/banco) ──────
export async function pagarPeriodo(client, periodoId, usuario, { cuenta_codigo, fecha }) {
  const { rows: [per] } = await client.query('SELECT * FROM nomina_periodos WHERE id = $1 FOR UPDATE', [periodoId])
  if (!per) throw err('Periodo no encontrado', 404)
  if (per.estado !== 'APROBADO') throw err(per.estado === 'PAGADO' ? 'Este periodo ya está pagado' : 'Apruebe la nómina antes de pagarla')
  if (!cuenta_codigo) throw err('Elija la cuenta de caja o banco de donde sale el pago', 400)
  const { rows: liqs } = await client.query(`
    SELECT l.clase, l.neto_pagar, e.tercero_id, concat_ws(' ', t.nombres, t.apellidos) AS nombre
      FROM nomina_liquidaciones l JOIN nomina_empleados e ON e.id = l.empleado_id JOIN terceros t ON t.id = e.tercero_id
     WHERE l.periodo_id = $1 AND l.neto_pagar > 0`, [periodoId])
  const { rows: mapa } = await client.query("SELECT clave, cuenta_codigo FROM nomina_cuentas WHERE clave IN ('PASIVO_SALARIOS','PASIVO_SERVICIOS')")
  const cta = Object.fromEntries(mapa.map(m => [m.clave, m.cuenta_codigo]))
  const comp = await crearComprobanteManual(client, {
    tipo: 'EGRESO', cuenta_principal_codigo: cuenta_codigo, concepto: `Pago nómina ${per.numero}`, referencia: per.numero, usuario_id: usuario.id, fecha: fecha || ymd(new Date()),
    partidas: liqs.map(l => ({ cuenta_codigo: cta[l.clase === 'SERVICIOS' ? 'PASIVO_SERVICIOS' : 'PASIVO_SALARIOS'], valor: Number(l.neto_pagar), tercero_id: l.tercero_id, descripcion: `Pago nómina ${per.numero} · ${l.nombre}` })),
  })
  await client.query("UPDATE nomina_liquidaciones SET pagado = true WHERE periodo_id = $1", [periodoId])
  await client.query("UPDATE nomina_periodos SET estado = 'PAGADO', comprobante_pago_id = $2, fecha_pago = $3 WHERE id = $1", [periodoId, comp.id, fecha || ymd(new Date())])
  return comp
}
