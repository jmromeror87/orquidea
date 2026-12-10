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
 * @returns {Promise<boolean>} true si el aviso es nuevo (no existía con esa referencia)
 */
export async function avisar({ usuarioId, tipo, titulo, mensaje = null, enlace = null, referencia = null, correo = false, detalleHtml = null }) {
  const { rows } = await pool.query(`
    INSERT INTO avisos_usuario (usuario_id, tipo, titulo, mensaje, enlace, referencia, correo)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (usuario_id, referencia) WHERE referencia IS NOT NULL DO NOTHING
    RETURNING id`, [usuarioId, tipo, String(titulo).slice(0, 200), mensaje, enlace, referencia, correo ? 'PENDIENTE' : 'NO'])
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

export async function listar(usuarioId) {
  const [{ rows }, { rows: [c] }] = await Promise.all([
    pool.query(`SELECT id, tipo, titulo, mensaje, enlace, leido, creado_en FROM avisos_usuario
                 WHERE usuario_id = $1 ORDER BY creado_en DESC LIMIT 40`, [usuarioId]),
    pool.query('SELECT COUNT(*)::int AS n FROM avisos_usuario WHERE usuario_id = $1 AND NOT leido', [usuarioId]),
  ])
  return { avisos: rows, sin_leer: c.n }
}

export async function marcarLeido(usuarioId, id = null) {
  await pool.query(`UPDATE avisos_usuario SET leido = true, leido_en = NOW()
                     WHERE usuario_id = $1 AND NOT leido AND ($2::uuid IS NULL OR id = $2)`, [usuarioId, id])
}
