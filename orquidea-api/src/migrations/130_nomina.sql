-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Cliente         : Funeraria San José de Abrego                        ║
-- ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
-- ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  Migración       : 130 — Nómina (empleados y personal de servicio)      ║
-- ║  Fecha           : 2026-12-10                                          ║
-- ╠══════════════════════════════════════════════════════════════════════════╣
-- ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
-- Nómina colombiana: CST, Ley 100/1993, Ley 797/2003, Ley 1393/2010 (40 %),
-- Ley 2101/2021 (42 h desde 15-jul-2026), Ley 2466/2025 (dominical 80/90/100 %,
-- nocturno desde las 7 p. m.), E.T. arts. 383, 387, 388, 206 y 114-1,
-- Resolución DIAN 000013/2021 (nómina electrónica, vía Dataico).
-- Nada legal queda fijo en el código: todo sale de nomina_parametros, por
-- vigencia (la fila más reciente cuya fecha de inicio sea <= la fecha liquidada).

-- ── Tipos de contrato (configurables) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS nomina_tipos_contrato (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo               VARCHAR(30) NOT NULL UNIQUE,
  nombre               VARCHAR(80) NOT NULL,
  clase                VARCHAR(10) NOT NULL CHECK (clase IN ('LABORAL','SERVICIOS')),
  modalidad_pago       VARCHAR(15) NOT NULL DEFAULT 'SALARIO' CHECK (modalidad_pago IN ('SALARIO','POR_SERVICIO','HONORARIO_FIJO')),
  -- LABORAL: seguridad social, prestaciones, retención por salarios y nómina electrónica
  -- SERVICIOS: el contratista cotiza por su cuenta; retención por servicios/honorarios
  retencion_pct        NUMERIC(5,2) NOT NULL DEFAULT 0,      -- solo SERVICIOS
  retencion_base_uvt   NUMERIC(6,2) NOT NULL DEFAULT 0,      -- base mínima en UVT para retener (servicios: 4 UVT)
  dian_tipo_contrato   SMALLINT,                             -- 1 fijo, 2 indefinido, 3 obra/labor, 4 aprendizaje, 5 práctica
  dian_tipo_trabajador VARCHAR(2),                           -- 01 dependiente, 12 aprendiz lectiva, 19 aprendiz productiva…
  descripcion          TEXT,
  activo               BOOLEAN NOT NULL DEFAULT TRUE,
  orden                SMALLINT NOT NULL DEFAULT 0
);
INSERT INTO nomina_tipos_contrato (codigo, nombre, clase, modalidad_pago, retencion_pct, retencion_base_uvt, dian_tipo_contrato, dian_tipo_trabajador, descripcion, orden) VALUES
  ('INDEFINIDO',    'Término indefinido',         'LABORAL',   'SALARIO',      0, 0, 2, '01', 'Empleado con contrato laboral a término indefinido', 1),
  ('FIJO',          'Término fijo',               'LABORAL',   'SALARIO',      0, 0, 1, '01', 'Empleado con contrato laboral a término fijo', 2),
  ('OBRA_LABOR',    'Obra o labor',               'LABORAL',   'SALARIO',      0, 0, 3, '01', 'Contrato laboral por la duración de una obra o labor', 3),
  ('APRENDIZAJE',   'Aprendizaje SENA',           'LABORAL',   'SALARIO',      0, 0, 4, '19', 'Contrato de aprendizaje (Ley 2466/2025: es laboral)', 4),
  ('POR_SERVICIO',  'Personal por servicio',      'SERVICIOS', 'POR_SERVICIO', 0, 4, NULL, NULL, 'Damas de cortejo, cafetería, última noche, etc.: se les paga lo asignado en cada servicio funerario', 5),
  ('PRESTACION',    'Prestación de servicios',    'SERVICIOS', 'HONORARIO_FIJO', 0, 4, NULL, NULL, 'Contratista independiente con valor fijo por periodo', 6)
ON CONFLICT (codigo) DO NOTHING;

