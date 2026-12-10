/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Vigilante — avisos inteligentes de todo el sistema   ║
 * ║  Archivo         : services/vigilante.service.js                        ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Cada regla revisa un módulo y devuelve "hallazgos" con una referencia
 * estable. Cada aviso llega SOLO a quien le corresponde: gerencia (superadmin
 * y administrador, que ven todo), el contador en lo de su área, y la persona
 * encargada (el recaudador de la promesa, quien registró el servicio, el
 * asesor de la solicitud). Un operador nunca recibe avisos de gerencia. Mientras el problema siga NO se repite el aviso;
 * cuando desaparece, el aviso se marca RESUELTO solo. Si vuelve a aparecer,
 * se reabre.
 *
 * Reglas CONTINUAS: corren cada pocos minutos. Reglas DIARIAS: un resumen por
 * día, a partir de las 7 a. m. (hora de Colombia).
 */
import pool from '../config/database.js'
import { avisar } from './avisos.service.js'

const TOTALES = ['superadmin', 'administrador']
const pesos = n => '$ ' + Math.round(Number(n) || 0).toLocaleString('es-CO')
const fecha = d => d ? new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' }) : ''
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const lista = (arr, max = 5) => arr.slice(0, max).join(', ') + (arr.length > max ? ` y ${arr.length - max} más` : '')

