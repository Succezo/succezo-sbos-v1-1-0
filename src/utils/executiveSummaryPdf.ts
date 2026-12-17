import { jsPDF } from 'jspdf';
import {
  buildExecutiveIndustrySummaryCsvRows,
  ExecutiveIndustrySummaryReport,
} from './sectorModuleCustomization';
import { exportToCsv } from './dataPortability';

/**
 * Converts Unicode glyphs unsupported by jsPDF built-in WinAnsi Helvetica (e.g. Rupee sign)
 * into crisp ASCII-safe equivalents matching payrollPdfGenerator formatting.
 */
export function toPdfSafeText(input: unknown): string {
  return String(input ?? '')
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[—–]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/\u2019|\u2018/g, "'")
    .replace(/\u201C|\u201D/g, '"');
}

/**
 * Exports Executive Industry Summary rows as a structured UTF-8 BOM CSV file.
 */
export function downloadExecutiveIndustrySummaryCsv(
  report: ExecutiveIndustrySummaryReport
): number {
  const rows = buildExecutiveIndustrySummaryCsvRows(report);
  const filename = `Executive_Industry_Summary_${report.industryPackId}_${report.generatedDateLabel}.csv`;
  return exportToCsv(filename, rows, [
    { key: 'reportId', label: 'Report ID' },
    { key: 'generatedDate', label: 'Generated Date' },
    { key: 'tenantName', label: 'Entity Name' },
    { key: 'industryPack', label: 'Industry Sector' },
    { key: 'section', label: 'Category' },
    { key: 'metric', label: 'KPI / Metric' },
    { key: 'value', label: 'Current Value' },
    { key: 'benchmark', label: 'Benchmark / Target' },
    { key: 'status', label: 'Health Status' },
    { key: 'notes', label: 'Executive Notes' },
  ]);
}

/**
 * Generates and downloads an automatically formatted Executive Industry Summary A4 PDF.
 */
export function downloadExecutiveIndustrySummaryPdf(
  report: ExecutiveIndustrySummaryReport
): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 16;

  // Outer frame
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.6);
  doc.rect(margin - 2, margin - 4, pageWidth - (margin - 2) * 2, 274);

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text('EXECUTIVE INDUSTRY SUMMARY REPORT', margin + 2, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 90);
  doc.text(toPdfSafeText(`ID: ${report.reportId}`), pageWidth - margin - 2, y, { align: 'right' });

  y += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(40, 40, 40);
  doc.text(toPdfSafeText(`${report.tenantName} - ${report.packName}`), margin + 2, y);

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(
    toPdfSafeText(
      `Generated: ${report.generatedDateLabel}${report.gstin ? ` | GSTIN: ${report.gstin}` : ''} | Pack: ${report.industryPackId}`
    ),
    margin + 2,
    y
  );

  y += 4;
  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.3);
  doc.line(margin + 2, y, pageWidth - margin - 2, y);

  // Executive Overview Paragraph
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(25, 25, 25);
  doc.text('EXECUTIVE BRIEFING', margin + 2, y);

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  const overviewLines = doc.splitTextToSize(
    toPdfSafeText(report.executiveOverview),
    pageWidth - margin * 2 - 4
  );
  doc.text(overviewLines, margin + 2, y);
  y += overviewLines.length * 4.2 + 3;

  // 4-Box Financial & Sector Highlights Strip
  const boxWidth = (pageWidth - margin * 2 - 10) / 4;
  const highlights = [
    {
      label: 'GROSS REVENUE',
      value: `Rs. ${report.financialHighlights.revenueINR.toLocaleString('en-IN')}`,
    },
    {
      label: 'NET PROFIT MARGIN',
      value: `${report.financialHighlights.profitMarginPercent}%`,
    },
    {
      label: toPdfSafeText(report.headlineMetricLabel).toUpperCase().slice(0, 20),
      value: toPdfSafeText(report.headlineMetricValue),
    },
    {
      label: 'COMPLIANCE SCORE',
      value: `${report.complianceScorePercent}% Filed`,
    },
  ];

  highlights.forEach((item, idx) => {
    const bx = margin + 2 + idx * (boxWidth + 2);
    doc.setFillColor(248, 248, 248);
    doc.setDrawColor(220, 220, 220);
    doc.rect(bx, y, boxWidth, 15, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(110, 110, 110);
    doc.text(item.label, bx + 2.5, y + 5);

    doc.setFontSize(9.5);
    doc.setTextColor(20, 20, 20);
    doc.text(item.value.slice(0, 22), bx + 2.5, y + 11.5);
  });

  y += 22;

  // Structured Metrics Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(25, 25, 25);
  doc.text('SECTOR METRICS & BENCHMARK AGGREGATION', margin + 2, y);
  y += 4;

  // Table header bar
  doc.setFillColor(30, 30, 30);
  doc.rect(margin + 2, y, pageWidth - margin * 2 - 4, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('CATEGORY', margin + 4, y + 4.8);
  doc.text('METRIC', margin + 36, y + 4.8);
  doc.text('CURRENT VALUE', margin + 96, y + 4.8);
  doc.text('STATUS', pageWidth - margin - 22, y + 4.8);
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  for (const row of report.sectorMetrics) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(95, 95, 95);
    doc.text(toPdfSafeText(row.section).slice(0, 18), margin + 4, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(25, 25, 25);
    doc.text(toPdfSafeText(row.metricLabel).slice(0, 34), margin + 36, y);

    doc.setFont('helvetica', 'normal');
    doc.text(toPdfSafeText(row.formattedValue).slice(0, 36), margin + 96, y);

    if (row.status === 'critical') doc.setTextColor(185, 28, 28);
    else if (row.status === 'attention') doc.setTextColor(180, 83, 9);
    else doc.setTextColor(21, 128, 61);
    doc.setFont('helvetica', 'bold');
    doc.text(row.status.toUpperCase(), pageWidth - margin - 22, y);

    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(110, 110, 110);
    doc.text(
      toPdfSafeText(`${row.benchmarkOrTarget} | ${row.notes}`).slice(0, 96),
      margin + 36,
      y
    );

    y += 3.5;
    doc.setDrawColor(235, 235, 235);
    doc.line(margin + 2, y, pageWidth - margin - 2, y);
    y += 4;
    doc.setFontSize(7.5);
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(130, 130, 130);
  doc.text(
    toPdfSafeText(
      `Generated by Succezo Business OS Cockpit | ${report.shortLabel} Executive Summary`
    ),
    margin + 2,
    281
  );

  const filename = `Executive_Industry_Summary_${report.industryPackId}_${report.generatedDateLabel}.pdf`;
  doc.save(filename);
  return filename;
}
