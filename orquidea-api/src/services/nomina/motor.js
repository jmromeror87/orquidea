/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — motor de cálculo (Colombia)                 ║
 * ║  Archivo         : services/nomina/motor.js                             ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Funciones puras: reciben contrato, periodo, novedades y parámetros y
 * devuelven los conceptos (devengados, deducciones, aportes y provisiones).
 * No tocan la base de datos, así se prueban con casos conocidos.
 *
 * Normas: CST arts. 127-192, 227, 249, 306; Ley 100/1993; Ley 797/2003
 * (fondo de solidaridad); Ley 1393/2010 art. 30 (límite 40 % no salarial);
 * Ley 2101/2021 (jornada); Ley 2466/2025 (dominical 80/90/100 %, nocturno 7 p. m.);
 * E.T. arts. 114-1, 206 num. 10, 336, 383, 387, 388 (retención procedimiento 1).
 *
 * Códigos de conceptos = códigos de Dataico/DIAN (BASICO, SALUD…), para que
 * la nómina electrónica salga de aquí sin traducciones.
 */

const r0 = v => Math.round(Number(v) || 0)
const num = v => Number(v) || 0

// ── Días comerciales (30/360) ────────────────────────────────────────────────
const ultimoDiaMes = d => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
const fecha = x => (x instanceof Date ? x : new Date(String(x).slice(0, 10) + 'T00:00:00Z'))
export function diasComerciales(desde, hasta) {
  const a = fecha(desde), b = fecha(hasta)
  if (b < a) return 0
  let d1 = Math.min(a.getUTCDate(), 30)
  let d2 = b.getUTCDate() === ultimoDiaMes(b) ? 30 : Math.min(b.getUTCDate(), 30)
  const meses = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth())
  return Math.max(0, meses * 30 + (d2 - d1) + 1)
}
const maxF = (a, b) => (fecha(a) > fecha(b) ? fecha(a) : fecha(b))
const minF = (a, b) => (fecha(a) < fecha(b) ? fecha(a) : fecha(b))
const iso = d => fecha(d).toISOString().slice(0, 10)

// ── Parámetros por fecha ─────────────────────────────────────────────────────
/** parametrosEn(lista, '2026-07-20') → la vigencia más reciente cuya fecha de inicio es <= la fecha */
export function parametrosEn(lista, f) {
  const x = iso(f)
  const v = [...lista].filter(p => iso(p.vigente_desde) <= x).sort((a, b) => iso(b.vigente_desde).localeCompare(iso(a.vigente_desde)))[0]
  if (!v) throw Object.assign(new Error(`No hay parámetros de nómina vigentes para el ${x}. Configúrelos en Nómina → Configuración.`), { httpCode: 409 })
  return v
}

// ── Fondo de solidaridad pensional (Ley 797/2003 art. 8) ─────────────────────
export function pctFondoSolidaridad(ibc, smmlv) {
  const n = ibc / smmlv
  if (n < 4) return 0
  if (n < 16) return 1
  if (n < 17) return 1.2
  if (n < 18) return 1.4
  if (n < 19) return 1.6
  if (n < 20) return 1.8
  return 2
}

// ── Retención en la fuente por salarios: procedimiento 1 ─────────────────────
const TABLA_383 = [ // [desde UVT, hasta UVT, tarifa marginal, UVT acumuladas]
  [0, 95, 0, 0], [95, 150, 19, 0], [150, 360, 28, 10], [360, 640, 33, 69],
  [640, 945, 35, 162], [945, 2300, 37, 268], [2300, Infinity, 39, 770],
]
export function tablaRetencion(baseMensual, uvt) {
  if (baseMensual <= 0) return 0
  const b = baseMensual / uvt
  const [desde, , tarifa, acum] = TABLA_383.find(t => b > t[0] && b <= t[1]) || TABLA_383[TABLA_383.length - 1]
  if (!tarifa) return 0
  return Math.round(((b - desde) * tarifa / 100 + acum) * uvt / 1000) * 1000 // se aproxima al múltiplo de mil
}
/**
 * Depuración art. 388 E.T. (Ley 2277/2022): ingresos – no constitutivos (aportes
 * obligatorios) – deducciones – rentas exentas – 25 % exento; las deducciones y
 * exentas juntas no pueden pasar del 40 % ni de 1.340 UVT al año.
 */
