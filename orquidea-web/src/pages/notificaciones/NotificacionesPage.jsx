/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Centro de notificaciones y reglas del vigilante      ║
 * ║  Archivo         : pages/notificaciones/NotificacionesPage.jsx          ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Todas las notificaciones del usuario con filtros. Administración ve además
 * las reglas del vigilante: activarlas, mandarlas por correo y revisar ya.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, CircleCheck, RefreshCw, Settings2, Mail } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import { useAuthStore } from '../../store/auth.store.js'
import { SEVERIDAD, MODULO_AVISO, aspecto, hace } from '../../components/layout/avisosComun.js'

const CSS = `
.nt { display:flex; flex-direction:column; height:100%; min-height:0; background:#F6F7FB; }
.nt-head { background:#fff; border-bottom:1.5px solid #ECEDF8; padding:16px 22px 0; }
.nt-top { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.nt-ic { width:42px; height:42px; border-radius:12px; background:linear-gradient(135deg,#4338CA,#6366F1); display:flex; align-items:center; justify-content:center; }
.nt-tit { font-size:18px; font-weight:800; color:#0F1035; }
.nt-sub { font-size:12.5px; color:#64748B; }
.nt-tabs { display:flex; gap:4px; margin-top:12px; overflow-x:auto; }
.nt-tab { border:none; background:none; padding:9px 14px; font-size:13px; font-weight:700; color:#64748B; cursor:pointer; border-bottom:2.5px solid transparent; display:flex; align-items:center; gap:6px; white-space:nowrap; font-family:inherit; }
.nt-tab.on { color:#4338CA; border-bottom-color:#4338CA; }
.nt-body { flex:1; min-height:0; overflow-y:auto; padding:18px 22px 30px; }
.nt-fil { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:14px; }
.nt-chip { border:1.5px solid #E2E8F0; background:#fff; border-radius:20px; padding:5px 12px; font-size:12.5px; font-weight:700; color:#475569; cursor:pointer; display:flex; align-items:center; gap:6px; font-family:inherit; }
.nt-chip.on { border-color:#4338CA; background:#EEF2FF; color:#4338CA; }
.nt-chip i { font-style:normal; font-size:11px; background:#F1F5F9; color:#475569; border-radius:10px; padding:0 6px; }
.nt-chip.on i { background:#4338CA; color:#fff; }
.nt-sep { width:1px; height:22px; background:#E2E8F0; margin:0 4px; }
.nt-btn { border:1.5px solid #E2E8F0; background:#fff; border-radius:10px; padding:7px 12px; font-size:12.5px; font-weight:800; color:#4338CA; cursor:pointer; display:flex; align-items:center; gap:6px; font-family:inherit; }
.nt-btn:disabled { opacity:.6; cursor:default; }
.nt-lista { background:#fff; border:1.5px solid #ECEDF8; border-radius:14px; overflow:hidden; }
.nt-it { display:flex; gap:12px; padding:13px 16px; border-bottom:1px solid #F1F2F8; cursor:pointer; border-left:4px solid transparent; }
.nt-it:last-child { border-bottom:none; }
.nt-it:hover { background:#FAFBFF; }
.nt-it.nuevo { background:#F7F8FF; }
.nt-it.resuelto { opacity:.6; }
.nt-av { width:38px; height:38px; border-radius:11px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.nt-t { font-size:13.5px; font-weight:700; color:#111827; }
.nt-m { font-size:12.5px; color:#475569; margin-top:2px; line-height:1.4; }
.nt-f { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:5px; font-size:11.5px; color:#94A3B8; }
.nt-sev { font-size:10px; font-weight:800; padding:1px 8px; border-radius:20px; text-transform:uppercase; letter-spacing:.3px; }
.nt-mod { font-weight:700; color:#64748B; }
.nt-ok { color:#15803D; font-weight:700; display:inline-flex; align-items:center; gap:3px; }
.nt-vacio { padding:40px 16px; text-align:center; color:#94A3B8; font-size:13.5px; }
.nt-pag { display:flex; justify-content:center; gap:8px; margin-top:14px; align-items:center; font-size:12.5px; color:#64748B; }
.nt-tabla { width:100%; border-collapse:collapse; background:#fff; border:1.5px solid #ECEDF8; border-radius:14px; overflow:hidden; font-size:12.5px; }
.nt-tabla th { text-align:left; background:#F8FAFC; color:#64748B; font-size:11px; text-transform:uppercase; letter-spacing:.4px; padding:9px 12px; }
.nt-tabla td { padding:10px 12px; border-top:1px solid #F1F2F8; vertical-align:top; color:#334155; }
.nt-sw { position:relative; width:36px; height:20px; border-radius:20px; border:none; cursor:pointer; background:#CBD5E1; transition:background .15s; flex-shrink:0; }
.nt-sw::after { content:''; position:absolute; top:2px; left:2px; width:16px; height:16px; border-radius:50%; background:#fff; transition:left .15s; }
.nt-sw.on { background:#4338CA; }
.nt-sw.on::after { left:18px; }
.nt-err { color:#B91C1C; font-size:11.5px; margin-top:3px; }
.nt-tablaw { overflow-x:auto; }
@media (max-width: 720px) { .nt-head { padding:12px 14px 0; } .nt-body { padding:12px 12px 24px; } }
`

