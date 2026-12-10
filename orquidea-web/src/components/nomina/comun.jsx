/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — estilos y utilidades comunes                ║
 * ║  Archivo         : components/nomina/comun.jsx                          ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { X } from 'lucide-react'

export const $ = n => (Number(n) < 0 ? '−' : '') + '$' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('es-CO')
export const n0 = v => Number(v || 0).toLocaleString('es-CO')
export const fFecha = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
export const errorDe = (e, txt) => e?.response?.data?.error || txt
export const sinTildes = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const ESTADO_PERIODO = {
  BORRADOR: { label: 'Borrador', bg: '#F1F5F9', fg: '#475569' },
  APROBADO: { label: 'Aprobado · contabilizado', bg: '#EEF2FF', fg: '#4338CA' },
  PAGADO:   { label: 'Pagado', bg: '#ECFDF5', fg: '#047857' },
  ANULADO:  { label: 'Anulado', bg: '#FEF2F2', fg: '#B91C1C' },
}
export const TIPO_CONCEPTO = {
  DEVENGADO: { label: 'Devengados', fg: '#047857' },
  DEDUCCION: { label: 'Deducciones', fg: '#B91C1C' },
  APORTE:    { label: 'Aportes del empleador', fg: '#4338CA' },
  PROVISION: { label: 'Provisión de prestaciones', fg: '#7C3AED' },
}

export function Chip({ bg, fg, children }) {
  return <span className="nm-chip" style={{ background: bg, color: fg }}>{children}</span>
}

/** Ventana: solo se cierra con la X o con Cancelar (nunca al hacer clic afuera) */
export function Modal({ titulo, icono, ancho = 640, onClose, children, pie }) {
  return (
    <div className="nm-ov">
      <div className="nm-md" style={{ width: `min(${ancho}px, 100%)` }}>
        <div className="nm-md-h">{icono}<h2>{titulo}</h2><button className="nm-x" onClick={onClose} title="Cerrar"><X size={17}/></button></div>
        <div className="nm-md-b">{children}</div>
        {pie && <div className="nm-md-f">{pie}</div>}
      </div>
    </div>
  )
}

