-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Cliente         : Funeraria San José de Abrego                        ║
-- ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
-- ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Migración       : 127 — Índices por fecha de pago                      ║
-- ║  Fecha           : 2026-12-10                                          ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
-- El Dashboard, los reportes y el recaudo buscan pagos por rango de fechas.
-- Con el historial de Pisco (155 mil pagos) sin este índice cada consulta
-- recorría la tabla completa: la gráfica "Este mes por día" tardaba 5 s.
CREATE INDEX IF NOT EXISTS idx_pagos_poliza_fecha ON pagos_poliza (fecha_pago) WHERE NOT anulado;
CREATE INDEX IF NOT EXISTS idx_pagos_contrato_fecha ON pagos_contrato (fecha_pago) WHERE NOT anulado;
