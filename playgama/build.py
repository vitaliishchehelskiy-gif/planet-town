#!/usr/bin/env python3
"""Builds the Playgama archive: python3 playgama/build.py [output.zip]

The game's own files plus the Bridge SDK. index.html is changed on the way: the Bridge is the first script in
<head> and gets the game's version, the YouTube SDK is left out, and the game starts only after bridge.initialize().
"""
import pathlib, re, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'dist' / 'planet-town-playgama.zip')

START = """  <script>
    (async () => {
      // Loading stages for telemetry (src/telemetry.js sends the later ones): where players give up waiting.
      const stage = (step_id, step_index, more) => {
        try { bridge.analytics.send('loading_step', { step_id, step_index, ms: Math.round(performance.now()), ...more }); } catch {}
      };
      try { await bridge.initialize(); } catch (e) { console.warn('[bridge] initialize', e); }
      stage('sdk_ready', 1);
      // Preload every module and report the progress; 100 % is sent with the first frame.
      const files = @FILES@;
      let done = 0, failed = 0;
      bridge.setGameLoadingProgress(5);
      for (const f of files) {
        const l = document.createElement('link');
        l.rel = 'modulepreload';
        l.href = f;
        l.onload = l.onerror = (e) => {
          if (e.type === 'error') failed++;
          bridge.setGameLoadingProgress(5 + Math.round(90 * ++done / files.length));
          if (done === files.length) stage('files_loaded', 2, { failed });
        };
        document.head.append(l);
      }
      const main = document.createElement('script');
      main.type = 'module';
      main.src = 'src/main.js';
      document.body.append(main);
    })();
  </script>
</body>
</html>
"""

def once(text, old, new):
    assert text.count(old) == 1, f'expected once in index.html: {old[:60]!r}'
    return text.replace(old, new)

version = (ROOT / 'version.txt').read_text().strip()
assert re.fullmatch(r'\d+', version), version
src = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / 'src').rglob('*.js'))
html = (ROOT / 'index.html').read_text(encoding='utf-8')
html = once(html, '<html lang="ru">', '<html lang="en">')
html = once(html, '<head>\n', '<head>\n  <script src="playgama-bridge.js"></script>\n'
            f"  <script>window.GAME_VERSION = bridge.gameVersion = '{version}';</script>\n")
cut = html.index('  <script src="https://www.youtube.com/game_api/v1"></script>')
html = html[:cut] + START.replace('@FILES@', repr(src))
assert 'https://' not in html

out.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.writestr('index.html', html)
    for name in ('playgama-bridge.js', 'playgama-bridge-config.json', 'playgama-bridge-LICENSE.txt'):
        z.write(ROOT / 'playgama' / name, name)
    for name in src + sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / 'assets').rglob('*') if p.is_file()):
        assert re.fullmatch(r'[A-Za-z0-9_./-]+', name), name
        z.write(ROOT / name, name)
print(out, out.stat().st_size, 'bytes')
