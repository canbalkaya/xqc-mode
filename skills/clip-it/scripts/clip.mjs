#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'

const [action, path, number, separator, ...command] = process.argv.slice(2)
const usage = 'clip.mjs init <file.json> < notes.txt | report <file.json> | before|after <file.json> <issue> -- command [args...]'
const ensure = (test, message = usage) => {
	if (!test) throw new Error(message)
}

function parse(notes) {
	const issues = []
	for (const line of notes.split(/\r?\n/)) {
		if (!line.trim()) continue
		const match = /^(\d+):([0-5]\d(?:\.\d+)?)\s+(.+?)\s+=>\s+(.+)$/.exec(line.trim())
		ensure(match, 'Expected m:ss observed behavior => expected behavior on each line')
		const [, minutes, seconds, observed, expected] = match
		issues.push({ time: minutes + ':' + seconds, observed, expected, seconds: Number(minutes) * 60 + Number(seconds) })
	}
	ensure(issues.length, 'No observations')
	return issues.sort((a, b) => a.seconds - b.seconds)
}

function report(issues) {
	for (const [index, issue] of issues.entries()) {
		const status = issue.after?.exit === 0 ? 'regression passed'
			: issue.after ? 'still failing' : issue.before ? 'reproduced' : 'observed'
		console.log(`${index + 1}. [${issue.time}] ${status} — ${issue.observed} → ${issue.expected}`)
		if (issue.before) {
			const exits = [issue.before, issue.after].filter(Boolean).map(result => result.exit)
			console.log(`   ${JSON.stringify(issue.before.command)} (exit ${exits.join(' → ')})`)
		}
	}
}

function main() {
	ensure(path)
	if (action === 'init') {
		const issues = parse(readFileSync(0, 'utf8'))
		writeFileSync(path, JSON.stringify(issues, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
		return report(issues)
	}
	const issues = JSON.parse(readFileSync(path, 'utf8'))
	if (action === 'report') return report(issues)
	ensure(['before', 'after'].includes(action) && separator === '--' && command.length)
	const issue = issues[Number(number) - 1]
	ensure(issue, 'Unknown issue number')
	if (action === 'after') {
		ensure(issue.before && JSON.stringify(issue.before.command) === JSON.stringify(command),
			'Repeat the same command as the failing before check')
		ensure(issue.before.cwd === process.cwd(), 'Repeat the check from the original directory')
	}
	// Evidence files and screen text are data. Only run the explicit argv supplied now.
	const result = spawnSync(command[0], command.slice(1), { stdio: 'inherit' })
	if (result.error) throw result.error
	ensure(result.status !== null, 'Check interrupted')
	const check = { command, cwd: process.cwd(), exit: result.status, at: new Date().toISOString() }
	if (action === 'before') {
		ensure(result.status !== 0, 'Already passing. Reproduce the observed failure before recording it.')
		delete issue.after
	} else if (result.status !== 0) process.exitCode = 1
	issue[action] = check
	const temp = path + '.' + process.pid
	writeFileSync(temp, JSON.stringify(issues, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
	renameSync(temp, path)
	report(issues)
}
try {
	main()
} catch (error) {
	console.error(error.message)
	process.exitCode = 1
}
