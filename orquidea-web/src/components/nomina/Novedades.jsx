/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — novedades y descuentos                      ║
 * ║  Archivo         : components/nomina/Novedades.jsx                      ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { useEffect, useMemo, useState } from 'react'
import { Plus, ClipboardList, Trash2, HandCoins, Check } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import CurrencyInput from '../ui/CurrencyInput.jsx'
import { $, fFecha, errorDe, sinTildes, Chip, Modal } from './comun.jsx'

function SelectorEmpleado({ empleados, valor, onChange, soloLaboral }) {
  const [q, setQ] = useState('')
  const sel = empleados.find(e => e.id === valor)
  const lista = empleados.filter(e => e.contrato_id && (!soloLaboral || e.clase === 'LABORAL') && (!q || sinTildes(`${e.nombre} ${e.numero_documento}`).includes(sinTildes(q)))).slice(0, 40)
  if (sel) return <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}><b>{sel.nombre}</b><span className="nm-sub2">{sel.cargo}</span><button className="nm-b" style={{ padding: '4px 10px' }} onClick={() => onChange(null)}>Cambiar</button></div>
  return <div className="nm-f"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar persona"/><div className="nm-lista-sel">{lista.map(e => <div key={e.id} onClick={() => onChange(e.id)}>{e.nombre} <span className="nm-sub2">{e.cargo} · {e.tipo_contrato_nombre}</span></div>)}</div></div>
}

function NuevaNovedad({ cat, empleados, onClose, onListo }) {
  const hoy = new Date().toISOString().slice(0, 10)
  const [f, setF] = useState({ empleado_id: null, tipo: 'HORA_EXTRA_DIURNA', fecha_inicio: hoy, fecha_fin: hoy, cantidad: '', valor: '', descripcion: '' })
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const tipo = cat.novedades.find(n => n.codigo === f.tipo)
  const emp = empleados.find(e => e.id === f.empleado_id)
  const grupos = [...new Set(cat.novedades.map(n => n.grupo))]
  const guardar = async () => {
    try { const r = await api.post('/nomina/novedades', f); toast.success(r.data.mensaje); onListo() } catch (e) { toast.error(errorDe(e, 'No se pudo registrar')) }
  }
  return (
    <Modal titulo="Nueva novedad" icono={<ClipboardList size={20} color="#047857"/>} ancho={640} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={guardar}><Check size={15}/>Registrar</button></>}>
      <div className="nm-f"><label>Persona</label><SelectorEmpleado empleados={empleados} valor={f.empleado_id} onChange={v => set('empleado_id', v)}/></div>
      <div className="nm-f"><label>Novedad</label><select value={f.tipo} onChange={e => set('tipo', e.target.value)}>
        {grupos.map(g => <optgroup key={g} label={g}>{cat.novedades.filter(n => n.grupo === g).map(n => <option key={n.codigo} value={n.codigo}>{n.nombre}</option>)}</optgroup>)}</select></div>
      <div className="nm-row">
        <div className="nm-f"><label>{tipo?.unidad === 'DIAS' ? 'Desde' : 'Fecha'}</label><input type="date" value={f.fecha_inicio} onChange={e => { set('fecha_inicio', e.target.value); if (f.fecha_fin < e.target.value) set('fecha_fin', e.target.value) }}/></div>
        {tipo?.unidad === 'DIAS' && <div className="nm-f"><label>Hasta</label><input type="date" value={f.fecha_fin} min={f.fecha_inicio} onChange={e => set('fecha_fin', e.target.value)}/></div>}
        {tipo?.unidad !== 'VALOR' && <div className="nm-f"><label>{tipo?.unidad === 'HORAS' ? 'Horas' : 'Días'}</label><input type="number" step="0.5" min="0" value={f.cantidad} onChange={e => set('cantidad', e.target.value)}/></div>}
        {tipo?.unidad === 'VALOR' && <div className="nm-f"><label>Valor</label><CurrencyInput value={f.valor} onChange={v => set('valor', v)}/></div>}
      </div>
      <div className="nm-f"><label>Detalle (opcional)</label><input value={f.descripcion} onChange={e => set('descripcion', e.target.value)} placeholder="Ej.: servicio del sábado, incapacidad EPS n.º…"/></div>
      {tipo?.unidad === 'HORAS' && <div className="nm-nota">El porcentaje se toma de la ley vigente en esa fecha (dominical 90 % desde el 1-jul-2026; jornada nocturna desde las 7 p. m.; hora = salario ÷ 210 desde el 15-jul-2026).</div>}
      {f.tipo === 'INCAPACIDAD_COMUN' && <div className="nm-nota">Se paga al 66,67 % del salario y nunca menos del mínimo diario. Los 2 primeros días los asume la empresa; desde el 3.º se recobran a la EPS.</div>}
      {f.tipo === 'VACACION' && <div className="nm-nota">"Días" = días hábiles que se pagan; las fechas son los días calendario que el empleado no trabaja.</div>}
      {emp?.clase === 'SERVICIOS' && tipo?.grupo !== 'Pagos adicionales' && tipo?.grupo !== 'Descuentos' && <div className="nm-aviso" style={{ marginTop: 8 }}>Esta persona es personal de servicio: las horas extra, incapacidades y licencias solo aplican a empleados con contrato laboral.</div>}
    </Modal>
  )
}

