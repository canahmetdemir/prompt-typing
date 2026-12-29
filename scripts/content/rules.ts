// Karakter, ad, adres ve anahtar denetimleri (ARCHITECTURE.md bölüm 7).
import type { Report } from './types.ts';

const BANNED_NAMES = [
  'openai', 'chatgpt', 'gpt(?:-?\\d[\\w.]*)?', 'anthropic', 'claude', 'gemini', 'bard', 'llama', 'mistral',
  'deepseek', 'grok', 'copilot', 'codex', 'google', 'microsoft', 'amazon', 'aws', 'azure', 'apple', 'facebook',
  'github', 'gitlab', 'bitbucket', 'slack', 'stripe', 'twilio', 'vercel', 'netlify', 'heroku', 'cloudflare',
  'docker', 'kubernetes', 'postgres', 'postgresql', 'mysql', 'redis', 'mongodb', 'sentry', 'jira', 'notion',
  'discord', 'whatsapp',
];
const BANNED_NAME = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${BANNED_NAMES.join('|')})(?![\\p{L}\\p{N}_])`, 'iu');

const SECRETS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/,
  /\b[sr]k_(?:live|test)_[A-Za-z0-9]{8,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{16,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bAIza[0-9A-Za-z_-]{30,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*["']?(?=[A-Za-z+/_-]*\d)[A-Za-z0-9+/_-]{16,}/i,
  // Uzun, karışık harf-rakam dizgesi.
  /(?<![A-Za-z0-9_-])(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}/,
];

// `.sh`, `.info`, `.name` gibi uzantılar dosya ve alan adlarıyla karıştığı için listede yok.
const DOMAIN = /(?<![\p{L}\p{N}_.-])((?:[a-z0-9-]+\.)+(?:com|net|org|io|edu|gov|co|tr|ai|dev|app|xyz|uk|de))(?![\p{L}\p{N}_(-]|\.[\p{L}\p{N}])/giu;
const URL_HOST = /\b[a-z][a-z0-9+.-]*:\/\/(?:[^\s/@"'`]*@)?([^\s/:?#"'`<>)\]}]+)/gi;
const EMAIL_HOST = /[\p{L}\p{N}._%+-]+@((?:[a-z0-9-]+\.)+[a-z]{2,})/giu;
const ALLOWED_HOST = /^(?:(?:[a-z0-9-]+\.)*(?:example\.(?:com|net|org)|example|test|invalid)|localhost|192\.0\.2\.\d{1,3})\.?$/i;
const IPV4 = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d]|\.\d)/g;
const IPV6 = /(?<![\w:.])(?=[0-9a-f:]*::|(?:[0-9a-f]{1,4}:){4})(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}(?![\w:])/gi;

const CHARS: readonly (readonly [string, RegExp, string])[] = [
  ['tab', /\t/u, 'tab characters are not allowed; indent with spaces'],
  ['curly-quote', /[‘’‚‛“”„‟‹›«»]/u, 'curly quote; use a straight apostrophe'],
  ['dash', /[‐‑‒–—―−]/u, 'typographic dash; use the plain hyphen -'],
  ['ellipsis', /…/u, 'ellipsis character; type three full stops'],
  ['nbsp', /[\u00A0\u2007\u202F]/u, 'non-breaking space; use a normal space'],
  ['bmp', /[\u{10000}-\u{10FFFF}]/u, 'character outside the Basic Multilingual Plane (emoji?)'],
  ['invisible', /(?![\t\u00A0\u2007\u202F])(?![ ])[\p{Cc}\p{Cf}\p{Cs}\p{Zs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u,
    'control or invisible character (CR line ending or byte order mark?)'],
];

const codePoint = (ch: string) => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;

/** Ham kaynak satırında karakter denetimi. */
export function checkChars(raw: string, line: number, report: Report): void {
  if (raw !== raw.normalize('NFC')) report(line, 'nfc', 'text is not in Unicode NFC form; retype the accented letters');
  for (const [rule, pattern, message] of CHARS) {
    const found = pattern.exec(raw);
    if (found) report(line, rule, `${message} (${codePoint(found[0])}, column ${found.index + 1})`);
  }
}

const CODE_MARK = /["`{}[\]<>\\|*_#=~^⟦⟧]/u;
const LIST_MARK = /^(?:[-+•]|\d+\))\s/u;

/** Örnekler düz konuşma dilidir: çift tırnak, kod ve biçim işareti yok. */
export function checkMarks(text: string, line: number, report: Report): void {
  const found = CODE_MARK.exec(text);
  if (found) report(line, 'code-mark', `"${found[0]}" is not allowed; write plain sentences (column ${found.index + 1})`);
  if (LIST_MARK.test(text)) report(line, 'list-mark', 'list markers are not allowed');
}

/** Metin değerinde ad, adres ve anahtar denetimi. */
export function checkWords(text: string, line: number, report: Report): void {
  const name = BANNED_NAME.exec(text);
  if (name) report(line, 'banned-name', `product, company or model name "${name[0]}" is not allowed`);

  const hosts = new Set<string>();
  for (const pattern of [URL_HOST, EMAIL_HOST, DOMAIN]) {
    for (const match of text.matchAll(pattern)) hosts.add(match[1] ?? '');
  }
  for (const host of hosts) {
    if (!ALLOWED_HOST.test(host) && !/^[\d.]+$/.test(host)) {
      report(line, 'domain', `domain "${host}" is not allowed; use example.com`);
    }
  }
  for (const [ip] of text.matchAll(IPV4)) {
    if (!ip.startsWith('192.0.2.')) report(line, 'ip', `IP address ${ip} is not allowed; use 192.0.2.0/24`);
  }
  for (const [ip] of text.matchAll(IPV6)) {
    if (!/^2001:0?db8:/i.test(ip)) report(line, 'ip', `IP address ${ip} is not allowed; use 2001:db8::/32`);
  }
  if (SECRETS.some((pattern) => pattern.test(text))) {
    report(line, 'secret', 'looks like a real key or token; use an obviously fake placeholder');
  }
}
