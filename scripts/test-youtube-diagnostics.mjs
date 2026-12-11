import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src-tauri/src/youtube-diagnostics.js', import.meta.url), 'utf8');

function setup({ url = 'https://www.youtube.com/', supportsFrames = true } = {}) {
  const messages = [];
  const windowListeners = new Map();
  const documentListeners = new Map();
  const location = new URL(url);
  let resourceCallback;
  let frameCallback;
  let ad = false;
  let now = 15;
  let disconnected = false;
  const video = {
    matches: () => true,
    closest: () => ad,
    requestVideoFrameCallback: supportsFrames ? (callback) => { frameCallback = callback; return 1; } : undefined,
    cancelVideoFrameCallback: () => { frameCallback = undefined; },
  };
  const window = {
    chrome: { webview: { postMessage: (message) => messages.push(message) } },
    setTimeout: () => 1,
    clearTimeout: () => {},
    addEventListener: (event, handler) => windowListeners.set(event, handler),
  };
  window.top = window;
  runInNewContext(script, {
    URL, location, window,
    performance: { now: () => now, timeOrigin: 10000 },
    document: {
      visibilityState: 'visible',
      addEventListener: (event, handler) => documentListeners.set(event, handler),
    },
    PerformanceObserver: class {
      constructor(callback) { resourceCallback = callback; }
      observe() { disconnected = false; }
      disconnect() { disconnected = true; }
    },
  });
  return {
    metrics: () => messages.filter((message) => message.type === 'veloce-youtube-metric'),
    time: (value) => { now = value; },
    ad: (value) => { ad = value; },
    click: (href) => documentListeners.get('click')({ button: 0, target: { closest: () => ({ href }) } }),
    navigate: (href) => {
      location.href = href;
      windowListeners.get('yt-navigate-finish')();
    },
    media: (type) => documentListeners.get(type)({ type, target: video }),
    frame: () => frameCallback?.(now, { width: 1280, height: 720, presentationTime: now - 1 }),
    resources: (entries) => resourceCallback({ getEntries: () => entries }),
    disconnected: () => disconnected,
  };
}

test('a click waits for the selected video and never counts another video or an ad', () => {
  const first = 'https://www.youtube.com/watch?v=first';
  const second = 'https://www.youtube.com/watch?v=second';
  const browser = setup({ url: first });
  browser.time(200);
  browser.click(second);
  browser.media('playing');
  browser.frame();
  browser.navigate(second);
  browser.ad(true);
  browser.media('playing');
  browser.frame();
  assert.deepEqual(browser.metrics().map(({ phase }) => phase), ['page-start', 'video-click', 'video-route']);
  browser.ad(false);
  browser.time(450);
  browser.media('playing');
  assert.equal(browser.metrics().at(-1).phase, 'playing');
  browser.time(490);
  browser.frame();
  const metric = browser.metrics().at(-1);
  assert.equal(metric.phase, 'first-frame');
  assert.equal(metric.elapsedMs, 289);
  assert.equal(metric.frameHeight, 720);
  assert.equal(browser.disconnected(), true);
});

test('direct navigation keeps the document clock and does not invent a frame', () => {
  const browser = setup({ url: 'https://www.youtube.com/watch?v=direct', supportsFrames: false });
  browser.time(180);
  browser.media('loadstart');
  browser.media('loadstart');
  browser.media('playing');
  const metrics = browser.metrics();
  assert.deepEqual(metrics.map(({ phase }) => phase), ['page-start', 'media-load-start', 'playing']);
  assert.equal(metrics.at(-1).elapsedMs, 180);
  assert.equal(metrics.at(-1).source, 'page');
});

test('resource data is bounded and replaces private URL components with known groups', () => {
  const browser = setup({});
  browser.resources(Array.from({ length: 10 }, () => ({
    name: 'https://rr123.googlevideo.com/videoplayback?sensitive=secret',
    duration: 40,
    startTime: 50,
    responseStatus: 403,
    initiatorType: 'fetch',
  })));
  const resources = browser.metrics().filter((metric) => metric.phase === 'slow-resource');
  assert.equal(resources.length, 5);
  assert.equal(resources[0].resourceHost, 'googlevideo.com');
  assert.equal(resources[0].resourcePath, '/videoplayback');
  assert.equal(resources[0].responseStatus, 403);
  assert.doesNotMatch(JSON.stringify(resources), /rr123|secret/);
  assert.equal(browser.disconnected(), true);
});
