import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = name => fileURLToPath(new URL('../skills/' + name + '/scripts/' + name.split('-')[0] + '.mjs', import.meta.url))
const write = (dir, name, data) => writeFileSync(join(dir, name), data)
const read = (dir, name) => readFileSync(join(dir, name), 'utf8')
const command = code => ['--', process.execPath, '-e', code]
const pass = command('process.exit(0)')
const fail = command('process.exit(2)')

function fixture(t) {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'xqc test ')))
	t.after(() => rmSync(root, { recursive: true, force: true }))
	const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
	env.GIT_CONFIG_GLOBAL = join(root, '.no-global-git-config')
	env.GIT_CONFIG_NOSYSTEM = '1'
	const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', env })
	const run = (skill, args, { input, exit = 0 } = {}) => {
		const { status, stdout, stderr } = spawnSync(process.execPath, [script(skill), ...args], {
			cwd: root, input, encoding: 'utf8', env
		})
		assert.equal(status, exit, [args, stdout, stderr].join('\n'))
		return exit ? stderr + stdout : stdout
	}
	const swarm = (...args) => JSON.parse(run('swarm-it', args))
	const reject = (...args) => run('swarm-it', args, { exit: 1 })
	const clip = (args, options) => run('clip-it', args, options)
	const show = (data, ...args) => run('show-me', ['-', ...args], { input: JSON.stringify(data) })
	const start = () => swarm('start', '2', 'Show the new balance')
	git('init', '-q')
	git('config', 'user.name', 'Test')
	git('config', 'user.email', 'test@example.invalid')
	write(root, 'points.txt', '100\n')
	write(root, 'notes.txt', 'base\n')
	write(root, '.gitignore', '*.log\n')
	git('add', '.')
	git('commit', '-qm', 'Initial')
	return { root, git, swarm, reject, clip, show, start, run }
}

test('isolated candidates preserve staged and unstaged changes, bytes and the original index', t => {
	const { root, git, swarm, reject, start, run } = fixture(t)
	write(root, 'notes.txt', 'staged\n')
	git('add', 'notes.txt')
	write(root, 'notes.txt', 'unstaged\n')
	const staged = git('diff', '--cached')
	const { id, paths: [a, b], baseExcludesLocalChanges } = start()
	assert.equal(baseExcludesLocalChanges, true)
	assert.equal(read(a, 'notes.txt'), 'base\n')
	write(a, 'points.txt', '200\n')
	write(b, 'points.txt', '300\n')
	write(b, 'ignore.log', 'ignored')
	const latin1 = Buffer.from('636166e90a', 'hex')
	const binary = Buffer.from('0000ffe912', 'hex')
	write(b, 'title.txt', latin1)
	write(b, 'photo.bin', binary)
	assert.equal(read(root, 'points.txt'), '100\n')
	assert.match(run('swarm-it', ['diff', id, 'B']), /title.txt/)
	swarm('check', id, 'B', ...command("require('assert').equal(require('fs').readFileSync('points.txt','utf8').trim(),'300')"))
	const { candidates } = swarm('status', id)
	assert.deepEqual(candidates.map(item => item.status), ['unchecked', 'passed'])
	assert.deepEqual(candidates[1].files, ['photo.bin', 'points.txt', 'title.txt'])
	assert.equal(git('-C', b, 'diff', '--cached'), '')
	swarm('apply', id, 'B', candidates[1].digest.slice(0, 12))
	assert.equal(read(root, 'points.txt'), '300\n')
	assert.deepEqual(readFileSync(join(root, 'title.txt')), latin1)
	assert.deepEqual(readFileSync(join(root, 'photo.bin')), binary)
	assert.equal(read(root, 'notes.txt'), 'unstaged\n')
	assert.equal(git('diff', '--cached'), staged)
	assert.match(reject('apply', id, 'A'), /already been applied/)
	assert.equal(swarm('list')[0].applied.label, 'B')
})

test('a failed, empty, stale or replaced candidate cannot masquerade as the pick', t => {
	const { root, swarm, start, reject } = fixture(t)
	const { id, paths: [a] } = start()
	assert.match(reject('check', id, 'A', ...pass), /No changes/)
	write(a, 'points.txt', '150')
	assert.match(reject('apply', id, 'A'), /Check this/)
	assert.match(reject('check', id, 'A', ...fail), /failed/)
	assert.match(reject('apply', id, 'A'), /passing check/)
	swarm('check', id, 'A', ...pass)
	const { digest } = swarm('status', id).candidates[0]
	write(a, 'points.txt', '160')
	assert.equal(swarm('status', id).candidates[0].status, 'stale')
	assert.match(reject('apply', id, 'A'), /passing check/)
	swarm('check', id, 'A', ...pass)
	assert.match(reject('apply', id, 'A', digest), /reviewed version changed/)
	assert.match(reject('check', id, 'A', ...command("require('fs').writeFileSync('new.txt','generated')")), /stale/)
	assert.match(reject('apply', id, 'A'), /passing check/)
	assert.equal(read(root, 'points.txt'), '100\n')
})

