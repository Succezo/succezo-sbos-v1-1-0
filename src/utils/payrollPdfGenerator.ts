import { jsPDF } from 'jspdf';
import { EmployeeProfile, PayrollCalculationResult } from '../types';

// Convert number to Indian currency words
function numberToWords(num: number): string {
  const a = [
    '',
    'One ',
    'Two ',
    'Three ',
    'Four ',
    'Five ',
    'Six ',
    'Seven ',
    'Eight ',
    'Nine ',
    'Ten ',
    'Eleven ',
    'Twelve ',
    'Thirteen ',
    'Fourteen ',
    'Fifteen ',
    'Sixteen ',
    'Seventeen ',
    'Eighteen ',
    'Nineteen ',
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  if (num === 0) return 'Zero Rupees Only';
  const n = ('000000000' + num).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return 'Rupees Only';

  let str = '';
  str += Number(n[1]) !== 0 ? (a[Number(n[1])] || b[Number(n[1][0])] + ' ' + a[Number(n[1][1])]) + 'Crore ' : '';
  str += Number(n[2]) !== 0 ? (a[Number(n[2])] || b[Number(n[2][0])] + ' ' + a[Number(n[2][1])]) + 'Lakh ' : '';
  str += Number(n[3]) !== 0 ? (a[Number(n[3])] || b[Number(n[3][0])] + ' ' + a[Number(n[3][1])]) + 'Thousand ' : '';
  str += Number(n[4]) !== 0 ? (a[Number(n[4])] || b[Number(n[4][0])] + ' ' + a[Number(n[4][1])]) + 'Hundred ' : '';
  str +=
    Number(n[5]) !== 0
      ? (str !== '' ? 'and ' : '') + (a[Number(n[5])] || b[Number(n[5][0])] + ' ' + a[Number(n[5][1])])
      : '';

  return 'Rupees ' + str.trim() + ' Only';
}

/**
 * Generate Structured Monthly Salary Slip PDF
 */
export function generatePayslipPdf(slip: PayrollCalculationResult, emp: EmployeeProfile): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 16;

  // Header Box / Border
  doc.setDrawColor(212, 175, 55); // Gold accent
  doc.setLineWidth(0.8);
  doc.rect(margin, margin - 4, pageWidth - margin * 2, 272);

  // Top Title & Company Branding
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(20, 20, 20);
  doc.text('SUCCEZO BUSINESS OS — STATUTORY PAYROLL ENTITY', margin + 6, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text('Registered Office: Business OS Financial Centre, Bandra Kurla Complex, Mumbai 400051', margin + 6, y);
  
  y += 4;
  doc.text('CIN: U74999MH2024PTC123456 | GSTIN: 27AAACS1429B1Z8 | EPFO Code: MH/BAN/1234567', margin + 6, y);

  y += 6;
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.line(margin + 6, y, pageWidth - margin - 6, y);

  // Document Title
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(212, 175, 55);
  doc.text(`CONFIDENTIAL SALARY PAYSLIP - ${(slip.monthYear || 'NOVEMBER 2026').toUpperCase()}`, margin + 6, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, pageWidth - margin - 45, y);

  // Employee Profile Grid
  y += 6;
  doc.setFillColor(248, 248, 250);
  doc.roundedRect(margin + 6, y, pageWidth - margin * 2 - 12, 34, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 40, 40);

  const col1X = margin + 10;
  const col2X = margin + 100;
  let empY = y + 6;

  // Left column
  doc.text('Employee Code:', col1X, empY);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.employeeCode, col1X + 28, empY);

  doc.setFont('helvetica', 'bold');
  doc.text('Employee Name:', col1X, empY + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.name, col1X + 28, empY + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Designation:', col1X, empY + 12);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.designation, col1X + 28, empY + 12);

  doc.setFont('helvetica', 'bold');
  doc.text('Department:', col1X, empY + 18);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.department, col1X + 28, empY + 18);

  doc.setFont('helvetica', 'bold');
  doc.text('Days Paid / Worked:', col1X, empY + 24);
  doc.setFont('helvetica', 'normal');
  doc.text(`${emp.daysWorkedCurrentMonth || 30} / 30 Days`, col1X + 34, empY + 24);

  // Right column
  doc.setFont('helvetica', 'bold');
  doc.text('PAN Number:', col2X, empY);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.pan || 'N/A', col2X + 28, empY);

  doc.setFont('helvetica', 'bold');
  doc.text('UAN (PF):', col2X, empY + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.uan || 'N/A', col2X + 28, empY + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Bank Account:', col2X, empY + 12);
  doc.setFont('helvetica', 'normal');
  doc.text(emp.bankAccount || 'HDFC Bank - Primary', col2X + 28, empY + 12);

  doc.setFont('helvetica', 'bold');
  doc.text('Pay Mode:', col2X, empY + 18);
  doc.setFont('helvetica', 'normal');
  doc.text('Corporate NEFT / RTGS', col2X + 28, empY + 18);

  doc.setFont('helvetica', 'bold');
  doc.text('Status:', col2X, empY + 24);
  doc.setFont('helvetica', 'normal');
  doc.text('Active (Confirmed)', col2X + 28, empY + 24);

  // Table Headers: Earnings vs Deductions
  y += 42;
  const tableWidth = pageWidth - margin * 2 - 12;
  const halfTable = tableWidth / 2;

  doc.setFillColor(30, 30, 35);
  doc.rect(margin + 6, y, halfTable - 1, 8, 'F');
  doc.rect(margin + 6 + halfTable + 1, y, halfTable - 1, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('EARNINGS & ALLOWANCES', margin + 10, y + 5.5);
  doc.text('AMOUNT (INR)', margin + halfTable - 28, y + 5.5);

  doc.text('STATUTORY DEDUCTIONS', margin + halfTable + 10, y + 5.5);
  doc.text('AMOUNT (INR)', margin + tableWidth - 28, y + 5.5);

  // Table Rows
  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 40, 40);

  const earnings = [
    { title: 'Basic Pay', amount: slip.baseSalary },
    { title: 'House Rent Allowance (HRA)', amount: slip.hra },
    { title: 'Special Allowance', amount: slip.specialAllowance },
    { title: 'Performance Stipend', amount: 0 },
    { title: 'Total Gross Earnings', amount: slip.grossEarnings, isTotal: true },
  ];

  const deductions = [
    { title: 'Provident Fund (EPF 12%)', amount: slip.deductions.employeeEpf },
    { title: 'Employee State Insurance (ESI)', amount: slip.deductions.employeeEsi },
    { title: 'Professional Tax (PT)', amount: slip.deductions.professionalTax },
    { title: 'TDS (Income Tax u/s 192)', amount: slip.deductions.tds },
    { title: 'Total Deductions', amount: slip.deductions.totalDeductions, isTotal: true },
  ];

  const rowCount = Math.max(earnings.length, deductions.length);
  const rowHeight = 7.5;

  for (let i = 0; i < rowCount; i++) {
    const rowY = y + i * rowHeight;
    const earn = earnings[i];
    const ded = deductions[i];

    // Background shading for alternating or totals
    if (earn?.isTotal) {
      doc.setFillColor(240, 240, 245);
      doc.rect(margin + 6, rowY - 1, halfTable - 1, rowHeight, 'F');
      doc.rect(margin + 6 + halfTable + 1, rowY - 1, halfTable - 1, rowHeight, 'F');
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setFont('helvetica', 'normal');
    }

    if (earn) {
      doc.text(earn.title, margin + 10, rowY + 4);
      doc.text(`Rs. ${earn.amount.toLocaleString('en-IN')}`, margin + halfTable - 10, rowY + 4, { align: 'right' });
    }

    if (ded) {
      doc.text(ded.title, margin + halfTable + 10, rowY + 4);
      doc.text(`Rs. ${ded.amount.toLocaleString('en-IN')}`, margin + tableWidth - 10, rowY + 4, { align: 'right' });
    }

    doc.setDrawColor(230, 230, 230);
    doc.setLineWidth(0.2);
    doc.line(margin + 6, rowY + rowHeight - 1, pageWidth - margin - 6, rowY + rowHeight - 1);
  }

  // Net Pay Callout Banner
  y += rowCount * rowHeight + 8;
  doc.setFillColor(245, 248, 245);
  doc.setDrawColor(34, 197, 94);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin + 6, y, tableWidth, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(20, 80, 40);
  doc.text('NET SALARY PAYABLE (TAKE HOME):', margin + 12, y + 8);

  doc.setFontSize(15);
  doc.setTextColor(22, 101, 52);
  doc.text(`Rs. ${slip.netTakeHomeSalary.toLocaleString('en-IN')}`, margin + tableWidth - 12, y + 9, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.text(`In Words: ${numberToWords(slip.netTakeHomeSalary)}`, margin + 12, y + 16);

  // Employer Contributions Section
  y += 28;
  doc.setFillColor(250, 250, 252);
  doc.roundedRect(margin + 6, y, tableWidth, 18, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(70, 70, 80);
  doc.text('EMPLOYER STATUTORY CONTRIBUTIONS (NOT DEDUCTED FROM SALARY)', margin + 10, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.text(`Employer EPF (12%): Rs. ${slip.employerContributions.employerEpf.toLocaleString('en-IN')}`, margin + 10, y + 12);
  doc.text(`Employer ESI (3.25%): Rs. ${slip.employerContributions.employerEsi.toLocaleString('en-IN')}`, margin + 80, y + 12);
  doc.text(`Labour Welfare Fund: Rs. 24`, margin + 150, y + 12);

  // Notes, Signatures & Digital Authentication Seal
  y += 26;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(110, 110, 110);
  doc.text(
    'Note: This payslip is computer-generated by Succezo Human Capital & Payroll Engine. No physical signature is required.',
    margin + 6,
    y
  );

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(40, 40, 40);

  // Left: Employee Acknowledgement
  doc.line(margin + 10, y + 12, margin + 65, y + 12);
  doc.text('Employee Signature', margin + 10, y + 16);

  // Right: Authorized Signatory
  const rightSignX = pageWidth - margin - 70;
  doc.line(rightSignX, y + 12, rightSignX + 55, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.text('SUCCEZO PAYROLL SIGNATORY', rightSignX, y + 16);
  doc.setFont('helvetica', 'normal');
  doc.text('Authorized Payroll Signatory', rightSignX, y + 20);

  // Save PDF
  const filename = `Payslip_${emp.employeeCode}_${(slip.monthYear || 'Nov_2026').replace(/\s+/g, '_')}.pdf`;
  doc.save(filename);
}

/**
 * Generate Structured Monthly Tax Withholding & Payroll Summary Report PDF
 */
export function generateTaxWithholdingReportPdf(employees: EmployeeProfile[], monthYear = 'November 2026'): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  let y = 14;

  // Header Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text('SUCCEZO BUSINESS OS — STATUTORY PAYROLL SUMMARY', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(`Generated on: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, pageWidth - margin - 50, y);

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(212, 175, 55);
  doc.text(`MONTHLY STATUTORY TAX WITHHOLDING & REMITTANCE REPORT — ${monthYear.toUpperCase()}`, margin, y);

  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(80, 80, 80);
  doc.text('Statutory Jurisdiction: Section 192 (TDS), Employees Provident Fund (EPF Act 1952), ESIC Act 1948 & Maharashtra PT Act 1975', margin, y);

  y += 6;
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);

  // Table Headers
  y += 5;
  const cols = [
    { label: 'Code', x: margin, w: 22 },
    { label: 'Employee Name', x: margin + 22, w: 46 },
    { label: 'PAN Number', x: margin + 68, w: 26 },
    { label: 'Gross (INR)', x: margin + 94, w: 28 },
    { label: 'EPF-EE (12%)', x: margin + 122, w: 26 },
    { label: 'EPF-ER (12%)', x: margin + 148, w: 26 },
    { label: 'PT (INR)', x: margin + 174, w: 20 },
    { label: 'TDS u/s 192', x: margin + 194, w: 26 },
    { label: 'Total Deductions', x: margin + 220, w: 28 },
    { label: 'Net Payout', x: margin + 248, w: 25 },
  ];

  doc.setFillColor(30, 30, 35);
  doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  cols.forEach((col) => {
    doc.text(col.label, col.x + 2, y + 4.8);
  });

  // Table Data Rows
  y += 7;
  let totalGross = 0;
  let totalEpfEe = 0;
  let totalEpfEr = 0;
  let totalPt = 0;
  let totalTds = 0;
  let totalDeductions = 0;
  let totalNet = 0;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  employees.forEach((emp, idx) => {
    const factor = Math.min(1, Math.max(0, (emp.daysWorkedCurrentMonth ?? 30) / 30));
    const gross = Math.round((emp.baseSalaryINR + emp.hraINR + emp.specialAllowanceINR) * factor);
    const epfEe = emp.epfApplicable ? Math.round(emp.baseSalaryINR * factor * 0.12) : 0;
    const epfEr = emp.epfApplicable ? Math.round(emp.baseSalaryINR * factor * 0.12) : 0;
    const pt = gross > 10000 ? 200 : 0;
    const tds = emp.baseSalaryINR > 100000 ? 18500 : 0;
    const deductions = epfEe + pt + tds;
    const net = Math.max(0, gross - deductions);

    totalGross += gross;
    totalEpfEe += epfEe;
    totalEpfEr += epfEr;
    totalPt += pt;
    totalTds += tds;
    totalDeductions += deductions;
    totalNet += net;

    // Row zebra striping
    if (idx % 2 === 1) {
      doc.setFillColor(248, 248, 250);
      doc.rect(margin, y, pageWidth - margin * 2, 6.5, 'F');
    }

    doc.setTextColor(40, 40, 40);
    doc.text(emp.employeeCode, cols[0].x + 2, y + 4.5);
    doc.text(emp.name, cols[1].x + 2, y + 4.5);
    doc.text(emp.pan || 'N/A', cols[2].x + 2, y + 4.5);
    doc.text(gross.toLocaleString('en-IN'), cols[3].x + cols[3].w - 4, y + 4.5, { align: 'right' });
    doc.text(epfEe.toLocaleString('en-IN'), cols[4].x + cols[4].w - 4, y + 4.5, { align: 'right' });
    doc.text(epfEr.toLocaleString('en-IN'), cols[5].x + cols[5].w - 4, y + 4.5, { align: 'right' });
    doc.text(pt.toLocaleString('en-IN'), cols[6].x + cols[6].w - 4, y + 4.5, { align: 'right' });
    doc.text(tds.toLocaleString('en-IN'), cols[7].x + cols[7].w - 4, y + 4.5, { align: 'right' });
    doc.text(deductions.toLocaleString('en-IN'), cols[8].x + cols[8].w - 4, y + 4.5, { align: 'right' });
    doc.text(net.toLocaleString('en-IN'), cols[9].x + cols[9].w - 4, y + 4.5, { align: 'right' });

    doc.setDrawColor(235, 235, 235);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 6.5, pageWidth - margin, y + 6.5);

    y += 6.5;
  });

  // Grand Totals Row
  doc.setFillColor(240, 240, 245);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 20);

  doc.text('ENTERPRISE TOTALS (INR)', cols[0].x + 2, y + 5.5);
  doc.text(totalGross.toLocaleString('en-IN'), cols[3].x + cols[3].w - 4, y + 5.5, { align: 'right' });
  doc.text(totalEpfEe.toLocaleString('en-IN'), cols[4].x + cols[4].w - 4, y + 5.5, { align: 'right' });
  doc.text(totalEpfEr.toLocaleString('en-IN'), cols[5].x + cols[5].w - 4, y + 5.5, { align: 'right' });
  doc.text(totalPt.toLocaleString('en-IN'), cols[6].x + cols[6].w - 4, y + 5.5, { align: 'right' });
  doc.text(totalTds.toLocaleString('en-IN'), cols[7].x + cols[7].w - 4, y + 5.5, { align: 'right' });
  doc.text(totalDeductions.toLocaleString('en-IN'), cols[8].x + cols[8].w - 4, y + 5.5, { align: 'right' });
  doc.text(totalNet.toLocaleString('en-IN'), cols[9].x + cols[9].w - 4, y + 5.5, { align: 'right' });

  // Statutory Remittance Deadlines Table
  y += 14;
  doc.setFillColor(245, 248, 252);
  doc.setDrawColor(200, 215, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 60, 120);
  doc.text('STATUTORY REMITTANCE SCHEDULE & TAX WITHHOLDING CALENDAR (GOVT OF INDIA)', margin + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(60, 60, 70);
  doc.text(`1. TDS Deposit (Challan ITNS 281): Total Rs. ${totalTds.toLocaleString('en-IN')} due on or before 7th Dec 2026.`, margin + 4, y + 11);
  doc.text(`2. EPF Contribution (ECR Portal): Total Rs. ${(totalEpfEe + totalEpfEr).toLocaleString('en-IN')} (EE + ER) due by 15th Dec 2026.`, margin + 4, y + 16);
  doc.text(`3. Professional Tax (Form III-B): Total Rs. ${totalPt.toLocaleString('en-IN')} due by 30th Nov 2026 to Govt of Maharashtra.`, margin + 150, y + 11);
  doc.text(`4. Total Net Bank Disbursal: Rs. ${totalNet.toLocaleString('en-IN')} through Corporate NEFT / RTGS.`, margin + 150, y + 16);

  const filename = `Statutory_Tax_Withholding_Report_${monthYear.replace(/\s+/g, '_')}.pdf`;
  doc.save(filename);
}
