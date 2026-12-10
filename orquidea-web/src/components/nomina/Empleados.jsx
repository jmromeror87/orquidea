/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — empleados y personal de servicio            ║
 * ║  Archivo         : components/nomina/Empleados.jsx                      ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { useEffect, useMemo, useState } from 'react'
import { Search, UserPlus, Users, Briefcase, Download, Pencil, XCircle, Check } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import CurrencyInput from '../ui/CurrencyInput.jsx'
import { $, fFecha, errorDe, sinTildes, Chip, Modal } from './comun.jsx'

const vacioContrato = () => ({ tipo_contrato: 'INDEFINIDO', cargo: '', salario_base: '', fecha_inicio: new Date().toISOString().slice(0, 10), fecha_fin: '', periodicidad: 'MENSUAL', auxilio_transporte: true, salario_integral: false, jornada: 'COMPLETA' })

function CamposContrato({ c, set, tipos }) {
  const t = tipos.find(x => x.codigo === c.tipo_contrato || x.id === c.tipo_contrato_id)
  return (
    <>
      <div className="nm-row">
        <div className="nm-f"><label>Tipo de contrato</label>
          <select value={t?.codigo || ''} onChange={e => set('tipo_contrato', e.target.value)}>
            <optgroup label="Empleados (contrato laboral)">{tipos.filter(x => x.clase === 'LABORAL' && x.activo).map(x => <option key={x.id} value={x.codigo}>{x.nombre}</option>)}</optgroup>
            <optgroup label="Personal de servicio / contratistas">{tipos.filter(x => x.clase === 'SERVICIOS' && x.activo).map(x => <option key={x.id} value={x.codigo}>{x.nombre}</option>)}</optgroup>
          </select></div>
        <div className="nm-f"><label>Cargo</label><input value={c.cargo} onChange={e => set('cargo', e.target.value)} placeholder="Ej.: Auxiliar administrativa"/></div>
      </div>
      <div className="nm-row">
        {t?.modalidad_pago !== 'POR_SERVICIO' && <div className="nm-f"><label>{t?.clase === 'SERVICIOS' ? 'Honorarios mensuales' : 'Salario mensual'}</label><CurrencyInput value={c.salario_base} onChange={v => set('salario_base', v)}/></div>}
        <div className="nm-f"><label>Se paga</label><select value={c.periodicidad} onChange={e => set('periodicidad', e.target.value)}><option value="MENSUAL">Mensual</option><option value="QUINCENAL">Quincenal</option></select></div>
        <div className="nm-f"><label>Inicio</label><input type="date" value={String(c.fecha_inicio || '').slice(0, 10)} onChange={e => set('fecha_inicio', e.target.value)}/></div>
        <div className="nm-f"><label>Fin {t?.codigo === 'FIJO' ? '' : '(opcional)'}</label><input type="date" value={String(c.fecha_fin || '').slice(0, 10)} onChange={e => set('fecha_fin', e.target.value)}/></div>
      </div>
      {t?.clase === 'LABORAL' && <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <label className="nm-chk"><input type="checkbox" checked={c.auxilio_transporte !== false} onChange={e => set('auxilio_transporte', e.target.checked)}/>Auxilio de transporte (si gana hasta 2 SMMLV)</label>
        <label className="nm-chk"><input type="checkbox" checked={!!c.salario_integral} onChange={e => set('salario_integral', e.target.checked)}/>Salario integral</label>
      </div>}
      {t?.modalidad_pago === 'POR_SERVICIO' && <div className="nm-nota">Se le paga lo que se le asigne en cada servicio funerario (pestaña Personal del servicio). No lleva salario fijo ni seguridad social a cargo de la empresa.</div>}
    </>
  )
}

