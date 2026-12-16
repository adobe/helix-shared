/*
 * Copyright 2018 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */
// eslint-disable-next-line import/no-unresolved
import cryptoImpl from '#crypto';

/**
 * A glorified lookup table that translates backend errors into the appropriate
 * HTTP status codes and log levels for your service.
 * @param {int} status the HTTP status code you've been getting from the backend
 * @returns {Object} a pair of status code to return and log level to use in your code
 */
function lookupBackendResponses(status) {
  if (status < 400) {
    return { status, level: 'verbose' };
  } else if (status === 404) {
    return { status, level: 'info' };
  } else if (status === 429) {
    // Too Many Requests in the backend
    return { status: 503, level: 'error' };
    // report as: Service Unavailable
  } else if (status < 500) {
    return { status, level: 'warn' };
  } else if (status === 500) {
    // Internal Server error in the backend
    return { status: 502, level: 'error' };
    // Report as: Bad Gateway
  }
  return { status, level: 'error' };
}

/**
 * Computes the caching Surrogate-Key for the given url. The computation uses a hmac_sha256
 * with a fixed key: {@code "helix"}. the result is base64 encoded and truncated to 16 characters.
 * This algorithm is chosen, because similar functionality exists in Fastly's VCL api:
 *
 * ```
 * declare local var.key STRING;
 * set var.key = digest.hmac_sha256_base64("helix", "input");
 * set var.key = regsub(var.key, "(.{16}).*", "\1");
 * ```
 *
 * @param {*} url - The input url.
 * @returns  {Promise<string>} A promise with the computed key.
 */
export async function computeSurrogateKey(url) {
  /* c8 ignore next 2 */
  const subtle = cryptoImpl?.webcrypto?.subtle // WebCrypto (node >= v15)
     || cryptoImpl?.subtle; // WebcCypto (browser, service worker)

  /* c8 ignore start */
  if (subtle) {
    // WebCrypto API
    const key = await subtle.importKey('raw', new TextEncoder('utf-8').encode('helix').buffer, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    const signature = await subtle.sign('HMAC', key, new TextEncoder('utf-8').encode(url).buffer);
    if (typeof Buffer === 'undefined') {
      // non-node runtime
      return btoa(String.fromCharCode(...new Uint8Array(signature)))
        // make it url save
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .substring(0, 16);
    } else {
      // node runtime
      return Buffer.from(signature)
        .toString('base64url')
        .substring(0, 16);
    }
  } else {
    // legacy node (< v15)
    const hmac = cryptoImpl.createHmac('sha256', 'helix'); // lgtm [js/hardcoded-credentials]
    hmac.update(String(url));
    return hmac.digest('base64url').substring(0, 16);
  }
  /* c8 ignore end */
}

/**
 * What is the appropriate status code to use in your service when your backend
 * responds with `status`? This function provides a standardized lookup function
 * to map backend responses to gateway responses, assuming you are implementing
 * the gateway.
 * @param {int} status the backend HTTP status code
 * @returns {int} the appropriate HTTP status code for your app
 */
export function propagateStatusCode(status) {
  return lookupBackendResponses(status).status;
}

/**
 * What is the appropriate log level for logging HTTP responses you are getting
 * from a backend when the backend responds with `status`? This function provides
 * a standardized lookup function of backend status codes to log levels.
 *
 * You can use it like this:
 *
 * ```javascript
 * logger[logLevelForStatusCode(response.status)](response.message);
 * ```
 * @param {int} status the HTTP status code from your backend
 * @returns {string} the correct log level
 */
export function logLevelForStatusCode(status) {
  return lookupBackendResponses(status).level;
}

/**
 * Cleans up a header value by stripping invalid characters and truncating to 1024 chars
 * @param {string} value a header value
 * @returns a valid header value
 */
export function cleanupHeaderValue(value) {
  return value.replace(/[^\t\u0020-\u007E\u0080-\u00FF]/g, '').substr(0, 1024);
}

/**
 * Compute an SHA digest from some string value.
 *
 * @param {string} value value to create digest for
 * @returns SHA256 digest of value, shortened to 59 characters
 */
export async function hashContentBusId(value) {
  /* c8 ignore next 2 */
  const subtle = cryptoImpl?.webcrypto?.subtle // WebCrypto (node >= v15)
     || cryptoImpl?.subtle; // WebcCypto (browser, service worker)
  let s;

  /* c8 ignore start */
  if (subtle) {
    // WebCrypto API
    const hash = await subtle.digest('sha-256', new TextEncoder('utf-8').encode(value).buffer);
    s = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    // legacy node (< v15)
    s = cryptoImpl.createHash('sha256').update(value).digest('hex');
  }
  /* c8 ignore end */

  return s.substring(0, 59);
}

/**
 * Well-known schemes that only navigate or open a communication / store / map app.
 * Schemes that can execute code or run installers (javascript:, data:, blob:, file:,
 * intent:, itms-services:, ms-msdt:, search-ms:, ms-word: ...) are deliberately excluded.
 * @type {Set<string>}
 */
export const LINK_SCHEMES = new Set([
  'http', 'https', 'ftp', 'sftp',
  'mailto', 'tel', 'sms', 'callto', 'facetime', 'facetime-audio', 'sip', 'sips', 'xmpp',
  'skype', 'whatsapp', 'tg', 'viber', 'msteams', 'zoommtg', 'zoomus', 'slack',
  'webcal', 'geo', 'maps', 'market', 'itms-apps', 'spotify',
]);

/**
 * Image sources cannot execute script, so inline (data:) and about: images are allowed.
 * @type {Set<string>}
 */
export const IMAGE_SCHEMES = new Set(['http', 'https', 'data', 'about']);

/**
 * Metadata keys whose values are urls and should be checked against LINK_SCHEMES.
 * @type {Set<string>}
 */
export const URL_META = new Set([
  'canonical', 'og:url', 'twitter:url',
  'og:video', 'og:video:url', 'og:video:secure_url',
  'og:audio', 'og:audio:url', 'og:audio:secure_url',
  'twitter:player', 'og:see_also',
]);

// base for resolving relative urls, so that relative and scheme-relative urls (//host)
// resolve to https and are considered safe.
const RELATIVE_BASE = 'https://base.invalid/';

/**
 * Checks if the given url is safe, using the WHATWG URL parser (the same algorithm browsers use).
 * Only relative urls and urls with one of the allowed schemes are considered safe.
 * Urls that cannot be parsed are considered unsafe.
 * @param {string} url
 * @param {Set<string>} [schemes] allowed schemes, defaults to LINK_SCHEMES
 * @returns {boolean}
 */
export function isSafeUrl(url, schemes = LINK_SCHEMES) {
  try {
    const { protocol } = new URL(String(url ?? ''), RELATIVE_BASE);
    return schemes.has(protocol.slice(0, -1));
  } catch {
    return false;
  }
}

export * from './svg.js';
