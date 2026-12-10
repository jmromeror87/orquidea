/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║              ORQUÍDEA ERP — Sistema de Gestión Funeraria               ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Cliente         : Funeraria San José de Abrego                        ║
 * ║  Desarrollado por: Ing. Jhoan M. Romero Rivera                         ║
 * ║  LinkedIn        : https://linkedin.com/in/jmromeror87                 ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  Módulo          : Nómina — desprendible de pago (PDF)                  ║
 * ║  Archivo         : utils/desprendibleNomina.js                          ║
 * ║  Versión         : v1.0.0                                               ║
 * ║  Fecha           : 2026-12-10                                          ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║  © 2026 Funeraria San José de Abrego. Todos los derechos reservados.  ║
 * ║  Software propietario. Prohibida su reproducción, distribución o       ║
 * ║  comercialización sin autorización escrita del titular.                ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Desprendible para el trabajador: devengados, deducciones y neto. Los
 * aportes y provisiones del empleador no van al desprendible. Se abre en el
 * visor (nunca descarga directa).
 */
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { getLogoDataUrl, dibujarLogoPDF } from './logo.js'
import { verPDF } from '../store/visorPdf.store.js'

const $ = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO')
const f = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : ''

function pagina(doc, d, logo) {
  const W = doc.internal.pageSize.getWidth()
  const lg = dibujarLogoPDF(doc, logo, 14, 10, 22, 18)
  const x = lg ? 14 + lg.w + 5 : 14
  const e = d.empresa || {}
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.text(e.razon_social || e.nombre_comercial || 'Empresa', x, 15)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5)
  doc.text(`NIT ${e.nit || ''}${e.digito_verificador ? '-' + e.digito_verificador : ''}${e.direccion ? ' · ' + e.direccion : ''}`, x, 20)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(4, 120, 87)
  doc.text(d.clase === 'SERVICIOS' ? 'COMPROBANTE DE PAGO POR SERVICIOS' : 'DESPRENDIBLE DE PAGO DE NÓMINA', W - 14, 15, { align: 'right' })
  doc.setTextColor(30); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5)
  doc.text(`${d.periodo_numero} · ${f(d.fecha_inicio)} al ${f(d.fecha_fin)}`, W - 14, 20, { align: 'right' })

  autoTable(doc, {
    startY: 30, theme: 'plain', styles: { fontSize: 8.8, cellPadding: 1.4 },
    body: [
      ['Trabajador', d.empleado, 'Documento', d.numero_documento || ''],
      ['Cargo', d.cargo || '', 'Contrato', `${d.tipo_contrato} · ${d.contrato_numero}`],
      ['Días', String(Number(d.dias)), d.clase === 'LABORAL' ? 'Salario' : 'Valor base', $(d.salario_base)],
      ['EPS / Pensión', [d.eps, d.afp].filter(Boolean).join(' · ') || '—', 'Cuenta', [d.banco, d.numero_cuenta].filter(Boolean).join(' ') || '—'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 28 }, 2: { fontStyle: 'bold', cellWidth: 24 } },
  })
  const dev = d.conceptos.filter(c => c.tipo === 'DEVENGADO' && Number(c.valor))
  const ded = d.conceptos.filter(c => c.tipo === 'DEDUCCION' && Number(c.valor))
  const filas = Math.max(dev.length, ded.length)
  const body = Array.from({ length: filas }, (_, i) => {
    const a = dev[i], b = ded[i]
    return [a ? a.nombre + (a.cantidad ? ` (${Number(a.cantidad)}${/^HORA_/.test(a.codigo) ? ' h' : ' d'})` : '') : '', a ? $(a.valor) : '', b ? b.nombre + (b.porcentaje ? ` ${Number(b.porcentaje)}%` : '') : '', b ? $(b.valor) : '']
  })
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 4, head: [['Devengados', 'Valor', 'Deducciones', 'Valor']], body,
    foot: [['Total devengado', $(d.total_devengado), 'Total deducciones', $(d.total_deducciones)]],
    styles: { fontSize: 8.6, cellPadding: 1.8 }, headStyles: { fillColor: [4, 120, 87] }, footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right', cellWidth: 28 }, 3: { halign: 'right', cellWidth: 28 } },
  })
  let y = doc.lastAutoTable.finalY + 7
  doc.setFillColor(236, 253, 245); doc.roundedRect(14, y - 5, W - 28, 11, 2, 2, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(4, 120, 87)
  doc.text('NETO A PAGAR', 18, y + 2); doc.text($(d.neto_pagar), W - 18, y + 2, { align: 'right' })
  doc.setTextColor(30); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5)
  y += 14
  doc.text('Este documento es el soporte del pago. Los aportes a seguridad social y prestaciones a cargo del empleador no se descuentan del trabajador.', 14, y)
  y += 16
  doc.line(14, y, 84, y); doc.line(W - 84, y, W - 14, y)
  doc.text('Firma del empleador', 14, y + 4); doc.text('Recibí conforme — firma del trabajador', W - 84, y + 4)
}

/** lista: uno o varios desprendibles (datos de /nomina/liquidaciones/:id/desprendible) */
export async function abrirDesprendibles(lista, titulo) {
  if (!lista.length) return
  const logo = await getLogoDataUrl(lista[0].empresa?.logo_url)
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  lista.forEach((d, i) => { if (i) doc.addPage(); pagina(doc, d, logo) })
  verPDF(doc, titulo || `Desprendible ${lista[0].empleado}`, `desprendible-${lista[0].periodo_numero}`)
}
