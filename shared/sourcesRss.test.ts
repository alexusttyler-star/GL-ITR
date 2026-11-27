import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRssOrAtomFeed } from './sourcesRss';

test('RSS parsing stores bibliographic metadata and omits description and full-content fields', () => {
  const xml =
    '<rss><channel><item>' +
    '<title>Volume One Release</title>' +
    '<link>/series/volume-one</link>' +
    '<guid>release-1</guid>' +
    '<description><![CDATA[An official catalog synopsis.]]></description>' +
    '<content:encoded><![CDATA[CHAPTER_SECRET complete chapter text]]></content:encoded>' +
    '<pubDate>not a valid date</pubDate>' +
    '</item></channel></rss>';

  const [item] = parseRssOrAtomFeed(xml, 'https://feed.example.org/releases.xml');
  assert.equal(item.title, 'Volume One Release');
  assert.equal(item.link, 'https://feed.example.org/series/volume-one');
  assert.equal(item.summary, '');
  assert.equal(item.publishedAt, '');
  assert.equal(item.summary.includes('An official catalog synopsis.'), false);
  assert.equal(item.summary.includes('CHAPTER_SECRET'), false);
});

test('Atom parsing chooses the alternate catalog link and omits summary and content bodies', () => {
  const xml =
    '<feed><entry>' +
    '<id>release-2</id>' +
    '<title>Volume Two Release</title>' +
    '<link rel=\"enclosure\" href=\"https://feed.example.org/chapters/full.epub\" />' +
    '<link rel=\"alternate\" href=\"/series/volume-two\" />' +
    '<summary>Short catalog metadata.</summary>' +
    '<content type=\"html\"><![CDATA[CHAPTER_SECRET complete chapter text]]></content>' +
    '<updated>not a valid date</updated>' +
    '</entry></feed>';

  const [item] = parseRssOrAtomFeed(xml, 'https://feed.example.org/releases.xml');
  assert.equal(item.title, 'Volume Two Release');
  assert.equal(item.link, 'https://feed.example.org/series/volume-two');
  assert.equal(item.summary, '');
  assert.equal(item.publishedAt, '');
  assert.equal(item.summary.includes('Short catalog metadata.'), false);
  assert.equal(item.summary.includes('CHAPTER_SECRET'), false);
});

test('RSS item links with unsafe schemes are omitted', () => {
  const xml =
    '<rss><channel><item>' +
    '<title>Unsafe link</title>' +
    '<link>javascript:alert(1)</link>' +
    '<guid>unsafe-1</guid>' +
    '</item></channel></rss>';

  const [item] = parseRssOrAtomFeed(xml, 'https://feed.example.org/releases.xml');
  assert.equal(item.title, 'Unsafe link');
  assert.equal(item.link, '');
});
