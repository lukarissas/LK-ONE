'use strict';

function createPostHogLogger({ apiKey, host }) {
  try {
    const { OTLPLogExporter } = require('@opentelemetry/exporter-logs-otlp-http');
    const { resourceFromAttributes } = require('@opentelemetry/resources');
    const { BatchLogRecordProcessor, LoggerProvider } = require('@opentelemetry/sdk-logs');
    const exporter = new OTLPLogExporter({
      url: `${host.replace(/\/+$/, '')}/i/v1/logs`,
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    const provider = new LoggerProvider({
      resource: resourceFromAttributes({ 'service.name': 'lk-one-server' }),
      processors: [new BatchLogRecordProcessor(exporter)]
    });
    const logger = provider.getLogger('lk-one-posthog');
    return {
      emit: (body, attributes = {}) => {
        try { logger.emit({ severityText: 'INFO', body, attributes }); } catch (e) {}
      },
      shutdown: async (timeout = 3000) => {
        let timer;
        try {
          await Promise.race([
            provider.shutdown(),
            new Promise(resolve => { timer = setTimeout(resolve, timeout); timer.unref?.(); })
          ]);
        } catch (e) {} finally { clearTimeout(timer); }
      }
    };
  } catch (e) {
    if (process.env.NODE_ENV !== 'production') console.warn('PostHog log capture is unavailable until its OpenTelemetry packages are installed.');
    return null;
  }
}

module.exports = { createPostHogLogger };