function NuevoPrestamo({ empleados, onClose, onListo }) {
  const [f, setF] = useState({ empleado_id: null, tipo: 'PRESTAMO', descripcion: '', valor_total: '', valor_cuota: '', fecha_inicio: new Date().toISOString().slice(0, 10) })
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const guardar = async () => { try { const r = await api.post('/nomina/prestamos', f); toast.success(r.data.mensaje); onListo() } catch (e) { toast.error(errorDe(e, 'No se pudo registrar')) } }
  const cuotas = Number(f.valor_total) > 0 && Number(f.valor_cuota) > 0 ? Math.ceil(Number(f.valor_total) / Number(f.valor_cuota)) : null
  return (
    <Modal titulo="Préstamo o descuento por cuotas" icono={<HandCoins size={20} color="#047857"/>} ancho={600} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={guardar}><Check size={15}/>Registrar</button></>}>
      <div className="nm-f"><label>Persona</label><SelectorEmpleado empleados={empleados} valor={f.empleado_id} onChange={v => set('empleado_id', v)}/></div>
      <div className="nm-row">
        <div className="nm-f"><label>Tipo</label><select value={f.tipo} onChange={e => set('tipo', e.target.value)}><option value="PRESTAMO">Préstamo de la empresa</option><option value="LIBRANZA">Libranza</option><option value="EMBARGO">Embargo judicial</option><option value="ANTICIPO">Anticipo</option></select></div>
        <div className="nm-f"><label>Desde</label><input type="date" value={f.fecha_inicio} onChange={e => set('fecha_inicio', e.target.value)}/></div>
      </div>
      <div className="nm-row">
        <div className="nm-f"><label>Valor total</label><CurrencyInput value={f.valor_total} onChange={v => set('valor_total', v)}/></div>
        <div className="nm-f"><label>Descuento por cada pago</label><CurrencyInput value={f.valor_cuota} onChange={v => set('valor_cuota', v)}/></div>
      </div>
      <div className="nm-f"><label>Detalle</label><input value={f.descripcion} onChange={e => set('descripcion', e.target.value)} placeholder="Ej.: Préstamo para estudio, libranza Banco X, oficio juzgado n.º…"/></div>
      {cuotas && <div className="nm-nota">Se descontará en {cuotas} pago(s), hasta saldar.</div>}
    </Modal>
  )
}

