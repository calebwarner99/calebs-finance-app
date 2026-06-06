#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// -------------------------------
// Helpers
// -------------------------------

const PROJECT_ROOT = path.resolve(__dirname, '..');

const normalizeInputPath = (p) => p.replace(/\\/g, '/'); // Windows → POSIX

const isBinary = (filePath) => {
    const buf = fs.readFileSync(filePath);
    for (let i = 0; i < buf.length; i++) {
        if (buf[i] === 0) return true;
    }
    return false;
};

const readIfExists = (p) => {
    try {
        return fs.readFileSync(p, 'utf8');
    } catch {
        return null;
    }
};

// Determine if a name should be ignored
let ignore = new Set([
    'node_modules',
    'dist',
    'documentation',
    'scripts',
    '.git',
    '.angular',
    '.vscode',
]);

const gitignorePath = path.join(PROJECT_ROOT, '.gitignore');
if (fs.existsSync(gitignorePath)) {
    const lines = fs
        .readFileSync(gitignorePath, 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'));

    for (let l of lines) {
        l = l.replace(/\/$/, '');
        ignore.add(l);
    }
}

const shouldIgnore = (name) => ignore.has(name) || name.startsWith('.');

// Directory listing
const listDir = (dir, base = dir) => {
    const entries = fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => !shouldIgnore(e.name))
        .sort((a, b) => a.name.localeCompare(b.name));

    let result = [];

    for (const e of entries) {
        const full = path.join(dir, e.name);
        const rel = path.relative(base, full);

        if (e.isDirectory()) {
            result.push(rel + '/');
            result = result.concat(listDir(full, base));
        } else {
            result.push(rel);
        }
    }
    return result;
};

// ASCII tree
const asciiTree = (root) => {
    const walk = (dir, prefix = '') => {
        const entries = fs
            .readdirSync(dir, { withFileTypes: true })
            .filter((e) => !shouldIgnore(e.name))
            .sort((a, b) => a.name.localeCompare(b.name));

        return entries
            .map((e, i) => {
                const isLast = i === entries.length - 1;
                const branch = isLast ? '└── ' : '├── ';
                const nextPrefix = prefix + (isLast ? '    ' : '│   ');
                const full = path.join(dir, e.name);

                if (e.isDirectory()) {
                    return prefix + branch + e.name + '\n' + walk(full, nextPrefix);
                }
                return prefix + branch + e.name + '\n';
            })
            .join('');
    };

    return walk(root);
};

// Collect text files
const collectTextFiles = (dir) => {
    let files = [];
    const walk = (d) => {
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
            if (shouldIgnore(entry.name)) continue;

            const full = path.join(d, entry.name);
            if (entry.isDirectory()) walk(full);
            else {
                if (!isBinary(full)) files.push(full);
            }
        }
    };
    walk(dir);
    return files.sort();
};

// -------------------------------
// Main
// -------------------------------

const args = process.argv.slice(2);

// Normalize Windows paths → POSIX
const normalizedArgs = args.map(normalizeInputPath);

// Resolve input paths relative to project root
const resolvedPaths = normalizedArgs.map((p) =>
    path.relative(PROJECT_ROOT, path.resolve(PROJECT_ROOT, p)),
);

let out = '';

// 1. PROJECT SUMMARY
const projectSummary = readIfExists(path.join(PROJECT_ROOT, 'documentation/project-summary.md'));
if (projectSummary) {
    out += '=== PROJECT SUMMARY ===\n';
    out += projectSummary.trim() + '\n\n';
}

// 2. PROJECT STRUCTURE
out += '=== PROJECT STRUCTURE ===\n';
out += asciiTree(PROJECT_ROOT) + '\n';

if (resolvedPaths.length === 0) {
    fs.writeFileSync(path.join(PROJECT_ROOT, 'context-output.txt'), out, 'utf8');
    console.log('Context written to context-output.txt');
    process.exit(0);
}

// 3. For each input path
for (const rel of resolvedPaths) {
    const abs = path.join(PROJECT_ROOT, rel);
    if (!fs.existsSync(abs)) continue;

    // COMPONENT SUMMARY
    const summaryPath = path.join(PROJECT_ROOT, 'documentation', rel, 'summary.md');
    const summary = readIfExists(summaryPath);
    if (summary) {
        out += `=== COMPONENT SUMMARY (${rel}) ===\n`;
        out += summary.trim() + '\n\n';
    }

    // FILES
    out += `=== FILES ===\n`;

    if (fs.statSync(abs).isFile()) {
        // Single file
        if (!isBinary(abs)) {
            const relFile = path.relative(PROJECT_ROOT, abs);
            out += `=== file: ${relFile} ===\n`;
            out += fs.readFileSync(abs, 'utf8') + '\n';
            out += '======\n\n';
        }
    } else {
        // Directory
        const files = collectTextFiles(abs);
        for (const f of files) {
            const relFile = path.relative(PROJECT_ROOT, f);
            out += `=== file: ${relFile} ===\n`;
            out += fs.readFileSync(f, 'utf8') + '\n';
            out += '======\n\n';
        }
    }
}

// Write output
fs.writeFileSync(path.join(PROJECT_ROOT, 'context-output.txt'), out, 'utf8');
console.log('Context written to context-output.txt');