function CamposAfiliacion({ e, set }) {
  return (
    <>
      <div className="nm-row">
        <div className="nm-f"><label>EPS</label><input value={e.eps || ''} onChange={x => set('eps', x.target.value)}/></div>
        <div className="nm-f"><label>Fondo de pensión</label><input value={e.afp || ''} onChange={x => set('afp', x.target.value)}/></div>
        <div className="nm-f"><label>Fondo de cesantías</label><input value={e.fondo_cesantias || ''} onChange={x => set('fondo_cesantias', x.target.value)}/></div>
      </div>
      <div className="nm-row">
        <div className="nm-f"><label>ARL</label><input value={e.arl || ''} onChange={x => set('arl', x.target.value)}/></div>
        <div className="nm-f"><label>Clase de riesgo ARL</label><select value={e.clase_riesgo_arl || 1} onChange={x => set('clase_riesgo_arl', +x.target.value)}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>Clase {n}</option>)}</select></div>
        <div className="nm-f"><label>Caja de compensación</label><input value={e.ccf || ''} onChange={x => set('ccf', x.target.value)}/></div>
      </div>
      <div className="nm-row">
        <div className="nm-f"><label>Banco</label><input value={e.banco || ''} onChange={x => set('banco', x.target.value)}/></div>
        <div className="nm-f"><label>Tipo de cuenta</label><select value={e.tipo_cuenta || ''} onChange={x => set('tipo_cuenta', x.target.value)}><option value="">—</option><option value="AHORROS">Ahorros</option><option value="CORRIENTE">Corriente</option></select></div>
        <div className="nm-f"><label>Número de cuenta</label><input value={e.numero_cuenta || ''} onChange={x => set('numero_cuenta', x.target.value)}/></div>
      </div>
      <div className="nm-sec">Retención en la fuente (depuración)</div>
      <label className="nm-chk"><input type="checkbox" checked={!!e.tiene_dependientes} onChange={x => set('tiene_dependientes', x.target.checked)}/>Tiene dependientes económicos (deducción del 10 %)</label>
      <div className="nm-row">
        <div className="nm-f"><label>Intereses de vivienda / mes</label><CurrencyInput value={e.intereses_vivienda_mes || ''} onChange={v => set('intereses_vivienda_mes', v)}/></div>
        <div className="nm-f"><label>Medicina prepagada / mes</label><CurrencyInput value={e.medicina_prepagada_mes || ''} onChange={v => set('medicina_prepagada_mes', v)}/></div>
        <div className="nm-f"><label>Aportes voluntarios (AFC) / mes</label><CurrencyInput value={e.aportes_voluntarios_mes || ''} onChange={v => set('aportes_voluntarios_mes', v)}/></div>
      </div>
    </>
  )
}

function Agregar({ cat, onClose, onListo }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState([])
  const [persona, setPersona] = useState(null)
  const [e, setE] = useState({ clase_riesgo_arl: 1 })
  const [c, setC] = useState(vacioContrato())
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return }
    const t = setTimeout(() => api.get('/terceros', { params: { q, limit: 15 } }).then(r => setRes(r.data.data || [])).catch(() => {}), 300)
    return () => clearTimeout(t)
  }, [q])
  const guardar = async () => {
    if (!persona) return toast.error('Elija la persona')
    try { const r = await api.post('/nomina/empleados', { tercero_id: persona.id, ...e, contrato: c }); toast.success(r.data.mensaje); onListo() }
    catch (x) { toast.error(errorDe(x, 'No se pudo agregar')) }
  }
  return (
    <Modal titulo="Agregar a la nómina" icono={<UserPlus size={20} color="#047857"/>} ancho={860} onClose={onClose}
      pie={<><button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={guardar}><Check size={15}/>Guardar</button></>}>
      <div className="nm-sec">Persona</div>
      {persona ? <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}><b>{[persona.nombres, persona.apellidos].filter(Boolean).join(' ') || persona.razon_social}</b><span className="nm-sub2">{persona.numero_documento}</span><button className="nm-b" style={{ padding: '4px 10px' }} onClick={() => setPersona(null)}>Cambiar</button></div> : (
        <div className="nm-f"><input value={q} onChange={x => setQ(x.target.value)} placeholder="Busque por nombre o cédula (debe estar registrada en Terceros)"/>
          {res.length > 0 && <div className="nm-lista-sel">{res.map(t => <div key={t.id} onClick={() => { setPersona(t); setQ('') }}>{[t.nombres, t.apellidos].filter(Boolean).join(' ') || t.razon_social} <span className="nm-sub2">{t.numero_documento}</span></div>)}</div>}</div>)}
      <div className="nm-sec">Contrato</div>
      <CamposContrato c={c} set={(k, v) => setC(x => ({ ...x, [k]: v }))} tipos={cat.tipos_contrato}/>
      {cat.tipos_contrato.find(t => t.codigo === c.tipo_contrato)?.clase === 'LABORAL' && <><div className="nm-sec" style={{ marginTop: 10 }}>Seguridad social y pago</div><CamposAfiliacion e={e} set={(k, v) => setE(x => ({ ...x, [k]: v }))}/></>}
    </Modal>
  )
}