export function retencionSalarios({ ingresos, aportesObligatorios, empleado, p }) {
  const uvt = num(p.uvt)
  const subtotal1 = Math.max(0, ingresos - aportesObligatorios)
  const dependientes = empleado.tiene_dependientes ? Math.min(ingresos * num(p.dependientes_pct) / 100, num(p.dependientes_tope_uvt_mes) * uvt) : 0
  const vivienda = Math.min(num(empleado.intereses_vivienda_mes), 100 * uvt)
  const prepagada = Math.min(num(empleado.medicina_prepagada_mes), 16 * uvt)
  const voluntarios = Math.min(num(empleado.aportes_voluntarios_mes), ingresos * 0.30)
  const deducciones = dependientes + vivienda + prepagada + voluntarios
  const subtotal2 = Math.max(0, subtotal1 - deducciones)
  const exenta25 = Math.min(subtotal2 * num(p.renta_exenta_pct) / 100, num(p.renta_exenta_tope_uvt_anual) / 12 * uvt)
  const limite = Math.min(subtotal1 * num(p.limite_deducciones_pct) / 100, num(p.limite_deducciones_uvt_anual) / 12 * uvt)
  const beneficios = Math.min(deducciones + exenta25, limite)
  const base = Math.max(0, subtotal1 - beneficios)
  return { valor: tablaRetencion(base, uvt), base: r0(base), subtotal1: r0(subtotal1), beneficios: r0(beneficios), base_uvt: +(base / uvt).toFixed(2) }
}