const ESTADOS = [['abiertos', 'Pendientes'], ['sin_leer', 'Sin leer'], ['resueltos', 'Resueltas'], ['todos', 'Todas']]
const POR_PAGINA = 50

export default function NotificacionesPage() {
  const rol = useAuthStore(s => s.usuario?.rol)
  const esAdmin = rol === 'superadmin' || rol === 'administrador'
  const [tab, setTab] = useState('avisos')

  return (
    <div className="nt">
      <style>{CSS}</style>
      <div className="nt-head">
        <div className="nt-top">
          <div className="nt-ic"><Bell size={20} color="#fff"/></div>
          <div style={{ flex: 1 }}>
            <div className="nt-tit">Centro de notificaciones</div>
            <div className="nt-sub">El vigilante revisa todos los módulos cada 3 minutos y avisa lo que necesita atención</div>
          </div>
        </div>
        <div className="nt-tabs">
          <button className={`nt-tab${tab === 'avisos' ? ' on' : ''}`} onClick={() => setTab('avisos')}><Bell size={15}/>Mis notificaciones</button>
          {esAdmin && <button className={`nt-tab${tab === 'reglas' ? ' on' : ''}`} onClick={() => setTab('reglas')}><Settings2 size={15}/>Reglas del vigilante</button>}
        </div>
      </div>
      <div className="nt-body">
        {tab === 'avisos' ? <MisAvisos/> : <Reglas/>}
      </div>
    </div>
  )
}

