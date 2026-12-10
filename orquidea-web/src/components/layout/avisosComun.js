/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Layout — apariencia común de las notificaciones      ║
 * ║  Archivo         : components/layout/avisosComun.js                     ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import {
  Bell, CalendarDays, CalendarCheck, AlarmClock, Pencil, BookOpen, Landmark, Flower2, Package,
  ShoppingCart, Wallet, Route, ShieldCheck, FileText, UserPlus, UserCog,
} from 'lucide-react'

// Gravedad: color del texto, fondo y etiqueta (siempre con palabra, nunca solo color)
export const SEVERIDAD = {
  CRITICA: { label: 'Crítica', color: '#B91C1C', bg: '#FEF2F2', borde: '#FCA5A5' },
  ALTA:    { label: 'Alta',    color: '#C2410C', bg: '#FFF7ED', borde: '#FDBA74' },
  MEDIA:   { label: 'Media',   color: '#A16207', bg: '#FEFCE8', borde: '#FDE047' },
  INFO:    { label: 'Info',    color: '#1D4ED8', bg: '#EFF6FF', borde: '#93C5FD' },
}

export const MODULO_AVISO = {
  agenda:       { label: 'Agenda',       Icono: CalendarDays },
  contabilidad: { label: 'Contabilidad', Icono: BookOpen },
  tesoreria:    { label: 'Tesorería',    Icono: Landmark },
  servicios:    { label: 'Servicios',    Icono: Flower2 },
  inventario:   { label: 'Inventario',   Icono: Package },
  compras:      { label: 'Compras',      Icono: ShoppingCart },
  nomina:       { label: 'Nómina',       Icono: Wallet },
  recaudo:      { label: 'Recaudo',      Icono: Route },
  polizas:      { label: 'Pólizas',      Icono: ShieldCheck },
  contratos:    { label: 'Contratos',    Icono: FileText },
  solicitudes:  { label: 'Solicitudes',  Icono: UserPlus },
  usuarios:     { label: 'Usuarios',     Icono: UserCog },
}

const AGENDA = {
  AGENDA_INVITACION:   [CalendarDays, '#4338CA', '#EEF2FF'],
  AGENDA_RESPUESTA:    [CalendarCheck, '#15803D', '#F0FDF4'],
  AGENDA_RECORDATORIO: [AlarmClock, '#B45309', '#FFFBEB'],
  AGENDA_CAMBIO:       [Pencil, '#0369A1', '#F0F9FF'],
  AGENDA_AUSENCIA:     [CalendarDays, '#B91C1C', '#FEF2F2'],
}

/** [Icono, color, fondo] de un aviso */
export function aspecto(a) {
  if (AGENDA[a.tipo]) return AGENDA[a.tipo]
  const s = SEVERIDAD[a.severidad] || SEVERIDAD.INFO
  const Icono = MODULO_AVISO[a.modulo]?.Icono || Bell
  return [Icono, s.color, s.bg]
}

export const hace = f => {
  const m = Math.round((Date.now() - new Date(f)) / 60e3)
  if (m < 1) return 'ahora'
  if (m < 60) return `hace ${m} min`
  if (m < 1440) return `hace ${Math.round(m / 60)} h`
  return new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}
