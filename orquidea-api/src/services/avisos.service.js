/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Avisos a los usuarios (campanita y correo)           ║
 * ║  Archivo         : services/avisos.service.js                           ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Un aviso queda en la campanita del usuario y, si se pide, también le llega
 * por correo. Fuera de producción NO se envían correos (la copia local tiene
 * los correos reales del personal): se anotan como PRUEBA en la consola.
 */
import pool from '../config/database.js'
import { env } from '../config/env.js'
import { enviarCorreoGeneral } from '../utils/mailer.js'

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/**
 * Crea el aviso. Si ya existía con la misma referencia no se repite, salvo que
 * estuviera RESUELTO: entonces se reabre (el problema volvió a aparecer).
 * @returns {Promise<boolean>} true si el aviso es nuevo o se reabrió
 */
export async function avisar({ usuarioId, tipo, titulo, mensaje = null, enlace = null, referencia = null, correo = false,
  detalleHtml = null, modulo = null, severidad = 'INFO', regla = null }) {
  const { rows } = await pool.query(`
    INSERT INTO avisos_usuario (usuario_id, tipo, titulo, mensaje, enlace, referencia, correo, modulo, severidad, regla)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (usuario_id, referencia) WHERE referencia IS NOT NULL DO UPDATE
       SET resuelto = false, resuelto_en = NULL, leido = false, leido_en = NULL, creado_en = NOW(),
           titulo = EXCLUDED.titulo, mensaje = EXCLUDED.mensaje, severidad = EXCLUDED.severidad
     WHERE avisos_usuario.resuelto
    RETURNING id`, [usuarioId, tipo, String(titulo).slice(0, 200), mensaje, enlace, referencia, correo ? 'PENDIENTE' : 'NO',
    modulo, severidad, regla])
  if (!rows.length) return false
  if (correo) enviarPorCorreo(rows[0].id, { usuarioId, titulo, mensaje, enlace, detalleHtml }).catch(() => {})
  return true
}

async function enviarPorCorreo(avisoId, { usuarioId, titulo, mensaje, enlace, detalleHtml }) {
  const { rows: [u] } = await pool.query('SELECT nombre, email, activo FROM usuarios WHERE id = $1', [usuarioId])
  if (!u?.email || !u.activo || /@sistema\.local$/i.test(u.email)) {
    await pool.query("UPDATE avisos_usuario SET correo = 'NO' WHERE id = $1", [avisoId]); return
  }
  if (env.nodeEnv !== 'production') {
    console.log(`[AVISO·correo de prueba] Para ${u.email}: ${titulo}`)
    await pool.query("UPDATE avisos_usuario SET correo = 'PRUEBA' WHERE id = $1", [avisoId]); return
  }
  try {
    const r = await enviarCorreoGeneral({
      para: u.email, asunto: titulo, titulo,
      cuerpoHtml: `Hola, <strong>${esc(u.nombre)}</strong>.<br/><br/>${esc(mensaje || '')}${detalleHtml ? `<br/><br/>${detalleHtml}` : ''}`,
      botonTexto: enlace ? 'Abrir en Orquídea' : null, botonUrl: enlace ? `${env.appUrl.replace(/\/$/, '')}${enlace}` : null,
    })
    await pool.query('UPDATE avisos_usuario SET correo = $2 WHERE id = $1', [avisoId, r.enviado ? 'ENVIADO' : 'ERROR'])
  } catch (e) {
    console.error('[AVISO] No se pudo enviar el correo:', e.message)
    await pool.query("UPDATE avisos_usuario SET correo = 'ERROR' WHERE id = $1", [avisoId])
  }
}

const COLS = 'id, tipo, titulo, mensaje, enlace, leido, creado_en, modulo, severidad, resuelto, resuelto_en'
const ORDEN_SEV = `CASE severidad WHEN 'CRITICA' THEN 0 WHEN 'ALTA' THEN 1 WHEN 'MEDIA' THEN 2 ELSE 3 END`

/** Campanita: lo pendiente primero, más los conteos. Los resueltos se ven un día más. */
export async function listar(usuarioId) {
  const [{ rows }, { rows: [c] }] = await Promise.all([
    pool.query(`SELECT ${COLS} FROM avisos_usuario
                 WHERE usuario_id = $1 AND (NOT resuelto OR resuelto_en > NOW() - INTERVAL '1 day')
                 ORDER BY resuelto, leido, creado_en DESC LIMIT 40`, [usuarioId]),
    pool.query(`SELECT COUNT(*) FILTER (WHERE NOT leido AND NOT resuelto)::int AS n,
                       COUNT(*) FILTER (WHERE NOT resuelto AND severidad = 'CRITICA')::int AS criticas,
                       COUNT(*) FILTER (WHERE NOT resuelto)::int AS abiertos
                  FROM avisos_usuario WHERE usuario_id = $1`, [usuarioId]),
  ])
  return { avisos: rows, sin_leer: c.n, criticas: c.criticas, abiertos: c.abiertos }
}

/** Centro de notificaciones: con filtros y paginado. */
export async function centro(usuarioId, { modulo, severidad, estado = 'abiertos', pagina = 1, porPagina = 50 } = {}) {
  const cond = ['usuario_id = $1']
  const vals = [usuarioId]
  if (modulo) { vals.push(modulo); cond.push(`modulo = $${vals.length}`) }
  if (severidad) { vals.push(severidad); cond.push(`severidad = $${vals.length}`) }
  if (estado === 'abiertos') cond.push('NOT resuelto')
  else if (estado === 'sin_leer') cond.push('NOT leido AND NOT resuelto')
  else if (estado === 'resueltos') cond.push('resuelto')
  const where = cond.join(' AND ')
  const lim = Math.min(200, Math.max(1, +porPagina || 50))
  const off = (Math.max(1, +pagina || 1) - 1) * lim
  const [{ rows }, { rows: [t] }, { rows: resumen }] = await Promise.all([
    pool.query(`SELECT ${COLS} FROM avisos_usuario WHERE ${where}
                 ORDER BY resuelto, ${ORDEN_SEV}, creado_en DESC LIMIT ${lim} OFFSET ${off}`, vals),
    pool.query(`SELECT COUNT(*)::int AS n FROM avisos_usuario WHERE ${where}`, vals),
    pool.query(`SELECT COALESCE(modulo, 'general') AS modulo, severidad, COUNT(*)::int AS n
                  FROM avisos_usuario WHERE usuario_id = $1 AND NOT resuelto GROUP BY 1, 2`, [usuarioId]),
  ])
  return { avisos: rows, total: t.n, resumen }
}

export async function marcarLeido(usuarioId, id = null) {
  await pool.query(`UPDATE avisos_usuario SET leido = true, leido_en = NOW()
                     WHERE usuario_id = $1 AND NOT leido AND ($2::uuid IS NULL OR id = $2)`, [usuarioId, id])
}
