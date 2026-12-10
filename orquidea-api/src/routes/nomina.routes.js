/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina                                               ║
 * ║  Archivo         : routes/nomina.routes.js                              ║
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
import * as c from '../controllers/nomina.controller.js'

export default async function nominaRoutes(fastify) {
  const ver = [verifyToken, requirePermiso('nomina', 'ver')]
  const crear = [verifyToken, requirePermiso('nomina', 'crear')]
  const editar = [verifyToken, requirePermiso('nomina', 'editar')]
  const eliminar = [verifyToken, requirePermiso('nomina', 'eliminar')]

  fastify.get('/catalogos', { preHandler: ver }, c.catalogos)
  fastify.get('/resumen', { preHandler: ver }, c.resumen)

  fastify.get('/empleados', { preHandler: ver }, c.listarEmpleados)
  fastify.get('/empleados/:id', { preHandler: ver }, c.obtenerEmpleado)
  fastify.post('/empleados', { preHandler: crear }, c.crearEmpleado)
  fastify.post('/empleados/importar-personal-servicio', { preHandler: crear }, c.importarPersonalServicio)
  fastify.put('/empleados/:id', { preHandler: editar }, c.actualizarEmpleado)
  fastify.post('/empleados/:id/contratos', { preHandler: crear }, c.crearContrato)
  fastify.put('/contratos/:id', { preHandler: editar }, c.actualizarContrato)
  fastify.post('/contratos/:id/terminar', { preHandler: editar }, c.terminarContrato)

  fastify.get('/novedades', { preHandler: ver }, c.listarNovedades)
  fastify.post('/novedades', { preHandler: crear }, c.crearNovedad)
  fastify.delete('/novedades/:id', { preHandler: eliminar }, c.anularNovedad)

  fastify.get('/prestamos', { preHandler: ver }, c.listarPrestamos)
  fastify.post('/prestamos', { preHandler: crear }, c.crearPrestamo)
  fastify.delete('/prestamos/:id', { preHandler: eliminar }, c.anularPrestamo)

  fastify.get('/periodos', { preHandler: ver }, c.listarPeriodos)
  fastify.post('/periodos', { preHandler: crear }, c.crearPeriodo)
  fastify.get('/periodos/:id', { preHandler: ver }, c.obtenerPeriodo)
  fastify.post('/periodos/:id/liquidar', { preHandler: editar }, c.liquidarPeriodo)
  fastify.post('/periodos/:id/aprobar', { preHandler: editar }, c.aprobarPeriodo)
  fastify.post('/periodos/:id/reabrir', { preHandler: editar }, c.reabrirPeriodo)
  fastify.post('/periodos/:id/pagar', { preHandler: editar }, c.pagarPeriodo)
  fastify.delete('/periodos/:id', { preHandler: eliminar }, c.anularPeriodo)
  fastify.get('/liquidaciones/:id/desprendible', { preHandler: ver }, c.desprendible)

  fastify.post('/parametros', { preHandler: editar }, c.guardarParametros)
  fastify.post('/tipos-contrato', { preHandler: editar }, c.guardarTipoContrato)
  fastify.put('/tipos-contrato/:id', { preHandler: editar }, c.guardarTipoContrato)
  fastify.put('/cuentas/:clave', { preHandler: editar }, c.guardarCuenta)
}