// ═══════════════════════════════════════════════════════════════════════════
// Catálogo de reglas
// ═══════════════════════════════════════════════════════════════════════════
// destino: 'gerencia' (por defecto: superadmin y administrador; el contador en
// contabilidad, tesorería y nómina) | 'encargado' (solo hallazgo.usuario_id) |
// 'encargado_gerencia' (el encargado y gerencia). Nadie recibe avisos ajenos.
export const REGLAS = [
  // ── Contabilidad ─────────────────────────────────────────────────────────
  {
    codigo: 'CONT_DESCUADRE', modulo: 'contabilidad', severidad: 'CRITICA', correo: true,
    nombre: 'Comprobante contable descuadrado (débitos ≠ créditos)',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT c.id, c.numero, c.fecha_contable, SUM(a.debe) AS debe, SUM(a.haber) AS haber
          FROM comprobantes_contables c JOIN asientos_contables a ON a.comprobante_id = c.id
         WHERE c.estado = 'CONTABILIZADO'
         GROUP BY c.id HAVING ABS(SUM(a.debe) - SUM(a.haber)) > 0.5`)
      return rows.map(r => ({
        ref: `cont_desc:${r.id}`,
        titulo: `Comprobante ${r.numero} descuadrado`,
        mensaje: `Débitos ${pesos(r.debe)} y créditos ${pesos(r.haber)} (diferencia ${pesos(Math.abs(r.debe - r.haber))}). Fecha ${fecha(r.fecha_contable)}.`,
        enlace: '/contabilidad',
      }))
    },
  },
  {
    codigo: 'CONT_CUENTA_INVALIDA', modulo: 'contabilidad', severidad: 'CRITICA', correo: true,
    nombre: 'Asiento en una cuenta que no existe o que no acepta movimiento',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT c.id, c.numero, array_agg(DISTINCT a.cuenta_codigo) AS cuentas
          FROM comprobantes_contables c
          JOIN asientos_contables a ON a.comprobante_id = c.id
          LEFT JOIN contabilidad_puc p ON p.codigo = a.cuenta_codigo
         WHERE c.estado = 'CONTABILIZADO' AND (p.codigo IS NULL OR NOT p.acepta_movimiento)
         GROUP BY c.id`)
      return rows.map(r => ({
        ref: `cont_cta:${r.id}`,
        titulo: `Comprobante ${r.numero} usa cuentas no válidas`,
        mensaje: `Las cuentas ${lista(r.cuentas)} no existen en el PUC o son de grupo (no aceptan movimiento).`,
        enlace: '/contabilidad',
      }))
    },
  },
  {
    codigo: 'CONT_SIN_TERCERO', modulo: 'contabilidad', severidad: 'ALTA',
    nombre: 'Asiento sin tercero en una cuenta que lo exige',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT c.id, c.numero, array_agg(DISTINCT a.cuenta_codigo) AS cuentas
          FROM comprobantes_contables c
          JOIN asientos_contables a ON a.comprobante_id = c.id
          JOIN contabilidad_puc p ON p.codigo = a.cuenta_codigo
         WHERE c.estado = 'CONTABILIZADO' AND p.requiere_tercero AND a.tercero_id IS NULL
         GROUP BY c.id`)
      return rows.map(r => ({
        ref: `cont_ter:${r.id}`,
        titulo: `Comprobante ${r.numero} sin tercero`,
        mensaje: `Las cuentas ${lista(r.cuentas)} exigen tercero y el asiento no lo tiene.`,
        enlace: '/contabilidad',
      }))
    },
  },
  {
    codigo: 'CONT_PAGO_SIN_ASIENTO', modulo: 'contabilidad', severidad: 'ALTA', correo: true,
    nombre: 'Pago recibido que no quedó contabilizado',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT 'pagos_poliza' AS origen, p.id, p.numero_recibo, p.monto, p.fecha_pago, po.numero AS doc
          FROM pagos_poliza p JOIN polizas po ON po.id = p.poliza_id
         WHERE NOT p.anulado AND NOT COALESCE(p.migrado_pisco, false) AND p.monto > 0
           AND p.creado_en > NOW() - INTERVAL '120 days' AND p.creado_en < NOW() - INTERVAL '2 minutes'
           AND NOT EXISTS (SELECT 1 FROM comprobantes_contables c
                            WHERE c.documento_origen_tipo = 'pagos_poliza' AND c.documento_origen_id = p.id)
           -- un pago de varios meses se contabiliza en la primera fila del mismo recibo
           AND NOT EXISTS (SELECT 1 FROM pagos_poliza p2 JOIN comprobantes_contables c
                             ON c.documento_origen_tipo = 'pagos_poliza' AND c.documento_origen_id = p2.id
                            WHERE p2.poliza_id = p.poliza_id AND p2.numero_recibo = p.numero_recibo)
        UNION ALL
        SELECT 'pagos_contrato', p.id, p.numero_recibo, p.monto, p.fecha_pago, ct.numero
          FROM pagos_contrato p JOIN contratos ct ON ct.id = p.contrato_id
         WHERE NOT p.anulado AND p.monto > 0
           AND p.creado_en > NOW() - INTERVAL '120 days' AND p.creado_en < NOW() - INTERVAL '2 minutes'
           AND NOT EXISTS (SELECT 1 FROM comprobantes_contables c
                            WHERE c.documento_origen_tipo = 'pagos_contrato' AND c.documento_origen_id = p.id)`)
      return rows.map(r => ({
        ref: `cont_pago:${r.id}`,
        titulo: `Recibo ${r.numero_recibo ?? ''} sin contabilizar`,
        mensaje: `Pago de ${pesos(r.monto)} del ${fecha(r.fecha_pago)} (${r.origen === 'pagos_poliza' ? 'póliza' : 'contrato'} N.° ${r.doc}) no generó comprobante contable.`,
        enlace: '/contabilidad',
      }))
    },
  },
  // ── Tesorería ────────────────────────────────────────────────────────────
  {
    codigo: 'TES_SALDO_NEGATIVO', modulo: 'tesoreria', severidad: 'ALTA', correo: true,
    nombre: 'Caja o banco con saldo negativo',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT tc.id, tc.nombre, SUM(a.debe - a.haber) AS saldo
          FROM tesoreria_cuentas tc
          JOIN asientos_contables a ON a.cuenta_codigo = tc.cuenta_contable_codigo
          JOIN comprobantes_contables c ON c.id = a.comprobante_id AND c.estado IN ('CONTABILIZADO','ANULADO')
         WHERE tc.activa GROUP BY tc.id HAVING SUM(a.debe - a.haber) < -0.5`)
      return rows.map(r => ({
        ref: `tes_neg:${r.id}`,
        titulo: `${r.nombre} quedó en negativo`,
        mensaje: `Saldo en libros: ${pesos(r.saldo)}. Revise si falta registrar una entrada o si una salida está repetida.`,
        enlace: '/tesoreria',
      }))
    },
  },
  // ── Servicios ────────────────────────────────────────────────────────────
  {
    codigo: 'SERV_DOCUMENTOS', modulo: 'servicios', severidad: 'ALTA', destino: 'encargado_gerencia',
    nombre: 'Servicio en curso al que le faltan documentos',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT s.id, s.numero, s.usuario_id, s.tipo_disposicion, s.acta_defuncion, s.permiso_inhumacion, s.certificado_medico,
               s.registro_civil, TRIM(COALESCE(NULLIF(TRIM(COALESCE(t.nombres,'')||' '||COALESCE(t.apellidos,'')),''), t.razon_social)) AS difunto
          FROM servicios_funerarios s LEFT JOIN terceros t ON t.id = s.difunto_id
         WHERE s.estado IN ('RECIBIDO','EN_CURSO') AND NOT COALESCE(s.tramites_completos, false)
           AND s.creado_en < NOW() - INTERVAL '30 minutes'`)
      const out = []
      for (const r of rows) {
        const faltan = []
        if (!r.certificado_medico?.trim()) faltan.push('certificado médico de defunción')
        if (!r.registro_civil?.trim()) faltan.push('registro civil de defunción')
        if (!r.acta_defuncion?.trim()) faltan.push('acta de defunción')
        if (r.tipo_disposicion === 'INHUMACION' && !r.permiso_inhumacion?.trim()) faltan.push('permiso de inhumación')
        if (r.tipo_disposicion === 'CREMACION' && !r.permiso_inhumacion?.trim()) faltan.push('licencia de cremación')
        if (!faltan.length) continue
        out.push({
          ref: `serv_doc:${r.id}:${faltan.length}`, usuario_id: r.usuario_id,
          titulo: `Servicio N.° ${r.numero}: faltan documentos`,
          mensaje: `${r.difunto ? r.difunto + ' — ' : ''}Falta ${lista(faltan, 6)}.`,
          enlace: '/servicios',
        })
      }
      return out
    },
  },
  {
    codigo: 'SERV_ABIERTO_VENCIDO', modulo: 'servicios', severidad: 'MEDIA', destino: 'encargado_gerencia',
    nombre: 'Servicio que ya pasó la fecha de exequias y sigue abierto',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT s.id, s.numero, s.usuario_id, s.fecha_disposicion, TRIM(COALESCE(NULLIF(TRIM(COALESCE(t.nombres,'')||' '||COALESCE(t.apellidos,'')),''), t.razon_social)) AS difunto
          FROM servicios_funerarios s LEFT JOIN terceros t ON t.id = s.difunto_id
         WHERE s.estado IN ('RECIBIDO','EN_CURSO') AND s.fecha_disposicion < NOW() - INTERVAL '1 day'`)
      return rows.map(r => ({
        ref: `serv_abierto:${r.id}`, usuario_id: r.usuario_id,
        titulo: `Servicio N.° ${r.numero} sigue abierto`,
        mensaje: `${r.difunto ? r.difunto + ' — ' : ''}Las exequias fueron el ${fecha(r.fecha_disposicion)}. Ciérrelo como completado o actualice la fecha.`,
        enlace: '/servicios',
      }))
    },
  },
  {
    codigo: 'SERV_SIN_PERSONAL', modulo: 'servicios', severidad: 'MEDIA', destino: 'encargado_gerencia',
    nombre: 'Servicio próximo o en curso sin personal asignado',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT s.id, s.numero, s.usuario_id, s.fecha_velacion_ini, TRIM(COALESCE(NULLIF(TRIM(COALESCE(t.nombres,'')||' '||COALESCE(t.apellidos,'')),''), t.razon_social)) AS difunto
          FROM servicios_funerarios s LEFT JOIN terceros t ON t.id = s.difunto_id
         WHERE s.estado IN ('RECIBIDO','EN_CURSO')
           AND COALESCE(s.fecha_velacion_ini, s.fecha_recogida, s.creado_en) < NOW() + INTERVAL '12 hours'
           AND s.creado_en < NOW() - INTERVAL '30 minutes'
           AND NOT EXISTS (SELECT 1 FROM servicio_personal sp WHERE sp.servicio_id = s.id)`)
      return rows.map(r => ({
        ref: `serv_pers:${r.id}`, usuario_id: r.usuario_id,
        titulo: `Servicio N.° ${r.numero} sin personal`,
        mensaje: `${r.difunto ? r.difunto + ' — ' : ''}No tiene personal asignado${r.fecha_velacion_ini ? `; la velación es el ${fecha(r.fecha_velacion_ini)}` : ''}.`,
        enlace: '/servicios',
      }))
    },
  },
  // ── Inventario ───────────────────────────────────────────────────────────
  {
    codigo: 'INV_STOCK_BAJO', modulo: 'inventario', severidad: 'MEDIA',
    nombre: 'Producto por debajo del stock mínimo o agotado',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT p.id, p.nombre, p.stock_minimo, COALESCE(SUM(s.cantidad), 0) AS existencia
          FROM inv_productos p LEFT JOIN inv_stock s ON s.producto_id = p.id
         WHERE p.activo AND p.stock_minimo > 0
         GROUP BY p.id HAVING COALESCE(SUM(s.cantidad), 0) < p.stock_minimo`)
      return rows.map(r => {
        const agotado = Number(r.existencia) <= 0
        return {
          ref: `inv_bajo:${r.id}:${agotado ? 0 : 1}`,
          severidad: agotado ? 'ALTA' : 'MEDIA',
          titulo: agotado ? `${r.nombre}: agotado` : `${r.nombre}: stock bajo`,
          mensaje: `Quedan ${Number(r.existencia)} (mínimo ${r.stock_minimo}). Programe la compra.`,
          enlace: '/inventario',
        }
      })
    },
  },
  // ── Compras ──────────────────────────────────────────────────────────────
  {
    codigo: 'CMP_CXP_VENCE', modulo: 'compras', severidad: 'MEDIA',
    nombre: 'Cuenta por pagar a proveedor vencida o por vencer (3 días)',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT c.id, c.numero, c.monto_pendiente, c.fecha_vencimiento, TRIM(COALESCE(NULLIF(TRIM(COALESCE(t.nombres,'')||' '||COALESCE(t.apellidos,'')),''), t.razon_social)) AS proveedor,
               c.fecha_vencimiento < CURRENT_DATE AS vencida
          FROM cmp_cuentas_pagar c LEFT JOIN terceros t ON t.id = c.proveedor_id
         WHERE c.estado IN ('PENDIENTE','PARCIAL','VENCIDA') AND c.monto_pendiente > 0
           AND c.fecha_vencimiento <= CURRENT_DATE + 3`)
      return rows.map(r => ({
        ref: `cxp:${r.id}:${r.vencida ? 'v' : 'p'}`,
        severidad: r.vencida ? 'ALTA' : 'MEDIA',
        titulo: r.vencida ? `Cuenta por pagar N.° ${r.numero} vencida` : `Cuenta por pagar N.° ${r.numero} vence pronto`,
        mensaje: `${r.proveedor || 'Proveedor'}: ${pesos(r.monto_pendiente)} ${r.vencida ? 'vencidos desde' : 'vence el'} ${fecha(r.fecha_vencimiento)}.`,
        enlace: '/compras',
      }))
    },
  },
  // ── Nómina ───────────────────────────────────────────────────────────────
  {
    codigo: 'NOM_SIN_PAGAR', modulo: 'nomina', severidad: 'ALTA', correo: true,
    nombre: 'Nómina aprobada que pasó su fecha de pago sin pagarse',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT id, numero, fecha_pago FROM nomina_periodos
         WHERE estado = 'APROBADO' AND fecha_pago < CURRENT_DATE`)
      return rows.map(r => ({
        ref: `nom_pago:${r.id}`,
        titulo: `Nómina ${r.numero} sin pagar`,
        mensaje: `Debía pagarse el ${fecha(r.fecha_pago)}. Regístrela en Nómina → Pagar.`,
        enlace: '/nomina',
      }))
    },
  },
  {
    codigo: 'NOM_SIN_LIQUIDAR', modulo: 'nomina', severidad: 'MEDIA',
    nombre: 'Periodo de nómina terminado que sigue en borrador',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT id, numero, fecha_fin FROM nomina_periodos
         WHERE estado = 'BORRADOR' AND fecha_fin < CURRENT_DATE - 2`)
      return rows.map(r => ({
        ref: `nom_borr:${r.id}`,
        titulo: `Nómina ${r.numero} sin aprobar`,
        mensaje: `El periodo terminó el ${fecha(r.fecha_fin)} y sigue en borrador.`,
        enlace: '/nomina',
      }))
    },
  },
  {
    codigo: 'NOM_CONTRATO_VENCE', modulo: 'nomina', severidad: 'ALTA', correo: true,
    nombre: 'Contrato a término fijo que vence en 30 días o menos (preaviso)',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT c.id, c.numero, c.fecha_fin, c.cargo, TRIM(COALESCE(NULLIF(TRIM(COALESCE(t.nombres,'')||' '||COALESCE(t.apellidos,'')),''), t.razon_social)) AS empleado, c.fecha_fin - CURRENT_DATE AS dias
          FROM nomina_contratos c
          JOIN nomina_empleados e ON e.id = c.empleado_id
          JOIN terceros t ON t.id = e.tercero_id
         WHERE c.estado = 'VIGENTE' AND c.fecha_fin IS NOT NULL AND c.fecha_fin <= CURRENT_DATE + 30`)
      return rows.map(r => ({
        ref: `nom_ctr:${r.id}:${r.fecha_fin.toISOString?.().slice(0, 10) ?? r.fecha_fin}`,
        titulo: r.dias < 0 ? `Contrato de ${r.empleado} ya venció` : `Contrato de ${r.empleado} vence en ${plural(r.dias, 'día', 'días')}`,
        mensaje: `${r.cargo || 'Contrato'} ${r.numero}, fecha final ${fecha(r.fecha_fin)}. Si no se renueva, el preaviso debe darse con 30 días de anticipación; sin él se prorroga automáticamente.`,
        enlace: '/nomina',
      }))
    },
  },
  {
    codigo: 'NOM_SIN_SEGURIDAD', modulo: 'nomina', severidad: 'MEDIA',
    nombre: 'Empleado activo sin EPS, pensión o ARL',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT e.id, TRIM(COALESCE(NULLIF(TRIM(COALESCE(t.nombres,'')||' '||COALESCE(t.apellidos,'')),''), t.razon_social)) AS nombre, e.eps, e.afp, e.arl
          FROM nomina_empleados e JOIN terceros t ON t.id = e.tercero_id
         WHERE e.estado = 'ACTIVO'
           AND EXISTS (SELECT 1 FROM nomina_contratos c JOIN nomina_tipos_contrato tc ON tc.id = c.tipo_contrato_id
                        WHERE c.empleado_id = e.id AND c.estado = 'VIGENTE' AND tc.codigo NOT IN ('PRESTACION','POR_SERVICIO'))
           AND (COALESCE(e.eps,'') = '' OR COALESCE(e.afp,'') = '' OR COALESCE(e.arl,'') = '')`)
      return rows.map(r => {
        const f = [!r.eps && 'EPS', !r.afp && 'fondo de pensión', !r.arl && 'ARL'].filter(Boolean)
        return {
          ref: `nom_ss:${r.id}:${f.join('')}`,
          titulo: `${r.nombre}: falta seguridad social`,
          mensaje: `No tiene registrado: ${f.join(', ')}. Sin esto la liquidación y la planilla salen incompletas.`,
          enlace: '/nomina',
        }
      })
    },
  },
  // ── Recaudo (al recaudador encargado) ────────────────────────────────────
  {
    codigo: 'REC_PROMESAS_HOY', modulo: 'recaudo', severidad: 'INFO', destino: 'encargado', diaria: true,
    nombre: 'Promesas de pago y visitas que tocan hoy (a cada recaudador)',
    async revisar(hoy) {
      const { rows } = await pool.query(`
        SELECT a.recaudador_id, array_agg(p.numero::text ORDER BY a.hora NULLS LAST) AS polizas
          FROM recaudo_agenda a JOIN polizas p ON p.id = a.poliza_id
         WHERE a.estado = 'PENDIENTE' AND a.fecha = CURRENT_DATE AND a.recaudador_id IS NOT NULL
         GROUP BY a.recaudador_id`)
      return rows.map(r => ({
        ref: `rec_hoy:${hoy}`, usuario_id: r.recaudador_id,
        titulo: `Hoy tiene ${plural(r.polizas.length, 'cobro agendado', 'cobros agendados')}`,
        mensaje: `Pólizas ${lista(r.polizas, 8)}.`,
        enlace: '/recaudo',
      }))
    },
  },
  {
    codigo: 'REC_PROMESA_INCUMPLIDA', modulo: 'recaudo', severidad: 'MEDIA', destino: 'encargado_gerencia',
    nombre: 'Promesa de pago o visita que pasó sin atenderse',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT a.id, a.fecha, a.tipo, a.recaudador_id, p.numero, u.nombre AS recaudador
          FROM recaudo_agenda a JOIN polizas p ON p.id = a.poliza_id
          LEFT JOIN usuarios u ON u.id = a.recaudador_id
         WHERE a.estado = 'PENDIENTE' AND a.fecha < CURRENT_DATE AND a.fecha >= CURRENT_DATE - 30`)
      return rows.map(r => ({
        ref: `rec_inc:${r.id}`, usuario_id: r.recaudador_id,
        titulo: `${r.tipo === 'PROMESA' ? 'Promesa de pago' : 'Visita'} sin atender — póliza ${r.numero}`,
        mensaje: `Era para el ${fecha(r.fecha)}${r.recaudador ? ` (${r.recaudador})` : ''}. Márquela como atendida o reprográmela.`,
        enlace: '/recaudo',
      }))
    },
  },
  // ── Pólizas (resúmenes diarios) ──────────────────────────────────────────
  {
    codigo: 'POL_POR_VENCER', modulo: 'polizas', severidad: 'INFO', diaria: true,
    nombre: 'Resumen diario: pólizas que se vencen en los próximos 7 días',
    async revisar(hoy) {
      const { rows: [r] } = await pool.query(`
        SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE pago_hasta <= CURRENT_DATE + 1)::int AS manana,
               COALESCE(SUM(valor_cuota), 0) AS valor
          FROM polizas WHERE estado = 'VIGENTE' AND pago_hasta BETWEEN CURRENT_DATE AND CURRENT_DATE + 7`)
      if (!r.n) return []
      return [{
        ref: `pol_venc:${hoy}`,
        titulo: `${plural(r.n, 'póliza se vence', 'pólizas se vencen')} esta semana`,
        mensaje: `${r.manana ? `${r.manana} hoy o mañana. ` : ''}Cuotas por recaudar: ${pesos(r.valor)}. Véalas en Pólizas filtrando por vencimiento.`,
        enlace: '/polizas',
      }]
    },
  },
  {
    codigo: 'POL_ENTRAN_MORA', modulo: 'polizas', severidad: 'MEDIA', diaria: true,
    nombre: 'Resumen diario: pólizas que entraron en mora o quedaron suspendidas',
    async revisar(hoy) {
      const { rows: [r] } = await pool.query(`
        SELECT COUNT(*) FILTER (WHERE estado = 'VIGENTE' AND pago_hasta BETWEEN CURRENT_DATE - 7 AND CURRENT_DATE - 1)::int AS vencidas,
               COUNT(*) FILTER (WHERE estado = 'SUSPENDIDA' AND actualizado > NOW() - INTERVAL '1 day')::int AS suspendidas,
               COUNT(*) FILTER (WHERE promesa_incumplida AND fecha_promesa >= CURRENT_DATE - 7)::int AS promesas
          FROM polizas`)
      if (!r.vencidas && !r.suspendidas && !r.promesas) return []
      const partes = []
      if (r.vencidas) partes.push(`${plural(r.vencidas, 'póliza vencida', 'pólizas vencidas')} en la última semana sin pago`)
      if (r.suspendidas) partes.push(`${plural(r.suspendidas, 'suspendida', 'suspendidas')} desde ayer`)
      if (r.promesas) partes.push(`${plural(r.promesas, 'promesa incumplida', 'promesas incumplidas')}`)
      return [{
        ref: `pol_mora:${hoy}`,
        titulo: 'Cartera de pólizas que requiere gestión',
        mensaje: partes.join(' · ') + '.',
        enlace: '/pagos',
      }]
    },
  },
  {
    codigo: 'CTR_MORA', modulo: 'contratos', severidad: 'MEDIA', diaria: true,
    nombre: 'Resumen diario: contratos con cuotas atrasadas',
    async revisar(hoy) {
      const { rows: [r] } = await pool.query(`
        SELECT COUNT(*)::int AS n, COALESCE(SUM(saldo_mora), 0) AS valor FROM contratos
         WHERE COALESCE(meses_mora, 0) > 0 AND LOWER(estado) NOT IN ('cancelado','anulado','pagado','completado','liquidado','ejecutado')`)
      if (!r.n) return []
      return [{
        ref: `ctr_mora:${hoy}`,
        titulo: `${plural(r.n, 'contrato con cuotas atrasadas', 'contratos con cuotas atrasadas')}`,
        mensaje: `Valor en mora: ${pesos(r.valor)}.`,
        enlace: '/contratos',
      }]
    },
  },
  // ── Solicitudes web ──────────────────────────────────────────────────────
  {
    codigo: 'SOL_SIN_ATENDER', modulo: 'solicitudes', severidad: 'MEDIA', destino: 'encargado_gerencia',
    nombre: 'Solicitud de la página web sin contactar después de 2 horas',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT id, nombre, telefono, creado_en, asesor_id FROM leads_web
         WHERE estado = 'NUEVO' AND creado_en < NOW() - INTERVAL '2 hours' AND creado_en > NOW() - INTERVAL '15 days'`)
      return rows.map(r => ({
        ref: `sol:${r.id}`, usuario_id: r.asesor_id,
        titulo: `${r.nombre || 'Un prospecto'} espera respuesta`,
        mensaje: `Escribió desde la página web el ${fecha(r.creado_en)}${r.telefono ? ` · Tel. ${r.telefono}` : ''} y nadie lo ha contactado.`,
        enlace: '/solicitudes',
      }))
    },
  },
  // ── Seguridad ────────────────────────────────────────────────────────────
  {
    codigo: 'USR_BLOQUEADO', modulo: 'usuarios', severidad: 'ALTA',
    nombre: 'Usuario bloqueado por intentos fallidos de ingreso',
    async revisar() {
      const { rows } = await pool.query(`
        SELECT id, nombre, email, bloqueado_hasta FROM usuarios WHERE activo AND bloqueado_hasta > NOW()`)
      return rows.map(r => ({
        ref: `usr_bloq:${r.id}:${new Date(r.bloqueado_hasta).toISOString().slice(0, 16)}`,
        titulo: `${r.nombre} quedó bloqueado`,
        mensaje: `Varios intentos fallidos de contraseña. Si no fue esa persona, puede ser un intento de acceso indebido.`,
        enlace: '/usuarios',
      }))
    },
  },
]

