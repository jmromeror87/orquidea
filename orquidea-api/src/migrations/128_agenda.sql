-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Cliente         : Funeraria San José de Abrego                        ║
-- ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
-- ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Migración       : 128 — Agenda del personal (tipo Google Calendar)     ║
-- ║  Fecha           : 2026-12-10                                          ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
-- Agenda de todos: usuarios del sistema y personal de servicios (terceros con
-- rol EMPLEADO). Actividades (reuniones, salidas, visitas, rutas…) y
-- ausencias (vacaciones, incapacidad, permiso…). Velaciones, exequias,
-- últimas noches, rutas y citas de cobro y cumpleaños NO se guardan aquí:
-- salen de sus módulos al consultar la agenda (una sola fuente de verdad).

CREATE TABLE IF NOT EXISTS agenda_tipos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo      VARCHAR(30) NOT NULL UNIQUE,
  nombre      VARCHAR(60) NOT NULL,
  color       VARCHAR(9)  NOT NULL,
  es_ausencia BOOLEAN NOT NULL DEFAULT FALSE,
  bloquea     BOOLEAN NOT NULL DEFAULT TRUE,   -- ocupa a la persona (cuenta para la disponibilidad)
  automatico  BOOLEAN NOT NULL DEFAULT FALSE,  -- lo genera otro módulo; no se crea a mano
  orden       SMALLINT NOT NULL DEFAULT 0,
  activo      BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO agenda_tipos (codigo, nombre, color, es_ausencia, bloquea, automatico, orden) VALUES
  ('REUNION',      'Reunión',          '#4F46E5', false, true,  false, 1),
  ('SALIDA',       'Salida',           '#0284C7', false, true,  false, 2),
  ('VISITA',       'Visita',           '#059669', false, true,  false, 3),
  ('RUTA_RURAL',   'Ruta rural',       '#15803D', false, true,  false, 4),
  ('CAPACITACION', 'Capacitación',     '#0891B2', false, true,  false, 5),
  ('ULTIMA_NOCHE', 'Última noche',     '#4C1D95', false, true,  false, 6),
  ('EXEQUIAS',     'Exequias',         '#7C3AED', false, true,  false, 7),
  ('OTRO',         'Otra actividad',   '#475569', false, true,  false, 8),
  ('VACACIONES',   'Vacaciones',       '#DC2626', true,  true,  false, 20),
  ('INCAPACIDAD',  'Incapacidad',      '#B91C1C', true,  true,  false, 21),
  ('PERMISO',      'Permiso',          '#EA580C', true,  true,  false, 22),
  ('DIA_LIBRE',    'Día libre',        '#F97316', true,  true,  false, 23),
  ('CALAMIDAD',    'Calamidad',        '#991B1B', true,  true,  false, 24),
  ('VELACION',     'Velación',         '#8B5CF6', false, true,  true,  40),
  ('COBRO_RUTA',   'Ruta de cobro',    '#16A34A', false, true,  true,  41),
  ('COBRO_CITA',   'Cita de cobro',    '#D97706', false, false, true,  42),
  ('CUMPLEANOS',   'Cumpleaños',       '#DB2777', false, false, true,  43)
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS agenda_eventos (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_id            UUID NOT NULL REFERENCES agenda_tipos(id),
  titulo             VARCHAR(200) NOT NULL,
  descripcion        TEXT,
  ubicacion          VARCHAR(300),
  inicio             TIMESTAMPTZ NOT NULL,
  fin                TIMESTAMPTZ NOT NULL,
  todo_el_dia        BOOLEAN NOT NULL DEFAULT FALSE,
  recurrencia        VARCHAR(10) NOT NULL DEFAULT 'NINGUNA' CHECK (recurrencia IN ('NINGUNA','DIARIA','SEMANAL','MENSUAL','ANUAL')),
  recurrencia_hasta  DATE,
  excepciones        DATE[] NOT NULL DEFAULT '{}',   -- fechas de la serie que se quitaron
  privado            BOOLEAN NOT NULL DEFAULT FALSE,  -- los demás solo ven "Ocupado"
  estado             VARCHAR(10) NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO','CANCELADO')),
  creado_por         UUID REFERENCES usuarios(id),
  google_event_id    VARCHAR(255),                     -- sincronización con Google Calendar
  google_calendar_id VARCHAR(255),
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_agenda_fin CHECK (fin >= inicio)
);
CREATE INDEX IF NOT EXISTS idx_agenda_eventos_rango ON agenda_eventos (inicio, fin) WHERE estado = 'ACTIVO';
CREATE INDEX IF NOT EXISTS idx_agenda_eventos_recurrentes ON agenda_eventos (recurrencia) WHERE estado = 'ACTIVO' AND recurrencia <> 'NINGUNA';

CREATE TABLE IF NOT EXISTS agenda_participantes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id   UUID NOT NULL REFERENCES agenda_eventos(id) ON DELETE CASCADE,
  usuario_id  UUID REFERENCES usuarios(id) ON DELETE CASCADE,
  tercero_id  UUID REFERENCES terceros(id) ON DELETE CASCADE,
  respuesta   VARCHAR(10) NOT NULL DEFAULT 'PENDIENTE' CHECK (respuesta IN ('PENDIENTE','ACEPTA','RECHAZA')),
  CONSTRAINT ck_agenda_participante CHECK ((usuario_id IS NULL) <> (tercero_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_agenda_part_usuario ON agenda_participantes (evento_id, usuario_id) WHERE usuario_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_agenda_part_tercero ON agenda_participantes (evento_id, tercero_id) WHERE tercero_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agenda_part_usuario ON agenda_participantes (usuario_id);
CREATE INDEX IF NOT EXISTS idx_agenda_part_tercero ON agenda_participantes (tercero_id);

-- Cumpleaños y color de cada usuario en la agenda
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS fecha_nacimiento DATE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS color_agenda VARCHAR(9);

-- Permisos del módulo: todos los roles usan su agenda; "editar/eliminar"
-- aplican sobre lo propio (gerencia y administradores manejan todo).
INSERT INTO permisos_roles (rol, modulo, accion, permitido)
SELECT r.rol, 'agenda', a.accion, a.accion <> 'exportar' OR r.rol IN ('superadmin','administrador')
  FROM (SELECT DISTINCT rol FROM permisos_roles) r
 CROSS JOIN (VALUES ('ver'),('crear'),('editar'),('eliminar'),('exportar')) a(accion)
 WHERE NOT EXISTS (SELECT 1 FROM permisos_roles p WHERE p.rol = r.rol AND p.modulo = 'agenda' AND p.accion = a.accion);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE agenda_tipos, agenda_eventos, agenda_participantes TO orquidea_user;