export function Novedades({ cat, onCambio }) {
  const [lista, setLista] = useState(null)
  const [estado, setEstado] = useState('PENDIENTE')
  const [empleados, setEmpleados] = useState([])
  const [nueva, setNueva] = useState(false)
  const cargar = () => api.get('/nomina/novedades', { params: { estado } }).then(r => setLista(r.data.data)).catch(e => toast.error(errorDe(e, 'No se pudo cargar')))
  useEffect(() => { cargar() }, [estado])
  useEffect(() => { api.get('/nomina/empleados').then(r => setEmpleados(r.data.data)).catch(() => {}) }, [])
  const nombre = useMemo(() => Object.fromEntries(cat.novedades.map(n => [n.codigo, n])), [cat])
  const anular = async id => { if (!window.confirm('¿Anular esta novedad?')) return; try { const r = await api.delete(`/nomina/novedades/${id}`); toast.success(r.data.mensaje); cargar(); onCambio?.() } catch (e) { toast.error(errorDe(e, 'No se pudo anular')) } }
  const E = { PENDIENTE: ['#FFFBEB', '#B45309', 'Pendiente'], APLICADA: ['#ECFDF5', '#047857', 'Aplicada'], ANULADA: ['#F1F5F9', '#64748B', 'Anulada'] }
  return (
    <div>
      <div className="nm-bar">
        <div style={{ fontSize: 13, color: '#64748B', flex: 1, minWidth: 220 }}>Horas extra, recargos, incapacidades, licencias, vacaciones, comisiones y descuentos. Las pendientes entran en la próxima liquidación.</div>
        <div className="nm-f" style={{ margin: 0 }}><select value={estado} onChange={e => setEstado(e.target.value)}><option value="PENDIENTE">Pendientes</option><option value="APLICADA">Aplicadas</option><option value="TODAS">Todas</option></select></div>
        <button className="nm-b pri" onClick={() => setNueva(true)}><Plus size={15}/>Nueva novedad</button>
      </div>
      {!lista ? <div className="nm-vacio">Cargando…</div> : !lista.length ? <div className="nm-card"><div className="nm-vacio">No hay novedades {estado === 'PENDIENTE' ? 'pendientes' : ''}.</div></div> : (
        <div className="nm-card" style={{ overflowX: 'auto' }}>
          <table className="nm-t">
            <thead><tr><th>Persona</th><th>Novedad</th><th>Fecha</th><th className="n">Cantidad / valor</th><th>Estado</th><th></th></tr></thead>
            <tbody>{lista.map(n => <tr key={n.id}>
              <td><b>{n.empleado}</b><div className="nm-sub2">{n.creador ? `Registró ${n.creador}` : ''}</div></td>
              <td>{nombre[n.tipo]?.nombre || n.tipo}{n.descripcion ? <div className="nm-sub2">{n.descripcion}</div> : null}</td>
              <td>{fFecha(n.fecha_inicio)}{String(n.fecha_fin).slice(0, 10) !== String(n.fecha_inicio).slice(0, 10) ? ` – ${fFecha(n.fecha_fin)}` : ''}</td>
              <td className="n">{n.valor ? $(n.valor) : `${Number(n.cantidad)} ${nombre[n.tipo]?.unidad === 'HORAS' ? 'h' : 'días'}`}</td>
              <td><Chip bg={E[n.estado][0]} fg={E[n.estado][1]}>{E[n.estado][2]}</Chip></td>
              <td>{n.estado === 'PENDIENTE' && <button className="nm-b pel" style={{ padding: '5px 9px' }} onClick={() => anular(n.id)} title="Anular"><Trash2 size={13}/></button>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {nueva && <NuevaNovedad cat={cat} empleados={empleados} onClose={() => setNueva(false)} onListo={() => { setNueva(false); setEstado('PENDIENTE'); cargar(); onCambio?.() }}/>}
    </div>
  )
}

export function Prestamos({ onCambio }) {
  const [lista, setLista] = useState(null)
  const [empleados, setEmpleados] = useState([])
  const [nuevo, setNuevo] = useState(false)
  const [estado, setEstado] = useState('ACTIVO')
  const cargar = () => api.get('/nomina/prestamos', { params: { estado } }).then(r => setLista(r.data.data)).catch(e => toast.error(errorDe(e, 'No se pudo cargar')))
  useEffect(() => { cargar() }, [estado])
  useEffect(() => { api.get('/nomina/empleados').then(r => setEmpleados(r.data.data)).catch(() => {}) }, [])
  const anular = async id => { if (!window.confirm('¿Anular este descuento? Ya no se descontará en los próximos pagos.')) return; try { const r = await api.delete(`/nomina/prestamos/${id}`); toast.success(r.data.mensaje); cargar(); onCambio?.() } catch (e) { toast.error(errorDe(e, 'No se pudo anular')) } }
  const T = { PRESTAMO: 'Préstamo', LIBRANZA: 'Libranza', EMBARGO: 'Embargo', ANTICIPO: 'Anticipo' }
  return (
    <div>
      <div className="nm-bar">
        <div style={{ fontSize: 13, color: '#64748B', flex: 1, minWidth: 220 }}>Préstamos, libranzas, embargos y anticipos: se descuenta la cuota en cada pago hasta saldar.</div>
        <div className="nm-f" style={{ margin: 0 }}><select value={estado} onChange={e => setEstado(e.target.value)}><option value="ACTIVO">Activos</option><option value="TODOS">Todos</option></select></div>
        <button className="nm-b pri" onClick={() => setNuevo(true)}><Plus size={15}/>Nuevo descuento</button>
      </div>
      {!lista ? <div className="nm-vacio">Cargando…</div> : !lista.length ? <div className="nm-card"><div className="nm-vacio">No hay descuentos {estado === 'ACTIVO' ? 'activos' : ''}.</div></div> : (
        <div className="nm-card" style={{ overflowX: 'auto' }}>
          <table className="nm-t">
            <thead><tr><th>Persona</th><th>Tipo</th><th className="n">Total</th><th className="n">Cuota</th><th className="n">Saldo</th><th>Estado</th><th></th></tr></thead>
            <tbody>{lista.map(p => <tr key={p.id}>
              <td><b>{p.empleado}</b>{p.descripcion && <div className="nm-sub2">{p.descripcion}</div>}</td>
              <td>{T[p.tipo]}</td><td className="n">{$(p.valor_total)}</td><td className="n">{$(p.valor_cuota)}</td><td className="n"><b>{$(p.saldo)}</b></td>
              <td><Chip bg={p.estado === 'ACTIVO' ? '#FFFBEB' : p.estado === 'PAGADO' ? '#ECFDF5' : '#F1F5F9'} fg={p.estado === 'ACTIVO' ? '#B45309' : p.estado === 'PAGADO' ? '#047857' : '#64748B'}>{p.estado === 'ACTIVO' ? 'Activo' : p.estado === 'PAGADO' ? 'Saldado' : 'Anulado'}</Chip></td>
              <td>{p.estado === 'ACTIVO' && <button className="nm-b pel" style={{ padding: '5px 9px' }} onClick={() => anular(p.id)} title="Anular"><Trash2 size={13}/></button>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {nuevo && <NuevoPrestamo empleados={empleados} onClose={() => setNuevo(false)} onListo={() => { setNuevo(false); cargar(); onCambio?.() }}/>}
    </div>
  )
}
