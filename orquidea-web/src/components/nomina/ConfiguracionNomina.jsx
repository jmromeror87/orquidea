/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — configuración                               ║
 * ║  Archivo         : components/nomina/ConfiguracionNomina.jsx            ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Parámetros legales por vigencia (SMMLV, auxilio, UVT, jornada, recargos…),
 * tipos de contrato y mapa de cuentas contables. Nada legal queda fijo en el
 * código: cada año (o cada cambio de ley) se agrega una vigencia nueva.
 */
import { useEffect, useState } from 'react'
import { Plus, Pencil, Scale, FileSignature, BookOpen, Check } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import CurrencyInput from '../ui/CurrencyInput.jsx'
import { $, fFecha, errorDe, Chip, Modal } from './comun.jsx'

const CAMPOS_PCT = [
  ['horas_semanales', 'Jornada semanal (horas)'], ['pct_recargo_dominical', 'Recargo dominical/festivo %'], ['pct_recargo_nocturno', 'Recargo nocturno %'],
  ['pct_hora_extra_diurna', 'Hora extra diurna %'], ['pct_hora_extra_nocturna', 'Hora extra nocturna %'],
  ['pct_salud_empleado', 'Salud empleado %'], ['pct_pension_empleado', 'Pensión empleado %'], ['pct_salud_empleador', 'Salud empleador %'], ['pct_pension_empleador', 'Pensión empleador %'],
  ['pct_ccf', 'Caja de compensación %'], ['pct_sena', 'SENA %'], ['pct_icbf', 'ICBF %'],
  ['pct_cesantias', 'Cesantías %'], ['pct_intereses_cesantias', 'Intereses cesantías % anual'], ['pct_prima', 'Prima %'], ['pct_vacaciones', 'Vacaciones %'],
  ['tope_ibc_smmlv', 'Tope de cotización (SMMLV)'], ['pct_limite_no_salarial', 'Límite pagos no salariales %'],
]

function EditarParametros({ base, onClose, onListo }) {
  const [f, setF] = useState(() => ({ ...base, vigente_desde: base?.nuevo ? '' : String(base.vigente_desde).slice(0, 10) }))
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const guardar = async () => { try { const r = await api.post('/nomina/parametros', f); toast.success(r.data.mensaje); onListo() } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')) } }
  return (
    <Modal titulo={base?.nuevo ? 'Nueva vigencia de parámetros' : `Parámetros desde el ${fFecha(base.vigente_desde)}`} icono={<Scale size={20} color="#047857"/>} ancho={820} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={guardar}><Check size={15}/>Guardar</button></>}>
      <div className="nm-row">
        <div className="nm-f"><label>Rigen desde</label><input type="date" value={f.vigente_desde} onChange={e => set('vigente_desde', e.target.value)} disabled={!base?.nuevo}/></div>
        <div className="nm-f" style={{ flex: 2 }}><label>Descripción (decreto, ley…)</label><input value={f.descripcion || ''} onChange={e => set('descripcion', e.target.value)}/></div>
      </div>
      <div className="nm-row">
        <div className="nm-f"><label>Salario mínimo (SMMLV)</label><CurrencyInput value={f.smmlv} onChange={v => set('smmlv', v)}/></div>
        <div className="nm-f"><label>Auxilio de transporte</label><CurrencyInput value={f.auxilio_transporte} onChange={v => set('auxilio_transporte', v)}/></div>
        <div className="nm-f"><label>UVT</label><CurrencyInput value={f.uvt} onChange={v => set('uvt', v)}/></div>
      </div>
      <div className="nm-row" style={{ flexWrap: 'wrap' }}>{CAMPOS_PCT.map(([k, l]) => <div key={k} className="nm-f" style={{ flex: '1 1 160px' }}><label>{l}</label><input type="number" step="0.01" value={f[k] ?? ''} onChange={e => set(k, e.target.value)}/></div>)}</div>
      <label className="nm-chk"><input type="checkbox" checked={!!f.exonerado_114_1} onChange={e => set('exonerado_114_1', e.target.checked)}/>Exonerada de salud empleador, SENA e ICBF (art. 114-1 E.T.: persona jurídica, trabajadores con menos de 10 SMMLV)</label>
      <div className="nm-nota">La liquidación usa la vigencia más reciente cuya fecha de inicio sea anterior o igual a la fecha trabajada. Las horas extra y recargos usan la vigencia de su propia fecha.</div>
    </Modal>
  )
}

