/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — periodos de pago                            ║
 * ║  Archivo         : components/nomina/Periodos.jsx                       ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { Fragment, useEffect, useState } from 'react'
import { Plus, Calculator, CheckCircle2, RotateCcw, Banknote, Trash2, FileText, ChevronDown, ChevronRight, CalendarRange, Info } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import { abrirDesprendibles } from '../../utils/desprendibleNomina.js'
import { $, n0, fFecha, errorDe, Chip, Modal, ESTADO_PERIODO, TIPO_CONCEPTO } from './comun.jsx'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const p2 = n => String(n).padStart(2, '0')
const ultimo = (a, m) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate()

function NuevoPeriodo({ onClose, onCreado }) {
  const hoy = new Date()
  const [f, setF] = useState({ periodicidad: 'MENSUAL', anio: hoy.getFullYear(), mes: hoy.getMonth(), quincena: hoy.getDate() <= 15 ? 1 : 2, fecha_pago: '' })
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const u = ultimo(f.anio, f.mes)
  const ini = `${f.anio}-${p2(f.mes + 1)}-${f.periodicidad === 'QUINCENAL' && f.quincena === 2 ? '16' : '01'}`
  const fin = `${f.anio}-${p2(f.mes + 1)}-${f.periodicidad === 'QUINCENAL' && f.quincena === 1 ? '15' : p2(u)}`
  const crear = async () => {
    try { const r = await api.post('/nomina/periodos', { periodicidad: f.periodicidad, fecha_inicio: ini, fecha_fin: fin, fecha_pago: f.fecha_pago || fin }); toast.success(r.data.mensaje); onCreado(r.data.data) }
    catch (e) { toast.error(errorDe(e, 'No se pudo crear el periodo')) }
  }
  return (
    <Modal titulo="Nuevo periodo de pago" icono={<CalendarRange size={20} color="#047857"/>} ancho={520} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={crear}>Crear periodo</button></>}>
      <div className="nm-row">
        <div className="nm-f"><label>Periodicidad</label><select value={f.periodicidad} onChange={e => set('periodicidad', e.target.value)}><option value="MENSUAL">Mensual</option><option value="QUINCENAL">Quincenal</option></select></div>
        <div className="nm-f"><label>Mes</label><select value={f.mes} onChange={e => set('mes', +e.target.value)}>{MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></div>
        <div className="nm-f"><label>Año</label><input type="number" value={f.anio} onChange={e => set('anio', +e.target.value)}/></div>
      </div>
      {f.periodicidad === 'QUINCENAL' && <div className="nm-row"><div className="nm-f"><label>Quincena</label><select value={f.quincena} onChange={e => set('quincena', +e.target.value)}><option value={1}>Primera (1 al 15)</option><option value={2}>Segunda (16 al {u})</option></select></div></div>}
      <div className="nm-f"><label>Fecha de pago (opcional)</label><input type="date" value={f.fecha_pago} onChange={e => set('fecha_pago', e.target.value)}/></div>
      <div className="nm-nota">Se liquidarán los contratos <b>{f.periodicidad === 'MENSUAL' ? 'mensuales' : 'quincenales'}</b> vigentes del <b>{fFecha(ini)}</b> al <b>{fFecha(fin)}</b>.
        {f.periodicidad === 'QUINCENAL' && ' La retención en la fuente y el fondo de solidaridad se calculan en la segunda quincena con el mes completo.'}</div>
    </Modal>
  )
}

function Pagar({ periodo, cuentas, onClose, onPagado }) {
  const [cuenta, setCuenta] = useState(cuentas[0]?.cuenta_contable_codigo || '')
  const [fecha, setFecha] = useState(String(periodo.fecha_pago || new Date().toISOString()).slice(0, 10))
  const [enviando, setEnviando] = useState(false)
  const pagar = async () => {
    setEnviando(true)
    try { const r = await api.post(`/nomina/periodos/${periodo.id}/pagar`, { cuenta_codigo: cuenta, fecha }); toast.success(r.data.mensaje); onPagado() }
    catch (e) { toast.error(errorDe(e, 'No se pudo registrar el pago')) } finally { setEnviando(false) }
  }
  return (
    <Modal titulo={`Pagar nómina ${periodo.numero}`} icono={<Banknote size={20} color="#047857"/>} ancho={480} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={pagar} disabled={enviando || !cuenta}>{enviando ? 'Registrando…' : `Pagar ${$(periodo.neto)}`}</button></>}>
      <div className="nm-f"><label>¿De dónde sale la plata?</label>
        <select value={cuenta} onChange={e => setCuenta(e.target.value)}>{cuentas.map(c => <option key={c.id} value={c.cuenta_contable_codigo}>{c.nombre}{c.banco ? ` · ${c.banco}` : ''}</option>)}</select></div>
      <div className="nm-f"><label>Fecha del pago</label><input type="date" value={fecha} onChange={e => setFecha(e.target.value)}/></div>
      <div className="nm-nota">Se genera un comprobante de egreso: <b>salarios por pagar</b> (y cuentas por pagar del personal de servicio) contra la cuenta elegida, una línea por persona.</div>
    </Modal>
  )
}