-- ── Parámetros legales por vigencia ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS nomina_parametros (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vigente_desde              DATE NOT NULL UNIQUE,
  descripcion                VARCHAR(200),
  smmlv                      NUMERIC(12,2) NOT NULL,
  auxilio_transporte         NUMERIC(12,2) NOT NULL,
  uvt                        NUMERIC(10,2) NOT NULL,
  tope_auxilio_smmlv         NUMERIC(4,2) NOT NULL DEFAULT 2,
  horas_semanales            NUMERIC(4,1) NOT NULL,          -- valor hora = salario / (horas_semanales × 5)
  -- Horas extra y recargos: % ADICIONAL sobre la hora ordinaria
  pct_hora_extra_diurna      NUMERIC(6,2) NOT NULL DEFAULT 25,
  pct_hora_extra_nocturna    NUMERIC(6,2) NOT NULL DEFAULT 75,
  pct_recargo_nocturno       NUMERIC(6,2) NOT NULL DEFAULT 35,
  pct_recargo_dominical      NUMERIC(6,2) NOT NULL,          -- 80 % jul-2025, 90 % jul-2026, 100 % jul-2027
  hora_inicio_nocturna       TIME NOT NULL DEFAULT '19:00',  -- Ley 2466/2025
  -- Seguridad social y parafiscales
  pct_salud_empleado         NUMERIC(5,2) NOT NULL DEFAULT 4,
  pct_pension_empleado       NUMERIC(5,2) NOT NULL DEFAULT 4,
  pct_salud_empleador        NUMERIC(5,2) NOT NULL DEFAULT 8.5,
  pct_pension_empleador      NUMERIC(5,2) NOT NULL DEFAULT 12,
  pct_ccf                    NUMERIC(5,2) NOT NULL DEFAULT 4,
  pct_sena                   NUMERIC(5,2) NOT NULL DEFAULT 2,
  pct_icbf                   NUMERIC(5,2) NOT NULL DEFAULT 3,
  tarifas_arl                JSONB NOT NULL DEFAULT '{"1":0.522,"2":1.044,"3":2.436,"4":4.35,"5":6.96}',
  exonerado_114_1            BOOLEAN NOT NULL DEFAULT TRUE,  -- persona jurídica: sin salud patronal, SENA ni ICBF por < 10 SMMLV
  tope_ibc_smmlv             NUMERIC(4,1) NOT NULL DEFAULT 25,
  pct_limite_no_salarial     NUMERIC(5,2) NOT NULL DEFAULT 40, -- Ley 1393/2010 art. 30
  -- Prestaciones (provisión mensual)
  pct_cesantias              NUMERIC(5,2) NOT NULL DEFAULT 8.33,
  pct_intereses_cesantias    NUMERIC(5,2) NOT NULL DEFAULT 12,   -- anual sobre cesantías
  pct_prima                  NUMERIC(5,2) NOT NULL DEFAULT 8.33,
  pct_vacaciones             NUMERIC(5,2) NOT NULL DEFAULT 4.17,
  -- Retención en la fuente por salarios (procedimiento 1)
  renta_exenta_pct           NUMERIC(5,2) NOT NULL DEFAULT 25,
  renta_exenta_tope_uvt_anual NUMERIC(8,2) NOT NULL DEFAULT 790,
  limite_deducciones_pct     NUMERIC(5,2) NOT NULL DEFAULT 40,
  limite_deducciones_uvt_anual NUMERIC(8,2) NOT NULL DEFAULT 1340,
  dependientes_pct           NUMERIC(5,2) NOT NULL DEFAULT 10,
  dependientes_tope_uvt_mes  NUMERIC(6,2) NOT NULL DEFAULT 32,
  creado_en                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- 2026: Decretos 1469 y 1470 de 2025, UVT Res. DIAN 000238/2025
INSERT INTO nomina_parametros (vigente_desde, descripcion, smmlv, auxilio_transporte, uvt, horas_semanales, pct_recargo_dominical) VALUES
  ('2026-01-01', '2026: SMMLV, auxilio y UVT nuevos · jornada 44 h · dominical 80 %',  1750905, 249095, 52374, 44, 80),
  ('2026-07-01', 'Recargo dominical y festivo al 90 % (Ley 2466/2025)',                 1750905, 249095, 52374, 44, 90),
  ('2026-07-15', 'Jornada máxima de 42 horas semanales (Ley 2101/2021)',               1750905, 249095, 52374, 42, 90)
ON CONFLICT (vigente_desde) DO NOTHING;

-- ── Empleados (personas que se liquidan: empleados y personal de servicio) ──
CREATE TABLE IF NOT EXISTS nomina_empleados (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tercero_id            UUID NOT NULL UNIQUE REFERENCES terceros(id),
  usuario_id            UUID REFERENCES usuarios(id),          -- si además entra al sistema
  codigo                VARCHAR(20) NOT NULL UNIQUE,
  eps                   VARCHAR(120),
  afp                   VARCHAR(120),
  arl                   VARCHAR(120),
  clase_riesgo_arl      SMALLINT NOT NULL DEFAULT 1 CHECK (clase_riesgo_arl BETWEEN 1 AND 5),
  ccf                   VARCHAR(120),
  fondo_cesantias       VARCHAR(120),
  banco                 VARCHAR(80),
  tipo_cuenta           VARCHAR(12) CHECK (tipo_cuenta IS NULL OR tipo_cuenta IN ('AHORROS','CORRIENTE')),
  numero_cuenta         VARCHAR(40),
  forma_pago            VARCHAR(20) NOT NULL DEFAULT 'TRANSFERENCIA',
  -- Retención en la fuente: depuración (art. 387 E.T.)
  tiene_dependientes    BOOLEAN NOT NULL DEFAULT FALSE,
  intereses_vivienda_mes NUMERIC(12,2) NOT NULL DEFAULT 0,
  medicina_prepagada_mes NUMERIC(12,2) NOT NULL DEFAULT 0,
  aportes_voluntarios_mes NUMERIC(12,2) NOT NULL DEFAULT 0,      -- AFC / pensión voluntaria
  declarante_renta      BOOLEAN NOT NULL DEFAULT FALSE,          -- contratistas: tarifa de retención
  estado                VARCHAR(10) NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO','RETIRADO')),
  sede_id               UUID REFERENCES sedes(id),
  observaciones         TEXT,
  creado_en             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nomina_contratos (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero               VARCHAR(30) NOT NULL UNIQUE,
  empleado_id          UUID NOT NULL REFERENCES nomina_empleados(id),
  tipo_contrato_id     UUID NOT NULL REFERENCES nomina_tipos_contrato(id),
  cargo                VARCHAR(120) NOT NULL,
  salario_base         NUMERIC(14,2) NOT NULL DEFAULT 0,          -- mensual (o valor fijo por periodo si es prestación)
  salario_integral     BOOLEAN NOT NULL DEFAULT FALSE,            -- >= 13 SMMLV, sin prestaciones (IBC 70 %)
  auxilio_transporte   BOOLEAN NOT NULL DEFAULT TRUE,
  periodicidad         VARCHAR(10) NOT NULL DEFAULT 'MENSUAL' CHECK (periodicidad IN ('MENSUAL','QUINCENAL')),
  jornada              VARCHAR(12) NOT NULL DEFAULT 'COMPLETA' CHECK (jornada IN ('COMPLETA','MEDIO_TIEMPO','POR_HORAS')),
  fecha_inicio         DATE NOT NULL,
  fecha_fin            DATE,
  estado               VARCHAR(10) NOT NULL DEFAULT 'VIGENTE' CHECK (estado IN ('VIGENTE','TERMINADO')),
  fecha_terminacion    DATE,
  motivo_terminacion   VARCHAR(30),
  observaciones        TEXT,
  creado_por           UUID REFERENCES usuarios(id),
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_nomina_contrato_vigente ON nomina_contratos (empleado_id) WHERE estado = 'VIGENTE';

-- ── Novedades: códigos alineados con los conceptos de Dataico/DIAN ──────────
CREATE TABLE IF NOT EXISTS nomina_novedades (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id         UUID NOT NULL REFERENCES nomina_empleados(id),
  contrato_id         UUID NOT NULL REFERENCES nomina_contratos(id),
  tipo                VARCHAR(40) NOT NULL,
  -- Horas: HORA_EXTRA_DIURNA, HORA_EXTRA_NOCTURNA, HORA_RECARGO_NOCTURNO, HORA_EXTRA_DIURNA_DF,
  --        HORA_EXTRA_NOCTURNA_DF, HORA_RECARGO_DIURNA_DF, HORA_RECARGO_NOCTURNO_DF
  -- Días:  INCAPACIDAD_COMUN, INCAPACIDAD_LABORAL, LICENCIA_MATERNIDAD, LICENCIA_PATERNIDAD,
  --        LICENCIA_REMUNERADA, LICENCIA_NO_REMUNERADA, VACACION, VACACION_COMPENSADA, AUSENCIA
  -- Valor: COMISION, BONIFICACION, BONIFICACION_NS, AUXILIO_NS, VIATICO, OTRO_DEVENGADO,
  --        LIBRANZA, EMBARGO, ANTICIPO, OTRA_DEDUCCION
  fecha_inicio        DATE NOT NULL,
  fecha_fin           DATE NOT NULL,
  cantidad            NUMERIC(8,2),     -- horas o días
  valor               NUMERIC(14,2),    -- cuando el concepto es por valor
  descripcion         TEXT,
  estado              VARCHAR(10) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','APLICADA','ANULADA')),
  liquidacion_id      UUID,
  creado_por          UUID REFERENCES usuarios(id),
  creado_en           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_nov_fechas CHECK (fecha_fin >= fecha_inicio)
);
CREATE INDEX IF NOT EXISTS idx_nomina_novedades_contrato ON nomina_novedades (contrato_id, estado);

-- Préstamos y libranzas: se descuentan en cuotas automáticamente
CREATE TABLE IF NOT EXISTS nomina_prestamos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id      UUID NOT NULL REFERENCES nomina_empleados(id),
  tipo             VARCHAR(12) NOT NULL DEFAULT 'PRESTAMO' CHECK (tipo IN ('PRESTAMO','LIBRANZA','EMBARGO','ANTICIPO')),
  descripcion      VARCHAR(200),
  valor_total      NUMERIC(14,2) NOT NULL CHECK (valor_total > 0),
  valor_cuota      NUMERIC(14,2) NOT NULL CHECK (valor_cuota > 0),
  saldo            NUMERIC(14,2) NOT NULL,
  fecha_inicio     DATE NOT NULL,
  estado           VARCHAR(10) NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO','PAGADO','ANULADO')),
  tercero_acreedor_id UUID REFERENCES terceros(id),
  creado_por       UUID REFERENCES usuarios(id),
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Periodos y liquidaciones ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS nomina_periodos (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero                 VARCHAR(30) NOT NULL UNIQUE,
  periodicidad           VARCHAR(10) NOT NULL CHECK (periodicidad IN ('MENSUAL','QUINCENAL')),
  fecha_inicio           DATE NOT NULL,
  fecha_fin              DATE NOT NULL,
  fecha_pago             DATE,
  estado                 VARCHAR(12) NOT NULL DEFAULT 'BORRADOR' CHECK (estado IN ('BORRADOR','APROBADO','PAGADO','ANULADO')),
  comprobante_causacion_id UUID REFERENCES comprobantes_contables(id),
  comprobante_pago_id    UUID REFERENCES comprobantes_contables(id),
  observaciones          TEXT,
  creado_por             UUID REFERENCES usuarios(id),
  aprobado_por           UUID REFERENCES usuarios(id),
  aprobado_en            TIMESTAMPTZ,
  creado_en              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_nomina_periodo_fechas CHECK (fecha_fin >= fecha_inicio)
);

CREATE TABLE IF NOT EXISTS nomina_liquidaciones (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  periodo_id            UUID NOT NULL REFERENCES nomina_periodos(id) ON DELETE CASCADE,
  empleado_id           UUID NOT NULL REFERENCES nomina_empleados(id),
  contrato_id           UUID NOT NULL REFERENCES nomina_contratos(id),
  clase                 VARCHAR(10) NOT NULL,                      -- LABORAL | SERVICIOS
  dias                  NUMERIC(6,2) NOT NULL DEFAULT 0,
  salario_base          NUMERIC(14,2) NOT NULL DEFAULT 0,
  ibc                   NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_devengado       NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_deducciones     NUMERIC(14,2) NOT NULL DEFAULT 0,
  neto_pagar            NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_aportes         NUMERIC(14,2) NOT NULL DEFAULT 0,          -- aportes del empleador
  total_provisiones     NUMERIC(14,2) NOT NULL DEFAULT 0,
  costo_total           NUMERIC(14,2) NOT NULL DEFAULT 0,          -- devengado + aportes + provisiones
  parametros            JSONB,                                     -- foto de los parámetros usados
  notas                 JSONB,                                     -- explicación de cálculos (IBC mínimo, 40 %, retención…)
  pagado                BOOLEAN NOT NULL DEFAULT FALSE,
  desprendible_enviado_en TIMESTAMPTZ,
  creado_en             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (periodo_id, contrato_id)
);
CREATE INDEX IF NOT EXISTS idx_nomina_liq_empleado ON nomina_liquidaciones (empleado_id);

CREATE TABLE IF NOT EXISTS nomina_liquidacion_conceptos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  liquidacion_id   UUID NOT NULL REFERENCES nomina_liquidaciones(id) ON DELETE CASCADE,
  tipo             VARCHAR(10) NOT NULL CHECK (tipo IN ('DEVENGADO','DEDUCCION','APORTE','PROVISION')),
  codigo           VARCHAR(40) NOT NULL,     -- código Dataico/DIAN (BASICO, SALUD…) o interno (APORTE_*, PROVISION_*)
  nombre           VARCHAR(150) NOT NULL,
  cantidad         NUMERIC(10,2),            -- días u horas
  porcentaje       NUMERIC(7,3),
  base             NUMERIC(14,2),
  valor            NUMERIC(14,2) NOT NULL DEFAULT 0,
  salarial         BOOLEAN NOT NULL DEFAULT TRUE,
  orden            SMALLINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_nomina_conceptos_liq ON nomina_liquidacion_conceptos (liquidacion_id);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_nomina_novedad_liq') THEN
    ALTER TABLE nomina_novedades ADD CONSTRAINT fk_nomina_novedad_liq FOREIGN KEY (liquidacion_id) REFERENCES nomina_liquidaciones(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS nomina_prestamo_cuotas (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prestamo_id     UUID NOT NULL REFERENCES nomina_prestamos(id),
  liquidacion_id  UUID NOT NULL REFERENCES nomina_liquidaciones(id) ON DELETE CASCADE,
  valor           NUMERIC(14,2) NOT NULL,
  UNIQUE (prestamo_id, liquidacion_id)
);

-- El personal por servicio cobra lo asignado en cada servicio funerario:
-- una asignación se liquida una sola vez.
ALTER TABLE servicio_personal ADD COLUMN IF NOT EXISTS nomina_liquidacion_id UUID REFERENCES nomina_liquidaciones(id) ON DELETE SET NULL;

-- ── Mapa contable de la nómina (editable en Configuración) ──────────────────
-- Cuentas de la funeraria en TNS donde existen; las que faltaban se crean como
-- PUC_COMPLEMENTARIO para que el contador las revise.
CREATE TEMP TABLE _cuentas_nomina (codigo VARCHAR(20), nombre VARCHAR(120), nivel SMALLINT, padre VARCHAR(20), clase VARCHAR(2), nat CHAR(1), tipo VARCHAR(10), mov BOOLEAN, ter BOOLEAN);
INSERT INTO _cuentas_nomina VALUES
    ('510515',    'HORAS EXTRAS Y RECARGOS',         4, '5105',   '5', 'D', 'GASTO',  false, false),
    ('510515.01', 'Horas extras y recargos',         5, '510515', '5', 'D', 'GASTO',  true,  false),
    ('510527',    'AUXILIO DE TRANSPORTE',           4, '5105',   '5', 'D', 'GASTO',  false, false),
    ('510527.01', 'Auxilio de transporte',           5, '510527', '5', 'D', 'GASTO',  true,  false),
    ('510539',    'VACACIONES',                      4, '5105',   '5', 'D', 'GASTO',  false, false),
    ('510539.01', 'Vacaciones',                      5, '510539', '5', 'D', 'GASTO',  true,  false),
    ('510548',    'BONIFICACIONES',                  4, '5105',   '5', 'D', 'GASTO',  false, false),
    ('510548.01', 'Bonificaciones',                  5, '510548', '5', 'D', 'GASTO',  true,  false),
    ('510524',    'INCAPACIDADES',                   4, '5105',   '5', 'D', 'GASTO',  false, false),
    ('510524.01', 'Incapacidades',                   5, '510524', '5', 'D', 'GASTO',  true,  false),
    ('236505',    'SALARIOS Y PAGOS LABORALES',      4, '2365',   '2', 'C', 'PASIVO', false, true),
    ('236505.01', 'Retención en la fuente salarios', 5, '236505', '2', 'C', 'PASIVO', true,  true),
    ('236525',    'SERVICIOS',                       4, '2365',   '2', 'C', 'PASIVO', false, true),
    ('236525.01', 'Retención en la fuente servicios',5, '236525', '2', 'C', 'PASIVO', true,  true),
    ('237006',    'APORTES A RIESGOS LABORALES',     4, '2370',   '2', 'C', 'PASIVO', false, true),
    ('237006.01', 'Aportes ARL por pagar',           5, '237006', '2', 'C', 'PASIVO', true,  true),
    ('237010.01', 'Aportes caja de compensación',    5, '237010', '2', 'C', 'PASIVO', true,  true),
    ('237010.02', 'Fondo de solidaridad pensional',  5, '237010', '2', 'C', 'PASIVO', true,  true),
    ('237025',    'EMBARGOS JUDICIALES',             4, '2370',   '2', 'C', 'PASIVO', false, true),
    ('237025.01', 'Embargos judiciales',             5, '237025', '2', 'C', 'PASIVO', true,  true),
    ('237030',    'LIBRANZAS',                       4, '2370',   '2', 'C', 'PASIVO', false, true),
    ('237030.01', 'Libranzas',                       5, '237030', '2', 'C', 'PASIVO', true,  true),
    ('237095',    'OTROS',                           4, '2370',   '2', 'C', 'PASIVO', false, true),
    ('237095.01', 'Otras deducciones de nómina',     5, '237095', '2', 'C', 'PASIVO', true,  true),
    ('251005.01', 'Cesantías consolidadas',          5, '251005', '2', 'C', 'PASIVO', true,  true),
    ('251505.01', 'Intereses sobre cesantías',       5, '251505', '2', 'C', 'PASIVO', true,  true),
    ('252005.01', 'Prima de servicios',              5, '252005', '2', 'C', 'PASIVO', true,  true),
    ('252505.01', 'Vacaciones consolidadas',         5, '252505', '2', 'C', 'PASIVO', true,  true)
;
-- Primero las cuentas de nivel 4 y luego sus subcuentas (el padre debe existir)
INSERT INTO contabilidad_puc (codigo, nombre, nivel, padre_codigo, clase_codigo, naturaleza, tipo, acepta_movimiento, requiere_tercero, origen)
SELECT v.codigo, v.nombre, v.nivel, v.padre, v.clase, v.nat, v.tipo, v.mov, v.ter, 'PUC_COMPLEMENTARIO'
  FROM _cuentas_nomina v WHERE v.nivel = 4 AND EXISTS (SELECT 1 FROM contabilidad_puc p WHERE p.codigo = v.padre)
ON CONFLICT (codigo) DO NOTHING;
INSERT INTO contabilidad_puc (codigo, nombre, nivel, padre_codigo, clase_codigo, naturaleza, tipo, acepta_movimiento, requiere_tercero, origen)
SELECT v.codigo, v.nombre, v.nivel, v.padre, v.clase, v.nat, v.tipo, v.mov, v.ter, 'PUC_COMPLEMENTARIO'
  FROM _cuentas_nomina v WHERE v.nivel = 5 AND EXISTS (SELECT 1 FROM contabilidad_puc p WHERE p.codigo = v.padre)
ON CONFLICT (codigo) DO NOTHING;
DROP TABLE _cuentas_nomina;

CREATE TABLE IF NOT EXISTS nomina_cuentas (
  clave        VARCHAR(40) PRIMARY KEY,
  grupo        VARCHAR(12) NOT NULL,        -- GASTO | PASIVO
  nombre       VARCHAR(120) NOT NULL,
  cuenta_codigo VARCHAR(20) REFERENCES contabilidad_puc(codigo),
  orden        SMALLINT NOT NULL DEFAULT 0
);
CREATE TEMP TABLE _mapa_nomina (clave VARCHAR(40), grupo VARCHAR(12), nombre VARCHAR(120), cuenta_codigo VARCHAR(20), orden SMALLINT);
INSERT INTO _mapa_nomina (clave, grupo, nombre, cuenta_codigo, orden) VALUES
  ('GASTO_SUELDOS',          'GASTO',  'Sueldos (básico, licencias remuneradas)',  '510506.01', 1),
  ('GASTO_HORAS_EXTRAS',     'GASTO',  'Horas extras y recargos',                  '510515.01', 2),
  ('GASTO_AUX_TRANSPORTE',   'GASTO',  'Auxilio de transporte',                    '510527.01', 3),
  ('GASTO_COMISIONES',       'GASTO',  'Comisiones',                               '510518.03', 4),
  ('GASTO_BONIFICACIONES',   'GASTO',  'Bonificaciones y auxilios',                '510548.01', 5),
  ('GASTO_INCAPACIDADES',    'GASTO',  'Incapacidades a cargo del empleador',      '510524.01', 6),
  ('GASTO_VACACIONES',       'GASTO',  'Vacaciones (disfrutadas y provisión)',     '510539.01', 7),
  ('GASTO_VIATICOS',         'GASTO',  'Viáticos',                                 '510521.01', 8),
  ('GASTO_PRIMA',            'GASTO',  'Prima de servicios',                       '510536.01', 9),
  ('GASTO_CESANTIAS',        'GASTO',  'Cesantías',                                '510530.01', 10),
  ('GASTO_INT_CESANTIAS',    'GASTO',  'Intereses sobre cesantías',                '510533.01', 11),
  ('GASTO_SALUD',            'GASTO',  'Aporte salud empleador',                   '510573.03', 12),
  ('GASTO_PENSION',          'GASTO',  'Aporte pensión empleador',                 '510570.01', 13),
  ('GASTO_ARL',              'GASTO',  'Aporte ARL',                               '510569.02', 14),
  ('GASTO_CCF',              'GASTO',  'Aporte caja de compensación',              '510572.01', 15),
  ('GASTO_SENA_ICBF',        'GASTO',  'Aportes SENA e ICBF (si no hay exoneración)', '510572.01', 16),
  ('GASTO_PERSONAL_SERVICIO','GASTO',  'Personal por servicio (temporales)',       '513510.01', 17),
  ('PASIVO_SALARIOS',        'PASIVO', 'Salarios por pagar (neto)',                '250501.01', 30),
  ('PASIVO_SERVICIOS',       'PASIVO', 'Cuentas por pagar al personal por servicio','233595.01', 31),
  ('PASIVO_SALUD',           'PASIVO', 'Aportes salud por pagar',                  '237005.01', 32),
  ('PASIVO_PENSION',         'PASIVO', 'Aportes pensión por pagar',                '237010.05', 33),
  ('PASIVO_FSP',             'PASIVO', 'Fondo de solidaridad pensional',           '237010.02', 34),
  ('PASIVO_ARL',             'PASIVO', 'Aportes ARL por pagar',                    '237006.01', 35),
  ('PASIVO_CCF',             'PASIVO', 'Caja de compensación por pagar',           '237010.01', 36),
  ('PASIVO_RETEFUENTE',      'PASIVO', 'Retención en la fuente por salarios',      '236505.01', 37),
  ('PASIVO_RETE_SERVICIOS',  'PASIVO', 'Retención en la fuente por servicios',     '236525.01', 38),
  ('PASIVO_LIBRANZAS',       'PASIVO', 'Libranzas y préstamos',                    '237030.01', 39),
  ('PASIVO_EMBARGOS',        'PASIVO', 'Embargos judiciales',                      '237025.01', 40),
  ('PASIVO_OTRAS_DED',       'PASIVO', 'Otras deducciones',                        '237095.01', 41),
  ('PASIVO_CESANTIAS',       'PASIVO', 'Cesantías consolidadas',                   '251005.01', 42),
  ('PASIVO_INT_CESANTIAS',   'PASIVO', 'Intereses sobre cesantías',                '251505.01', 43),
  ('PASIVO_PRIMA',           'PASIVO', 'Prima de servicios',                       '252005.01', 44),
  ('PASIVO_VACACIONES',      'PASIVO', 'Vacaciones consolidadas',                  '252505.01', 45);
-- Si una cuenta sugerida no existe en el PUC, la clave queda vacía para configurarla
INSERT INTO nomina_cuentas (clave, grupo, nombre, cuenta_codigo, orden)
SELECT m.clave, m.grupo, m.nombre, CASE WHEN EXISTS (SELECT 1 FROM contabilidad_puc p WHERE p.codigo = m.cuenta_codigo) THEN m.cuenta_codigo END, m.orden
  FROM _mapa_nomina m
ON CONFLICT (clave) DO NOTHING;
DROP TABLE _mapa_nomina;

-- Consecutivos
CREATE SEQUENCE IF NOT EXISTS seq_nomina_empleado START 1;
CREATE SEQUENCE IF NOT EXISTS seq_nomina_contrato START 1;
CREATE SEQUENCE IF NOT EXISTS seq_nomina_periodo START 1;

-- Permisos del módulo (solo gerencia, administración y contabilidad)
INSERT INTO permisos_roles (rol, modulo, accion, permitido)
SELECT r.rol, 'nomina', a.accion, r.rol IN ('superadmin','administrador') OR (r.rol = 'contador' AND a.accion IN ('ver','exportar'))
  FROM (SELECT DISTINCT rol FROM permisos_roles) r
 CROSS JOIN (VALUES ('ver'),('crear'),('editar'),('eliminar'),('exportar')) a(accion)
 WHERE NOT EXISTS (SELECT 1 FROM permisos_roles p WHERE p.rol = r.rol AND p.modulo = 'nomina' AND p.accion = a.accion);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE nomina_tipos_contrato, nomina_parametros, nomina_empleados, nomina_contratos,
  nomina_novedades, nomina_prestamos, nomina_periodos, nomina_liquidaciones, nomina_liquidacion_conceptos,
  nomina_prestamo_cuotas, nomina_cuentas TO orquidea_user;
GRANT USAGE, SELECT ON SEQUENCE seq_nomina_empleado, seq_nomina_contrato, seq_nomina_periodo TO orquidea_user;