function Ficha({ id, cat, onClose, onCambio }) {
  const [d, setD] = useState(null)
  const [e, setE] = useState({})
  const [c, setC] = useState(null)
  const [nuevoContrato, setNuevoContrato] = useState(null)
  const cargar = () => api.get(`/nomina/empleados/${id}`).then(r => { setD(r.data.data); setE(r.data.data); const v = r.data.data.contratos.find(x => x.estado === 'VIGENTE'); setC(v ? { ...v, tipo_contrato: cat.tipos_contrato.find(t => t.id === v.tipo_contrato_id)?.codigo } : null) }).catch(x => toast.error(errorDe(x, 'No se pudo cargar')))
  useEffect(() => { cargar() }, [id])
  if (!d) return null
  const guardar = async () => {
    try {
      const r = await api.put(`/nomina/empleados/${id}`, Object.fromEntries(['eps', 'afp', 'arl', 'clase_riesgo_arl', 'ccf', 'fondo_cesantias', 'banco', 'tipo_cuenta', 'numero_cuenta', 'tiene_dependientes', 'intereses_vivienda_mes', 'medicina_prepagada_mes', 'aportes_voluntarios_mes'].map(k => [k, e[k]])))
      if (c) await api.put(`/nomina/contratos/${c.id}`, { ...c, fecha_inicio: String(c.fecha_inicio).slice(0, 10), fecha_fin: c.fecha_fin ? String(c.fecha_fin).slice(0, 10) : null })
      toast.success(r.data.mensaje); onCambio(); cargar()
    } catch (x) { toast.error(errorDe(x, 'No se pudo guardar')) }
  }
  const terminar = async () => {
    const f = window.prompt('Fecha de terminación del contrato (AAAA-MM-DD):', new Date().toISOString().slice(0, 10))
    if (!f) return
    const m = window.prompt('Motivo (renuncia, despido sin justa causa, mutuo acuerdo, vencimiento…):', 'Renuncia') || null
    try { const r = await api.post(`/nomina/contratos/${c.id}/terminar`, { fecha: f, motivo: m }); toast.success(r.data.mensaje, 8000); onCambio(); cargar() } catch (x) { toast.error(errorDe(x, 'No se pudo terminar')) }
  }
  const crearContrato = async () => {
    try { const r = await api.post(`/nomina/empleados/${id}/contratos`, nuevoContrato); toast.success(r.data.mensaje); setNuevoContrato(null); onCambio(); cargar() } catch (x) { toast.error(errorDe(x, 'No se pudo crear el contrato')) }
  }
  const laboral = cat.tipos_contrato.find(t => t.codigo === c?.tipo_contrato)?.clase === 'LABORAL'
  return (
    <Modal titulo={d.nombre} icono={<Briefcase size={20} color="#047857"/>} ancho={900} onClose={onClose}
      pie={<><div className="nm-sub2" style={{ flex: 1 }}>{d.codigo} · {d.numero_documento}</div>{c && <button className="nm-b pel" onClick={terminar}><XCircle size={14}/>Terminar contrato</button>}<button className="nm-b" onClick={onClose}>Cancelar</button><button className="nm-b pri" onClick={guardar}><Check size={15}/>Guardar</button></>}>
      {c ? <><div className="nm-sec">Contrato vigente {c.numero}</div><CamposContrato c={c} set={(k, v) => setC(x => ({ ...x, [k]: v }))} tipos={cat.tipos_contrato}/></>
        : nuevoContrato ? <><div className="nm-sec">Nuevo contrato</div><CamposContrato c={nuevoContrato} set={(k, v) => setNuevoContrato(x => ({ ...x, [k]: v }))} tipos={cat.tipos_contrato}/><button className="nm-b pri" onClick={crearContrato}>Crear contrato</button></>
          : <div className="nm-aviso" style={{ marginBottom: 12 }}>No tiene contrato vigente (retirado). <button className="nm-b" style={{ marginLeft: 8 }} onClick={() => setNuevoContrato(vacioContrato())}>Nuevo contrato</button></div>}
      {(laboral || !c) && <><div className="nm-sec" style={{ marginTop: 10 }}>Seguridad social y pago</div><CamposAfiliacion e={e} set={(k, v) => setE(x => ({ ...x, [k]: v }))}/></>}
      {d.liquidaciones.length > 0 && <><div className="nm-sec">Últimos pagos</div>
        <table className="nm-t"><thead><tr><th>Periodo</th><th>Fechas</th><th className="n">Devengado</th><th className="n">Neto</th></tr></thead>
          <tbody>{d.liquidaciones.map(l => <tr key={l.id}><td>{l.numero}</td><td>{fFecha(l.fecha_inicio)} – {fFecha(l.fecha_fin)}</td><td className="n">{$(l.total_devengado)}</td><td className="n"><b>{$(l.neto_pagar)}</b></td></tr>)}</tbody></table></>}
      {d.contratos.length > 1 && <><div className="nm-sec" style={{ marginTop: 12 }}>Historial de contratos</div>
        {d.contratos.map(x => <div key={x.id} className="nm-sub2" style={{ padding: '3px 0' }}>{x.numero} · {x.tipo_nombre} · {x.cargo} · {fFecha(x.fecha_inicio)} – {x.fecha_terminacion ? fFecha(x.fecha_terminacion) : 'vigente'} · {x.estado}</div>)}</>}
    </Modal>
  )
}

