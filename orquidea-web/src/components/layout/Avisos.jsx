/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Layout — campanita de notificaciones                 ║
 * ║  Archivo         : components/layout/Avisos.jsx                         ║
 * ║  Versión         : v1.1.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Avisos de cada usuario: agenda y los del vigilante (contabilidad, servicios,
 * inventario, nómina…) más las solicitudes web. Se refresca cada 20 s.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, UserPlus, CheckCheck, CircleCheck } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import { SEVERIDAD, aspecto, hace } from './avisosComun.js'

const CSS = `
.av-wrap { position:relative; }
.av-panel { position:absolute; right:0; top:calc(100% + 8px); width:min(400px, calc(100vw - 20px)); max-height:min(560px, 78vh); background:#fff; border:1.5px solid #ECEDF8;
  border-radius:16px; box-shadow:0 18px 48px rgba(15,16,53,.18); z-index:1300; display:flex; flex-direction:column; overflow:hidden; }
.av-h { display:flex; align-items:center; justify-content:space-between; padding:12px 14px; border-bottom:1px solid #F0F1FA; gap:8px; }
.av-h b { font-size:14px; color:#0F1035; }
.av-h small { display:block; font-size:11px; color:#94A3B8; font-weight:600; margin-top:1px; }
.av-h button, .av-pie button { border:none; background:none; color:#4338CA; font-size:12px; font-weight:800; cursor:pointer; display:flex; align-items:center; gap:4px; font-family:inherit; }
.av-lista { overflow-y:auto; min-height:0; flex:1; }
.av-it { display:flex; gap:10px; padding:11px 14px; border-bottom:1px solid #F5F6FA; cursor:pointer; text-align:left; width:100%; background:#fff; border-left:3px solid transparent; border-right:none; border-top:none; font-family:inherit; }
.av-it:hover { background:#F8F9FF; }
.av-it.nuevo { background:#F5F7FF; }
.av-it.resuelto { opacity:.55; }
.av-ic { width:34px; height:34px; border-radius:10px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.av-t { font-size:13px; font-weight:700; color:#111827; line-height:1.35; }
.av-m { font-size:12px; color:#64748B; margin-top:2px; line-height:1.35; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.av-f { font-size:11px; color:#94A3B8; margin-top:4px; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.av-sev { font-size:10px; font-weight:800; padding:1px 7px; border-radius:20px; text-transform:uppercase; letter-spacing:.3px; }
.av-ok { color:#15803D; font-weight:700; display:inline-flex; align-items:center; gap:3px; }
.av-pt { width:8px; height:8px; border-radius:50%; background:#4338CA; flex-shrink:0; margin-top:6px; }
.av-vacio { padding:28px 16px; text-align:center; color:#94A3B8; font-size:13px; }
.av-pie { border-top:1px solid #F0F1FA; padding:10px 14px; display:flex; justify-content:center; }
@media (max-width: 640px) { .av-panel { position:fixed; left:10px; right:10px; top:64px; width:auto; max-height:calc(100dvh - 120px); } }
`

