import fs from 'node:fs';

const path = process.argv[2];
if (!path) throw new Error('Usage: normalize-flatpak-node-sources.mjs <file>');

const sources = JSON.parse(fs.readFileSync(path, 'utf8'));
for (const source of sources) {
  for (const key of ['dest', 'dest-filename']) {
    if (typeof source[key] === 'string') source[key] = source[key].replace(/\\/g, '/');
  }
}
fs.writeFileSync(path, `${JSON.stringify(sources, null, 2)}\n`);