// Además de gerencia, el contador recibe lo de su área
const ROLES_EXTRA = { contabilidad: ['contador'], tesoreria: ['contador'], nomina: ['contador'] }

async function destinatariosGerencia(modulo) {
  const { rows } = await pool.query('SELECT id FROM usuarios WHERE activo AND rol = ANY($1::text[])',
    [[...TOTALES, ...(ROLES_EXTRA[modulo] || [])]])
  return rows.map(r => r.id)
}

const hoyBogota = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
const horaBogota = () => Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Bogota' }))

async function configuracion() {
  const { rows } = await pool.query('SELECT * FROM vigilante_reglas')
  return Object.fromEntries(rows.map(r => [r.codigo, r]))
}

/**
 * Ejecuta una regla: crea los avisos nuevos y resuelve los que ya no aplican.
 * @returns {{ hallazgos: number, nuevos: number }}
 */
async function ejecutarRegla(regla, cfg) {
  const hoy = hoyBogota()
  const hallazgos = await regla.revisar(hoy)
  const destino = regla.destino || 'gerencia'
  const gerencia = destino === 'encargado' ? [] : await destinatariosGerencia(regla.modulo)
  const correo = cfg?.enviar_correo ?? !!regla.correo
  let nuevos = 0
  const pares = []   // usuario|referencia que siguen vigentes

  for (const h of hallazgos) {
    const ids = new Set(gerencia)
    if (destino !== 'gerencia' && h.usuario_id) ids.add(h.usuario_id)
    const severidad = h.severidad || regla.severidad
    for (const usuarioId of ids) {
      pares.push(`${usuarioId}|vig:${h.ref}`)
      if (await avisar({
        usuarioId, tipo: regla.codigo, regla: regla.codigo, modulo: regla.modulo, severidad,
        titulo: h.titulo, mensaje: h.mensaje, enlace: h.enlace, referencia: `vig:${h.ref}`,
        correo,
      })) nuevos++
    }
  }

  // Lo que ya no aparece (o ya no le corresponde a esa persona) queda resuelto;
  // en las diarias, los resúmenes de días anteriores
  await pool.query(`
    UPDATE avisos_usuario SET resuelto = true, resuelto_en = NOW()
     WHERE regla = $1 AND NOT resuelto AND NOT ((usuario_id::text || '|' || referencia) = ANY($2::text[]))`,
  [regla.codigo, pares])

  await pool.query(`
    INSERT INTO vigilante_reglas (codigo, ultima_ejecucion, ultimos_hallazgos, ultimo_error)
    VALUES ($1, NOW(), $2, NULL)
    ON CONFLICT (codigo) DO UPDATE SET ultima_ejecucion = NOW(), ultimos_hallazgos = $2, ultimo_error = NULL`,
  [regla.codigo, hallazgos.length])
  return { hallazgos: hallazgos.length, nuevos }
}

