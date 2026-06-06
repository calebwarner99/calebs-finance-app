// @ts-nocheck

const { execSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');

const G = '\x1b[32m';
const R = '\x1b[31m';
const Y = '\x1b[33m';
const X = '\x1b[0m';

const SEP = '─'.repeat(60);
const DIV = '-'.repeat(100);
const COVERAGE_SUMMARY = 'coverage/pun-ui/coverage-summary.json';
const THRESHOLDS = { statements: 80, branches: 80, functions: 100, lines: 80 };
const violations = {};

function step(label) {
    process.stdout.write(`  ${label.padEnd(20)}`);
}

function run(cmd) {
    try {
        const output = execSync(cmd, { encoding: 'utf8', stdio: 'pipe' });
        return { ok: true, output };
    } catch (err) {
        return { ok: false, output: (err.stdout + err.stderr).trim() };
    }
}

// ── Prettier ──────────────────────────────────────────────────────────────────
step('prettier');
const prettier = run('npx prettier --write .');
if (prettier.ok) console.log(`${G}pass${X}`);
else {
    console.log(`${R}FAILED${X}`);
    violations['prettier'] = prettier.output;
}

// ── ng lint ───────────────────────────────────────────────────────────────────
step('ng lint');
const lint = run('npx ng lint');
if (lint.ok) console.log(`${G}pass${X}`);
else {
    console.log(`${R}FAILED${X}`);
    violations['ng lint'] = lint.output;
}

// ── stylelint ─────────────────────────────────────────────────────────────────
// Only lint real source files, not coverage/dist/etc.
step('stylelint');
if (!existsSync('.stylelintrc') && !existsSync('.stylelintrc.json')) {
    console.log(`${Y}skip (no config)${X}`);
} else {
    const style = run('npx stylelint "src/**/*.css"');
    if (style.ok) console.log(`${G}pass${X}`);
    else {
        console.log(`${R}FAILED${X}`);
        violations['stylelint'] = style.output;
    }
}

// ── ng test ───────────────────────────────────────────────────────────────────
step('ng test');
const test = run('npx ng test --watch=false --coverage');
if (test.ok) {
    console.log(`${G}pass${X}`);

    step(' test coverage');
    try {
        const { total } = JSON.parse(readFileSync(COVERAGE_SUMMARY, 'utf8'));
        const failures = Object.entries(THRESHOLDS)
            .filter(([key, min]) => total[key].pct < min)
            .map(([key, min]) => `${key}: ${total[key].pct.toFixed(1)}% (need ${min}%)`);
        if (failures.length === 0) console.log(`${G}pass${X}`);
        else {
            console.log(`${R}FAILED${X}`);
            violations['test coverage'] = failures.join('\n');
        }
    } catch {
        console.log(`${Y}skip (no coverage data)${X}`);
    }
} else {
    console.log(`${R}FAILED${X}`);
    violations['ng test'] = test.output;
}

// ── Report ────────────────────────────────────────────────────────────────────
console.log('');
console.log(SEP);

if (Object.keys(violations).length === 0) {
    console.log(`${G}  ALL CHECKS PASSED${X}`);
    console.log(SEP);
} else {
    const count = Object.keys(violations).length;
    console.log(`${R}  CHECKS FAILED  (${count} check(s) with issues)${X}`);
    console.log(SEP);
    for (const [key, output] of Object.entries(violations)) {
        console.log(DIV);
        console.log(`\n${Y}  [${key}]${X}`);
        for (const line of output.split('\n')) console.log('    ' + line);
    }
    console.log('');
}
