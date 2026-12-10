/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Agenda del personal                                  ║
 * ║  Archivo         : routes/agenda.routes.js                              ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { verifyToken } from '../middlewares/auth.middleware.js'
import { requirePermiso } from '../middlewares/permiso.middleware.js'
import * as ctrl from '../controllers/agenda.controller.js'

export default async function agendaRoutes(fastify) {
  const ver = [verifyToken, requirePermiso('agenda', 'ver')]
  fastify.get('/catalogos',              { preHandler: ver }, ctrl.catalogos)
  fastify.get('/eventos',                { preHandler: ver }, ctrl.listar)
  fastify.get('/disponibilidad',         { preHandler: ver }, ctrl.disponibilidad)
  fastify.post('/eventos',               { preHandler: [verifyToken, requirePermiso('agenda', 'crear')] }, ctrl.crear)
  fastify.put('/eventos/:id',            { preHandler: [verifyToken, requirePermiso('agenda', 'editar')] }, ctrl.actualizar)
  fastify.delete('/eventos/:id',         { preHandler: [verifyToken, requirePermiso('agenda', 'eliminar')] }, ctrl.eliminar)
  fastify.post('/eventos/:id/respuesta', { preHandler: ver }, ctrl.responder)
  fastify.patch('/personas/:id',         { preHandler: ver }, ctrl.actualizarPersona)
}