function DetallePeriodo({ id, cat, onClose, onCambio }) {
  const [p, setP] = useState(null)
  const [abiertos, setAbiertos] = useState({})
  const [trabajando, setTrabajando] = useState('')
  const [pagar, setPagar] = useState(false)
  const cargar = () => api.get(`/nomina/periodos/${id}`).then(r => setP(r.data.data)).catch(e => toast.error(errorDe(e, 'No se pudo cargar el periodo')))
  useEffect(() => { cargar() }, [id])
  const accion = async (ruta, txt, body) => {
    setTrabajando(ruta)
    try { const r = await api.post(`/nomina/periodos/${id}/${ruta}`, body || {}); toast.success(r.data.mensaje); await cargar(); onCambio() }
    catch (e) { toast.error(errorDe(e, txt)) } finally { setTrabajando('') }
  }
  const eliminar = async () => {
    if (!window.confirm('¿Eliminar este periodo? Las novedades vuelven a quedar pendientes.')) return
    try { const r = await api.delete(`/nomina/periodos/${id}`); toast.success(r.data.mensaje); onCambio(); onClose() } catch (e) { toast.error(errorDe(e, 'No se pudo eliminar')) }
  }
  const desprendibles = async (ids) => {
    try { const datos = await Promise.all(ids.map(x => api.get(`/nomina/liquidaciones/${x}/desprendible`).then(r => r.data.data))); await abrirDesprendibles(datos, ids.length > 1 ? `Desprendibles ${p.numero}` : undefined) }
    catch (e) { toast.error(errorDe(e, 'No se pudo generar el desprendible')) }
  }
  if (!p) return <Modal titulo="Cargando…" onClose={onClose} ancho={1100}><div className="nm-vacio">Cargando…</div></Modal>
  const E = ESTADO_PERIODO[p.estado]
  const tot = k => p.liquidaciones.reduce((s, l) => s + Number(l[k] || 0), 0)
  const neto = tot('neto_pagar')
  return (
    <Modal titulo={`Nómina ${p.numero}`} icono={<CalendarRange size={20} color="#047857"/>} ancho={1150} onClose={onClose}
      pie={<>
        {p.estado === 'BORRADOR' && <button className="nm-b pel" onClick={eliminar}><Trash2 size={14}/>Eliminar</button>}
        <div style={{ flex: 1 }}/>
        {p.liquidaciones.length > 0 && <button className="nm-b" onClick={() => desprendibles(p.liquidaciones.map(l => l.id))}><FileText size={14}/>Desprendibles</button>}
        {p.estado === 'BORRADOR' && <button className="nm-b" disabled={!!trabajando} onClick={() => accion('liquidar', 'No se pudo liquidar')}><Calculator size={14}/>{trabajando === 'liquidar' ? 'Liquidando…' : p.liquidaciones.length ? 'Volver a liquidar' : 'Liquidar'}</button>}
        {p.estado === 'BORRADOR' && p.liquidaciones.length > 0 && <button className="nm-b azul" disabled={!!trabajando} onClick={() => window.confirm('¿Aprobar la nómina? Se contabiliza (causación) y ya no se puede cambiar sin reabrirla.') && accion('aprobar', 'No se pudo aprobar')}><CheckCircle2 size={14}/>Aprobar y contabilizar</button>}
        {p.estado === 'APROBADO' && <button className="nm-b" disabled={!!trabajando} onClick={() => { const m = window.prompt('¿Por qué se reabre? (se reversa la contabilización)'); if (m !== null) accion('reabrir', 'No se pudo reabrir', { motivo: m }) }}><RotateCcw size={14}/>Reabrir</button>}
        {p.estado === 'APROBADO' && <button className="nm-b pri" onClick={() => setPagar(true)}><Banknote size={14}/>Registrar pago</button>}
      </>}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <Chip bg={E.bg} fg={E.fg}>{E.label}</Chip>
        <span style={{ fontSize: 13, color: '#475569' }}>{p.periodicidad === 'MENSUAL' ? 'Mensual' : 'Quincenal'} · {fFecha(p.fecha_inicio)} al {fFecha(p.fecha_fin)}{p.fecha_pago ? ` · pago ${fFecha(p.fecha_pago)}` : ''}</span>
        {p.comprobante_causacion && <Chip bg="#EEF2FF" fg="#4338CA">Causación {p.comprobante_causacion}</Chip>}
        {p.comprobante_pago && <Chip bg="#ECFDF5" fg="#047857">Pago {p.comprobante_pago}</Chip>}
      </div>
      {p.liquidaciones.length > 0 && <div className="nm-kpis">
        <div className="nm-kpi"><div className="nm-kpi-l">Personas</div><div className="nm-kpi-v">{p.liquidaciones.length}</div><div className="nm-kpi-s">{p.liquidaciones.filter(l => l.clase === 'LABORAL').length} empleados · {p.liquidaciones.filter(l => l.clase === 'SERVICIOS').length} servicios</div></div>
        <div className="nm-kpi" style={{ '--k': '#047857' }}><div className="nm-kpi-l">Devengado</div><div className="nm-kpi-v">{$(tot('total_devengado'))}</div></div>
        <div className="nm-kpi" style={{ '--k': '#B91C1C' }}><div className="nm-kpi-l">Deducciones</div><div className="nm-kpi-v">{$(tot('total_deducciones'))}</div></div>
        <div className="nm-kpi" style={{ '--k': '#0369A1' }}><div className="nm-kpi-l">Neto a pagar</div><div className="nm-kpi-v">{$(neto)}</div></div>
        <div className="nm-kpi" style={{ '--k': '#7C3AED' }}><div className="nm-kpi-l">Costo total empresa</div><div className="nm-kpi-v">{$(tot('costo_total'))}</div><div className="nm-kpi-s">Aportes {$(tot('total_aportes'))} · provisiones {$(tot('total_provisiones'))}</div></div>
      </div>}
      {!p.liquidaciones.length ? <div className="nm-vacio">Todavía no se ha liquidado. Registre las novedades del periodo (horas extra, incapacidades, comisiones…) y presione <b>Liquidar</b>.</div> : (
        <div className="nm-card" style={{ overflowX: 'auto' }}>
          <table className="nm-t">
            <thead><tr><th></th><th>Persona</th><th className="nm-oculta-movil">Contrato</th><th className="n">Días</th><th className="n">Devengado</th><th className="n">Deducciones</th><th className="n">Neto</th><th className="n nm-oculta-movil">Costo empresa</th><th></th></tr></thead>
            <tbody>{p.liquidaciones.map(l => (
              <Fragment key={l.id}>
                <tr className="clic" onClick={() => setAbiertos(a => ({ ...a, [l.id]: !a[l.id] }))}>
                  <td style={{ width: 20 }}>{abiertos[l.id] ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}</td>
                  <td><b>{l.empleado}</b><div className="nm-sub2">{l.cargo}{l.notas?.length ? ` · ${l.notas.length} nota(s)` : ''}</div></td>
                  <td className="nm-oculta-movil"><Chip bg={l.clase === 'LABORAL' ? '#ECFDF5' : '#FFF7ED'} fg={l.clase === 'LABORAL' ? '#047857' : '#C2410C'}>{l.tipo_contrato}</Chip></td>
                  <td className="n">{Number(l.dias)}</td>
                  <td className="n">{$(l.total_devengado)}</td>
                  <td className="n" style={{ color: '#B91C1C' }}>{$(l.total_deducciones)}</td>
                  <td className="n"><b>{$(l.neto_pagar)}</b></td>
                  <td className="n nm-oculta-movil">{$(l.costo_total)}</td>
                  <td><button className="nm-b" style={{ padding: '5px 9px' }} onClick={e => { e.stopPropagation(); desprendibles([l.id]) }} title="Desprendible"><FileText size={13}/></button></td>
                </tr>
                {abiertos[l.id] && <tr><td colSpan={9} style={{ background: '#FAFBFF', padding: '10px 14px 14px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 14 }}>
                    {Object.entries(TIPO_CONCEPTO).map(([t, meta]) => {
                      const cs = l.conceptos.filter(c => c.tipo === t)
                      if (!cs.length) return null
                      return <div key={t}><div style={{ fontSize: 11, fontWeight: 900, color: meta.fg, textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 5 }}>{meta.label}</div>
                        {cs.map(c => <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, padding: '3px 0', borderBottom: '1px solid #F1F2F8' }}>
                          <span>{c.nombre}{c.cantidad ? <span className="nm-sub2"> · {Number(c.cantidad)} {/^HORA_/.test(c.codigo) ? 'h' : 'd'}</span> : null}{c.porcentaje ? <span className="nm-sub2"> · {Number(c.porcentaje)} %</span> : null}{c.salarial === false && t === 'DEVENGADO' ? <span className="nm-sub2"> · no salarial</span> : null}</span>
                          <b style={{ fontVariantNumeric: 'tabular-nums' }}>{$(c.valor)}</b></div>)}
                      </div>
                    })}
                  </div>
                  {l.notas?.length > 0 && <div className="nm-nota" style={{ marginTop: 10 }}><Info size={13} style={{ verticalAlign: -2 }}/> {l.notas.join(' · ')}</div>}
                  {l.clase === 'LABORAL' && <div className="nm-sub2" style={{ marginTop: 6 }}>Base de cotización (IBC) {$(l.ibc)} · parámetros vigentes desde {fFecha(l.parametros?.vigente_desde)}</div>}
                </td></tr>}
              </Fragment>
            ))}</tbody>
          </table>
        </div>
      )}
      {pagar && <Pagar periodo={{ ...p, neto }} cuentas={cat.cuentas_pago} onClose={() => setPagar(false)} onPagado={() => { setPagar(false); cargar(); onCambio() }}/>}
    </Modal>
  )
}

