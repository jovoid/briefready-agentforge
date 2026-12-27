/**
 * Builds docs/BriefReady_Round3_Report.pdf from docs/ROUND3_REPORT.md using an
 * installed Chrome or Edge. Links come from docs/links.json.
 *
 *   npm run report -- <tests passed> <browser checks passed> ["where they ran"]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const docs = fileURLToPath(new URL('../docs/', import.meta.url));
const [tests, e2e, checkedOn = 'the local production build'] = process.argv.slice(2);
if (!tests || !e2e) throw new Error('Pass the actual results, for example: npm run report -- 250 "20 of 20"');
const browser = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!browser) throw new Error('No Chrome or Edge found. Set BROWSER_PATH.');

const values = { ...JSON.parse(readFileSync(join(docs, 'links.json'), 'utf8')), tests, e2e, checkedOn };
const source = readFileSync(join(docs, 'ROUND3_REPORT.md'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => values[k]);

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => escape(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
const cells = (row) => row.trim().slice(1, -1).split('|').map((c) => inline(c.trim()));

const html = source.trim().split(/\n{2,}/).map((block) => {
  const lines = block.split('\n');
  const heading = /^(#{1,3}) (.+)$/.exec(block);
  if (heading) return `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`;
  const image = /^!\[(.+)\]\((.+)\)$/.exec(block);
  if (image) return `<figure><img src="${image[2]}" alt=""><figcaption>${inline(image[1])}</figcaption></figure>`;
  if (lines[0].startsWith('|')) {
    const head = cells(lines[0]);
    const body = lines.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
    return `<table>${head.some(Boolean) ? `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>` : ''}<tbody>${body}</tbody></table>`;
  }
  if (/^- /.test(block)) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
  if (/^\d+\. /.test(block)) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
  return `<p>${inline(lines.join(' '))}</p>`;
}).join('\n');

const page = `<!doctype html><html lang="en"><meta charset="utf-8"><title>BriefReady Round 3 Report</title><base href="${pathToFileURL(docs)}"><style>
@page { size: A4; margin: 19mm 18mm 20mm; @bottom-left { content: "BriefReady, Team AgentForge"; font: 8.5pt "Segoe UI", sans-serif; color: #51606f } @bottom-right { content: counter(page) " of " counter(pages); font: 8.5pt "Segoe UI", sans-serif; color: #51606f } }
body { font: 10.5pt/1.5 "Segoe UI", system-ui, sans-serif; color: #17212e; margin: 0 }
h1 { font-size: 27pt; line-height: 1.15; margin: 0 0 4pt; color: #1d3a5f } h1 + p { color: #51606f; margin: 0 0 14pt }
h2 { font-size: 15pt; line-height: 1.25; margin: 22pt 0 7pt; color: #1d3a5f; break-after: avoid }
p, ul, ol { margin: 0 0 8pt } p { orphans: 3; widows: 3 } ul, ol { padding-left: 17pt } li { margin-bottom: 2.5pt }
table { width: 100%; border-collapse: collapse; margin: 2pt 0 11pt; font-size: 9.5pt; line-height: 1.4 } thead { display: table-header-group } tr { break-inside: avoid }
th { text-align: left; background: #eef1f4 } th, td { border-bottom: .75pt solid #d5dce3; padding: 4.5pt 7pt; vertical-align: top } td:first-child { width: 34% }
code { font: 9pt Consolas, monospace; background: #eef1f4; padding: 0 2.5pt; border-radius: 2pt } a { color: #1d3a5f }
figure { margin: 4pt 0 14pt; break-inside: avoid } table:last-of-type { break-inside: avoid } img { width: 80%; border: .75pt solid #d5dce3 } figcaption { font-size: 9pt; color: #51606f; margin-top: 3pt }
</style><body>${html}</body></html>`;

const work = mkdtempSync(join(tmpdir(), 'briefready-report-'));
const input = join(work, 'report.html');
const output = resolve(docs, 'BriefReady_Round3_Report.pdf');
writeFileSync(input, page);
try {
  execFileSync(browser, ['--headless=new', `--user-data-dir=${join(work, 'profile')}`, '--no-first-run', '--allow-file-access-from-files', '--no-pdf-header-footer', `--print-to-pdf=${output}`, pathToFileURL(input).href], { stdio: 'ignore', timeout: 60000 });
} finally {
  try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* temporary folder */ }
}
console.log(`Wrote ${output}`);