export default function Empleados({ cat, onCambio }) {
  const [lista, setLista] = useState(null)
  const [clase, setClase] = useState('LABORAL')
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState('ACTIVO')
  const [agregar, setAgregar] = useState(false)
  const [ficha, setFicha] = useState(null)
  const cargar = () => api.get('/nomina/empleados', { params: { estado } }).then(r => setLista(r.data.data)).catch(x => toast.error(errorDe(x, 'No se pudo cargar')))
  useEffect(() => { cargar() }, [estado])
  const vista = useMemo(() => (lista || []).filter(e => (clase === 'TODOS' || (e.clase || 'LABORAL') === clase) && (!q || sinTildes(`${e.nombre} ${e.numero_documento} ${e.cargo} ${e.codigo}`).includes(sinTildes(q)))), [lista, clase, q])
  const importar = async () => {
    if (!window.confirm('¿Agregar a la nómina a todo el personal de servicio (damas de cortejo, cafetería, etc.) que tiene turnos registrados? Quedan con contrato "Personal por servicio", pago quincenal.')) return
    try { const r = await api.post('/nomina/empleados/importar-personal-servicio', { periodicidad: 'QUINCENAL' }); toast.success(r.data.mensaje); cargar(); onCambio?.() } catch (x) { toast.error(errorDe(x, 'No se pudo importar')) }
  }
  const cuenta = c => (lista || []).filter(e => (e.clase || 'LABORAL') === c).length
  return (
    <div>
      <div className="nm-bar">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[['LABORAL', `Empleados (${cuenta('LABORAL')})`], ['SERVICIOS', `Personal de servicio (${cuenta('SERVICIOS')})`], ['TODOS', 'Todos']].map(([k, l]) =>
            <button key={k} className={`nm-b${clase === k ? ' pri' : ''}`} onClick={() => setClase(k)}>{l}</button>)}
        </div>
        <div className="nm-f" style={{ margin: 0, position: 'relative', flex: 1, minWidth: 200 }}><Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: '#94A3B8' }}/><input value={q} onChange={x => setQ(x.target.value)} placeholder="Buscar nombre, cédula o cargo" style={{ paddingLeft: 30 }}/></div>
        <div className="nm-f" style={{ margin: 0 }}><select value={estado} onChange={x => setEstado(x.target.value)}><option value="ACTIVO">Activos</option><option value="RETIRADO">Retirados</option><option value="TODOS">Todos</option></select></div>
        <button className="nm-b" onClick={importar}><Download size={14}/>Importar personal de servicio</button>
        <button className="nm-b pri" onClick={() => setAgregar(true)}><UserPlus size={15}/>Agregar a nómina</button>
      </div>
      {!lista ? <div className="nm-vacio">Cargando…</div> : !vista.length ? <div className="nm-card"><div className="nm-vacio"><Users size={28} color="#CBD5E1"/><br/>No hay personas en esta lista.</div></div> : (
        <div className="nm-card" style={{ overflowX: 'auto' }}>
          <table className="nm-t">
            <thead><tr><th>Persona</th><th>Cargo</th><th>Contrato</th><th className="n">Salario / valor</th><th className="nm-oculta-movil">Pago</th><th className="nm-oculta-movil">Desde</th><th></th></tr></thead>
            <tbody>{vista.slice(0, 300).map(e => (
              <tr key={e.id} className="clic" onClick={() => setFicha(e.id)}>
                <td><b>{e.nombre}</b><div className="nm-sub2">{e.numero_documento} · {e.codigo}</div></td>
                <td>{e.cargo || '—'}</td>
                <td>{e.tipo_contrato_nombre ? <Chip bg={e.clase === 'LABORAL' ? '#ECFDF5' : '#FFF7ED'} fg={e.clase === 'LABORAL' ? '#047857' : '#C2410C'}>{e.tipo_contrato_nombre}</Chip> : <Chip bg="#F1F5F9" fg="#64748B">Sin contrato</Chip>}</td>
                <td className="n">{e.modalidad_pago === 'POR_SERVICIO' ? <span className="nm-sub2">Por turno</span> : $(e.salario_base)}</td>
                <td className="nm-oculta-movil">{e.periodicidad === 'QUINCENAL' ? 'Quincenal' : e.periodicidad ? 'Mensual' : '—'}</td>
                <td className="nm-oculta-movil">{fFecha(e.contrato_inicio)}</td>
                <td><Pencil size={14} color="#94A3B8"/></td>
              </tr>))}</tbody>
          </table>
          {vista.length > 300 && <div className="nm-sub2" style={{ padding: 10 }}>Mostrando 300 de {vista.length}: use el buscador.</div>}
        </div>
      )}
      {agregar && <Agregar cat={cat} onClose={() => setAgregar(false)} onListo={() => { setAgregar(false); cargar(); onCambio?.() }}/>}
      {ficha && <Ficha id={ficha} cat={cat} onClose={() => setFicha(null)} onCambio={() => { cargar(); onCambio?.() }}/>}
    </div>
  )
}
