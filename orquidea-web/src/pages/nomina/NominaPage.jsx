/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina                                               ║
 * ║  Archivo         : pages/nomina/NominaPage.jsx                          ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Nómina de empleados (contrato laboral) y del personal de servicio (por
 * turno o valor fijo), mensual o quincenal, con liquidación según la ley
 * colombiana vigente, contabilización y pago. Nómina electrónica con Dataico
 * en la siguiente fase.
 */
import { useCallback, useEffect, useState } from 'react'
import { Wallet, CalendarRange, Users, ClipboardList, HandCoins, Settings } from 'lucide-react'
import api from '../../services/api.js'
import { toast } from '../../store/toast.store.js'
import { CSS, $, n0, fFecha, errorDe } from '../../components/nomina/comun.jsx'
import Periodos from '../../components/nomina/Periodos.jsx'
import Empleados from '../../components/nomina/Empleados.jsx'
import { Novedades, Prestamos } from '../../components/nomina/Novedades.jsx'
import ConfiguracionNomina from '../../components/nomina/ConfiguracionNomina.jsx'

const TABS = [
  ['periodos', 'Periodos de pago', CalendarRange],
  ['empleados', 'Empleados y personal', Users],
  ['novedades', 'Novedades', ClipboardList],
  ['prestamos', 'Préstamos y descuentos', HandCoins],
  ['config', 'Configuración', Settings],
]

export default function NominaPage() {
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('nomina-tab') || 'periodos' } catch { return 'periodos' } })
  const [cat, setCat] = useState(null)
  const [res, setRes] = useState(null)
  const cargar = useCallback(() => {
    api.get('/nomina/catalogos').then(r => setCat(r.data.data)).catch(e => toast.error(errorDe(e, 'No se pudo cargar la nómina')))
    api.get('/nomina/resumen').then(r => setRes(r.data.data)).catch(() => {})
  }, [])
  useEffect(() => { cargar() }, [cargar])
  useEffect(() => { try { localStorage.setItem('nomina-tab', tab) } catch { /* sin almacenamiento */ } }, [tab])

  return (
    <div className="nm">
      <style>{CSS}</style>
      <div className="nm-head">
        <div className="nm-head-top">
          <div className="nm-head-ic"><Wallet size={21} color="#fff"/></div>
          <div style={{ flex: 1 }}><div className="nm-tit">Nómina</div><div className="nm-sub">Empleados y personal de servicio · liquidación, contabilización y pago según la ley colombiana vigente</div></div>
        </div>
        <div className="nm-tabs">{TABS.map(([k, l, I]) => <button key={k} className={`nm-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}><I size={15}/>{l}</button>)}</div>
      </div>
      <div className="nm-body">
        {res && tab === 'periodos' && <div className="nm-kpis">
          <div className="nm-kpi"><div className="nm-kpi-l">Empleados</div><div className="nm-kpi-v">{n0(res.empleados)}</div><div className="nm-kpi-s">Con contrato laboral vigente</div></div>
          <div className="nm-kpi" style={{ '--k': '#C2410C' }}><div className="nm-kpi-l">Personal de servicio</div><div className="nm-kpi-v">{n0(res.personal_servicio)}</div><div className="nm-kpi-s">Por turno o contratistas</div></div>
          <div className="nm-kpi" style={{ '--k': '#B45309' }}><div className="nm-kpi-l">Novedades pendientes</div><div className="nm-kpi-v">{n0(res.novedades_pendientes)}</div><div className="nm-kpi-s">Entran en la próxima liquidación</div></div>
          <div className="nm-kpi" style={{ '--k': '#0369A1' }}><div className="nm-kpi-l">Última nómina</div><div className="nm-kpi-v">{res.ultimo ? $(res.ultimo.neto) : '—'}</div><div className="nm-kpi-s">{res.ultimo ? `${res.ultimo.numero} · ${fFecha(res.ultimo.fecha_fin)} · costo ${$(res.ultimo.costo)}` : 'Aún no hay nóminas aprobadas'}</div></div>
          <div className="nm-kpi" style={{ '--k': '#7C3AED' }}><div className="nm-kpi-l">Préstamos por cobrar</div><div className="nm-kpi-v">{$(res.prestamos_saldo)}</div><div className="nm-kpi-s">Saldo de descuentos activos</div></div>
        </div>}
        {!cat ? <div className="nm-vacio">Cargando…</div> : <>
          {tab === 'periodos' && <Periodos cat={cat} onCambio={cargar}/>}
          {tab === 'empleados' && <Empleados cat={cat} onCambio={cargar}/>}
          {tab === 'novedades' && <Novedades cat={cat} onCambio={cargar}/>}
          {tab === 'prestamos' && <Prestamos onCambio={cargar}/>}
          {tab === 'config' && <ConfiguracionNomina cat={cat} recargar={cargar}/>}
        </>}
      </div>
    </div>
  )
}