export const CSS = `
.nm { display:flex; flex-direction:column; height:100%; min-height:0; background:#F7F8FC; }
.nm-head { background:#fff; border-bottom:1.5px solid #ECEDF8; padding:16px 22px 0; flex-shrink:0; }
.nm-head-top { display:flex; align-items:center; gap:12px; margin-bottom:12px; flex-wrap:wrap; }
.nm-head-ic { width:42px; height:42px; border-radius:13px; background:linear-gradient(135deg,#059669,#047857); display:flex; align-items:center; justify-content:center; box-shadow:0 4px 12px rgba(4,120,87,.3); flex-shrink:0; }
.nm-tit { font-size:21px; font-weight:900; color:#0F1035; letter-spacing:-.4px; }
.nm-sub { font-size:12px; color:#94A3B8; margin-top:2px; }
.nm-tabs { display:flex; gap:2px; overflow-x:auto; }
.nm-tab { display:flex; align-items:center; gap:7px; padding:10px 16px; font-size:13px; font-weight:700; color:#94A3B8; cursor:pointer; border-bottom:3px solid transparent; white-space:nowrap; background:none; border-top:none; border-left:none; border-right:none; font-family:inherit; }
.nm-tab:hover { color:#334155; }
.nm-tab.on { color:#047857; border-bottom-color:#047857; }
.nm-body { flex:1; min-height:0; overflow:auto; padding:18px 22px 28px; }
.nm-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; margin-bottom:16px; }
.nm-kpi { background:#fff; border:1.5px solid #ECEDF8; border-radius:14px; padding:13px 15px; position:relative; overflow:hidden; }
.nm-kpi::before { content:''; position:absolute; inset:0 0 auto 0; height:3px; background:var(--k,#059669); }
.nm-kpi-l { font-size:10.5px; font-weight:800; color:#64748B; text-transform:uppercase; letter-spacing:.5px; }
.nm-kpi-v { font-size:22px; font-weight:900; color:#0F1035; margin-top:6px; font-variant-numeric:tabular-nums; letter-spacing:-.4px; }
.nm-kpi-s { font-size:11px; color:#94A3B8; margin-top:3px; }
.nm-bar { display:flex; align-items:flex-end; gap:10px; flex-wrap:wrap; margin-bottom:14px; }
.nm-card { background:#fff; border:1.5px solid #ECEDF8; border-radius:16px; overflow:hidden; }
.nm-t { width:100%; border-collapse:collapse; font-size:13px; }
.nm-t th { background:#F7F8FC; text-align:left; font-size:10.5px; font-weight:800; color:#64748B; letter-spacing:.4px; text-transform:uppercase; padding:10px 12px; white-space:nowrap; }
.nm-t td { padding:10px 12px; border-top:1px solid #F1F2F8; color:#1F2937; vertical-align:middle; }
.nm-t .n { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.nm-t tr.clic { cursor:pointer; }
.nm-t tr.clic:hover td { background:#F8FAFF; }
.nm-sub2 { font-size:11px; color:#94A3B8; }
.nm-chip { display:inline-flex; align-items:center; gap:4px; font-size:11px; font-weight:800; padding:3px 9px; border-radius:20px; white-space:nowrap; }
.nm-b { display:inline-flex; align-items:center; gap:6px; padding:8px 14px; border-radius:10px; border:1.5px solid #E2E5F0; background:#fff; font-size:12.5px; font-weight:800; cursor:pointer; color:#334155; font-family:inherit; white-space:nowrap; }
.nm-b:hover { border-color:#CBD5E1; background:#F8FAFC; }
.nm-b.pri { background:#047857; border-color:#047857; color:#fff; }
.nm-b.pri:hover { background:#065F46; }
.nm-b.azul { background:#4338CA; border-color:#4338CA; color:#fff; }
.nm-b.pel { color:#B91C1C; border-color:#FECACA; }
.nm-b:disabled { opacity:.5; cursor:default; }
.nm-f { margin-bottom:12px; min-width:0; }
.nm-f label { display:block; font-size:10.5px; font-weight:800; color:#64748B; text-transform:uppercase; letter-spacing:.4px; margin-bottom:5px; }
.nm-f input, .nm-f select, .nm-f textarea { width:100%; box-sizing:border-box; border:1.5px solid #E2E5F0; border-radius:10px; padding:9px 11px; font-size:13.5px; outline:none; font-family:inherit; background:#fff; }
.nm-f input:focus, .nm-f select:focus, .nm-f textarea:focus { border-color:#047857; }
.nm-row { display:flex; gap:10px; flex-wrap:wrap; }
.nm-row > * { flex:1; min-width:150px; }
.nm-sec { font-size:11px; font-weight:900; color:#047857; text-transform:uppercase; letter-spacing:.6px; margin:6px 0 10px; padding-bottom:6px; border-bottom:1px solid #ECFDF5; }
.nm-chk { display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#334155; cursor:pointer; margin-bottom:10px; }
.nm-ov { position:fixed; inset:0; background:rgba(15,16,53,.42); z-index:1000; display:flex; align-items:center; justify-content:center; padding:16px; }
.nm-md { background:#fff; border-radius:18px; max-height:calc(100vh - 32px); display:flex; flex-direction:column; box-shadow:0 24px 60px rgba(0,0,0,.25); }
.nm-md-h { display:flex; align-items:center; gap:10px; padding:15px 20px; border-bottom:1px solid #EEF0F6; }
.nm-md-h h2 { margin:0; font-size:17px; font-weight:900; color:#0F1035; flex:1; }
.nm-x { width:32px; height:32px; border-radius:9px; border:none; background:#F3F4F8; cursor:pointer; display:flex; align-items:center; justify-content:center; color:#475569; flex-shrink:0; }
.nm-md-b { padding:16px 20px; overflow-y:auto; min-height:0; }
.nm-md-f { padding:12px 20px; border-top:1px solid #EEF0F6; display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; }
.nm-vacio { text-align:center; padding:42px 16px; color:#94A3B8; font-size:13px; }
.nm-nota { font-size:12px; color:#475569; background:#F8FAFC; border:1px dashed #CBD5E1; border-radius:10px; padding:9px 12px; line-height:1.5; }
.nm-aviso { font-size:12.5px; color:#92400E; background:#FFFBEB; border:1.5px solid #FDE68A; border-radius:12px; padding:10px 14px; line-height:1.5; }
.nm-lista-sel { max-height:200px; overflow-y:auto; border:1.5px solid #E2E5F0; border-radius:10px; margin-top:6px; }
.nm-lista-sel div { padding:8px 11px; cursor:pointer; font-size:13px; border-bottom:1px solid #F1F2F8; }
.nm-lista-sel div:hover { background:#F0FDF4; }
@media (max-width: 900px) {
  .nm-head { padding:12px 12px 0; }
  .nm-body { padding:12px 10px 24px; }
  .nm-ov { padding:0; align-items:stretch; }
  .nm-md { width:100% !important; max-height:100%; height:100%; border-radius:0; }
  .nm-md-b { flex:1; }
  .nm-md-f .nm-b { flex:1; justify-content:center; }
  .nm-row > * { min-width:calc(50% - 5px); }
  .nm-t { font-size:12px; }
  .nm-oculta-movil { display:none; }
}
`
