import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSandboxedPage } from './htmlImport.ts';

test('HTML opened in a new tab stays inside a sandboxed frame', () => {
  const page = buildSandboxedPage('"></iframe><script>steal("&quot;")</script>');
  const frame = /<iframe sandbox="([^"]*)" srcdoc="([^"]*)"><\/iframe><\/body>/.exec(page);
  assert.ok(frame, 'the page broke out of its frame');
  assert.ok(!frame[1].includes('allow-same-origin'));
  assert.ok(!frame[1].includes('allow-popups-to-escape-sandbox'));

  const shown = frame[2].replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  assert.equal(shown, '"></iframe><script>steal("&quot;")</script>');
});
