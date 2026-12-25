#!/usr/bin/env node
// Pages serves master directly. Keep readable sources for development and
// check in the production output. Run with --check to detect a stale build.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const classic = ['Config', 'ColorUtils', 'PerformanceMonitor', 'ParticleRenderer',
  'GravityWellRendererGL', 'ParticleRendererGL', 'ParticleLifecycle', 'ParticleNetwork', 'HotkeyManager'];
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const hash = content => createHash('sha256').update(content).digest('hex').slice(0, 12);

function linkAssets(html, files) {
  const production = !!files;
  const url = file => './' + file + (production ? '?v=' + hash(files[file]) : '');
  const core = production ? ['js/dist/core.min.js'] : classic.map(name => 'js/' + name + '.js');
  const scripts = core.map(file => '<script src="' + url(file) + '" defer></script>');
  scripts.push('<script type="module" src="' + url(production ? 'js/dist/pane.min.js' : 'js/ui/pane.js') + '"></script>');
  if (!html.includes('<!-- runtime -->') || !html.includes('<!-- /runtime -->')) throw Error('Missing script markers');
  return html.replace(/<!-- runtime -->[\s\S]*?<!-- \/runtime -->/,
    ['<!-- runtime -->', ...scripts, '<!-- /runtime -->'].join('\n    '))
    .replace(/href="\.\/css\/style(?:\.min)?\.css[^"]*"/,
      'href="' + url(production ? 'css/style.min.css' : 'css/style.css') + '"');
}

function build() {
  const esbuild = require('esbuild');
  if (esbuild.version !== '0.28.2') throw Error('Use esbuild 0.28.2 for reproducible builds');
  const options = { minify: true, target: 'es2020', legalComments: 'inline' };
  const files = {};
  const core = classic.map(name => read('js/' + name + '.js')).join('\n;\n');
  files['js/dist/core.min.js'] = esbuild.transformSync(core, options).code;
  // Preserve precise alpha values in the translucent preset UI.
  files['css/style.min.css'] = esbuild.transformSync(read('css/style.css'), { loader: 'css', minifyWhitespace: true, legalComments: 'inline' }).code;
  const modules = esbuild.buildSync({
    ...options, absWorkingDir: root, entryPoints: ['js/ui/pane.js'], outdir: 'js/dist',
    entryNames: '[name].min', bundle: true, external: ['../GravityWellPresets.js', '../Benchmark.js'],
    format: 'esm', write: false
  });
  for (const item of modules.outputFiles) {
    files['js/dist/' + path.basename(item.path)] = item.text;
  }
  // Version lazy imports as well as the initial scripts so Pages can cache both.
  const pane = 'js/dist/pane.min.js';
  for (const name of ['GravityWellPresets', 'Benchmark']) {
    const lazy = 'js/dist/' + name + '.min.js';
    files[lazy] = esbuild.transformSync(read('js/' + name + '.js'), options).code;
    const original = 'import("../' + name + '.js")';
    if (!files[pane].includes(original)) throw Error('Missing dynamic import for ' + name);
    files[pane] = files[pane].replace(original,
      'import("./' + name + '.min.js?v=' + hash(files[lazy]) + '")');
  }
  files['index.html'] = linkAssets(read('index.html'), files);
  for (const [name, content] of Object.entries(files)) {
    const dest = path.join(root, name);
    if (fs.existsSync(dest) && read(name) === content) continue;
    if (process.argv.includes('--check')) throw Error('Rebuild ' + name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
    console.log(name, Buffer.byteLength(content));
  }
}

module.exports = { linkAssets };
if (require.main === module) build();