export default function Periodos({ cat, onCambio }) {
  const [lista, setLista] = useState(null)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState(null)
  const cargar = () => api.get('/nomina/periodos').then(r => setLista(r.data.data)).catch(e => toast.error(errorDe(e, 'No se pudieron cargar los periodos')))
  useEffect(() => { cargar() }, [])
  const cambio = () => { cargar(); onCambio?.() }
  return (
    <div>
      <div className="nm-bar">
        <div style={{ fontSize: 13, color: '#64748B', flex: 1, minWidth: 220 }}>Cada periodo se liquida, se aprueba (queda contabilizado) y se paga. Mientras esté en borrador se puede volver a liquidar.</div>
        <button className="nm-b pri" onClick={() => setNuevo(true)}><Plus size={15}/>Nuevo periodo</button>
      </div>
      {!lista ? <div className="nm-vacio">Cargando…</div> : !lista.length ? <div className="nm-card"><div className="nm-vacio">No hay periodos. Cree el primero con <b>Nuevo periodo</b>.</div></div> : (
        <div className="nm-card" style={{ overflowX: 'auto' }}>
          <table className="nm-t">
            <thead><tr><th>Periodo</th><th>Fechas</th><th>Estado</th><th className="n">Personas</th><th className="n">Neto</th><th className="n nm-oculta-movil">Costo empresa</th><th className="nm-oculta-movil">Contabilidad</th></tr></thead>
            <tbody>{lista.map(p => { const E = ESTADO_PERIODO[p.estado]; return (
              <tr key={p.id} className="clic" onClick={() => setAbierto(p.id)}>
                <td><b>{p.numero}</b><div className="nm-sub2">{p.periodicidad === 'MENSUAL' ? 'Mensual' : 'Quincenal'}</div></td>
                <td>{fFecha(p.fecha_inicio)} – {fFecha(p.fecha_fin)}</td>
                <td><Chip bg={E.bg} fg={E.fg}>{E.label}</Chip></td>
                <td className="n">{n0(p.personas)}</td>
                <td className="n"><b>{$(p.neto)}</b></td>
                <td className="n nm-oculta-movil">{$(p.costo)}</td>
                <td className="nm-oculta-movil"><span className="nm-sub2">{[p.comprobante_causacion, p.comprobante_pago].filter(Boolean).join(' · ') || '—'}</span></td>
              </tr>) })}</tbody>
          </table>
        </div>
      )}
      {nuevo && <NuevoPeriodo onClose={() => setNuevo(false)} onCreado={p => { setNuevo(false); cambio(); setAbierto(p.id) }}/>}
      {abierto && <DetallePeriodo id={abierto} cat={cat} onClose={() => setAbierto(null)} onCambio={cambio}/>}
    </div>
  )
}
