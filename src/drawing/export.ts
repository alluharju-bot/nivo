import type { Sheet } from './svg';
import { safeFilename } from '../storage/projects';

export async function exportDrawingPDF(sheet: Sheet, name: string) {
  if (!sheet.fits || sheet.orphanCount) throw new Error('Korjaa arkin mitoitus ennen vientiä.');
  const [{ jsPDF }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const svg = new DOMParser().parseFromString(sheet.svg, 'image/svg+xml').documentElement;
  const width = parseFloat(svg.getAttribute('width') || '297') || 297;
  const height = parseFloat(svg.getAttribute('height') || '210') || 210;
  const orientation = width >= height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [width, height],
    compress: true,
  });
  await pdf.svg(svg, { x: 0, y: 0, width, height });
  pdf.save(`${safeFilename(name)}.pdf`);
}
