// Text eines GitHub-Release aus CHANGELOG.md (Aufruf in .github/workflows/release.yml).
//   node scripts/release-notes.mjs <Version>
// Format der Einträge: „## [X.Y.Z] – JJJJ-MM-TT“, darunter „### Neu“ usw.
import { readFileSync } from 'node:fs';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
	console.error('Aufruf: node scripts/release-notes.mjs <X.Y.Z>');
	process.exit(2);
}
const kopf = /^## \[(\d+\.\d+\.\d+)\] – \d{4}-\d{2}-\d{2}\s*$/;
let drin = false;
const zeilen = [];
for (const zeile of readFileSync('CHANGELOG.md', 'utf8').split(/\r?\n/)) {
	if (zeile.startsWith('## ')) {
		if (drin) break;
		const m = kopf.exec(zeile);
		drin = !!m && m[1] === version;
		continue;
	}
	if (drin) zeilen.push(zeile);
}
if (!drin && zeilen.length === 0) {
	console.error(`Kein Eintrag für Version ${version} in CHANGELOG.md`);
	process.exit(1);
}
console.log(`${zeilen.join('\n').trim()}\n`);