let corriendo = false
/**
 * Ronda del vigilante. Las continuas corren siempre; las diarias, una vez al
 * día desde las 7 a. m. (o siempre si `forzar`).
 */
export async function ronda({ forzar = false, solo = null } = {}) {
  if (corriendo) return { ocupado: true }
  corriendo = true
  const resumen = []
  try {
    const cfg = await configuracion()
    const hoy = hoyBogota()
    for (const regla of REGLAS) {
      if (solo && regla.codigo !== solo) continue
      const c = cfg[regla.codigo]
      if (c && !c.activa) continue
      if (regla.diaria && !forzar) {
        const ultima = c?.ultima_ejecucion ? new Date(c.ultima_ejecucion).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }) : null
        if (ultima === hoy || horaBogota() < 7) continue
      }
      try {
        resumen.push({ codigo: regla.codigo, ...(await ejecutarRegla(regla, c)) })
      } catch (e) {
        console.error(`[VIGILANTE] Regla ${regla.codigo} falló:`, e.message)
        resumen.push({ codigo: regla.codigo, error: e.message })
        await pool.query(`
          INSERT INTO vigilante_reglas (codigo, ultima_ejecucion, ultimo_error) VALUES ($1, NOW(), $2)
          ON CONFLICT (codigo) DO UPDATE SET ultima_ejecucion = NOW(), ultimo_error = $2`, [regla.codigo, e.message]).catch(() => {})
      }
    }
  } finally {
    corriendo = false
  }
  return { reglas: resumen }
}