function EditarTipo({ base, onClose, onListo }) {
  const [f, setF] = useState(base || { nombre: '', clase: 'SERVICIOS', modalidad_pago: 'HONORARIO_FIJO', retencion_pct: 0, retencion_base_uvt: 4, activo: true })
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const guardar = async () => { try { const r = base?.id ? await api.put(`/nomina/tipos-contrato/${base.id}`, f) : await api.post('/nomina/tipos-contrato', f); toast.success(r.data.mensaje); onListo() } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')) } }
  return (
    <Modal titulo={base?.id ? `Tipo de contrato: ${base.nombre}` : 'Nuevo tipo de contrato'} icono={<FileSignature size={20} color="#047857"/>} ancho={620} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={guardar}><Check size={15}/>Guardar</button></>}>
      <div className="nm-row">
        <div className="nm-f"><label>Nombre</label><input value={f.nombre} onChange={e => set('nombre', e.target.value)}/></div>
        <div className="nm-f"><label>Clase</label><select value={f.clase} onChange={e => set('clase', e.target.value)} disabled={!!base?.id}><option value="LABORAL">Laboral (empleado)</option><option value="SERVICIOS">Servicios (contratista)</option></select></div>
      </div>
      {f.clase === 'SERVICIOS' && <><div className="nm-row">
        <div className="nm-f"><label>Cómo se paga</label><select value={f.modalidad_pago} onChange={e => set('modalidad_pago', e.target.value)}><option value="POR_SERVICIO">Por cada turno en servicios funerarios</option><option value="HONORARIO_FIJO">Valor fijo por periodo</option></select></div>
        <div className="nm-f"><label>Retención en la fuente %</label><input type="number" step="0.1" value={f.retencion_pct} onChange={e => set('retencion_pct', e.target.value)}/></div>
        <div className="nm-f"><label>Base mínima (UVT)</label><input type="number" step="0.5" value={f.retencion_base_uvt} onChange={e => set('retencion_base_uvt', e.target.value)}/></div>
      </div><div className="nm-nota">Servicios: 4 % (declarante) o 6 % (no declarante) desde 4 UVT; honorarios: 10 % u 11 %. Confírmelo con el contador.</div></>}
      <div className="nm-f" style={{ marginTop: 10 }}><label>Descripción</label><input value={f.descripcion || ''} onChange={e => set('descripcion', e.target.value)}/></div>
      <label className="nm-chk"><input type="checkbox" checked={f.activo !== false} onChange={e => set('activo', e.target.checked)}/>Activo</label>
    </Modal>
  )
}

