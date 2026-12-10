-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Cliente         : Funeraria San José de Abrego                        ║
-- ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
-- ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Migración       : 131 — Vigilante: avisos inteligentes de todo el sistema ║
-- ║  Fecha           : 2026-12-10                                          ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
-- Reglas que revisan todos los módulos y avisan a quien tiene acceso a cada
-- uno: asientos descuadrados, pagos sin contabilizar, servicios sin trámites,
-- pólizas por vencer, stock bajo, contratos por terminar… Un aviso no se
-- repite mientras el problema siga y se marca resuelto solo cuando se corrige.

ALTER TABLE avisos_usuario ADD COLUMN IF NOT EXISTS modulo     VARCHAR(30);
ALTER TABLE avisos_usuario ADD COLUMN IF NOT EXISTS severidad  VARCHAR(10) NOT NULL DEFAULT 'INFO';
ALTER TABLE avisos_usuario ADD COLUMN IF NOT EXISTS regla      VARCHAR(40);
ALTER TABLE avisos_usuario ADD COLUMN IF NOT EXISTS resuelto   BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE avisos_usuario ADD COLUMN IF NOT EXISTS resuelto_en TIMESTAMPTZ;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_avisos_severidad') THEN
    ALTER TABLE avisos_usuario ADD CONSTRAINT ck_avisos_severidad CHECK (severidad IN ('CRITICA','ALTA','MEDIA','INFO'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_avisos_regla_abiertos ON avisos_usuario (regla) WHERE NOT resuelto;
-- Los avisos de la agenda ya existentes pertenecen al módulo agenda
UPDATE avisos_usuario SET modulo = 'agenda' WHERE modulo IS NULL AND tipo LIKE 'AGENDA%';

CREATE TABLE IF NOT EXISTS vigilante_reglas (
  codigo            VARCHAR(40) PRIMARY KEY,
  activa            BOOLEAN NOT NULL DEFAULT TRUE,
  enviar_correo     BOOLEAN,            -- NULL = lo que trae la regla por defecto
  ultima_ejecucion  TIMESTAMPTZ,
  ultimos_hallazgos INTEGER NOT NULL DEFAULT 0,
  ultimo_error      TEXT
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE vigilante_reglas TO orquidea_user;