/** Catálogo con su estado, para la pantalla de configuración. */
export async function listarReglas() {
  const cfg = await configuracion()
  return REGLAS.map(r => {
    const c = cfg[r.codigo] || {}
    return {
      codigo: r.codigo, modulo: r.modulo, severidad: r.severidad, nombre: r.nombre,
      frecuencia: r.diaria ? 'Diaria (7 a. m.)' : 'Continua (cada 3 min)',
      destino: (r.destino === 'encargado' ? 'Solo el encargado'
        : r.destino === 'encargado_gerencia' ? 'El encargado y gerencia' : 'Gerencia')
        + (ROLES_EXTRA[r.modulo] && r.destino !== 'encargado' ? ' y contador' : ''),
      activa: c.activa ?? true, enviar_correo: c.enviar_correo ?? !!r.correo,
      ultima_ejecucion: c.ultima_ejecucion || null, ultimos_hallazgos: c.ultimos_hallazgos ?? null, ultimo_error: c.ultimo_error || null,
    }
  })
}

export async function configurarRegla(codigo, { activa, enviar_correo }) {
  const regla = REGLAS.find(r => r.codigo === codigo)
  if (!regla) throw Object.assign(new Error('Regla no encontrada'), { httpCode: 404 })
  await pool.query(`
    INSERT INTO vigilante_reglas (codigo, activa, enviar_correo) VALUES ($1, COALESCE($2::boolean, true), COALESCE($3::boolean, $4::boolean))
    ON CONFLICT (codigo) DO UPDATE SET activa = COALESCE($2::boolean, vigilante_reglas.activa),
                                       enviar_correo = COALESCE($3::boolean, vigilante_reglas.enviar_correo)`,
  [codigo, activa ?? null, enviar_correo ?? null, !!regla.correo])
  if (activa === false) {
    await pool.query('UPDATE avisos_usuario SET resuelto = true, resuelto_en = NOW() WHERE regla = $1 AND NOT resuelto', [codigo])
  }
}