// ── Catálogo de novedades ────────────────────────────────────────────────────
export const HORAS = {
  HORA_EXTRA_DIURNA:        { nombre: 'Horas extra diurnas',               pct: p => num(p.pct_hora_extra_diurna),                              extra: true },
  HORA_EXTRA_NOCTURNA:      { nombre: 'Horas extra nocturnas',             pct: p => num(p.pct_hora_extra_nocturna),                            extra: true },
  HORA_RECARGO_NOCTURNO:    { nombre: 'Recargo nocturno',                  pct: p => num(p.pct_recargo_nocturno),                               extra: false },
  HORA_EXTRA_DIURNA_DF:     { nombre: 'Horas extra diurnas dominicales/festivas',  pct: p => num(p.pct_recargo_dominical) + num(p.pct_hora_extra_diurna),   extra: true },
  HORA_EXTRA_NOCTURNA_DF:   { nombre: 'Horas extra nocturnas dominicales/festivas',pct: p => num(p.pct_recargo_dominical) + num(p.pct_hora_extra_nocturna), extra: true },
  HORA_RECARGO_DIURNA_DF:   { nombre: 'Recargo dominical/festivo diurno',  pct: p => num(p.pct_recargo_dominical),                              extra: false },
  HORA_RECARGO_NOCTURNO_DF: { nombre: 'Recargo dominical/festivo nocturno',pct: p => num(p.pct_recargo_dominical) + num(p.pct_recargo_nocturno), extra: false },
}
// Novedades en días que no se pagan como "básico"
export const DIAS = {
  INCAPACIDAD_COMUN:      { nombre: 'Incapacidad de origen común',   codigo: 'INCAPACIDAD' },
  INCAPACIDAD_LABORAL:    { nombre: 'Incapacidad de origen laboral', codigo: 'INCAPACIDAD' },
  LICENCIA_MATERNIDAD:    { nombre: 'Licencia de maternidad',        codigo: 'LICENCIA_MATERNIDAD' },
  LICENCIA_PATERNIDAD:    { nombre: 'Licencia de paternidad',        codigo: 'LICENCIA_PATERNIDAD' },
  LICENCIA_REMUNERADA:    { nombre: 'Licencia remunerada',           codigo: 'LICENCIA_REMUNERADA' },
  LICENCIA_NO_REMUNERADA: { nombre: 'Licencia no remunerada',        codigo: 'LICENCIA_NO_REMUNERADA' },
  VACACION:               { nombre: 'Vacaciones disfrutadas',        codigo: 'VACACION' },
  AUSENCIA:               { nombre: 'Ausencia no remunerada',        codigo: 'LICENCIA_NO_REMUNERADA' },
}
export const VALORES = {
  COMISION:        { nombre: 'Comisiones',                 tipo: 'DEVENGADO', salarial: true,  codigo: 'COMISION' },
  BONIFICACION:    { nombre: 'Bonificación salarial',      tipo: 'DEVENGADO', salarial: true,  codigo: 'BONIFICACION' },
  BONIFICACION_NS: { nombre: 'Bonificación no salarial',   tipo: 'DEVENGADO', salarial: false, codigo: 'BONIFICACION' },
  AUXILIO_NS:      { nombre: 'Auxilio no salarial',        tipo: 'DEVENGADO', salarial: false, codigo: 'AUXILIO' },
  VIATICO:         { nombre: 'Viáticos',                   tipo: 'DEVENGADO', salarial: false, codigo: 'VIATICO' },
  OTRO_DEVENGADO:  { nombre: 'Otro devengado',             tipo: 'DEVENGADO', salarial: true,  codigo: 'OTRO_CONCEPTO' },
  VACACION_COMPENSADA: { nombre: 'Vacaciones compensadas en dinero', tipo: 'DEVENGADO', salarial: false, codigo: 'VACACION_COMPENSADA', porDias: true },
  LIBRANZA:        { nombre: 'Libranza',                   tipo: 'DEDUCCION', codigo: 'LIBRANZA' },
  EMBARGO:         { nombre: 'Embargo judicial',           tipo: 'DEDUCCION', codigo: 'EMBARGO_FISCAL' },
  ANTICIPO:        { nombre: 'Anticipo de nómina',         tipo: 'DEDUCCION', codigo: 'ANTICIPO' },
  OTRA_DEDUCCION:  { nombre: 'Otra deducción',             tipo: 'DEDUCCION', codigo: 'OTRA_DEDUCCION' },
}
export const TIPOS_NOVEDAD = [...Object.keys(HORAS), ...Object.keys(DIAS), ...Object.keys(VALORES)]

// ── Liquidación de un contrato en un periodo ─────────────────────────────────
/**
 * @param {object} a
 * @param a.contrato   nomina_contratos + { tipo: nomina_tipos_contrato }
 * @param a.empleado   nomina_empleados
 * @param a.periodo    { fecha_inicio, fecha_fin, periodicidad }
 * @param a.novedades  nomina_novedades pendientes que tocan el periodo
 * @param a.prestamos  [{ id, tipo, descripcion, valor_cuota, saldo }]
 * @param a.servicios  [{ id, valor, codigo, rol, fecha }] (personal por servicio)
 * @param a.parametros lista de nomina_parametros (todas las vigencias)
 * @param a.previo     acumulado del mismo mes en una liquidación anterior (2.ª quincena)
 */
