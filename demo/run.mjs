// A reproducible fixture for the three skills. No model calls or changes to the caller's checkout.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pick = process.argv[2]
if (pick && !['A', 'B', 'C', '--practice'].includes(pick)) {
	console.error('Usage: node demo/run.mjs [A|B|C|--practice]')
	process.exit(1)
}

for (const key of Object.keys(process.env)) {
	if (key.startsWith('GIT_')) delete process.env[key]
}
const skill = name => fileURLToPath(new URL('../skills/' + name + '/scripts/' + name.split('-')[0] + '.mjs', import.meta.url))
const root = realpathSync(mkdtempSync(join(tmpdir(), 'xqc-mode-')))
const run = (exe, args, input) => execFileSync(exe, args, { cwd: root, encoding: 'utf8', input, stdio: 'pipe' })
const git = (...args) => run('git', args)
const swarm = (...args) => run(process.execPath, [skill('swarm-it'), ...args])
const commitFixture = () => git('-c', 'user.name=Demo', '-c', 'user.email=demo@example.invalid', '-c', 'commit.gpgSign=false', 'commit', '-qm', 'Seed replay fixture')

git('init', '-q')
writeFileSync(join(root, 'claim.mjs'), 'export const claim = xp => xp + 1000\n')
if (pick === '--practice') {
	copyFileSync(new URL('claim.mp4', import.meta.url), join(root, 'claim.mp4'))
	for (const host of ['.agents', '.claude']) {
		const target = join(root, host, 'skills', 'clip-it')
		for (const file of ['SKILL.md', 'agents/openai.yaml', 'scripts/clip.mjs']) {
			const output = join(target, file)
			mkdirSync(dirname(output), { recursive: true })
			copyFileSync(new URL('../skills/clip-it/' + file, import.meta.url), output)
		}
	}
	git('add', '-f', '--', 'claim.mjs', 'claim.mp4', '.agents/skills/clip-it', '.claude/skills/clip-it')
	commitFixture()
	console.log(root)
	process.exit(0)
}

const cards = ['flame', 'ticket', 'star'].map(name => {
	const svg = readFileSync(new URL(name + '.svg', import.meta.url), 'utf8')
	return `<!doctype html><title>7-day streak</title><style>body{margin:0}svg{display:block;width:100%;height:100vh}</style>${svg}`
})
const ledger = join(root, '.git', 'replay.json')
const clip = (args, input) => run(process.execPath, [skill('clip-it'), ...args], input)
const check = [process.execPath, '--test', 'claim.test.mjs']
writeFileSync(join(root, 'claim.test.mjs'), `import assert from 'node:assert/strict'
import { claim } from './claim.mjs'
assert.equal(claim(0), 500)
assert.equal(claim(120), 620)
`)
git('add', 'claim.mjs', 'claim.test.mjs')
commitFixture()
clip(['init', ledger], '0:04 One claim awards 1000 XP => One claim awards 500 XP\n')
clip(['before', ledger, '1', '--', ...check])
const { paths, id, dir } = JSON.parse(swarm('start', '3', 'Make a 7-day streak feel legendary.'))
const solutions = [
	'export const claim = xp => xp + 500',
	'const reward = 500\nexport const claim = xp => xp + reward',
	'export function claim(xp) {\n\treturn xp + 500\n}'
]
for (const [index, path] of paths.entries()) {
	writeFileSync(join(path, 'claim.mjs'), solutions[index] + '\n')
	writeFileSync(join(path, 'card.html'), cards[index])
	swarm('check', id, 'ABC'[index], '--', ...check)
}
const notes = join(dir, 'notes.json')
writeFileSync(notes, JSON.stringify({
	A: 'Pixel flame. Keeps the streak front and center.',
	B: 'Prize ticket. Makes the reward the first thing you see.',
	C: 'Gold star. A quieter treatment for a daily habit.'
}))
const status = swarm('status', id)
const report = join(dir, 'compare.html')
writeFileSync(report, run(process.execPath, [skill('show-me'), '-', 'card.html', notes], status))
if (pick) {
	swarm('apply', id, pick)
	console.log(clip(['after', ledger, '1', '--', ...check]))
	console.log('Applied ' + pick + ' and replayed the regression in ' + root)
}
console.log('Comparison snapshot: ' + report)
if (!pick) console.log('Try a complete round with a winner: node demo/run.mjs B')