export default function Avisos({ claseBoton, claseContador }) {
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState({ avisos: [], sin_leer: 0, criticas: 0, abiertos: 0 })
  const [solicitudes, setSolicitudes] = useState(0)
  const ref = useRef(null)
  const previos = useRef(null)

  useEffect(() => {
    let activo = true
    const cargar = () => {
      api.get('/avisos').then(r => {
        if (!activo) return
        const d = r.data.data
        // Aviso emergente cuando llega algo nuevo mientras se trabaja
        if (previos.current) {
          const nuevos = d.avisos.filter(a => !a.leido && !a.resuelto && !previos.current.has(a.id))
          nuevos.slice(0, 3).forEach(a => {
            const txt = a.mensaje ? `${a.titulo}: ${a.mensaje}` : a.titulo
            if (a.severidad === 'CRITICA' || a.severidad === 'ALTA') toast.error(txt, 10000)
            else toast.info(txt, 7000)
          })
          if (nuevos.length > 3) toast.info(`Y ${nuevos.length - 3} notificación(es) más en la campanita`, 7000)
        }
        previos.current = new Set(d.avisos.map(a => a.id))
        setDatos(d)
      }).catch(() => {})
      api.get('/leads/nuevas/conteo').then(r => { if (activo) setSolicitudes(r.data?.total || 0) }).catch(() => {})
    }
    cargar()
    const id = setInterval(cargar, 20000)
    return () => { activo = false; clearInterval(id) }
  }, [])

  useEffect(() => {
    if (!abierto) return
    const fuera = e => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [abierto])

  const abrirAviso = a => {
    setAbierto(false)
    if (!a.leido) api.post(`/avisos/${a.id}/leido`).then(r => setDatos(r.data.data)).catch(() => {})
    if (a.enlace) navigate(a.enlace)
  }
  const leerTodo = () => api.post('/avisos/leidos').then(r => { setDatos(r.data.data); toast.success('Notificaciones marcadas como leídas') })
    .catch(() => toast.error('No se pudieron marcar como leídas'))
  const total = datos.sin_leer + solicitudes
  const colorContador = datos.criticas > 0 ? '#DC2626' : undefined

  return (
    <div className="av-wrap" ref={ref}>
      <style>{CSS}</style>
      <button className={claseBoton} onClick={() => setAbierto(o => !o)}
        title={datos.criticas ? `${datos.criticas} alerta(s) crítica(s) pendiente(s)` : total ? `${total} notificación(es) sin leer` : 'Notificaciones'}>
        <Bell size={16} />
        {total > 0 && (
          <span className={claseContador} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16, fontSize: 9, fontWeight: 800, color: '#fff', ...(colorContador ? { background: colorContador } : {}) }}>
            {total > 9 ? '9+' : total}
          </span>
        )}
      </button>
      {abierto && (
        <div className="av-panel">
          <div className="av-h">
            <div>
              <b>Notificaciones</b>
              <small>{datos.abiertos ? `${datos.abiertos} pendiente(s) por atender${datos.criticas ? ` · ${datos.criticas} crítica(s)` : ''}` : 'Todo en orden'}</small>
            </div>
            {datos.sin_leer > 0 && <button onClick={leerTodo}><CheckCheck size={14}/>Marcar leídas</button>}
          </div>
          <div className="av-lista">
            {solicitudes > 0 && (
              <button className="av-it nuevo" onClick={() => { setAbierto(false); navigate('/solicitudes') }}>
                <div className="av-ic" style={{ background: '#FDF2F8' }}><UserPlus size={17} color="#DB2777"/></div>
                <div style={{ flex: 1 }}><div className="av-t">{solicitudes} solicitud{solicitudes > 1 ? 'es' : ''} nueva{solicitudes > 1 ? 's' : ''} de la página web</div><div className="av-m">Clic para atenderlas</div></div>
              </button>
            )}
            {datos.avisos.map(a => {
              const [Ic, c, bg] = aspecto(a)
              const sev = a.modulo && a.modulo !== 'agenda' ? SEVERIDAD[a.severidad] : null
              return (
                <button key={a.id} className={`av-it${a.leido ? '' : ' nuevo'}${a.resuelto ? ' resuelto' : ''}`}
                  style={sev && !a.resuelto ? { borderLeftColor: sev.color } : undefined} onClick={() => abrirAviso(a)}>
                  <div className="av-ic" style={{ background: bg }}><Ic size={17} color={c}/></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="av-t">{a.titulo}</div>
                    {a.mensaje && <div className="av-m">{a.mensaje}</div>}
                    <div className="av-f">
                      {sev && !a.resuelto && <span className="av-sev" style={{ color: sev.color, background: sev.bg }}>{sev.label}</span>}
                      {a.resuelto && <span className="av-ok"><CircleCheck size={12}/>Resuelto</span>}
                      <span>{hace(a.creado_en)}</span>
                    </div>
                  </div>
                  {!a.leido && !a.resuelto && <span className="av-pt"/>}
                </button>
              )
            })}
            {!datos.avisos.length && !solicitudes && <div className="av-vacio">No tiene notificaciones.</div>}
          </div>
          <div className="av-pie"><button onClick={() => { setAbierto(false); navigate('/notificaciones') }}>Ver todas las notificaciones →</button></div>
        </div>
      )}
    </div>
  )
}
