'use strict';

(function initializePostHog() {
  const config = window.__POSTHOG_CONFIG__ || {};
  if (!config.apiKey || !config.host) {
    if (config.development) {
      const variable = config.apiKey ? 'POSTHOG_HOST' : 'POSTHOG_API_KEY';
      throw new Error(`${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`);
    }
    return;
  }

  const script = document.createElement('script');
  script.async = true;
  script.src = `${config.host.replace(/\/$/, '')}/static/array.js`;
  script.onload = () => window.posthog.init(config.apiKey, {
    api_host: config.host,
    tracing_headers: [window.location.hostname],
    loaded: () => window.dispatchEvent(new Event('posthog:loaded'))
  });
  document.head.appendChild(script);
})();
