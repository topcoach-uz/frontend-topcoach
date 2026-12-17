import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import fontUrl from './fonts/NotoSans-Regular.ttf?url';
import type { ProgressReport } from './progressReport';

async function loadFont() {
  const res = await fetch(fontUrl);
  if (!res.ok) throw new Error('Could not load the report font');
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export async function downloadReport(report: ProgressReport) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', putOnlyUsedFonts: true });
  // The built-in PDF fonts omit Cyrillic and some Uzbek characters.
  doc.addFileToVFS('NotoSans.ttf', await loadFont());
  doc.addFont('NotoSans.ttf', 'NotoSans', 'normal');
  doc.setFont('NotoSans');
  doc.setProperties({ title: report.title, author: 'TopCoach' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 40;
  const ink = '#1c1a17';
  const accent = '#7b1f2f';
  let y = margin;
  function line(value: string, size: number, color: string) {
    doc.setFontSize(size).setTextColor(color);
    const lines = doc.splitTextToSize(value, width - 2 * margin);
    doc.text(lines, margin, y, { baseline: 'top' });
    y += lines.length * size * 1.2 + 5;
  }
  line(['TopCoach', report.school].filter(Boolean).join('  /  '), 11, accent);
  line(report.title, 22, ink);
  line([report.student, report.date].join('   ·   '), 12, ink);
  y += 10;

  for (const table of report.tables) {
    if (y + 95 > height - margin) {
      doc.addPage();
      y = margin;
    }
    line(table.title, 13, accent);
    autoTable(doc, {
      startY: y,
      margin,
      head: [table.columns],
      body: table.rows,
      rowPageBreak: 'avoid',
      theme: 'plain',
      styles: { font: 'NotoSans', fontStyle: 'normal', fontSize: 10, textColor: ink, cellPadding: 5.5, overflow: 'linebreak' },
      headStyles: { fontStyle: 'normal', fillColor: accent, textColor: '#ffffff' },
      alternateRowStyles: { fillColor: '#f6f3ec' },
      columnStyles: { [table.columns.length - 1]: { cellWidth: 154, halign: 'right' } },
      didParseCell: ({ column, cell }) => {
        if (column.index === table.columns.length - 1) cell.styles.halign = 'right';
      },
      didDrawPage: ({ cursor }) => { y = (cursor?.y ?? margin) + 20; },
    });
  }
  const comments = report.notes.fields.filter(field => field.text);
  if (comments.length) {
    const reserve = (space: number) => {
      if (y + space <= height - margin) return;
      doc.addPage();
      y = margin;
    };
    reserve(80);
    line(report.notes.title, 13, accent);
    for (const field of comments) {
      reserve(50);
      line(field.label, 11, accent);
      doc.setFontSize(11).setTextColor(ink);
      const prose = field.text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
      for (const row of doc.splitTextToSize(prose, width - 2 * margin)) {
        reserve(16);
        doc.text(row || ' ', margin, y, { baseline: 'top' });
        y += 16;
      }
      y += 9;
    }
  }
  const count = (doc.internal as typeof doc.internal & { getNumberOfPages(): number }).getNumberOfPages();
  for (let page = 1; page <= count; page++) {
    doc.setPage(page);
    doc.setFont('NotoSans').setTextColor('#5b5347').setFontSize(9);
    doc.text('TopCoach', margin, height - 22);
    doc.text(`${page} / ${count}`, width - margin, height - 22, { align: 'right' });
  }
  doc.save(`student-progress-${report.language}.pdf`);
}
