import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PortfolioData } from './types';
import { Insights } from './portfolio';

// NOTE: only the `Insights` *type* is imported from './portfolio' above —
// TypeScript/SWC elide type-only imports, so that does NOT pull the
// fs-based './github' module into this (client-bundled) file. Do NOT import
// any value (e.g. getActiveEntries) from './portfolio' here for the same
// reason; the active-entries filter is duplicated locally instead.
function getActiveEntriesLocal(entries: PortfolioData['entries']): PortfolioData['entries'] {
  return entries.filter((e) => e.status !== 'closed');
}

/** jsPDF's default fonts don't reliably render the ₹ glyph (it can show up
 * as a broken/missing-character box), so PDF-only formatting uses an
 * "Rs." prefix instead. This intentionally does NOT reuse `formatINR` (₹
 * glyph) — everywhere else in the app keeps showing ₹ as-is, just not in
 * this PDF export. */
function formatRs(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  return `${sign}Rs. ${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Builds and downloads a client-side PDF snapshot of the current portfolio:
 * summary totals, by-member/by-category breakdowns, and a full active-entry
 * table. Deliberately excludes `importantDetails` (Aadhaar/PAN/bank account
 * numbers etc.) — this is a casually-downloadable/shareable file and that
 * data is sensitive identity/account information, not investment data.
 */
export function exportPortfolioPdf(data: PortfolioData, insights: Insights): void {
  const doc = new jsPDF();
  const margin = 14;

  // ---- Title ----
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Family Net Worth Report', margin, 18);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100);
  const generatedAt = new Date().toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(`Generated ${generatedAt}`, margin, 25);
  doc.setTextColor(0);

  // ---- Summary ----
  let y = 35;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Summary', margin, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 1.5 },
    body: [
      ['Total Assets', formatRs(insights.totalAssets)],
      ['Total Liabilities', formatRs(insights.totalLiabilities)],
      ['Net Worth', formatRs(insights.netWorth)],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
    margin: { left: margin, right: margin },
  });

  // ---- By-member breakdown ----
  y = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Net Worth by Member', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    head: [['Member', 'Net Worth', '% of Total']],
    body: insights.byMemberBreakdown.map((m) => [
      m.member,
      formatRs(m.netWorth),
      `${m.pct.toFixed(1)}%`,
    ]),
    styles: { fontSize: 10 },
    headStyles: { fillColor: [18, 140, 105] },
    margin: { left: margin, right: margin },
  });

  // ---- By-category breakdown ----
  y = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Assets by Category', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    head: [['Category', 'Value', '% of Assets']],
    body: insights.byCategoryAssets.map((c) => [c.category, formatRs(c.value), `${c.pct.toFixed(1)}%`]),
    styles: { fontSize: 10 },
    headStyles: { fillColor: [18, 140, 105] },
    margin: { left: margin, right: margin },
  });

  if (insights.byCategoryLiabilities.length > 0) {
    y = (doc as any).lastAutoTable.finalY + 10;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Liabilities by Category', margin, y);
    y += 4;

    autoTable(doc, {
      startY: y,
      head: [['Category', 'Value', '% of Liabilities']],
      body: insights.byCategoryLiabilities.map((c) => [c.category, formatRs(c.value), `${c.pct.toFixed(1)}%`]),
      styles: { fontSize: 10 },
      headStyles: { fillColor: [18, 140, 105] },
      margin: { left: margin, right: margin },
    });
  }

  // ---- Full entries table (active only) ----
  const activeEntries = getActiveEntriesLocal(data.entries);
  const closedCount = data.entries.length - activeEntries.length;

  y = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('All Entries', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    head: [['Member', 'Category', 'Name', 'Institution', 'Current Value', 'Invested Value']],
    body: activeEntries.map((e) => [
      e.member,
      e.category,
      e.name,
      e.institution || '—',
      formatRs(e.currentValue),
      e.investedValue !== undefined ? formatRs(e.investedValue) : '—',
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [18, 140, 105] },
    margin: { left: margin, right: margin },
  });

  if (closedCount > 0) {
    y = (doc as any).lastAutoTable.finalY + 6;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(120);
    doc.text(
      `Note: ${closedCount} closed/historical ${closedCount === 1 ? 'entry is' : 'entries are'} not included above.`,
      margin,
      y
    );
    doc.setTextColor(0);
  }

  doc.save(`networth-report-${todayISODate()}.pdf`);
}
