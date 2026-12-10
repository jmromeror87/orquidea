-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Cliente         : Funeraria San José de Abrego                        ║
-- ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
-- ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Migración       : 129 — Avisos a los usuarios y recordatorios          ║
-- ║  Fecha           : 2026-12-10                                          ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
-- Campanita de cada usuario: invitaciones, confirmaciones y recordatorios de
-- la agenda (y en adelante, cualquier aviso del sistema para una persona).

-- Cuándo respondió cada invitado
ALTER TABLE agenda_participantes ADD COLUMN IF NOT EXISTS respuesta_en TIMESTAMPTZ;

-- Minutos antes del inicio para avisar (NULL = sin recordatorio)
ALTER TABLE agenda_eventos ADD COLUMN IF NOT EXISTS recordatorio_min INTEGER DEFAULT 10
  CHECK (recordatorio_min IS NULL OR recordatorio_min BETWEEN 0 AND 10080);

CREATE TABLE IF NOT EXISTS avisos_usuario (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo        VARCHAR(30) NOT NULL,          -- AGENDA_INVITACION, AGENDA_RESPUESTA, AGENDA_RECORDATORIO, AGENDA_CAMBIO…
  titulo      VARCHAR(200) NOT NULL,
  mensaje     TEXT,
  enlace      VARCHAR(300),
  referencia  VARCHAR(150),                  -- evita repetir el mismo aviso (p. ej. un recordatorio)
  correo      VARCHAR(12) NOT NULL DEFAULT 'NO' CHECK (correo IN ('NO','PENDIENTE','ENVIADO','ERROR','PRUEBA')),
  leido       BOOLEAN NOT NULL DEFAULT FALSE,
  leido_en    TIMESTAMPTZ,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_avisos_referencia ON avisos_usuario (usuario_id, referencia) WHERE referencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_avisos_usuario ON avisos_usuario (usuario_id, leido, creado_en DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE avisos_usuario TO orquidea_user;