test('staged overlap, untracked collisions and a moved HEAD block application', t => {
	const { root, git, swarm, start, reject } = fixture(t)
	const { id, paths: [a] } = start()
	write(a, 'points.txt', '150')
	write(a, 'new.txt', 'candidate')
	swarm('check', id, 'A', ...pass)
	write(root, 'points.txt', 'staged work')
	git('add', 'points.txt')
	write(root, 'points.txt', '100\n')
	assert.match(reject('apply', id, 'A'), /Local changes/)
	assert.equal(existsSync(join(root, 'new.txt')), false)
	git('add', 'points.txt')
	write(root, 'new.txt', 'my file')
	assert.match(reject('apply', id, 'A'), /already exists/)
	assert.equal(read(root, 'new.txt'), 'my file')
	assert.equal(read(root, 'points.txt'), '100\n')
	git('commit', '--allow-empty', '-qm', 'Moved')
	assert.match(reject('apply', id, 'A'), /HEAD moved/)
})

test('committed candidate, deletion, invalid round and candidate input', t => {
	const { root, git, swarm, start, reject } = fixture(t)
	assert.match(reject('start', '100', 'No'), /start/)
	assert.match(reject('status', '../'), /status/)
	const { id, paths: [a] } = start()
	assert.match(reject('check', id, '../', ...pass), /Unknown candidate/)
	git('-C', a, 'rm', 'points.txt')
	git('-C', a, 'commit', '-qm', 'Remove stale balance')
	swarm('check', id, 'A', ...pass)
	swarm('apply', id, 'A')
	assert.equal(existsSync(join(root, 'points.txt')), false)
})

test('report keeps letters and captions, escapes text, and blocks symlink previews', t => {
	const { root, show, swarm, start } = fixture(t)
	const { id, dir, paths: [a, b] } = start()
	write(a, 'preview.html', '<h1>real preview</h1><script>bad()</script>')
	symlinkSync(join(root, 'notes.txt'), join(b, 'preview.html'))
	swarm('check', id, 'A', ...pass)
	const round = swarm('status', id)
	round.brief = '<script>inject()</script>'
	write(dir, 'notes.json', JSON.stringify({ A: 'A < B', B: 'One & two' }))
	const report = show(round, 'preview.html', join(dir, 'notes.json'))
	assert.match(report, /A &lt; B/)
	assert.match(report, /One &amp; two/)
	assert.match(report, /iframe sandbox=""/)
	assert.match(report, /real preview/)
	assert.match(report, /Preview outside its directory/)
	assert.doesNotMatch(report, /<script>bad|<script>inject/)
	assert.match(report, /Pick A/)
	assert.doesNotMatch(report, /Pick B/)
	assert.ok(report.includes(round.candidates[0].digest.slice(0, 12)))
	write(dir, 'A.txt', 'Live CLI output')
	assert.match(show(round, '@txt'), /Live CLI output/)
	assert.doesNotMatch(show({ ...round, headMoved: true }), /Pick A/)
})

test('clip keeps chronological issues, records failing then passing replay and refuses a different command', t => {
	const { root, clip } = fixture(t)
	const ledger = 'issues.json'
	const input = '1:03.5 Scroll jumps => Retain offset\n0:04 Duplicate XP => One reward'
	const init = clip(['init', ledger], { input })
	assert.match(init, /1\. \[0:04\] observed/)
	assert.match(init, /2\. \[1:03.5\] observed/)
	assert.match(clip(['init', ledger], { input, exit: 1 }), /EEXIST/)
	assert.match(clip(['init', 'bad.json'], { input: '0:60 Nope => Yes', exit: 1 }), /m:ss/)
	assert.match(clip(['before', ledger, '1', ...pass], { exit: 1 }), /Already passing/)
	const replay = command("process.exit(require('fs').readFileSync('points.txt','utf8').trim() === '500' ? 0 : 1)")
	assert.match(clip(['before', ledger, '1', ...replay]), /reproduced/)
	assert.match(clip(['after', ledger, '1', ...pass], { exit: 1 }), /same command/)
	assert.match(clip(['after', ledger, '1', ...replay], { exit: 1 }), /still failing/)
	write(root, 'points.txt', '500')
	assert.match(clip(['after', ledger, '1', ...replay]), /regression passed/)
	assert.match(clip(['report', ledger]), /exit 1 → 0/)
	assert.equal(JSON.parse(read(root, ledger))[1].after, undefined)
})

test('practice creates a clean isolated checkout with both skill copies and the original bug', t => {
	const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'xqc practice ')))
	t.after(() => rmSync(scratch, { recursive: true, force: true }))
	const entry = fileURLToPath(new URL('../demo/run.mjs', import.meta.url))
	const root = execFileSync(process.execPath, [entry, '--practice'], {
		cwd: scratch, encoding: 'utf8', env: { ...process.env, TMPDIR: scratch, TMP: scratch, TEMP: scratch }
	}).trimEnd()
	assert.ok(root.startsWith(join(scratch, 'xqc-mode-')))
	assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '')
	assert.ok(existsSync(join(root, 'claim.mp4')))
	assert.equal(existsSync(join(root, 'claim.test.mjs')), false)
	const balance = execFileSync(process.execPath, ['--input-type=module', '-e',
		"import { claim } from './claim.mjs'; console.log(claim(120))"], { cwd: root, encoding: 'utf8' })
	assert.equal(balance.trim(), '1120')
	for (const host of ['.agents', '.claude']) {
		const skill = join(root, host, 'skills', 'clip-it')
		assert.ok(existsSync(join(skill, 'SKILL.md')))
		assert.equal(read(skill, 'scripts/clip.mjs'), readFileSync(script('clip-it'), 'utf8'))
	}
})
