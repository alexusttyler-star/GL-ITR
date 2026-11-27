import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractReadableWebSource,
  isPrivateOrLocalIp,
  validatePublicWebUrl,
} from './webSourceExtractor';

test('validatePublicWebUrl allows public http/https URLs and normalizes missing scheme', () => {
  const res1 = validatePublicWebUrl('https://example.com/stories/chapter-1');
  assert.equal(res1.valid, true);
  assert.equal(res1.normalizedUrl, 'https://example.com/stories/chapter-1');
  assert.equal(res1.hostname, 'example.com');

  const res2 = validatePublicWebUrl('en.wikisource.org/wiki/Sample');
  assert.equal(res2.valid, true);
  assert.equal(res2.normalizedUrl, 'https://en.wikisource.org/wiki/Sample');
});

test('validatePublicWebUrl rejects local, private, metadata, and non-HTTP URLs', () => {
  assert.equal(validatePublicWebUrl('http://localhost:3000/test').valid, false);
  assert.equal(validatePublicWebUrl('http://127.0.0.1:8080/').valid, false);
  assert.equal(validatePublicWebUrl('http://169.254.169.254/latest/meta-data/').valid, false);
  assert.equal(validatePublicWebUrl('http://192.168.1.10/admin').valid, false);
  assert.equal(validatePublicWebUrl('http://10.0.0.5/internal').valid, false);
  assert.equal(validatePublicWebUrl('file:///etc/passwd').valid, false);
  assert.equal(validatePublicWebUrl('https://user:pass@example.com/').valid, false);
  assert.equal(validatePublicWebUrl('https://example.com:8443/feed').valid, false);
  assert.equal(isPrivateOrLocalIp('::1'), true);
  assert.equal(isPrivateOrLocalIp('::ffff:7f00:1'), true);
  assert.equal(isPrivateOrLocalIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrLocalIp('fc00::1'), true);
  assert.equal(isPrivateOrLocalIp('fe80::1'), true);
  assert.equal(isPrivateOrLocalIp('ff02::1'), true);
  assert.equal(isPrivateOrLocalIp('2001:db8::1'), true);
  assert.equal(isPrivateOrLocalIp('2606:4700:4700::1111'), false);
  assert.equal(isPrivateOrLocalIp('192.0.2.10'), true);
  assert.equal(isPrivateOrLocalIp('198.18.0.1'), true);
  assert.equal(isPrivateOrLocalIp('172.20.1.5'), true);
  assert.equal(isPrivateOrLocalIp('93.184.216.34'), false);
});

test('extractReadableWebSource extracts title, author, language, and clean prose paragraphs', () => {
  const html = `
    <!doctype html>
    <html lang="zh-CN">
      <head>
        <title>山寺夜雨 - 典籍馆</title>
        <meta name="author" content="林清秋" />
      </head>
      <body>
        <header><nav><a href="/">首页</a><a href="/about">关于</a></nav></header>
        <script>console.log("tracking");</script>
        <main>
          <article>
            <h1>第一章 山寺夜雨</h1>
            <p>暮色四合，山风穿过竹林，吹响了檐角的铜铃。</p>
            <p>少年推开斑驳的木门，手中提着一盏微弱的青铜灯笼，脚步声在石阶上回响。</p>
          </article>
        </main>
        <footer><p>Copyright notice footer text that should be excluded.</p></footer>
      </body>
    </html>
  `;

  const extracted = extractReadableWebSource({
    htmlOrText: html,
    sourceUrl: 'https://example.org/archive/rain',
  });

  assert.equal(extracted.detectedLanguage, 'zh');
  assert.equal(extracted.title, '第一章 山寺夜雨');
  assert.equal(extracted.author, '林清秋');
  assert.equal(extracted.paragraphCount, 3);
  assert.ok(extracted.rawText.includes('暮色四合，山风穿过竹林，吹响了檐角的铜铃。'));
  assert.ok(!extracted.rawText.includes('tracking'));
  assert.ok(!extracted.rawText.includes('Copyright notice footer text'));
});

test('extractReadableWebSource decodes HTML entities and handles plain text responses', () => {
  const html = `
    <html lang="en">
      <head><meta property="og:title" content="The Lantern &amp; the Bell" /></head>
      <body>
        <p>The archivists compared two editions &mdash; one printed in Kyoto, the other copied by hand.</p>
        <p>Every marginal note revealed how readers across centuries understood the opening verse.</p>
      </body>
    </html>
  `;
  const extracted = extractReadableWebSource({
    htmlOrText: html,
    sourceUrl: 'https://example.org/lantern',
  });
  assert.equal(extracted.title, 'The Lantern & the Bell');
  assert.equal(extracted.detectedLanguage, 'en');
  assert.ok(extracted.rawText.includes('editions — one printed in Kyoto'));

  const plain = extractReadableWebSource({
    htmlOrText: 'First paragraph of plain text.\n\nSecond paragraph of plain text.',
    sourceUrl: 'https://example.org/story.txt',
    contentType: 'text/plain; charset=utf-8',
  });
  assert.equal(plain.paragraphCount, 2);
});