function MisAvisos() {
  const navigate = useNavigate()
  const [estado, setEstado] = useState('abiertos')
  const [modulo, setModulo] = useState('')
  const [severidad, setSeveridad] = useState('')
  const [pagina, setPagina] = useState(1)
  const [d, setD] = useState(null)

  const cargar = useCallback(() => {
    api.get('/avisos/centro', { params: { estado, modulo: modulo || undefined, severidad: severidad || undefined, pagina, por_pagina: POR_PAGINA } })
      .then(r => setD(r.data.data)).catch(() => toast.error('No se pudieron cargar las notificaciones'))
  }, [estado, modulo, severidad, pagina])
  useEffect(() => { cargar(); const id = setInterval(cargar, 20000); return () => clearInterval(id) }, [cargar])
  useEffect(() => { setPagina(1) }, [estado, modulo, severidad])

  const porModulo = {}, porSev = {}
  for (const r of d?.resumen || []) {
    porModulo[r.modulo] = (porModulo[r.modulo] || 0) + r.n
    porSev[r.severidad] = (porSev[r.severidad] || 0) + r.n
  }
  const abrir = a => {
    if (!a.leido) api.post(`/avisos/${a.id}/leido`).catch(() => {})
    if (a.enlace) navigate(a.enlace)
  }
  const leerTodo = () => api.post('/avisos/leidos').then(() => { toast.success('Notificaciones marcadas como leídas'); cargar() })
    .catch(() => toast.error('No se pudieron marcar como leídas'))
  const paginas = d ? Math.max(1, Math.ceil(d.total / POR_PAGINA)) : 1

  return <>
    <div className="nt-fil">
      {ESTADOS.map(([k, l]) => <button key={k} className={`nt-chip${estado === k ? ' on' : ''}`} onClick={() => setEstado(k)}>{l}</button>)}
      <span className="nt-sep"/>
      {Object.entries(SEVERIDAD).map(([k, s]) => (
        <button key={k} className={`nt-chip${severidad === k ? ' on' : ''}`} onClick={() => setSeveridad(v => v === k ? '' : k)}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }}/>{s.label}{porSev[k] ? <i>{porSev[k]}</i> : null}
        </button>
      ))}
      <span style={{ flex: 1 }}/>
      <button className="nt-btn" onClick={leerTodo}><CheckCheck size={14}/>Marcar todo como leído</button>
    </div>
    <div className="nt-fil">
      <button className={`nt-chip${!modulo ? ' on' : ''}`} onClick={() => setModulo('')}>Todos los módulos</button>
      {Object.entries(MODULO_AVISO).filter(([k]) => porModulo[k] || modulo === k).map(([k, m]) => (
        <button key={k} className={`nt-chip${modulo === k ? ' on' : ''}`} onClick={() => setModulo(v => v === k ? '' : k)}>
          <m.Icono size={13}/>{m.label}{porModulo[k] ? <i>{porModulo[k]}</i> : null}
        </button>
      ))}
    </div>

    {!d ? <div className="nt-vacio">Cargando…</div> : !d.avisos.length ? (
      <div className="nt-lista"><div className="nt-vacio">{estado === 'abiertos' ? '✓ Todo en orden: no hay nada pendiente.' : 'No hay notificaciones con estos filtros.'}</div></div>
    ) : (
      <div className="nt-lista">
        {d.avisos.map(a => {
          const [Ic, c, bg] = aspecto(a)
          const sev = a.modulo && a.modulo !== 'agenda' ? SEVERIDAD[a.severidad] : null
          return (
            <div key={a.id} className={`nt-it${a.leido ? '' : ' nuevo'}${a.resuelto ? ' resuelto' : ''}`}
              style={sev && !a.resuelto ? { borderLeftColor: sev.color } : undefined} onClick={() => abrir(a)}>
              <div className="nt-av" style={{ background: bg }}><Ic size={18} color={c}/></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="nt-t">{a.titulo}</div>
                {a.mensaje && <div className="nt-m">{a.mensaje}</div>}
                <div className="nt-f">
                  {sev && <span className="nt-sev" style={{ color: sev.color, background: sev.bg }}>{sev.label}</span>}
                  {MODULO_AVISO[a.modulo] && <span className="nt-mod">{MODULO_AVISO[a.modulo].label}</span>}
                  <span>{hace(a.creado_en)}</span>
                  {a.resuelto && <span className="nt-ok"><CircleCheck size={12}/>Resuelto {a.resuelto_en ? hace(a.resuelto_en) : ''}</span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    )}
    {d && d.total > POR_PAGINA && (
      <div className="nt-pag">
        <button className="nt-btn" disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>← Anterior</button>
        Página {pagina} de {paginas} · {d.total} en total
        <button className="nt-btn" disabled={pagina >= paginas} onClick={() => setPagina(p => p + 1)}>Siguiente →</button>
      </div>
    )}
  </>
}

function Reglas() {
  const [reglas, setReglas] = useState(null)
  const [revisando, setRevisando] = useState(false)
  const cargar = useCallback(() => {
    api.get('/avisos/reglas').then(r => setReglas(r.data.data)).catch(() => toast.error('No se pudieron cargar las reglas'))
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const cambiar = (codigo, campo, valor) => {
    api.put(`/avisos/reglas/${codigo}`, { [campo]: valor })
      .then(r => { setReglas(r.data.data); toast.success(r.data.mensaje || 'Regla actualizada') })
      .catch(e => toast.error(e?.response?.data?.error || 'No se pudo actualizar la regla'))
  }
  const revisar = () => {
    setRevisando(true)
    api.post('/avisos/revisar')
      .then(r => { setReglas(r.data.data); toast.success(r.data.mensaje || 'Revisión completa') })
      .catch(e => toast.error(e?.response?.data?.error || 'No se pudo ejecutar la revisión'))
      .finally(() => setRevisando(false))
  }

  if (!reglas) return <div className="nt-vacio">Cargando…</div>
  return <>
    <div className="nt-fil">
      <div style={{ flex: 1, fontSize: 12.5, color: '#64748B', minWidth: 220 }}>
        Cada aviso le llega solo a quien le corresponde: gerencia (superadmin y administrador) ve todo; el contador, lo de su área; y el encargado, lo suyo. Las que tengan el correo activo llegan también al correo de cada persona.
      </div>
      <button className="nt-btn" onClick={revisar} disabled={revisando}><RefreshCw size={14} className={revisando ? 'girando' : ''}/>{revisando ? 'Revisando…' : 'Revisar ahora'}</button>
    </div>
    <div className="nt-tablaw">
      <table className="nt-tabla">
        <thead><tr><th>Regla</th><th>Módulo</th><th>Gravedad</th><th>Frecuencia</th><th>A quién</th><th>Hallazgos</th><th>Activa</th><th><Mail size={12} style={{ verticalAlign: -2 }}/> Correo</th></tr></thead>
        <tbody>
          {reglas.map(r => {
            const s = SEVERIDAD[r.severidad]
            return (
              <tr key={r.codigo} style={{ opacity: r.activa ? 1 : .55 }}>
                <td style={{ minWidth: 230 }}><b style={{ color: '#111827' }}>{r.nombre}</b>{r.ultimo_error && <div className="nt-err">Último error: {r.ultimo_error}</div>}</td>
                <td>{MODULO_AVISO[r.modulo]?.label || r.modulo}</td>
                <td><span className="nt-sev" style={{ color: s.color, background: s.bg }}>{s.label}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>{r.frecuencia}</td>
                <td>{r.destino}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{r.ultimos_hallazgos ?? '—'}{r.ultima_ejecucion && <div style={{ fontSize: 11, color: '#94A3B8' }}>{hace(r.ultima_ejecucion)}</div>}</td>
                <td><button className={`nt-sw${r.activa ? ' on' : ''}`} title={r.activa ? 'Desactivar' : 'Activar'} onClick={() => cambiar(r.codigo, 'activa', !r.activa)}/></td>
                <td><button className={`nt-sw${r.enviar_correo ? ' on' : ''}`} title={r.enviar_correo ? 'No enviar por correo' : 'Enviar por correo'} onClick={() => cambiar(r.codigo, 'enviar_correo', !r.enviar_correo)}/></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  </>
}