function CuentaInput({ fila, onGuardada }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState([])
  const [editando, setEditando] = useState(false)
  useEffect(() => {
    if (!editando || q.trim().length < 2) { setRes([]); return }
    const t = setTimeout(() => api.get('/contabilidad/puc/select', { params: { q } }).then(r => setRes(r.data.data || [])).catch(() => {}), 250)
    return () => clearTimeout(t)
  }, [q, editando])
  const elegir = async codigo => { try { const r = await api.put(`/nomina/cuentas/${fila.clave}`, { cuenta_codigo: codigo }); toast.success(r.data.mensaje); setEditando(false); onGuardada() } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')) } }
  if (!editando) return <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>{fila.cuenta_codigo ? <><b>{fila.cuenta_codigo}</b> <span className="nm-sub2">{fila.cuenta_nombre}</span>{fila.origen === 'PUC_COMPLEMENTARIO' && <Chip bg="#FFFBEB" fg="#B45309">Por validar</Chip>}</> : <Chip bg="#FEF2F2" fg="#B91C1C">Sin cuenta</Chip>}<button className="nm-b" style={{ padding: '3px 8px' }} onClick={() => setEditando(true)}><Pencil size={12}/></button></span>
  return <div style={{ position: 'relative' }}><div className="nm-f" style={{ margin: 0 }}><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Código o nombre de la cuenta"/></div>
    {res.length > 0 && <div className="nm-lista-sel" style={{ position: 'absolute', zIndex: 5, background: '#fff', width: '100%' }}>{res.map(c => <div key={c.codigo} onClick={() => elegir(c.codigo)}><b>{c.codigo}</b> {c.nombre}</div>)}</div>}
    <button className="nm-b" style={{ marginTop: 4, padding: '3px 8px' }} onClick={() => setEditando(false)}>Cancelar</button></div>
}

export default function ConfiguracionNomina({ cat, recargar }) {
  const [vista, setVista] = useState('parametros')
  const [editP, setEditP] = useState(null)
  const [editT, setEditT] = useState(null)
  return (
    <div>
      <div className="nm-bar">
        {[['parametros', 'Parámetros legales', Scale], ['tipos', 'Tipos de contrato', FileSignature], ['cuentas', 'Cuentas contables', BookOpen]].map(([k, l, I]) =>
          <button key={k} className={`nm-b${vista === k ? ' pri' : ''}`} onClick={() => setVista(k)}><I size={14}/>{l}</button>)}
      </div>
      {vista === 'parametros' && <>
        <div className="nm-bar"><div style={{ flex: 1, fontSize: 13, color: '#64748B' }}>Vigente hoy: <b>desde {fFecha(cat.vigente?.vigente_desde)}</b> · SMMLV {$(cat.vigente?.smmlv)} · auxilio {$(cat.vigente?.auxilio_transporte)} · UVT {$(cat.vigente?.uvt)} · {Number(cat.vigente?.horas_semanales)} h semanales · dominical {Number(cat.vigente?.pct_recargo_dominical)} %</div>
          <button className="nm-b pri" onClick={() => setEditP({ ...(cat.vigente || {}), nuevo: true, descripcion: '' })}><Plus size={15}/>Nueva vigencia</button></div>
        <div className="nm-card" style={{ overflowX: 'auto' }}><table className="nm-t">
          <thead><tr><th>Desde</th><th>Descripción</th><th className="n">SMMLV</th><th className="n">Auxilio</th><th className="n">UVT</th><th className="n">Jornada</th><th className="n">Dominical</th><th></th></tr></thead>
          <tbody>{cat.parametros.map(p => <tr key={p.id} className="clic" onClick={() => setEditP(p)}><td><b>{fFecha(p.vigente_desde)}</b></td><td>{p.descripcion}</td><td className="n">{$(p.smmlv)}</td><td className="n">{$(p.auxilio_transporte)}</td><td className="n">{$(p.uvt)}</td><td className="n">{Number(p.horas_semanales)} h</td><td className="n">{Number(p.pct_recargo_dominical)} %</td><td><Pencil size={14} color="#94A3B8"/></td></tr>)}</tbody>
        </table></div></>}
      {vista === 'tipos' && <>
        <div className="nm-bar"><div style={{ flex: 1, fontSize: 13, color: '#64748B' }}>Los contratos laborales llevan seguridad social, prestaciones y nómina electrónica; los de servicios, solo el pago y su retención.</div><button className="nm-b pri" onClick={() => setEditT({})}><Plus size={15}/>Nuevo tipo</button></div>
        <div className="nm-card" style={{ overflowX: 'auto' }}><table className="nm-t">
          <thead><tr><th>Tipo</th><th>Clase</th><th>Pago</th><th className="n">Retención</th><th>Estado</th><th></th></tr></thead>
          <tbody>{cat.tipos_contrato.map(t => <tr key={t.id} className="clic" onClick={() => setEditT(t)}><td><b>{t.nombre}</b>{t.descripcion && <div className="nm-sub2">{t.descripcion}</div>}</td>
            <td><Chip bg={t.clase === 'LABORAL' ? '#ECFDF5' : '#FFF7ED'} fg={t.clase === 'LABORAL' ? '#047857' : '#C2410C'}>{t.clase === 'LABORAL' ? 'Laboral' : 'Servicios'}</Chip></td>
            <td>{t.modalidad_pago === 'SALARIO' ? 'Salario' : t.modalidad_pago === 'POR_SERVICIO' ? 'Por turno de servicio' : 'Valor fijo'}</td>
            <td className="n">{t.clase === 'SERVICIOS' ? `${Number(t.retencion_pct)} %` : 'Por salarios'}</td>
            <td>{t.activo ? 'Activo' : 'Inactivo'}</td><td><Pencil size={14} color="#94A3B8"/></td></tr>)}</tbody>
        </table></div></>}
      {vista === 'cuentas' && <>
        <div className="nm-aviso" style={{ marginBottom: 12 }}>Las cuentas marcadas <b>Por validar</b> se crearon para la nómina porque no existían en el plan de cuentas de TNS: revíselas con el contador antes de aprobar la primera nómina real.</div>
        <div className="nm-card" style={{ overflowX: 'auto' }}><table className="nm-t">
          <thead><tr><th>Concepto</th><th>Grupo</th><th>Cuenta</th></tr></thead>
          <tbody>{cat.cuentas.map(c => <tr key={c.clave}><td>{c.nombre}</td><td><Chip bg={c.grupo === 'GASTO' ? '#EEF2FF' : '#FDF4FF'} fg={c.grupo === 'GASTO' ? '#4338CA' : '#A21CAF'}>{c.grupo === 'GASTO' ? 'Gasto' : 'Pasivo'}</Chip></td><td><CuentaInput fila={c} onGuardada={recargar}/></td></tr>)}</tbody>
        </table></div></>}
      {editP && <EditarParametros base={editP} onClose={() => setEditP(null)} onListo={() => { setEditP(null); recargar() }}/>}
      {editT && <EditarTipo base={editT.id ? editT : null} onClose={() => setEditT(null)} onListo={() => { setEditT(null); recargar() }}/>}
    </div>
  )
}
