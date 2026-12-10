/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Agenda del personal (tipo Google Calendar)           ║
 * ║  Archivo         : pages/agenda/AgendaPage.jsx                          ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Qué hace cada persona: reuniones, salidas, visitas, rutas, exequias,
 * últimas noches, cumpleaños y, sobre todo, ausencias. Velaciones, exequias,
 * rutas y citas de cobro y cumpleaños entran solos desde sus módulos.
 * "Buscar día para reunión" muestra los días y horas en que todos están
 * libres según las ausencias y actividades registradas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import esLocale from '@fullcalendar/core/locales/es'
import { CalendarDays, Plus, Search, X, Users, Clock, MapPin, Trash2, Pencil, Repeat, Lock, CalendarSearch, Cake, ExternalLink, Check, AlarmClock } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'

// ── Utilidades de fecha (hora local de Colombia) ─────────────────────────────
const p2 = n => String(n).padStart(2, '0')
const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
const hm = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`
const sumar = (fecha, n) => { const d = new Date(fecha + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d) }
const conZona = (fecha, hora) => `${fecha}T${hora}:00-05:00`
const fLarga = f => new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
const errorDe = (e, txt) => e?.response?.data?.error || txt
const ini = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()
const ROLES = { superadmin: 'Gerencia / sistemas', administrador: 'Administración', operador: 'Operación', asesor_comercial: 'Asesor comercial', contador: 'Contabilidad', consultor: 'Consulta' }
const RECORDAR = { 0: 'Al empezar', 5: '5 minutos antes', 10: '10 minutos antes', 15: '15 minutos antes', 30: '30 minutos antes', 60: '1 hora antes', 300: '5 horas antes', 1440: '1 día antes' }
const REPETIR = { NINGUNA: 'No se repite', DIARIA: 'Todos los días', SEMANAL: 'Cada semana', MENSUAL: 'Cada mes', ANUAL: 'Cada año' }

const CSS = `
.ag { display:flex; height:100%; min-height:0; background:#F7F8FC; }
.ag-side { width:290px; flex-shrink:0; background:#fff; border-right:1.5px solid #ECEDF8; display:flex; flex-direction:column; min-height:0; }
.ag-side-top { padding:18px 16px 10px; display:flex; flex-direction:column; gap:8px; }
.ag-crear { display:flex; align-items:center; gap:6px; padding:7px 14px 7px 10px; border-radius:10px; border:1.5px solid #E2E5F0; cursor:pointer; font-family:inherit;
  background:#fff; box-shadow:0 1px 2px rgba(15,23,42,.06); font-size:13px; font-weight:800; color:#1E1B4B; width:max-content; transition:all .15s; }
.ag-crear:hover { border-color:#16A34A; background:#F0FDF4; }
.ag-btn2 { display:flex; align-items:center; gap:8px; padding:9px 12px; border-radius:10px; border:1.5px solid #E0E7FF; background:#EEF2FF; color:#4338CA; font-size:12.5px; font-weight:800; cursor:pointer; font-family:inherit; }
.ag-btn2:hover { background:#E0E7FF; }
.ag-scroll { flex:1; min-height:0; overflow-y:auto; padding:4px 16px 20px; }
.ag-sec { font-size:10.5px; font-weight:900; color:#64748B; text-transform:uppercase; letter-spacing:.6px; margin:14px 0 6px; display:flex; align-items:center; justify-content:space-between; }
.ag-sec button { background:none; border:none; color:#4338CA; font-size:11px; font-weight:800; cursor:pointer; text-transform:none; letter-spacing:0; padding:0; font-family:inherit; }
.ag-per { display:flex; align-items:center; gap:9px; padding:5px 6px; border-radius:8px; cursor:pointer; font-size:12.5px; color:#1F2937; user-select:none; }
.ag-per:hover { background:#F3F4F8; }
.ag-chk { width:16px; height:16px; border-radius:4px; border:2px solid var(--c); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.ag-chk.on { background:var(--c); }
.ag-per small { color:#94A3B8; font-size:10.5px; display:block; line-height:1.2; }
.ag-buscar { width:100%; border:1.5px solid #E2E5F0; border-radius:9px; padding:7px 10px; font-size:12.5px; outline:none; font-family:inherit; }
.ag-aus { background:#FEF2F2; border:1px solid #FECACA; border-radius:10px; padding:8px 10px; font-size:12px; color:#7F1D1D; margin-bottom:6px; }
.ag-main { flex:1; min-width:0; min-height:0; padding:14px 18px 16px; display:flex; flex-direction:column; }
.ag-head { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
.ag-head h1 { font-size:20px; font-weight:900; color:#0F1035; margin:0; display:flex; align-items:center; gap:8px; }
.ag-cal { flex:1; min-height:0; background:#fff; border:1.5px solid #ECEDF8; border-radius:16px; padding:12px; }
.ag-cal .fc { height:100%; --fc-border-color:#EEF0F6; --fc-today-bg-color:#EEF2FF; --fc-now-indicator-color:#EA4335; --fc-button-bg-color:#fff; --fc-button-border-color:#E2E5F0;
  --fc-button-text-color:#334155; --fc-button-hover-bg-color:#F3F4F8; --fc-button-hover-border-color:#CBD5E1; --fc-button-active-bg-color:#4338CA; --fc-button-active-border-color:#4338CA; font-size:12.5px; }
.ag-cal .fc .fc-button { font-weight:800; border-radius:9px; text-transform:capitalize; box-shadow:none !important; }
.ag-cal .fc .fc-button-primary:not(:disabled).fc-button-active, .ag-cal .fc .fc-button-primary:not(:disabled):active { color:#fff; background:#4338CA; border-color:#4338CA; }
.ag-cal .fc .fc-toolbar-title { font-size:19px; font-weight:900; color:#0F1035; text-transform:capitalize; }
.ag-cal .fc-col-header-cell-cushion { color:#475569; font-weight:800; text-transform:capitalize; padding:6px 2px; }
.ag-cal .fc-daygrid-day-number { color:#334155; font-weight:700; }
.ag-cal .fc-event { border-radius:6px; border:none; padding:1px 3px; cursor:pointer; }
.ag-cal .fc-event.ausencia { background-image:repeating-linear-gradient(45deg, rgba(255,255,255,.18) 0 6px, transparent 6px 12px); }
.ag-cal .fc-event.auto { opacity:.92; }
.ag-ev { overflow:hidden; line-height:1.25; }
.ag-ev b { font-weight:800; }
.ag-ev .q { font-size:10.5px; opacity:.9; }
.ag-ov { position:fixed; inset:0; background:rgba(15,16,53,.42); z-index:1000; display:flex; align-items:center; justify-content:center; padding:16px; }
.ag-md { background:#fff; border-radius:18px; width:min(620px,100%); max-height:calc(100vh - 32px); display:flex; flex-direction:column; box-shadow:0 24px 60px rgba(0,0,0,.25); }
.ag-md.ancho { width:min(860px,100%); }
.ag-md-h { display:flex; align-items:center; gap:10px; padding:16px 20px; border-bottom:1px solid #EEF0F6; }
.ag-md-h h2 { margin:0; font-size:17px; font-weight:900; color:#0F1035; flex:1; }
.ag-x { width:32px; height:32px; border-radius:9px; border:none; background:#F3F4F8; cursor:pointer; display:flex; align-items:center; justify-content:center; color:#475569; }
.ag-md-b { padding:16px 20px; overflow-y:auto; min-height:0; }
.ag-md-f { padding:12px 20px; border-top:1px solid #EEF0F6; display:flex; gap:8px; justify-content:flex-end; }
.ag-f { margin-bottom:12px; }
.ag-f label { display:block; font-size:11px; font-weight:800; color:#64748B; text-transform:uppercase; letter-spacing:.4px; margin-bottom:5px; }
.ag-f input, .ag-f select, .ag-f textarea { width:100%; box-sizing:border-box; border:1.5px solid #E2E5F0; border-radius:10px; padding:9px 11px; font-size:13.5px; outline:none; font-family:inherit; background:#fff; }
.ag-f input:focus, .ag-f select:focus, .ag-f textarea:focus { border-color:#4338CA; }
.ag-row { display:flex; gap:10px; flex-wrap:wrap; }
.ag-row > * { flex:1; min-width:110px; }
.ag-row input[type=time] { min-width:0; }
.ag-tipos { display:flex; flex-wrap:wrap; gap:6px; }
.ag-tipo { display:flex; align-items:center; gap:6px; padding:6px 11px; border-radius:20px; border:1.5px solid #E2E5F0; background:#fff; cursor:pointer; font-size:12.5px; font-weight:700; color:#334155; font-family:inherit; }
.ag-tipo.on { border-color:var(--c); background:color-mix(in srgb, var(--c) 12%, white); color:var(--c); }
.ag-dot { width:10px; height:10px; border-radius:50%; background:var(--c); flex-shrink:0; }
.ag-chips { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px; }
.ag-chip { display:flex; align-items:center; gap:6px; padding:4px 6px 4px 4px; border-radius:20px; background:#F1F5F9; font-size:12px; font-weight:700; color:#1F2937; }
.ag-av { width:22px; height:22px; border-radius:50%; color:#fff; font-size:9.5px; font-weight:900; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.ag-chip button { border:none; background:none; cursor:pointer; color:#64748B; padding:0; display:flex; }
.ag-lista { max-height:190px; overflow-y:auto; border:1.5px solid #E2E5F0; border-radius:10px; margin-top:6px; }
.ag-lista .ag-per { border-radius:0; }
.ag-chk2 { display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#334155; cursor:pointer; }
.ag-b { padding:9px 16px; border-radius:10px; border:1.5px solid #E2E5F0; background:#fff; font-size:13px; font-weight:800; cursor:pointer; color:#334155; font-family:inherit; display:inline-flex; align-items:center; gap:6px; }
.ag-b.pri { background:#4338CA; border-color:#4338CA; color:#fff; }
.ag-b.pel { color:#B91C1C; border-color:#FECACA; }
.ag-b:disabled { opacity:.5; cursor:default; }
.ag-det { display:flex; gap:10px; align-items:flex-start; margin-bottom:10px; font-size:13.5px; color:#1F2937; }
.ag-det svg { flex-shrink:0; color:#64748B; margin-top:2px; }
.ag-dia { border:1.5px solid #ECEDF8; border-radius:12px; padding:10px 12px; margin-bottom:8px; }
.ag-dia.LIBRE { border-color:#BBF7D0; background:#F0FDF4; }
.ag-dia.PARCIAL { border-color:#FDE68A; background:#FFFBEB; }
.ag-dia.SIN_ESPACIO { border-color:#FECACA; background:#FEF2F2; }
.ag-dia.NO_LABORABLE { opacity:.55; }
.ag-hueco { display:inline-flex; align-items:center; gap:4px; padding:5px 10px; border-radius:20px; border:1.5px solid #86EFAC; background:#fff; color:#15803D; font-size:12px; font-weight:800; cursor:pointer; margin:4px 6px 0 0; font-family:inherit; }
.ag-hueco:hover { background:#DCFCE7; }
.ag-solo-movil { display:none !important; }
.ag-fab { display:none; position:fixed; right:18px; bottom:22px; width:56px; height:56px; border-radius:16px; background:#16A34A; color:#fff; border:none;
  box-shadow:0 8px 22px rgba(22,163,74,.45); z-index:900; align-items:center; justify-content:center; cursor:pointer; }
.ag-ibtn { display:inline-flex; align-items:center; gap:6px; padding:7px 11px; border-radius:10px; border:1.5px solid #E2E5F0; background:#fff; color:#334155; font-size:12.5px; font-weight:800; cursor:pointer; font-family:inherit; }
.ag-velo { display:none; }
.ag-side-x { display:none; }
@media (max-width: 1200px) { .ag-side { width:250px; } }
@media (max-width: 900px) {
  .ag-solo-movil { display:inline-flex !important; }
  .ag-solo-pc { display:none !important; }
  .ag-side { position:fixed; top:0; left:0; bottom:0; width:min(320px, 86vw); z-index:1100; transform:translateX(-105%); transition:transform .25s ease; box-shadow:8px 0 30px rgba(0,0,0,.18); }
  .ag-side.abierto { transform:none; }
  .ag-velo { display:block; position:fixed; inset:0; background:rgba(15,16,53,.35); z-index:1090; }
  .ag-side-x { display:flex; position:absolute; top:12px; right:12px; }
  .ag-fab { display:flex; }
  .ag-main { padding:10px 10px 12px; }
  .ag-head { flex-wrap:wrap; gap:8px; }
  .ag-head h1 { font-size:17px; flex:1; }
  .ag-cal { padding:6px; border-radius:12px; }
  .ag-cal .fc .fc-toolbar { flex-wrap:wrap; gap:6px; margin-bottom:8px !important; }
  .ag-cal .fc .fc-toolbar.fc-footer-toolbar { margin-top:8px; justify-content:center; }
  .ag-cal .fc .fc-toolbar-title { font-size:15px; }
  .ag-cal .fc .fc-button { padding:5px 9px; font-size:12px; }
  .ag-cal .fc { font-size:12px; }
  .ag-ov { padding:0; align-items:stretch; }
  .ag-md, .ag-md.ancho { width:100%; max-height:100%; height:100%; border-radius:0; }
  .ag-md-h { padding:14px 16px; }
  .ag-md-b { padding:14px 16px; flex:1; }
  .ag-md-f { padding:10px 16px calc(10px + env(safe-area-inset-bottom)); flex-wrap:wrap; }
  .ag-md-f .ag-b { flex:1; justify-content:center; }
  .ag-row > * { min-width:calc(50% - 5px); }
}
@media (max-width: 420px) {
  .ag-cal .fc .fc-toolbar-title { font-size:14px; }
  .ag-tipo { padding:5px 9px; font-size:12px; }
}
`

// ── Selector de personas ─────────────────────────────────────────────────────
function SelectorPersonas({ personas, valor, onChange, soloYo }) {
  const [q, setQ] = useState('')
  const pid = Object.fromEntries(personas.map(p => [p.id, p]))
  const b = q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const filtro = personas.filter(p => !valor.includes(p.id) && (!b || p.nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(b))).slice(0, 60)
  return (
    <div>
      <div className="ag-chips">
        {valor.map(id => pid[id] && (
          <span key={id} className="ag-chip">
            <span className="ag-av" style={{ background: pid[id].color }}>{ini(pid[id].nombre)}</span>{pid[id].nombre}
            {!soloYo && <button type="button" onClick={() => onChange(valor.filter(x => x !== id))} title="Quitar"><X size={13}/></button>}
          </span>
        ))}
        {!valor.length && <span style={{ fontSize: 12.5, color: '#94A3B8' }}>Nadie todavía</span>}
      </div>
      {!soloYo && <>
        <input className="ag-buscar" value={q} onChange={e => setQ(e.target.value)} placeholder="Agregar persona: escriba un nombre"/>
        {(b || personas.length < 40) && (
          <div className="ag-lista">
            {filtro.map(p => (
              <div key={p.id} className="ag-per" onClick={() => { onChange([...valor, p.id]); setQ('') }}>
                <span className="ag-av" style={{ background: p.color }}>{ini(p.nombre)}</span>
                <div>{p.nombre}<small>{p.tipo === 'USUARIO' ? (ROLES[p.cargo] || 'Usuario del sistema') : p.cargo}</small></div>
              </div>
            ))}
            {!filtro.length && <div style={{ padding: 10, fontSize: 12.5, color: '#94A3B8' }}>Sin resultados</div>}
          </div>
        )}
      </>}
    </div>
  )
}

// ── Crear / editar ───────────────────────────────────────────────────────────
function FormEvento({ inicial, cat, onClose, onGuardado }) {
  const editando = !!inicial.evento_id
  const manuales = cat.tipos.filter(t => !t.automatico)
  const [f, setF] = useState(() => ({
    tipo: inicial.tipo || 'REUNION', titulo: inicial.titulo || '', todo_el_dia: !!inicial.todo_el_dia,
    fecha_ini: inicial.fecha_ini, hora_ini: inicial.hora_ini || '09:00', fecha_fin: inicial.fecha_fin || inicial.fecha_ini, hora_fin: inicial.hora_fin || '10:00',
    recurrencia: inicial.recurrencia || 'NINGUNA', recurrencia_hasta: inicial.recurrencia_hasta || '', participantes: inicial.participantes?.length ? inicial.participantes : [cat.yo],
    ubicacion: inicial.ubicacion || '', descripcion: inicial.descripcion || '', privado: !!inicial.privado,
    recordatorio_min: inicial.evento_id ? (inicial.recordatorio_min ?? '') : 10,
  }))
  const [guardando, setGuardando] = useState(false)
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const tipo = cat.tipos.find(t => t.codigo === f.tipo)
  const soloYo = !cat.admin && tipo?.es_ausencia
  useEffect(() => { if (tipo?.es_ausencia) setF(x => ({ ...x, todo_el_dia: editando ? x.todo_el_dia : true, participantes: cat.admin ? x.participantes.slice(0, x.participantes.length || 1) : [cat.yo] })) }, [f.tipo])

  const guardar = async () => {
    if (f.fecha_fin < f.fecha_ini || (f.fecha_fin === f.fecha_ini && !f.todo_el_dia && f.hora_fin <= f.hora_ini)) return toast.error('La hora final debe ser después de la inicial')
    const body = {
      tipo: f.tipo, titulo: f.titulo, todo_el_dia: f.todo_el_dia, recurrencia: f.recurrencia, recurrencia_hasta: f.recurrencia_hasta || null,
      participantes: f.participantes, ubicacion: f.ubicacion, descripcion: f.descripcion, privado: f.privado,
      recordatorio_min: tipo?.es_ausencia || f.recordatorio_min === '' ? null : +f.recordatorio_min,
      // Todo el día: la fecha final se muestra incluida, el servidor la guarda como día siguiente
      inicio: f.todo_el_dia ? f.fecha_ini : conZona(f.fecha_ini, f.hora_ini),
      fin: f.todo_el_dia ? sumar(f.fecha_fin, 1) : conZona(f.fecha_fin, f.hora_fin),
    }
    setGuardando(true)
    try {
      const r = editando ? await api.put(`/agenda/eventos/${inicial.evento_id}`, body) : await api.post('/agenda/eventos', body)
      toast.success(r.data.mensaje || 'Guardado'); onGuardado()
    } catch (e) { toast.error(errorDe(e, 'No se pudo guardar')) } finally { setGuardando(false) }
  }

  return (
    <div className="ag-ov">
      <div className="ag-md">
        <div className="ag-md-h"><h2>{editando ? 'Editar' : tipo?.es_ausencia ? 'Registrar ausencia' : 'Nueva actividad'}</h2><button className="ag-x" onClick={onClose} title="Cerrar"><X size={17}/></button></div>
        <div className="ag-md-b">
          <div className="ag-f"><label>Tipo</label>
            <div style={{ fontSize: 11, color: '#94A3B8', margin: '0 0 5px' }}>Actividades</div>
            <div className="ag-tipos">{manuales.filter(t => !t.es_ausencia).map(t => <button key={t.codigo} type="button" className={`ag-tipo${f.tipo === t.codigo ? ' on' : ''}`} style={{ '--c': t.color }} onClick={() => set('tipo', t.codigo)}><span className="ag-dot"/>{t.nombre}</button>)}</div>
            <div style={{ fontSize: 11, color: '#94A3B8', margin: '8px 0 5px' }}>Ausencias</div>
            <div className="ag-tipos">{manuales.filter(t => t.es_ausencia).map(t => <button key={t.codigo} type="button" className={`ag-tipo${f.tipo === t.codigo ? ' on' : ''}`} style={{ '--c': t.color }} onClick={() => set('tipo', t.codigo)}><span className="ag-dot"/>{t.nombre}</button>)}</div>
          </div>
          <div className="ag-f"><label>Título</label><input value={f.titulo} onChange={e => set('titulo', e.target.value)} placeholder={tipo?.nombre || 'Título'} maxLength={200}/></div>
          <label className="ag-chk2" style={{ marginBottom: 10 }}><input type="checkbox" checked={f.todo_el_dia} onChange={e => set('todo_el_dia', e.target.checked)}/> Todo el día</label>
          <div className="ag-row">
            <div className="ag-f"><label>{f.todo_el_dia ? 'Desde' : 'Empieza'}</label><input type="date" value={f.fecha_ini} onChange={e => { set('fecha_ini', e.target.value); if (f.fecha_fin < e.target.value) set('fecha_fin', e.target.value) }}/></div>
            {!f.todo_el_dia && <div className="ag-f"><label>Hora inicio</label><input type="time" value={f.hora_ini} onChange={e => set('hora_ini', e.target.value)}/></div>}
            <div className="ag-f"><label>{f.todo_el_dia ? 'Hasta (incluido)' : 'Termina'}</label><input type="date" value={f.fecha_fin} min={f.fecha_ini} onChange={e => set('fecha_fin', e.target.value)}/></div>
            {!f.todo_el_dia && <div className="ag-f"><label>Hora fin</label><input type="time" value={f.hora_fin} onChange={e => set('hora_fin', e.target.value)}/></div>}
          </div>
          <div className="ag-row">
            <div className="ag-f"><label>Repetir</label><select value={f.recurrencia} onChange={e => set('recurrencia', e.target.value)}>{Object.entries(REPETIR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            {!tipo?.es_ausencia && <div className="ag-f"><label>Recordatorio</label><select value={f.recordatorio_min} onChange={e => set('recordatorio_min', e.target.value)}>
              <option value="">Sin recordatorio</option>{Object.entries(RECORDAR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>}
            {f.recurrencia !== 'NINGUNA' && <div className="ag-f"><label>Hasta (opcional)</label><input type="date" value={f.recurrencia_hasta} min={f.fecha_ini} onChange={e => set('recurrencia_hasta', e.target.value)}/></div>}
          </div>
          <div className="ag-f"><label>{tipo?.es_ausencia ? 'Quién se ausenta' : 'Personas'}</label>
            <SelectorPersonas personas={cat.personas} valor={f.participantes} onChange={v => set('participantes', tipo?.es_ausencia && cat.admin ? v.slice(-1) : v)} soloYo={soloYo}/>
            {soloYo && <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4 }}>Cada persona registra su propia ausencia; las de otros las registra gerencia.</div>}
          </div>
          {!tipo?.es_ausencia && <div className="ag-f"><label>Lugar</label><input value={f.ubicacion} onChange={e => set('ubicacion', e.target.value)} placeholder="Opcional" maxLength={300}/></div>}
          <div className="ag-f"><label>Notas</label><textarea rows={2} value={f.descripcion} onChange={e => set('descripcion', e.target.value)} placeholder="Opcional"/></div>
          <label className="ag-chk2"><input type="checkbox" checked={f.privado} onChange={e => set('privado', e.target.checked)}/><Lock size={13}/> Privado: los demás solo ven "Ocupado"</label>
        </div>
        <div className="ag-md-f">
          <button className="ag-b" onClick={onClose}>Cancelar</button>
          <button className="ag-b pri" onClick={guardar} disabled={guardando}><Check size={15}/>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  )
}

// ── Detalle ──────────────────────────────────────────────────────────────────
function Detalle({ ev, cat, onClose, onEditar, onCambio }) {
  const x = ev.extendedProps, tipo = cat.tipos.find(t => t.codigo === x.tipo)
  const pid = Object.fromEntries(cat.personas.map(p => [p.id, p]))
  const miRespuesta = x.respuestas?.find(r => r.id === cat.yo)
  const cuando = ev.allDay
    ? (() => { const a = ymd(ev.start), b = ev.end ? sumar(ymd(ev.end), -1) : a; return a === b ? fLarga(a) : `Del ${fLarga(a)} al ${fLarga(b)}` })()
    : `${fLarga(ymd(ev.start))} · ${hm(ev.start)} – ${ev.end ? hm(ev.end) : ''}`
  const borrar = async (solo) => {
    if (!window.confirm(solo ? 'Quitar solo este día de la serie?' : '¿Eliminar esta actividad?')) return
    try { const r = await api.delete(`/agenda/eventos/${x.evento_id}${solo ? `?fecha=${x.fecha_ocurrencia}` : ''}`); toast.success(r.data.mensaje); onCambio() }
    catch (e) { toast.error(errorDe(e, 'No se pudo eliminar')) }
  }
  const responder = async r => {
    try { const res = await api.post(`/agenda/eventos/${x.evento_id}/respuesta`, { respuesta: r }); toast.success(res.data.mensaje); onCambio() }
    catch (e) { toast.error(errorDe(e, 'No se pudo responder')) }
  }
  const enlace = x.origen === 'SERVICIO' ? '/servicios' : x.origen === 'RECAUDO' ? '/recaudo' : null
  return (
    <div className="ag-ov">
      <div className="ag-md">
        <div className="ag-md-h">
          <span className="ag-dot" style={{ '--c': ev.backgroundColor, width: 14, height: 14 }}/>
          <h2>{ev.title}</h2>
          <button className="ag-x" onClick={onClose} title="Cerrar"><X size={17}/></button>
        </div>
        <div className="ag-md-b">
          <div className="ag-det"><Clock size={16}/><div style={{ textTransform: 'capitalize' }}>{cuando}{x.recurrencia && x.recurrencia !== 'NINGUNA' && <div style={{ textTransform: 'none', fontSize: 12.5, color: '#64748B' }}><Repeat size={12} style={{ verticalAlign: -1 }}/> {REPETIR[x.recurrencia]}{x.recurrencia_hasta ? ` hasta el ${x.recurrencia_hasta.split('-').reverse().join('/')}` : ''}</div>}</div></div>
          <div className="ag-det"><CalendarDays size={16}/><div>{tipo?.nombre || x.tipo}{x.origen !== 'MANUAL' && <span style={{ color: '#64748B' }}> · se llena sola desde {x.origen === 'SERVICIO' ? 'Servicios' : x.origen === 'RECAUDO' ? 'Recaudo' : 'los datos de cada persona'}</span>}{x.ref ? ` · ${x.ref}` : ''}</div></div>
          {x.ubicacion && <div className="ag-det"><MapPin size={16}/><div>{x.ubicacion}</div></div>}
          {x.descripcion && <div className="ag-det"><Pencil size={16}/><div style={{ whiteSpace: 'pre-wrap' }}>{x.descripcion}</div></div>}
          <div className="ag-det"><Users size={16}/>
            <div>{x.participantes?.length ? x.participantes.map(id => {
              const p = pid[id], r = x.respuestas?.find(y => y.id === id)?.respuesta
              return <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                <span className="ag-av" style={{ background: p?.color || '#94A3B8' }}>{ini(p?.nombre)}</span>{p?.nombre || 'Persona'}
                {r === 'ACEPTA' && <span style={{ color: '#15803D', fontSize: 11.5, fontWeight: 800 }}>· asiste</span>}
                {r === 'RECHAZA' && <span style={{ color: '#B91C1C', fontSize: 11.5, fontWeight: 800 }}>· no asiste</span>}
                {r === 'PENDIENTE' && <span style={{ color: '#94A3B8', fontSize: 11.5, fontWeight: 700 }}>· sin responder</span>}
                {(() => { const en = x.respuestas?.find(y => y.id === id)?.respuesta_en; return en && r !== 'PENDIENTE' ? <span style={{ color: '#94A3B8', fontSize: 11 }}>· {x.creado_por && id === 'u:' + x.creado_por ? 'lo agendó' : r === 'ACEPTA' ? 'confirmó' : 'respondió'} el {new Date(en).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} a las {new Date(en).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}</span> : null })()}
              </div>
            }) : <span style={{ color: '#94A3B8' }}>Sin personal asignado</span>}</div>
          </div>
          {x.origen === 'MANUAL' && !x.es_ausencia && <div className="ag-det"><AlarmClock size={16}/><div>{x.recordatorio_min == null ? 'Sin recordatorio' : `Recordatorio ${RECORDAR[x.recordatorio_min] ? RECORDAR[x.recordatorio_min].toLowerCase() : `${x.recordatorio_min} minutos antes`} (campanita y correo)`}</div></div>}
          {x.creador && <div style={{ fontSize: 12, color: '#94A3B8' }}>Agendado por {x.creador}{x.privado ? ' · privado' : ''}</div>}
        </div>
        <div className="ag-md-f" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {miRespuesta && x.origen === 'MANUAL' && !x.es_ausencia && <>
              <button className="ag-b" onClick={() => responder('ACEPTA')} disabled={miRespuesta.respuesta === 'ACEPTA'}>Asistiré</button>
              <button className="ag-b" onClick={() => responder('RECHAZA')} disabled={miRespuesta.respuesta === 'RECHAZA'}>No asistiré</button>
            </>}
            {enlace && <button className="ag-b" onClick={() => window.open(enlace, '_blank', 'noopener')}>Abrir {x.origen === 'SERVICIO' ? 'servicio' : 'recaudo'} <ExternalLink size={13}/></button>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {x.editable && x.recurrencia !== 'NINGUNA' && <button className="ag-b pel" onClick={() => borrar(true)}><Trash2 size={14}/>Solo este día</button>}
            {x.editable && <button className="ag-b pel" onClick={() => borrar(false)}><Trash2 size={14}/>{x.recurrencia !== 'NINGUNA' ? 'Toda la serie' : 'Eliminar'}</button>}
            {x.editable && <button className="ag-b pri" onClick={onEditar}><Pencil size={14}/>Editar</button>}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Buscar día para reunión ──────────────────────────────────────────────────
function BuscarDia({ cat, onClose, onElegir }) {
  const hoy = ymd(new Date())
  const [personas, setPersonas] = useState([cat.yo])
  const [desde, setDesde] = useState(hoy), [hasta, setHasta] = useState(sumar(hoy, 13))
  const [duracion, setDuracion] = useState(60), [hi, setHi] = useState('08:00'), [hf, setHf] = useState('18:00')
  const [sabado, setSabado] = useState(true)
  const [res, setRes] = useState(null), [cargando, setCargando] = useState(false)
  const pid = Object.fromEntries(cat.personas.map(p => [p.id, p]))
  const buscar = async () => {
    if (!personas.length) return toast.error('Elija quiénes deben asistir')
    setCargando(true)
    try {
      const r = await api.get('/agenda/disponibilidad', { params: { personas: personas.join(','), desde, hasta, duracion, hora_ini: hi, hora_fin: hf, dias: sabado ? '1,2,3,4,5,6' : '1,2,3,4,5' } })
      setRes(r.data.data)
    } catch (e) { toast.error(errorDe(e, 'No se pudo consultar la disponibilidad')) } finally { setCargando(false) }
  }
  const ESTADO = { LIBRE: 'Todos libres', PARCIAL: 'Hay espacio', SIN_ESPACIO: 'Sin espacio', NO_LABORABLE: 'No laborable' }
  return (
    <div className="ag-ov">
      <div className="ag-md ancho">
        <div className="ag-md-h"><CalendarSearch size={20} color="#4338CA"/><h2>Buscar día para una reunión</h2><button className="ag-x" onClick={onClose} title="Cerrar"><X size={17}/></button></div>
        <div className="ag-md-b">
          <div className="ag-f"><label>¿Quiénes deben asistir?</label><SelectorPersonas personas={cat.personas} valor={personas} onChange={setPersonas}/></div>
          <div className="ag-row">
            <div className="ag-f"><label>Desde</label><input type="date" value={desde} onChange={e => setDesde(e.target.value)}/></div>
            <div className="ag-f"><label>Hasta</label><input type="date" value={hasta} min={desde} onChange={e => setHasta(e.target.value)}/></div>
            <div className="ag-f"><label>Duración</label><select value={duracion} onChange={e => setDuracion(+e.target.value)}>{[30, 60, 90, 120, 180, 240].map(m => <option key={m} value={m}>{m < 60 ? `${m} minutos` : `${m / 60} hora${m > 60 ? 's' : ''}`}</option>)}</select></div>
            <div className="ag-f"><label>Jornada</label><div style={{ display: 'flex', gap: 6 }}><input type="time" style={{ minWidth: 0 }} value={hi} onChange={e => setHi(e.target.value)}/><input type="time" style={{ minWidth: 0 }} value={hf} onChange={e => setHf(e.target.value)}/></div></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <label className="ag-chk2"><input type="checkbox" checked={sabado} onChange={e => setSabado(e.target.checked)}/> Incluir sábados</label>
            <button className="ag-b pri" onClick={buscar} disabled={cargando} style={{ marginLeft: 'auto' }}><Search size={14}/>{cargando ? 'Buscando…' : 'Buscar'}</button>
          </div>
          {res && res.map(d => (
            <div key={d.fecha} className={`ag-dia ${d.estado}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <b style={{ textTransform: 'capitalize', fontSize: 13.5 }}>{fLarga(d.fecha)}</b>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: d.estado === 'LIBRE' ? '#15803D' : d.estado === 'PARCIAL' ? '#B45309' : '#B91C1C' }}>{ESTADO[d.estado]}</span>
              </div>
              {d.ausentes.length > 0 && <div style={{ fontSize: 12, color: '#B91C1C', marginTop: 4 }}>Ausentes: {d.ausentes.map(a => `${a.persona} (${a.que})`).join(', ')}</div>}
              {d.ocupados.length > 0 && <div style={{ fontSize: 12, color: '#92400E', marginTop: 2 }}>Ocupados: {d.ocupados.map(a => `${a.persona.split(' ')[0]} ${a.todo_el_dia ? `(${a.que}, todo el día)` : `${a.desde.slice(11, 16)}–${a.hasta.slice(11, 16)}`}`).join(' · ')}</div>}
              <div>{d.huecos.map(h => (
                <button key={h.desde} className="ag-hueco" title="Agendar aquí" onClick={() => onElegir({ fecha: d.fecha, hora: h.desde.slice(11, 16), duracion, personas })}>
                  <Plus size={12}/>{h.desde.slice(11, 16)} – {h.hasta.slice(11, 16)}
                </button>))}</div>
            </div>
          ))}
          {res && !res.some(d => d.huecos.length) && <div style={{ color: '#B91C1C', fontSize: 13 }}>No hay un espacio común en ese rango. Pruebe con menos personas, otra jornada o más días.</div>}
          {!res && <div style={{ fontSize: 12.5, color: '#64748B' }}>Elija las personas y el rango: verá los días y horas en que todas están libres, quién está ausente y quién está ocupado. Haga clic en un espacio verde para agendar la reunión.</div>}
          {res && personas.length > 0 && <div style={{ fontSize: 11.5, color: '#94A3B8', marginTop: 8 }}>Personas: {personas.map(p => pid[p]?.nombre).join(', ')}</div>}
        </div>
      </div>
    </div>
  )
}

// ── Cumpleaños / color de una persona ────────────────────────────────────────
function DatosPersona({ persona, onClose, onGuardado }) {
  const [nac, setNac] = useState(persona.nacimiento ? String(persona.nacimiento).slice(0, 10) : '')
  const [color, setColor] = useState(persona.color)
  const guardar = async () => {
    try { const r = await api.patch(`/agenda/personas/${persona.id}`, { fecha_nacimiento: nac || null, color: persona.tipo === 'USUARIO' ? color : null }); toast.success(r.data.mensaje); onGuardado() }
    catch (e) { toast.error(errorDe(e, 'No se pudo guardar')) }
  }
  return (
    <div className="ag-ov">
      <div className="ag-md" style={{ width: 'min(420px,100%)' }}>
        <div className="ag-md-h"><Cake size={18} color="#DB2777"/><h2>{persona.nombre}</h2><button className="ag-x" onClick={onClose} title="Cerrar"><X size={17}/></button></div>
        <div className="ag-md-b">
          <div className="ag-f"><label>Fecha de nacimiento (para el cumpleaños)</label><input type="date" value={nac} onChange={e => setNac(e.target.value)}/></div>
          {persona.tipo === 'USUARIO' && <div className="ag-f"><label>Color en la agenda</label><input type="color" value={color} onChange={e => setColor(e.target.value)} style={{ height: 40, padding: 3 }}/></div>}
        </div>
        <div className="ag-md-f"><button className="ag-b" onClick={onClose}>Cancelar</button><button className="ag-b pri" onClick={guardar}><Check size={15}/>Guardar</button></div>
      </div>
    </div>
  )
}

// ── Página ───────────────────────────────────────────────────────────────────
export default function AgendaPage() {
  const cal = useRef(null)
  const [cat, setCat] = useState(null)
  const [sel, setSel] = useState([])
  const [ocultosTipo, setOcultosTipo] = useState([])
  const [qPer, setQPer] = useState('')
  const [form, setForm] = useState(null)
  const [detalle, setDetalle] = useState(null)
  const [buscar, setBuscar] = useState(false)
  const [datosPer, setDatosPer] = useState(null)
  const [ausentesHoy, setAusentesHoy] = useState([])
  const [panel, setPanel] = useState(false)
  const [movil, setMovil] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)')
    const f = e => { setMovil(e.matches); if (!e.matches) setPanel(false) }
    mq.addEventListener('change', f); return () => mq.removeEventListener('change', f)
  }, [])
  // En el celular la vista por defecto es el día; en pantalla grande, la semana
  const [telefono, setTelefono] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const f = e => setTelefono(e.matches)
    mq.addEventListener('change', f); return () => mq.removeEventListener('change', f)
  }, [])
  useEffect(() => { const api_ = cal.current?.getApi(); if (api_) api_.changeView(telefono ? 'timeGridDay' : 'timeGridWeek') }, [telefono])

  const cargarCat = useCallback(() => api.get('/agenda/catalogos').then(r => {
    const d = r.data.data; setCat(d)
    if (!d.admin) { setSel([d.yo]); return }
    setSel(s => s.length ? s : (() => { try { const g = JSON.parse(localStorage.getItem('agenda-sel') || 'null'); if (Array.isArray(g) && g.length) return g } catch { /* sin preferencia guardada */ } return d.personas.filter(p => p.tipo === 'USUARIO').map(p => p.id) })())
  }).catch(e => toast.error(errorDe(e, 'No se pudo cargar la agenda'))), [])
  useEffect(() => { cargarCat() }, [cargarCat])
  useEffect(() => { try { if (sel.length) localStorage.setItem('agenda-sel', JSON.stringify(sel)) } catch { /* almacenamiento no disponible */ } }, [sel])

  const tiposMap = useMemo(() => Object.fromEntries((cat?.tipos || []).map(t => [t.codigo, t])), [cat])
  const pid = useMemo(() => Object.fromEntries((cat?.personas || []).map(p => [p.id, p])), [cat])

  // Ausentes de hoy (de todas las personas)
  useEffect(() => {
    if (!cat) return
    const h = ymd(new Date())
    api.get('/agenda/eventos', { params: { desde: h, hasta: h } }).then(r => setAusentesHoy(r.data.data.filter(e => e.es_ausencia))).catch(() => {})
  }, [cat])

  const fuente = useCallback((info, ok, falla) => {
    if (!sel.length) return ok([])
    api.get('/agenda/eventos', { params: { desde: ymd(info.start), hasta: ymd(new Date(info.end.getTime() - 1)), personas: sel.join(',') } })
      .then(r => ok(r.data.data.filter(e => !ocultosTipo.includes(e.tipo)).map(e => {
        const t = tiposMap[e.tipo], color = e.color || t?.color || '#64748B'
        return {
          id: e.id, title: e.titulo, start: e.inicio, end: e.fin, allDay: e.todo_el_dia, backgroundColor: color, borderColor: color,
          editable: e.editable && e.recurrencia === 'NINGUNA', classNames: [e.es_ausencia ? 'ausencia' : '', e.origen !== 'MANUAL' ? 'auto' : ''], extendedProps: e,
        }
      })))
      .catch(e => { toast.error(errorDe(e, 'No se pudieron cargar las actividades')); falla(e) })
  }, [sel, ocultosTipo, tiposMap])

  const refrescar = () => { cal.current?.getApi().refetchEvents(); const h = ymd(new Date()); api.get('/agenda/eventos', { params: { desde: h, hasta: h } }).then(r => setAusentesHoy(r.data.data.filter(e => e.es_ausencia))).catch(() => {}) }
  useEffect(() => { cal.current?.getApi().refetchEvents() }, [fuente])

  const nuevo = (desde, hasta, todo) => {
    const a = desde || new Date(), b = hasta || new Date(a.getTime() + 3600e3)
    const redondo = d => { const x = new Date(d); x.setMinutes(x.getMinutes() < 30 ? 0 : 30, 0, 0); return x }
    const ra = desde ? a : redondo(a), rb = hasta ? b : new Date(ra.getTime() + 3600e3)
    setForm({ fecha_ini: ymd(ra), hora_ini: hm(ra), fecha_fin: todo ? sumar(ymd(rb), -1) : ymd(rb), hora_fin: hm(rb), todo_el_dia: !!todo })
  }
  const editar = ev => {
    const x = ev.extendedProps
    // Una serie se edita completa: se parte de su primer día real, no del día que se tocó
    const i0 = x.recurrencia !== 'NINGUNA' ? x.serie_inicio : x.inicio, f0 = x.recurrencia !== 'NINGUNA' ? x.serie_fin : x.fin
    const fi = ev.allDay ? i0 : i0.slice(0, 10), ff = ev.allDay ? sumar(f0, -1) : f0.slice(0, 10)
    setDetalle(null)
    setForm({ ...x, evento_id: x.evento_id, fecha_ini: fi, hora_ini: ev.allDay ? '09:00' : i0.slice(11, 16), fecha_fin: ff, hora_fin: ev.allDay ? '10:00' : f0.slice(11, 16) })
  }
  const mover = async info => {
    const ev = info.event, x = ev.extendedProps
    const end = ev.end || new Date(ev.start.getTime() + (ev.allDay ? 864e5 : 3600e3))
    try {
      const r = await api.put(`/agenda/eventos/${x.evento_id}`, {
        tipo: x.tipo, titulo: x.titulo, todo_el_dia: ev.allDay, recurrencia: 'NINGUNA', participantes: x.participantes, ubicacion: x.ubicacion, descripcion: x.descripcion, privado: x.privado,
        inicio: ev.allDay ? ymd(ev.start) : conZona(ymd(ev.start), hm(ev.start)), fin: ev.allDay ? ymd(end) : conZona(ymd(end), hm(end)),
      })
      toast.success(r.data.mensaje); refrescar()
    } catch (e) { info.revert(); toast.error(errorDe(e, 'No se pudo mover')) }
  }

  if (!cat) return <div style={{ padding: 40, color: '#94A3B8' }}><style>{CSS}</style>Cargando agenda…</div>
  const b = qPer.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const coincide = p => !b || p.nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(b)
  const usuarios = cat.personas.filter(p => p.tipo === 'USUARIO' && coincide(p))
  const personal = cat.personas.filter(p => p.tipo === 'PERSONAL' && coincide(p))
  const toggle = id => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  const Persona = ({ p }) => (
    <div className="ag-per" onClick={() => cat.admin && toggle(p.id)} title={!cat.admin ? 'Su agenda' : sel.includes(p.id) ? 'Ocultar su agenda' : 'Ver su agenda'}>
      <span className={`ag-chk${sel.includes(p.id) ? ' on' : ''}`} style={{ '--c': p.color }}>{sel.includes(p.id) && <Check size={11} color="#fff" strokeWidth={3.5}/>}</span>
      <div style={{ flex: 1, minWidth: 0 }}>{p.nombre}{p.id === cat.yo && <span style={{ color: '#4338CA', fontWeight: 800 }}> · yo</span>}<small>{p.tipo === 'USUARIO' ? (ROLES[p.cargo] || p.cargo) : p.cargo}</small></div>
      {(cat.admin || p.id === cat.yo) && <button type="button" onClick={e => { e.stopPropagation(); setDatosPer(p) }} title="Cumpleaños y color" style={{ border: 'none', background: 'none', cursor: 'pointer', color: p.nacimiento ? '#DB2777' : '#CBD5E1', padding: 2, display: 'flex' }}><Cake size={14}/></button>}
    </div>
  )

  return (
    <div className="ag">
      <style>{CSS}</style>
      {panel && <div className="ag-velo"/>}
      <aside className={`ag-side${panel ? ' abierto' : ''}`}>
        <button className="ag-x ag-side-x" onClick={() => setPanel(false)} title="Cerrar"><X size={17}/></button>
        <div className="ag-side-top">
          <button className="ag-crear" onClick={() => { setPanel(false); nuevo() }}><Plus size={16} color="#16A34A" strokeWidth={3}/>Crear</button>
          <button className="ag-btn2" onClick={() => { setPanel(false); setBuscar(true) }}><CalendarSearch size={15}/>Buscar día para reunión</button>
        </div>
        <div className="ag-scroll">
          {ausentesHoy.length > 0 && <>
            <div className="ag-sec">Ausentes hoy</div>
            {ausentesHoy.map(a => <div key={a.id} className="ag-aus"><b>{a.participantes.map(id => pid[id]?.nombre).filter(Boolean).join(', ')}</b> · {a.tipo_nombre}{!a.todo_el_dia ? ` (${a.inicio.slice(11, 16)}–${a.fin.slice(11, 16)})` : ''}</div>)}
          </>}
          {!cat.admin && <>
            <div className="ag-sec">Mi agenda</div>
            {cat.personas.filter(p => p.id === cat.yo).map(p => <Persona key={p.id} p={p}/>)}
            <div style={{ fontSize: 11.5, color: '#64748B', margin: '6px 4px 0', lineHeight: 1.45 }}>Aquí ve lo que usted creó, las reuniones a las que lo invitaron y lo que le asignaron. Para saber cuándo están libres los demás, use "Buscar día para reunión".</div>
          </>}
          {cat.admin && <>
          <div className="ag-sec">Agendas</div>
          <input className="ag-buscar" value={qPer} onChange={e => setQPer(e.target.value)} placeholder="Buscar persona"/>
          <div className="ag-sec">Usuarios ({usuarios.length})
            <span><button onClick={() => setSel(s => [...new Set([...s, ...usuarios.map(p => p.id)])])}>Todos</button> · <button onClick={() => setSel(s => s.filter(id => !usuarios.some(p => p.id === id)))}>Ninguno</button></span>
          </div>
          {usuarios.map(p => <Persona key={p.id} p={p}/>)}
          <div className="ag-sec">Personal de servicios ({personal.length})
            <span><button onClick={() => setSel(s => [...new Set([...s, ...personal.map(p => p.id)])])}>Todos</button> · <button onClick={() => setSel(s => s.filter(id => !personal.some(p => p.id === id)))}>Ninguno</button></span>
          </div>
          {personal.slice(0, b ? 200 : 40).map(p => <Persona key={p.id} p={p}/>)}
          {!b && personal.length > 40 && <div style={{ fontSize: 11.5, color: '#94A3B8', padding: '4px 6px' }}>Escriba un nombre para ver el resto del personal.</div>}
          </>}
          <div className="ag-sec">Tipos</div>
          {cat.tipos.map(t => (
            <div key={t.codigo} className="ag-per" onClick={() => setOcultosTipo(o => o.includes(t.codigo) ? o.filter(x => x !== t.codigo) : [...o, t.codigo])}>
              <span className={`ag-chk${!ocultosTipo.includes(t.codigo) ? ' on' : ''}`} style={{ '--c': t.color }}>{!ocultosTipo.includes(t.codigo) && <Check size={11} color="#fff" strokeWidth={3.5}/>}</span>
              <div>{t.nombre}{t.automatico && <small>Se llena sola</small>}{t.es_ausencia && <small>Ausencia</small>}</div>
            </div>
          ))}
        </div>
      </aside>

      <main className="ag-main">
        <div className="ag-head"><h1><CalendarDays size={22} color="#4338CA"/>Agenda</h1>
          <span className="ag-solo-pc" style={{ fontSize: 12, color: '#64748B' }}>{sel.length} agenda{sel.length === 1 ? '' : 's'} a la vista</span>
          <button className="ag-ibtn ag-solo-movil" onClick={() => setPanel(true)}><Users size={15}/>{cat.admin ? `Personas (${sel.length})` : 'Mi agenda'}{ausentesHoy.length > 0 && <span style={{ background: '#DC2626', color: '#fff', borderRadius: 10, padding: '0 6px', fontSize: 10.5 }}>{ausentesHoy.length} ausente{ausentesHoy.length > 1 ? 's' : ''}</span>}</button>
          <button className="ag-ibtn ag-solo-movil" onClick={() => setBuscar(true)} title="Buscar día para reunión"><CalendarSearch size={15}/>Buscar día</button>
        </div>
        <div className="ag-cal">
          <FullCalendar
            ref={cal}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
            locale={esLocale} timeZone="local" firstDay={1}
            initialView={telefono ? 'timeGridDay' : 'timeGridWeek'} height="100%"
            headerToolbar={movil ? { left: 'prev,next', center: 'title', right: 'today' } : { left: 'today prev,next', center: 'title', right: 'timeGridDay,timeGridWeek,dayGridMonth,listWeek' }}
            footerToolbar={movil ? { center: 'timeGridDay,timeGridWeek,dayGridMonth,listWeek' } : false}
            views={movil ? {
              timeGrid: { titleFormat: { month: 'short', day: 'numeric' }, dayHeaderFormat: { weekday: 'short', day: 'numeric' } },
              dayGridMonth: { titleFormat: { month: 'long', year: 'numeric' }, dayHeaderFormat: { weekday: 'narrow' } },
              listWeek: { titleFormat: { month: 'short', day: 'numeric' } },
            } : undefined}
            longPressDelay={350}
            buttonText={{ today: 'Hoy', day: 'Día', week: 'Semana', month: 'Mes', list: 'Lista' }}
            allDayText="Todo el día" nowIndicator scrollTime="07:00:00" slotDuration="00:30:00" expandRows
            dayMaxEvents={4} navLinks selectable selectMirror
            events={fuente}
            select={info => { nuevo(info.start, info.end, info.allDay); info.view.calendar.unselect() }}
            eventClick={info => setDetalle(info.event)}
            eventDrop={mover} eventResize={mover}
            noEventsText="No hay actividades en este periodo"
            eventContent={arg => {
              const x = arg.event.extendedProps, ps = (x.participantes || []).filter(id => sel.includes(id))
              const quien = ps.length && sel.length > 1 ? ps.slice(0, 3).map(id => pid[id]?.nombre?.split(' ')[0]).filter(Boolean).join(', ') + (ps.length > 3 ? ` +${ps.length - 3}` : '') : ''
              return (
                <div className="ag-ev">
                  {!arg.event.allDay && arg.timeText && <span className="q">{arg.timeText} </span>}
                  <b>{arg.event.title}</b>
                  {quien && <div className="q">{quien}</div>}
                </div>
              )
            }}
          />
        </div>
      </main>

      <button className="ag-fab" onClick={() => nuevo()} title="Crear"><Plus size={26} strokeWidth={2.6}/></button>

      {form && <FormEvento inicial={form} cat={cat} onClose={() => setForm(null)} onGuardado={() => { setForm(null); refrescar() }}/>}
      {detalle && <Detalle ev={detalle} cat={cat} onClose={() => setDetalle(null)} onEditar={() => editar(detalle)} onCambio={() => { setDetalle(null); refrescar() }}/>}
      {buscar && <BuscarDia cat={cat} onClose={() => setBuscar(false)} onElegir={({ fecha, hora, duracion, personas }) => {
        setBuscar(false)
        const a = new Date(`${fecha}T${hora}:00`), z = new Date(a.getTime() + duracion * 60e3)
        setForm({ tipo: 'REUNION', fecha_ini: fecha, hora_ini: hora, fecha_fin: ymd(z), hora_fin: hm(z), participantes: personas })
      }}/>}
      {datosPer && <DatosPersona persona={datosPer} onClose={() => setDatosPer(null)} onGuardado={() => { setDatosPer(null); cargarCat().then(refrescar) }}/>}
    </div>
  )
}