export function liquidar({ contrato, empleado, periodo, novedades = [], prestamos = [], servicios = [], parametros, previo = null }) {
  const p = parametrosEn(parametros, periodo.fecha_fin)
  const tipo = contrato.tipo
  const smmlv = num(p.smmlv)
  const salario = num(contrato.salario_base)
  const salarioDia = salario / 30
  const conceptos = []
  const notas = []
  const add = (c) => { if (r0(c.valor) !== 0 || c.cantidad) conceptos.push({ ...c, valor: r0(c.valor), orden: conceptos.length + 1 }) }

  // Días del contrato dentro del periodo
  const ini = maxF(contrato.fecha_inicio, periodo.fecha_inicio)
  const finContrato = contrato.fecha_terminacion || contrato.fecha_fin
  const fin = finContrato ? minF(finContrato, periodo.fecha_fin) : fecha(periodo.fecha_fin)
  const diasContrato = diasComerciales(ini, fin)
  const enRango = n => { // días de la novedad que caen en el periodo, sin pasar de lo digitado
    const d = diasComerciales(maxF(n.fecha_inicio, ini), minF(n.fecha_fin, fin))
    return n.cantidad != null && num(n.cantidad) > 0 ? Math.min(num(n.cantidad), d || num(n.cantidad)) : d
  }

  // ════════ PERSONAL DE SERVICIOS (sin seguridad social ni prestaciones) ════════
  if (tipo.clase === 'SERVICIOS') {
    let bruto = 0
    if (tipo.modalidad_pago === 'POR_SERVICIO') {
      for (const s of servicios) {
        add({ tipo: 'DEVENGADO', codigo: 'PAGO_SERVICIO', nombre: `${s.rol || 'Servicio'} · ${s.codigo || ''}`.trim(), cantidad: 1, valor: num(s.valor), salarial: false, ref: s.id })
        bruto += num(s.valor)
      }
      if (!servicios.length) notas.push('No tiene asignaciones en servicios funerarios dentro del periodo.')
    } else {
      bruto = r0(salario * diasContrato / 30)
      add({ tipo: 'DEVENGADO', codigo: 'HONORARIOS', nombre: 'Honorarios del periodo', cantidad: diasContrato, valor: bruto, salarial: false })
    }
    for (const n of novedades) {
      const v = VALORES[n.tipo]
      if (v && v.tipo === 'DEVENGADO') { add({ tipo: 'DEVENGADO', codigo: 'OTRO_PAGO', nombre: n.descripcion || v.nombre, valor: num(n.valor), salarial: false, novedad_id: n.id }); bruto += num(n.valor) }
    }
    const baseMin = num(tipo.retencion_base_uvt) * num(p.uvt)
    if (num(tipo.retencion_pct) > 0 && bruto >= baseMin)
      add({ tipo: 'DEDUCCION', codigo: 'RETENCION_SERVICIOS', nombre: `Retención en la fuente (${num(tipo.retencion_pct)} %)`, porcentaje: num(tipo.retencion_pct), base: bruto, valor: bruto * num(tipo.retencion_pct) / 100 })
    else if (num(tipo.retencion_pct) > 0) notas.push(`Sin retención: el pago no llega a la base mínima de ${num(tipo.retencion_base_uvt)} UVT ($${r0(baseMin).toLocaleString('es-CO')}).`)
    deduccionesDeValor(novedades, prestamos, add)
    return cerrar({ conceptos, notas, dias: diasContrato, salario, ibc: 0, p, clase: 'SERVICIOS' })
  }

  // ════════ LABORAL ════════
  const integral = !!contrato.salario_integral
  let diasNoBasicos = 0
  let devSalarial = 0, devNoSalarial = 0

  // 1) Novedades en días (incapacidades, licencias, vacaciones, ausencias)
  for (const n of novedades.filter(x => DIAS[x.tipo])) {
    const d = enRango(n)
    if (!d) continue
    const def = DIAS[n.tipo]
    diasNoBasicos += n.tipo === 'VACACION' ? diasComerciales(maxF(n.fecha_inicio, ini), minF(n.fecha_fin, fin)) || d : d
    let valor = 0, pct = null
    if (n.tipo === 'INCAPACIDAD_COMUN') {
      // CST art. 227 y Decreto 2943/2013: 66,67 % del salario, nunca menos del mínimo diario
      valor = Math.max(salarioDia * 0.6667, smmlv / 30) * d; pct = 66.67
      notas.push(`Incapacidad común ${d} día(s): los 2 primeros los asume la empresa y desde el 3.º se recobran a la EPS.`)
    } else if (['INCAPACIDAD_LABORAL', 'LICENCIA_MATERNIDAD', 'LICENCIA_PATERNIDAD', 'LICENCIA_REMUNERADA'].includes(n.tipo)) {
      valor = salarioDia * d; pct = 100
    } else if (n.tipo === 'VACACION') {
      valor = salarioDia * (num(n.cantidad) || d) // días hábiles pagados
    }
    if (valor) { add({ tipo: 'DEVENGADO', codigo: def.codigo, nombre: def.nombre, cantidad: n.tipo === 'VACACION' ? (num(n.cantidad) || d) : d, porcentaje: pct, valor, salarial: true, novedad_id: n.id, subtipo: n.tipo }); devSalarial += r0(valor) }
    else add({ tipo: 'DEVENGADO', codigo: def.codigo, nombre: def.nombre, cantidad: d, valor: 0, salarial: true, novedad_id: n.id, subtipo: n.tipo })
  }

  // 2) Salario básico de los días efectivamente trabajados
  const diasBasico = Math.max(0, diasContrato - diasNoBasicos)
  const basico = salarioDia * diasBasico
  add({ tipo: 'DEVENGADO', codigo: 'BASICO', nombre: integral ? 'Salario integral' : 'Salario básico', cantidad: diasBasico, base: salario, valor: basico, salarial: true })
  devSalarial += r0(basico)

  // 3) Horas extra y recargos (porcentaje y jornada vigentes en la fecha de la novedad)
  for (const n of novedades.filter(x => HORAS[x.tipo])) {
    const ph = parametrosEn(parametros, n.fecha_inicio)
    const divisor = num(ph.horas_semanales) * 5
    const h = HORAS[n.tipo], pct = h.pct(ph), horas = num(n.cantidad)
    const valorHora = salario / divisor
    const valor = valorHora * horas * (h.extra ? 1 + pct / 100 : pct / 100)
    add({ tipo: 'DEVENGADO', codigo: n.tipo, nombre: h.nombre, cantidad: horas, porcentaje: pct, base: r0(valorHora), valor, salarial: true, novedad_id: n.id })
    devSalarial += r0(valor)
  }
  if (novedades.some(x => HORAS[x.tipo])) notas.push(`Valor hora = salario ÷ ${num(p.horas_semanales) * 5} h (jornada de ${num(p.horas_semanales)} h semanales).`)

  // 4) Pagos por valor (comisiones, bonificaciones, viáticos…)
  for (const n of novedades.filter(x => VALORES[x.tipo]?.tipo === 'DEVENGADO')) {
    const v = VALORES[n.tipo]
    const valor = v.porDias ? salarioDia * num(n.cantidad) : num(n.valor)
    add({ tipo: 'DEVENGADO', codigo: v.codigo, nombre: n.descripcion || v.nombre, cantidad: v.porDias ? num(n.cantidad) : null, valor, salarial: v.salarial, novedad_id: n.id, subtipo: n.tipo })
    if (v.salarial) devSalarial += r0(valor); else devNoSalarial += r0(valor)
  }

  // 5) Auxilio de transporte: hasta 2 SMMLV, por días efectivamente laborados
  let auxilio = 0
  if (contrato.auxilio_transporte && !integral && salario <= num(p.tope_auxilio_smmlv) * smmlv && diasBasico > 0) {
    auxilio = num(p.auxilio_transporte) * diasBasico / 30
    add({ tipo: 'DEVENGADO', codigo: 'AUXILIO_DE_TRANSPORTE', nombre: 'Auxilio de transporte', cantidad: diasBasico, valor: auxilio, salarial: false })
  }

  // 6) IBC: salarial + exceso no salarial sobre el 40 % (Ley 1393/2010), mínimo y tope
  const remuneracion = devSalarial + devNoSalarial
  const exceso40 = Math.max(0, devNoSalarial - remuneracion * num(p.pct_limite_no_salarial) / 100)
  if (exceso40 > 0) notas.push(`Pagos no salariales superan el ${num(p.pct_limite_no_salarial)} %: $${r0(exceso40).toLocaleString('es-CO')} se suman a la base de cotización (Ley 1393/2010).`)
  let ibc = (integral ? devSalarial * 0.7 : devSalarial) + exceso40
  const minimo = smmlv * diasContrato / 30
  if (ibc < minimo && diasContrato > 0) { notas.push('Base de cotización ajustada al salario mínimo proporcional a los días.'); ibc = minimo }
  ibc = Math.min(ibc, num(p.tope_ibc_smmlv) * smmlv)
  ibc = r0(ibc)

  // Segunda quincena: los aportes y la retención se calculan sobre el mes completo
  const mes = previo ? { ibc: ibc + num(previo.ibc) } : { ibc }

  // 7) Deducciones de ley
  const salud = r0(mes.ibc * num(p.pct_salud_empleado) / 100) - num(previo?.salud)
  const pension = r0(mes.ibc * num(p.pct_pension_empleado) / 100) - num(previo?.pension)
  const pctFsp = pctFondoSolidaridad(mes.ibc, smmlv)
  const fsp = r0(mes.ibc * pctFsp / 100) - num(previo?.fsp)
  add({ tipo: 'DEDUCCION', codigo: 'SALUD', nombre: 'Salud', porcentaje: num(p.pct_salud_empleado), base: ibc, valor: salud })
  add({ tipo: 'DEDUCCION', codigo: 'FONDO_PENSION', nombre: 'Pensión', porcentaje: num(p.pct_pension_empleado), base: ibc, valor: pension })
  if (fsp > 0) add({ tipo: 'DEDUCCION', codigo: 'FONDO_SOLIDARIDAD_PENSIONAL', nombre: 'Fondo de solidaridad pensional', porcentaje: pctFsp, base: ibc, valor: fsp })

  // Retención: mensual; en quincenal se hace en la segunda quincena con el mes completo
  const totalDevengado = devSalarial + devNoSalarial + r0(auxilio)
  const esPrimeraQuincena = periodo.periodicidad === 'QUINCENAL' && fecha(periodo.fecha_fin).getUTCDate() <= 15
  if (!esPrimeraQuincena) {
    const ret = retencionSalarios({
      ingresos: totalDevengado + num(previo?.devengado),
      aportesObligatorios: salud + pension + fsp + num(previo?.salud) + num(previo?.pension) + num(previo?.fsp),
      empleado, p,
    })
    const valorRet = Math.max(0, ret.valor - num(previo?.retencion))
    if (valorRet > 0) {
      add({ tipo: 'DEDUCCION', codigo: 'RETENCION_FUENTE', nombre: 'Retención en la fuente', base: ret.base, valor: valorRet })
      notas.push(`Retención: base depurada $${ret.base.toLocaleString('es-CO')} (${ret.base_uvt} UVT).`)
    }
  }
  deduccionesDeValor(novedades, prestamos, add)

  // 8) Aportes del empleador
  const exonerado = p.exonerado_114_1 && (salario + 0) < 10 * smmlv
  const ap = (codigo, nombre, pct) => add({ tipo: 'APORTE', codigo, nombre, porcentaje: pct, base: ibc, valor: r0(mes.ibc * pct / 100) - num(previo?.aportes?.[codigo]) })
  if (!exonerado) ap('APORTE_SALUD', 'Salud empleador', num(p.pct_salud_empleador))
  ap('APORTE_PENSION', 'Pensión empleador', num(p.pct_pension_empleador))
  const tarifaArl = num((p.tarifas_arl || {})[String(empleado.clase_riesgo_arl || 1)])
  ap('APORTE_ARL', `ARL clase ${empleado.clase_riesgo_arl || 1}`, tarifaArl)
  ap('APORTE_CCF', 'Caja de compensación', num(p.pct_ccf))
  if (!exonerado) { ap('APORTE_SENA', 'SENA', num(p.pct_sena)); ap('APORTE_ICBF', 'ICBF', num(p.pct_icbf)) }
  else notas.push('Exonerado de salud empleador, SENA e ICBF (art. 114-1 E.T.: persona jurídica y salario menor a 10 SMMLV).')

  // 9) Provisión de prestaciones sociales
  const basePrest = devSalarial + r0(auxilio)
  const baseVac = r0(basico) + conceptos.filter(c => c.subtipo === 'VACACION' || c.subtipo === 'LICENCIA_REMUNERADA').reduce((s, c) => s + c.valor, 0)
  if (!integral) {
    const ces = basePrest * num(p.pct_cesantias) / 100
    add({ tipo: 'PROVISION', codigo: 'PROVISION_CESANTIAS', nombre: 'Cesantías', porcentaje: num(p.pct_cesantias), base: r0(basePrest), valor: ces })
    add({ tipo: 'PROVISION', codigo: 'PROVISION_INT_CESANTIAS', nombre: 'Intereses sobre cesantías', porcentaje: num(p.pct_intereses_cesantias), base: r0(ces), valor: ces * num(p.pct_intereses_cesantias) / 100 })
    add({ tipo: 'PROVISION', codigo: 'PROVISION_PRIMA', nombre: 'Prima de servicios', porcentaje: num(p.pct_prima), base: r0(basePrest), valor: basePrest * num(p.pct_prima) / 100 })
  }
  add({ tipo: 'PROVISION', codigo: 'PROVISION_VACACIONES', nombre: 'Vacaciones', porcentaje: num(p.pct_vacaciones), base: baseVac, valor: baseVac * num(p.pct_vacaciones) / 100 })

  return cerrar({ conceptos, notas, dias: diasContrato, salario, ibc, p, clase: 'LABORAL', mesAcumulado: { ibc: mes.ibc } })
}

