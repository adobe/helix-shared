/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */
import { checkPublicHost } from './host-check.js';

/**
 * Error code of errors thrown when a request to a rejected host is attempted.
 */
export const ERR_HOST_REJECTED = 'ERR_HOST_REJECTED';

const REDIRECT_STATUS = [301, 302, 303, 307, 308];

/**
 * Headers removed when following a redirect to a different origin.
 */
const CREDENTIAL_HEADERS = ['authorization', 'cookie', 'proxy-authorization'];

/**
 * Headers removed when a redirect changes the request method to GET.
 */
const BODY_HEADERS = ['content-type', 'content-length', 'content-encoding', 'content-language', 'content-location'];

/**
 * Verifies that the given url is allowed to be fetched.
 *
 * @param {URL} url the url
 * @param {object} options options
 * @throws {Error} with code `ERR_HOST_REJECTED` if the url is not allowed
 */
async function checkHost(url, { allowInternalHosts, hostFilter }) {
  let reason = null;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    reason = `unsupported protocol: ${url.protocol}`;
  } else if (!allowInternalHosts) {
    reason = await checkPublicHost(url);
  }
  if (!reason && hostFilter && !await hostFilter(url)) {
    reason = `${url.hostname} rejected by host filter`;
  }
  if (reason) {
    const e = new Error(`Fetching ${url.href} not allowed: ${reason}`);
    e.code = ERR_HOST_REJECTED;
    throw e;
  }
}

/**
 * Consumes the body of the given response, so that the underlying connection can be reused.
 * @param {Response} res response
 */
async function drain(res) {
  try {
    await res.arrayBuffer();
  } catch {
    // ignore
  }
}

/**
 * Fetches the given url, following redirects manually and verifying the host before every
 * request, including each redirect hop. By default, only `http:` and `https:` urls are fetched
 * whose hostname exclusively resolves to public unicast addresses.
 *
 * @param {Function} fetch the fetch function to use (e.g. from `@adobe/fetch`)
 * @param {string|URL} url the url to fetch
 * @param {object} [opts] fetch options. `redirect` is always overridden with `manual`.
 * @param {object} [options] host check options
 * @param {number} [options.maxRedirects=10] maximum number of redirects to follow
 * @param {boolean} [options.allowInternalHosts=false] skip the internal host check
 * @param {Function} [options.hostFilter] additional `(url: URL) => boolean|Promise<boolean>`
 *        filter, invoked before every request. If it returns `false`, the request is rejected.
 * @param {Function} [options.onRedirect] `(from: URL, to: URL, response) => void` invoked for
 *        every redirect that is followed.
 * @returns {Promise<Response>} the final response
 * @throws {Error} with code `ERR_HOST_REJECTED` if a host is rejected, or an error if the
 *         maximum number of redirects is exceeded.
 */
export async function fetchWithHostCheck(fetch, url, opts = {}, options = {}) {
  const {
    maxRedirects = 10,
    allowInternalHosts = false,
    hostFilter,
    onRedirect,
  } = options;
  let current = new URL(url);
  let method = (opts.method || 'GET').toUpperCase();
  let { body } = opts;
  const headers = Object.fromEntries(new Headers(opts.headers));

  for (let redirects = 0; ; redirects += 1) {
    // eslint-disable-next-line no-await-in-loop
    await checkHost(current, { allowInternalHosts, hostFilter });
    // eslint-disable-next-line no-await-in-loop
    const res = await fetch(current.href, {
      ...opts,
      method,
      body,
      headers: { ...headers },
      redirect: 'manual',
    });
    const location = res.headers.get('location');
    if (!REDIRECT_STATUS.includes(res.status) || !location) {
      return res;
    }
    // eslint-disable-next-line no-await-in-loop
    await drain(res);
    if (redirects >= maxRedirects) {
      throw new Error(`maximum redirects reached at: ${current.href}`);
    }
    const next = new URL(location, current);
    if (next.origin !== current.origin) {
      CREDENTIAL_HEADERS.forEach((name) => delete headers[name]);
    }
    // same semantics as the fetch spec: 303 (except HEAD) and POST on 301/302 become GET
    if ((res.status === 303 && method !== 'HEAD')
      || ((res.status === 301 || res.status === 302) && method === 'POST')) {
      method = 'GET';
      body = undefined;
      BODY_HEADERS.forEach((name) => delete headers[name]);
    }
    if (onRedirect) {
      onRedirect(current, next, res);
    }
    current = next;
  }
}
