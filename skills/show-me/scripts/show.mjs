#!/usr/bin/env node
import { randomBytes } from 'node:crypto'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { extname, isAbsolute, join, relative, sep } from 'node:path'

const [input, preview, notesFile] = process.argv.slice(2)
const html = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
	.replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const nonce = randomBytes(16).toString('hex')

function renderPreview(candidate) {
	if (!preview || preview === '-') {
		return `<pre>${html(candidate.files.join('\n') || 'No files changed')}</pre>`
	}
	const external = preview.startsWith('@')
	const root = realpathSync(external ? round.dir : candidate.path)
	const name = external ? candidate.label + '.' + preview.slice(1) : preview
	const file = realpathSync(join(root, name))
	const rel = relative(root, file)
	if (isAbsolute(name) || isAbsolute(rel) || rel.split(sep)[0] === '..') throw new Error('Preview outside its directory')
	if (!statSync(file).isFile() || statSync(file).size > 4 * 1024 * 1024) throw new Error('Expected a file under 4 MiB')
	const type = extname(file).toLowerCase()
	const data = readFileSync(file)
	const title = `Version ${candidate.label}`
	if (['.png', '.jpg', '.jpeg', '.webp'].includes(type)) {
		const mime = type === '.jpg' ? 'jpeg' : type.slice(1)
		return `<img alt="${title}" src="data:image/${mime};base64,${data.toString('base64')}">`
	}
	if (type === '.txt') return `<pre>${html(data)}</pre>`
	if (type !== '.html') throw new Error('Use PNG, JPEG, WebP, plain text or self-contained HTML')
	const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`
	return `<iframe sandbox="" title="${title}" srcdoc="${html(csp + data.toString())}"></iframe>`
}

function card(candidate) {
	const { label, status, files, stats } = candidate
	if (!/^[A-E]$/.test(label)) throw new Error('Invalid label')
	const eligible = status === 'passed' && !round.headMoved && !round.applied
	let media
	try {
		media = renderPreview(candidate)
	} catch (error) {
		media = `<pre>Preview unavailable\n${html(error.code || error.message)}</pre>`
	}
	return `<article>
	<header><b>${label}</b><span class="${status === 'passed' ? 'pass' : 'pending'}">● ${html(status)}</span></header>
	<div class="preview">${media}</div>
	<p>${html(notes[label] || stats || 'No changes')}</p>
	<details><summary>${files.length} changed file${files.length === 1 ? '' : 's'}</summary><pre>${html(files.join('\n'))}</pre></details>
	<button type="button" data-letter="${label}" data-digest="${html(candidate.digest.slice(0, 12))}" aria-pressed="false" ${eligible ? '' : 'disabled'}>${eligible ? 'Pick ' + label : 'Unavailable'}</button>
</article>`
}

if (!input) throw new Error('show.mjs <status.json or -> [preview.html or @png or -] [notes.json]')
const round = JSON.parse(readFileSync(input === '-' ? 0 : input, 'utf8'))
const notes = notesFile ? JSON.parse(readFileSync(notesFile, 'utf8')) : {}
const footer = round.applied ? `Applied ${round.applied.label}` : round.headMoved ? 'HEAD changed. Build a fresh round.'
	: 'Choose a version, then tell your agent which one to apply.'
console.log(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'self' about:; img-src data:; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${html(round.brief)} · xqc-mode</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#111214;color:#f8f8f8;font:15px/1.5 system-ui,sans-serif;color-scheme:dark}
main{max-width:1500px;margin:auto;padding:clamp(14px,3vw,44px)}
header,footer{display:flex;justify-content:space-between;align-items:center;gap:10px}
header,summary,footer{font:12px/1.5 ui-monospace,monospace;color:#b1b2bc}
strong{font:bold 15px ui-monospace,monospace;letter-spacing:-.04em;color:#c5fa68}
h1{font-size:clamp(22px,3.4vw,44px);letter-spacing:-.04em;line-height:1.15;margin:20px 0 28px;overflow-wrap:anywhere}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,275px),1fr));gap:14px}
article{display:flex;flex-direction:column;min-width:0;border:1px solid #393b40;background:#1b1c1f;border-radius:16px;padding:14px}
b{color:#fff;font-size:16px}
.pass{color:#c5fa68}.pending{color:#ffbd75}
.preview{height:260px;border-radius:9px;overflow:hidden;background:#111214;margin-top:12px}
iframe,img{display:block;border:0;width:100%;height:100%;object-fit:contain}
pre{margin:0;padding:14px;overflow:auto;max-height:100%;font:13px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
p{flex:1;margin:14px 0 8px;overflow-wrap:anywhere}
details{margin-bottom:15px}summary,button{cursor:pointer}
button{background:#303237;color:#fff;border:0;border-radius:9px;font:600 14px system-ui;padding:12px}
button:disabled{opacity:.45;cursor:default}
article:has([aria-pressed=true]){border-color:#c5fa68}
button:enabled:hover,button[aria-pressed=true]{background:#c5fa68;color:#121408}
footer{margin-top:18px;flex-wrap:wrap}
output{color:#f2f2f2;user-select:all}
</style></head>
<body><main>
<header><strong>xqc-mode / show-me</strong><span id="round">${html(round.id)}</span></header>
<h1>${html(round.brief)}</h1>
<section>${round.candidates.map(card).join('\n')}</section>
<footer><output aria-live="polite">${html(footer)}</output><span>${html(round.base.slice(0, 8))} · snapshot</span></footer>
</main><script nonce="${nonce}">
const buttons = document.querySelectorAll('button')
for (const pick of buttons) pick.addEventListener('click', () => {
	for (const button of buttons) {
		const selected = pick === button
		button.setAttribute('aria-pressed', String(selected))
		if (!button.disabled) button.textContent = (selected ? 'Selected ' : 'Pick ') + button.dataset.letter
	}
	document.querySelector('output').textContent = 'Apply ' + pick.dataset.letter + ' from round ' + document.querySelector('#round').textContent + ' (patch ' + pick.dataset.digest + ') and rerun the checks.'
})
</script></body></html>`)
