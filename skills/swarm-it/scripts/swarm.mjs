#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [action, id, label, separator, ...command] = process.argv.slice(2)
const usage = `swarm.mjs start <2-5> "brief" | list | status <id> | diff <id> A | check <id> A -- command [args...] | apply <id> A [digest]`
const assert = (condition, message = usage) => {
	if (!condition) throw new Error(message)
}
const print = data => console.log(JSON.stringify(data, null, 2))
const load = path => JSON.parse(readFileSync(path, 'utf8'))
function save(path, data) {
	const temp = path + '.' + process.pid
	writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 })
	renameSync(temp, path)
}

function git(cwd, args, options = {}) {
	return execFileSync('git', args, {
		cwd, stdio: 'pipe', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options
	})
}
const rev = (cwd, flag) => git(cwd, ['rev-parse', flag]).trimEnd()
const names = output => output.split('\0').filter(Boolean)
const hash = patch => createHash('sha256').update(patch).digest('hex')

function start(root, runs) {
	assert(/^[2-5]$/.test(id) && label?.trim() && !separator)
	const base = rev(root, 'HEAD')
	const run = randomBytes(6).toString('hex')
	const dir = join(runs, run)
	const labels = [...'ABCDE'].slice(0, Number(id))
	const baseExcludesLocalChanges = !!git(root, ['status', '--porcelain'])
	mkdirSync(dir, { recursive: true, mode: 0o700 })
	const created = []
	try {
		for (const key of labels) {
			const path = join(dir, key)
			git(root, ['worktree', 'add', '--detach', '--quiet', path, base])
			created.push(path)
		}
		save(join(dir, 'run.json'), { id: run, base, brief: label, labels })
	} catch (error) {
		for (const path of created) {
			try { git(root, ['worktree', 'remove', path]) } catch { /* preserve dirty worktrees */ }
		}
		throw error
	}
	print({ id: run, base, baseExcludesLocalChanges, dir, paths: created })
}

// Use a throwaway index to include untracked files without staging anyone's edits.
function snapshot(dir, base, key) {
	const path = join(dir, key)
	assert(rev(path, '--show-toplevel') === path, 'Expected the original candidate worktree')
	const index = join(dir, `index-${process.pid}-${key}`)
	const run = (args, encoding = 'utf8') => git(path, args, { encoding, env: { ...process.env, GIT_INDEX_FILE: index } })
	try {
		run(['read-tree', 'HEAD'])
		run(['add', '-A', '--', '.'])
		const diff = ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-renames']
		const files = names(run([...diff, '-z', '--name-only', base, '--']))
		const patch = run([...diff, '--binary', '--full-index', '--src-prefix=a/', '--dst-prefix=b/', base, '--'], 'buffer')
		const stats = run([...diff, '--shortstat', base, '--']).trim()
		return { label: key, path, files, stats, patch, digest: hash(patch) }
	} finally {
		rmSync(index, { force: true })
	}
}

function inspect(dir, base, key) {
	const { patch, ...info } = snapshot(dir, base, key)
	const receipt = join(dir, key + '.json')
	const check = existsSync(receipt) ? load(receipt) : null
	const status = !info.files.length ? 'empty' : !check ? 'unchecked'
		: check.digest !== info.digest ? 'stale' : check.status
	return { ...info, status, check }
}

function check(dir, base) {
	assert(separator === '--' && command.length)
	const candidate = snapshot(dir, base, label)
	assert(candidate.files.length, 'No changes to check')
	const receipt = join(dir, label + '.json')
	const proof = { command, digest: candidate.digest, started: new Date().toISOString() }
	save(receipt, { ...proof, status: 'running' })
	const result = spawnSync(command[0], command.slice(1), { cwd: candidate.path, stdio: ['inherit', 2, 2] })
	const after = snapshot(dir, base, label)
	const status = candidate.digest !== after.digest ? 'stale' : result.status === 0 ? 'passed' : 'failed'
	save(receipt, { ...proof, status, exit: result.status, finished: new Date().toISOString() })
	print({ label, status, exit: result.status })
	if (result.error) throw result.error
	if (status !== 'passed') process.exitCode = 1
}

function apply(root, dir, run) {
	assert(!command.length)
	assert(!run.applied, 'A winner has already been applied')
	assert(rev(root, 'HEAD') === run.base, 'HEAD moved. Rebuild against the current commit.')
	const { patch, digest, files } = snapshot(dir, run.base, label)
	if (separator) assert(/^[a-f0-9]{12,64}$/.test(separator) && digest.startsWith(separator),
		'The reviewed version changed. Compare the latest patch first.')
	const receipt = join(dir, label + '.json')
	assert(files.length && existsSync(receipt), 'Check this candidate first')
	const proof = load(receipt)
	assert(proof.status === 'passed' && proof.digest === digest, 'No passing check for these changes. Recheck first.')
	const dirty = new Set(['--cached', null].flatMap(mode =>
		names(git(root, ['diff', ...(mode ? [mode] : []), '--no-renames', '--name-only', '-z', 'HEAD', '--']))))
	for (const file of files) assert(!dirty.has(file), `Local changes in ${file}. Nothing applied.`)
	const args = ['apply', '--whitespace=nowarn', '--binary']
	git(root, [...args, '--check', '-'], { input: patch })
	git(root, [...args, '-'], { input: patch })
	run.applied = { label, digest, at: new Date().toISOString() }
	save(join(dir, 'run.json'), run)
	print({ applied: label, files, staged: false })
}

function main() {
	assert(!['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'].some(key => process.env[key]),
		'Run without Git directory or index overrides')
	const root = rev(process.cwd(), '--show-toplevel')
	const runs = join(rev(root, '--absolute-git-dir'), 'xqc-mode')
	if (action === 'start') return start(root, runs)
	if (action === 'list') {
		const ids = existsSync(runs) ? readdirSync(runs) : []
		return print(ids.filter(key => existsSync(join(runs, key, 'run.json'))).map(key => load(join(runs, key, 'run.json'))))
	}
	assert(/^[a-f0-9]{12}$/.test(id) && ['check', 'diff', 'status', 'apply'].includes(action))
	const dir = join(runs, id)
	const run = load(join(dir, 'run.json'))
	if (action === 'status') {
		assert(!label)
		return print({ ...run, dir, headMoved: rev(root, 'HEAD') !== run.base,
			candidates: run.labels.map(key => inspect(dir, run.base, key)) })
	}
	assert(run.labels.includes(label), 'Unknown candidate')
	if (action === 'diff') return process.stdout.write(snapshot(dir, run.base, label).patch)
	// Coordinate separate CLI processes without serializing checks on different candidates.
	const lock = join(dir, label + '.lock')
	mkdirSync(lock)
	try {
		if (action === 'check') return check(dir, run.base)
		const applyLock = join(dir, 'apply.lock')
		mkdirSync(applyLock)
		try {
			return apply(root, dir, load(join(dir, 'run.json')))
		} finally {
			rmdirSync(applyLock)
		}
	} finally {
		rmdirSync(lock)
	}
}
try {
	main()
} catch (error) {
	console.error(error.message)
	process.exitCode = 1
}
