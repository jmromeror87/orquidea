/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Avisos a los usuarios (campanita y vigilante)        ║
 * ║  Archivo         : routes/avisos.routes.js                              ║
 * ║  Versión         : v1.1.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { verifyToken, requireRole } from '../middlewares/auth.middleware.js'
import * as A from '../services/avisos.service.js'
import * as V from '../services/vigilante.service.js'

export default async function avisosRoutes(fastify) {
  const auth = [verifyToken]
  const admin = [verifyToken, requireRole('superadmin', 'administrador')]

  fastify.get('/', { preHandler: auth }, async (req, reply) => reply.send({ data: await A.listar(req.user.id) }))
  fastify.get('/centro', { preHandler: auth }, async (req, reply) => {
    const q = req.query || {}
    return reply.send({ data: await A.centro(req.user.id, {
      modulo: q.modulo || null, severidad: q.severidad || null, estado: q.estado || 'abiertos',
      pagina: q.pagina, porPagina: q.por_pagina,
    }) })
  })
  fastify.post('/leidos', { preHandler: auth }, async (req, reply) => {
    await A.marcarLeido(req.user.id, null)
    return reply.send({ data: await A.listar(req.user.id), mensaje: 'Todo marcado como leído' })
  })
  fastify.post('/:id/leido', { preHandler: auth }, async (req, reply) => {
    await A.marcarLeido(req.user.id, req.params.id)
    return reply.send({ data: await A.listar(req.user.id) })
  })

  // ── Vigilante (solo administración) ──
  fastify.get('/reglas', { preHandler: admin }, async (req, reply) => reply.send({ data: await V.listarReglas() }))
  fastify.put('/reglas/:codigo', { preHandler: admin }, async (req, reply) => {
    const b = req.body || {}
    await V.configurarRegla(req.params.codigo, {
      activa: typeof b.activa === 'boolean' ? b.activa : undefined,
      enviar_correo: typeof b.enviar_correo === 'boolean' ? b.enviar_correo : undefined,
    })
    return reply.send({ data: await V.listarReglas(), mensaje: 'Regla actualizada' })
  })
  fastify.post('/revisar', { preHandler: admin }, async (req, reply) => {
    const r = await V.ronda({ forzar: true })
    if (r.ocupado) return reply.send({ data: await V.listarReglas(), mensaje: 'Ya hay una revisión en curso; intente en un momento' })
    const nuevos = r.reglas.reduce((t, x) => t + (x.nuevos || 0), 0)
    return reply.send({ data: await V.listarReglas(), mensaje: `Revisión completa: ${nuevos} aviso(s) nuevo(s)` })
  })
}
