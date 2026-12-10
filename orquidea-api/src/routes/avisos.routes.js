/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Avisos a los usuarios (campanita)                    ║
 * ║  Archivo         : routes/avisos.routes.js                              ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { verifyToken } from '../middlewares/auth.middleware.js'
import * as A from '../services/avisos.service.js'

export default async function avisosRoutes(fastify) {
  const auth = [verifyToken]
  fastify.get('/', { preHandler: auth }, async (req, reply) => reply.send({ data: await A.listar(req.user.id) }))
  fastify.post('/leidos', { preHandler: auth }, async (req, reply) => {
    await A.marcarLeido(req.user.id, null)
    return reply.send({ data: await A.listar(req.user.id), mensaje: 'Todo marcado como leído' })
  })
  fastify.post('/:id/leido', { preHandler: auth }, async (req, reply) => {
    await A.marcarLeido(req.user.id, req.params.id)
    return reply.send({ data: await A.listar(req.user.id) })
  })
}
