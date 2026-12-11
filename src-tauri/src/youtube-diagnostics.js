(() => {
  if (window !== window.top || !/(^|\.)youtube\.com$/i.test(location.hostname)) return;
  const bridge = window.chrome?.webview;
  if (!bridge || typeof bridge.postMessage !== 'function') return;

  let sequence = 0;
  let active;
  let lastLocation = '';
  const send = (message) => {
    try { bridge.postMessage(message); } catch (_) {}
  };
  const videoKey = (url) => {
    if (url.pathname === '/watch') return url.searchParams.get('v');
    return url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ?? null;
  };
  const currentVideo = () => videoKey(new URL(location.href));
  const report = (attempt, phase, details = {}, measuredAt = performance.now()) => {
    if (attempt.phases.has(phase) && phase !== 'slow-resource') return;
    attempt.phases.add(phase);
    send({
      type: 'veloce-youtube-metric',
      attemptId: attempt.id,
      source: attempt.source,
      phase,
      elapsedMs: Math.max(0, Math.round(measuredAt - attempt.startedAt)),
      ...details,
    });
  };
  const reportLocation = () => {
    if (location.href === lastLocation) return;
    lastLocation = location.href;
    send({ type: 'veloce-youtube-location', url: lastLocation });
  };
  const belongsTo = (host, domain) => host === domain || host.endsWith('.' + domain);
  const resourceGroup = (name) => {
    let url;
    try { url = new URL(name); } catch (_) { return null; }
    if (belongsTo(url.hostname, 'googlevideo.com')) {
      return ['googlevideo.com', url.pathname === '/videoplayback' ? '/videoplayback' : 'other'];
    }
    if (belongsTo(url.hostname, 'ytimg.com')) return ['ytimg.com', 'asset'];
    const host = url.hostname === 'youtubei.googleapis.com' ? url.hostname
      : belongsTo(url.hostname, 'youtube.com') ? 'youtube.com' : null;
    if (!host) return null;
    const api = /^\/youtubei\/v1\/(player|next|browse|search)(?:\/|$)/.exec(url.pathname);
    if (api) return [host, '/youtubei/v1/' + api[1]];
    if (url.pathname.startsWith('/s/player/')) return [host, '/s/player/*'];
    return [host, 'other'];
  };
  const stop = (attempt) => {
    attempt.observer?.disconnect();
    window.clearTimeout(attempt.timeout);
    if (attempt.frame !== undefined) attempt.video?.cancelVideoFrameCallback?.(attempt.frame);
  };
  const begin = (source, key, startedAt = performance.now()) => {
    if (active) stop(active);
    const attempt = {
      id: `${Math.floor(performance.timeOrigin)}-${++sequence}`,
      source, key, startedAt, phases: new Set(), resources: 0,
    };
    active = attempt;
    if (typeof PerformanceObserver === 'function') {
      try {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.startTime < attempt.startedAt) continue;
            const status = entry.responseStatus || null;
            if (entry.duration < 800 && !(status >= 400)) continue;
            const group = resourceGroup(entry.name);
            if (!group) continue;
            report(attempt, 'slow-resource', {
              resourceHost: group[0],
              resourcePath: group[1],
              resourceType: entry.initiatorType,
              resourceDurationMs: Math.round(entry.duration),
              responseStatus: status,
            });
            if (++attempt.resources === 5) { observer.disconnect(); break; }
          }
        });
        attempt.observer = observer;
        observer.observe({ type: 'resource' });
      } catch (_) { attempt.observer?.disconnect(); }
    }
    attempt.timeout = window.setTimeout(() => {
      stop(attempt);
      if (active === attempt) active = undefined;
    }, 45000);
    return attempt;
  };

  const initial = begin('page', currentVideo(), 0);
  report(initial, 'page-start');
  reportLocation();
  document.addEventListener('DOMContentLoaded', () => report(initial, 'dom-content-loaded'), { once: true });
  window.addEventListener('load', () => report(initial, 'window-load'), { once: true });
  window.addEventListener('pagehide', () => { if (active) stop(active); active = undefined; });
  document.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const anchor = event.target?.closest?.('a[href]');
    if (!anchor || (anchor.target && anchor.target !== '_self')) return;
    const target = new URL(anchor.href, location.href);
    if (target.origin !== location.origin) return;
    const key = videoKey(target);
    if (key && key !== currentVideo()) report(begin('click', key), 'video-click');
  }, true);
  const onNavigation = () => {
    reportLocation();
    const key = currentVideo();
    if (key && active?.key === key) {
      if (active.source === 'click') report(active, 'video-route');
    } else if (key) {
      report(begin('page', key), 'video-route');
    } else if (active?.key) {
      stop(active);
      active = undefined;
    }
  };
  window.addEventListener('yt-navigate-finish', onNavigation);
  window.addEventListener('popstate', onNavigation);

  const mediaPhases = {
    loadstart: 'media-load-start', loadedmetadata: 'metadata', canplay: 'canplay',
    playing: 'playing', waiting: 'buffer-wait', error: 'media-error',
  };
  const isAd = (video) => Boolean(video.closest('.ad-showing, .ad-interrupting'));
  const onMedia = (event) => {
    const attempt = active;
    const video = event.target;
    if (!attempt?.key || attempt.phases.has('first-frame') || !video?.matches?.('#movie_player video.html5-main-video')
      || currentVideo() !== attempt.key || isAd(video)) return;
    report(attempt, mediaPhases[event.type], event.type === 'error' ? { mediaError: video.error?.code } : {});
    if (event.type !== 'playing' || attempt.frame !== undefined
      || typeof video.requestVideoFrameCallback !== 'function') return;
    attempt.video = video;
    attempt.frame = video.requestVideoFrameCallback((_now, frame) => {
      attempt.frame = undefined;
      if (active !== attempt || currentVideo() !== attempt.key || video !== attempt.video
        || document.visibilityState !== 'visible' || isAd(video)) return;
      report(attempt, 'first-frame', { frameWidth: frame.width, frameHeight: frame.height }, frame.presentationTime);
      stop(attempt);
    });
  };
  for (const event of Object.keys(mediaPhases)) document.addEventListener(event, onMedia, true);
})();