// Deducciones por valor: novedades y cuotas de préstamos
function deduccionesDeValor(novedades, prestamos, add) {
  for (const n of novedades.filter(x => VALORES[x.tipo]?.tipo === 'DEDUCCION')) {
    const v = VALORES[n.tipo]
    add({ tipo: 'DEDUCCION', codigo: v.codigo, nombre: n.descripcion || v.nombre, valor: num(n.valor), novedad_id: n.id, subtipo: n.tipo })
  }
  for (const pr of prestamos) {
    const cuota = Math.min(num(pr.valor_cuota), num(pr.saldo))
    if (cuota <= 0) continue
    const codigo = pr.tipo === 'LIBRANZA' ? 'LIBRANZA' : pr.tipo === 'EMBARGO' ? 'EMBARGO_FISCAL' : pr.tipo === 'ANTICIPO' ? 'ANTICIPO' : 'OTRA_DEDUCCION'
    add({ tipo: 'DEDUCCION', codigo, nombre: `${pr.descripcion || pr.tipo.toLowerCase()} (saldo $${r0(pr.saldo - cuota).toLocaleString('es-CO')})`, valor: cuota, prestamo_id: pr.id, subtipo: pr.tipo })
  }
}

function cerrar({ conceptos, notas, dias, salario, ibc, p, clase, mesAcumulado = null }) {
  const suma = t => conceptos.filter(c => c.tipo === t).reduce((s, c) => s + c.valor, 0)
  const devengado = suma('DEVENGADO'), deducciones = suma('DEDUCCION'), aportes = suma('APORTE'), provisiones = suma('PROVISION')
  const neto = devengado - deducciones
  if (neto < 0) notas.push('ATENCIÓN: las deducciones superan lo devengado; revise préstamos, embargos y descuentos.')
  return {
    clase, dias, salario_base: salario, ibc,
    total_devengado: devengado, total_deducciones: deducciones, neto_pagar: neto,
    total_aportes: aportes, total_provisiones: provisiones, costo_total: devengado + aportes + provisiones,
    conceptos, notas, mes_acumulado: mesAcumulado,
    parametros: { vigente_desde: iso(p.vigente_desde), smmlv: num(p.smmlv), auxilio_transporte: num(p.auxilio_transporte), uvt: num(p.uvt), horas_semanales: num(p.horas_semanales), pct_recargo_dominical: num(p.pct_recargo_dominical) },
  }
}
