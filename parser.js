// Reads a PDF or DOCX resume in the browser and returns structured data.
import * as pdfjs from './lib/pdf.min.mjs';
import { itemsToLines, htmlToLines, parseLines } from './parse-core.js';

pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('lib/pdf.worker.min.mjs');

export async function parseResumeBuffer(buf, name) {
  if (/\.docx$/i.test(name)) {
    const { value } = await globalThis.mammoth.convertToHtml({ arrayBuffer: buf });
    return parseLines(htmlToLines(value, DOMParser), []);
  }
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages = [], urls = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    pages.push({ items: tc.items.map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width })) });
    try { (await page.getAnnotations()).forEach((a) => a.url && urls.push(a.url)); } catch {}
  }
  return parseLines(itemsToLines(pages), urls);
}

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsArrayBuffer(file);
  });
}

export function bufToDataUrl(buf, type) {
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return `data:${type || 'application/pdf'};base64,` + btoa(bin);
}

// Full pipeline: File -> { name, type, dataUrl, parsed }
export async function loadResume(file) {
  if (!/\.(pdf|docx)$/i.test(file.name)) throw new Error('Use a PDF or Word (.docx) resume');
  const buf = await readFile(file);
  const parsed = await parseResumeBuffer(buf.slice(0), file.name);
  const type = file.type || (/\.docx$/i.test(file.name) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf');
  return { name: file.name, type, dataUrl: bufToDataUrl(buf, type), parsed, addedAt: new Date().toISOString() };
}

const MON = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDate(d) {
  if (!d) return '?';
  if (d.present) return 'Present';
  return (d.month ? MON[d.month] + ' ' : '') + d.year;
}
