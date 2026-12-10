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
import assert from 'assert';
import dns from 'node:dns';
import sinon from 'sinon';
import {
  isPublicAddress, checkPublicHost, fetchWithHostCheck, ERR_HOST_REJECTED,
} from '../src/index.js';

const HOSTS = {
  'www.example.com': ['93.184.215.14'],
  'cdn.example.com': ['2606:2800:21f:cb07:6820:80da:af6b:8b2c'],
  'mixed.example.com': ['93.184.215.14', '10.0.0.1'],
  'internal.example.com': ['192.168.1.1'],
  'empty.example.com': [],
  localhost: ['127.0.0.1', '::1'],
};

function stubDns() {
  return sinon.stub(dns.promises, 'lookup').callsFake(async (hostname, opts) => {
    assert.deepStrictEqual(opts, { all: true, verbatim: true });
    if (hostname.includes(':') || /^[\d.]+$/.test(hostname)) {
      return [{ address: hostname, family: hostname.includes(':') ? 6 : 4 }];
    }
    if (!HOSTS[hostname]) {
      const e = new Error(`getaddrinfo ENOTFOUND ${hostname}`);
      e.code = 'ENOTFOUND';
      throw e;
    }
    return HOSTS[hostname].map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  });
}

/**
 * Creates a fake fetch that serves the given routes and records the requests.
 */
function createFetch(routes) {
  const requests = [];
  const fetch = async (url, opts) => {
    requests.push({ url, opts });
    const route = routes[url];
    if (!route) {
      return new Response('not found', { status: 404 });
    }
    if (route.location) {
      return new Response('moved', {
        status: route.status || 302,
        headers: { location: route.location },
      });
    }
    return new Response(route.body ?? 'ok', { status: route.status || 200 });
  };
  fetch.requests = requests;
  return fetch;
}

async function assertRejected(promise, msg) {
  await assert.rejects(promise, (e) => {
    assert.strictEqual(e.code, ERR_HOST_REJECTED);
    if (msg) {
      assert.match(e.message, msg);
    }
    return true;
  });
}

describe('isPublicAddress', () => {
  [
    ['93.184.215.14', true],
    ['2606:2800:21f:cb07:6820:80da:af6b:8b2c', true],
    ['::ffff:93.184.215.14', true],
    ['10.0.0.1', false],
    ['172.16.0.1', false],
    ['192.168.1.1', false],
    ['100.64.0.1', false],
    ['127.0.0.1', false],
    ['169.254.169.254', false],
    ['0.0.0.0', false],
    ['224.0.0.1', false],
    ['255.255.255.255', false],
    ['::1', false],
    ['::ffff:127.0.0.1', false],
    ['::ffff:10.0.0.1', false],
    ['fd00::1', false],
    ['fe80::1', false],
    ['ff02::1', false],
    ['::', false],
    ['not-an-ip', false],
  ].forEach(([address, expected]) => {
    it(`${address} -> ${expected}`, () => {
      assert.strictEqual(isPublicAddress(address), expected);
    });
  });
});

describe('checkPublicHost', () => {
  let lookup;
  beforeEach(() => {
    lookup = stubDns();
  });
  afterEach(() => {
    sinon.restore();
  });

  it('accepts public hosts', async () => {
    assert.strictEqual(await checkPublicHost(new URL('https://www.example.com/a')), null);
    assert.strictEqual(await checkPublicHost('https://cdn.example.com/a'), null);
    assert.strictEqual(await checkPublicHost(new URL('http://93.184.215.14/')), null);
  });

  it('strips brackets of IPv6 literals', async () => {
    assert.strictEqual(await checkPublicHost(new URL('http://[2606:2800:21f:cb07:6820:80da:af6b:8b2c]/')), null);
    assert.strictEqual(lookup.firstCall.args[0], '2606:2800:21f:cb07:6820:80da:af6b:8b2c');
    assert.match(await checkPublicHost(new URL('http://[::1]/')), /::1 resolves to internal address ::1/);
    assert.match(await checkPublicHost(new URL('http://[::ffff:127.0.0.1]/')), /internal address/);
  });

  it('rejects internal literals and localhost', async () => {
    assert.match(await checkPublicHost(new URL('http://169.254.169.254/latest')), /internal address 169.254.169.254/);
    assert.match(await checkPublicHost(new URL('http://10.1.2.3/')), /internal address/);
    assert.match(await checkPublicHost(new URL('http://localhost:3000/')), /localhost resolves to internal address 127.0.0.1/);
  });

  it('rejects hosts where any address is internal', async () => {
    assert.match(await checkPublicHost(new URL('https://mixed.example.com/')), /internal address 10.0.0.1/);
  });

  it('rejects unresolvable hosts', async () => {
    assert.match(await checkPublicHost(new URL('https://nope.example.com/')), /unable to resolve nope.example.com: getaddrinfo ENOTFOUND/);
    assert.strictEqual(await checkPublicHost(new URL('https://empty.example.com/')), 'unable to resolve empty.example.com');
  });
});

describe('fetchWithHostCheck', () => {
  beforeEach(() => {
    stubDns();
  });
  afterEach(() => {
    sinon.restore();
  });

  it('fetches from public hosts', async () => {
    const fetch = createFetch({ 'https://www.example.com/a': { body: 'hello' } });
    const res = await fetchWithHostCheck(fetch, 'https://www.example.com/a', { headers: { foo: 'bar' } });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(await res.text(), 'hello');
    assert.strictEqual(fetch.requests.length, 1);
    assert.strictEqual(fetch.requests[0].opts.redirect, 'manual');
    assert.deepStrictEqual(fetch.requests[0].opts.headers, { foo: 'bar' });
  });

  it('rejects internal hosts', async () => {
    const fetch = createFetch({});
    await assertRejected(fetchWithHostCheck(fetch, 'http://169.254.169.254/latest/meta-data'), /internal address/);
    await assertRejected(fetchWithHostCheck(fetch, new URL('http://localhost/')));
    await assertRejected(fetchWithHostCheck(fetch, 'http://[::ffff:127.0.0.1]/'));
    await assertRejected(fetchWithHostCheck(fetch, 'https://mixed.example.com/'));
    await assertRejected(fetchWithHostCheck(fetch, 'https://nope.example.com/'), /unable to resolve/);
    assert.strictEqual(fetch.requests.length, 0);
  });

  it('rejects non-http protocols', async () => {
    const fetch = createFetch({});
    await assertRejected(fetchWithHostCheck(fetch, 'file:///etc/passwd'), /unsupported protocol: file:/);
    await assertRejected(fetchWithHostCheck(fetch, 'ftp://www.example.com/'), /unsupported protocol: ftp:/);
    await assertRejected(fetchWithHostCheck(fetch, 'file:///etc/passwd', {}, { allowInternalHosts: true }));
    assert.strictEqual(fetch.requests.length, 0);
  });

  it('follows redirects and checks every hop', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: '/b', status: 301 },
      'https://www.example.com/b': { location: 'https://cdn.example.com/c', status: 307 },
      'https://cdn.example.com/c': { body: 'done' },
    });
    const onRedirect = sinon.spy();
    const res = await fetchWithHostCheck(fetch, 'https://www.example.com/a', {}, { onRedirect });
    assert.strictEqual(await res.text(), 'done');
    assert.deepStrictEqual(fetch.requests.map((r) => r.url), [
      'https://www.example.com/a',
      'https://www.example.com/b',
      'https://cdn.example.com/c',
    ]);
    assert.strictEqual(onRedirect.callCount, 2);
    assert.strictEqual(onRedirect.firstCall.args[0].href, 'https://www.example.com/a');
    assert.strictEqual(onRedirect.firstCall.args[1].href, 'https://www.example.com/b');
    assert.strictEqual(onRedirect.firstCall.args[2].status, 301);
  });

  it('rejects redirects from a public to an internal host', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: 'http://169.254.169.254/latest/meta-data' },
    });
    await assertRejected(fetchWithHostCheck(fetch, 'https://www.example.com/a'), /169.254.169.254/);
    assert.strictEqual(fetch.requests.length, 1);
  });

  it('rejects redirects to non-http protocols', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: 'file:///etc/passwd' },
    });
    await assertRejected(fetchWithHostCheck(fetch, 'https://www.example.com/a'), /unsupported protocol/);
  });

  it('returns redirect responses without location', async () => {
    const fetch = async () => new Response(null, { status: 302 });
    const res = await fetchWithHostCheck(fetch, 'https://www.example.com/a');
    assert.strictEqual(res.status, 302);
  });

  it('throws when the redirect limit is exceeded', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: '/b' },
      'https://www.example.com/b': { location: '/a' },
    });
    await assert.rejects(
      fetchWithHostCheck(fetch, 'https://www.example.com/a', {}, { maxRedirects: 3 }),
      (e) => e.code !== ERR_HOST_REJECTED && /maximum redirects reached at: https:\/\/www.example.com\/b/.test(e.message),
    );
    assert.strictEqual(fetch.requests.length, 4);
  });

  it('follows up to 10 redirects by default', async () => {
    const routes = { 'https://www.example.com/10': { body: 'done' } };
    for (let i = 0; i < 10; i += 1) {
      routes[`https://www.example.com/${i}`] = { location: `/${i + 1}` };
    }
    const fetch = createFetch(routes);
    const res = await fetchWithHostCheck(fetch, 'https://www.example.com/0');
    assert.strictEqual(await res.text(), 'done');

    routes['https://www.example.com/10'] = { location: '/11' };
    await assert.rejects(fetchWithHostCheck(fetch, 'https://www.example.com/0'), /maximum redirects/);
  });

  it('drains the body of redirect responses', async () => {
    const consumed = [];
    const fetch = async (url) => {
      const res = url.endsWith('/a')
        ? new Response('moved', { status: 302, headers: { location: '/b' } })
        : new Response('ok');
      const orig = res.arrayBuffer.bind(res);
      res.arrayBuffer = () => {
        consumed.push(url);
        return orig();
      };
      return res;
    };
    await fetchWithHostCheck(fetch, 'https://www.example.com/a');
    assert.deepStrictEqual(consumed, ['https://www.example.com/a']);
  });

  it('ignores errors while draining', async () => {
    const fetch = async (url) => {
      if (url.endsWith('/a')) {
        return {
          status: 302,
          headers: new Headers({ location: '/b' }),
          arrayBuffer: async () => {
            throw new Error('boom');
          },
        };
      }
      return new Response('ok');
    };
    const res = await fetchWithHostCheck(fetch, 'https://www.example.com/a');
    assert.strictEqual(await res.text(), 'ok');
  });

  it('drops credentials on cross-origin redirects only', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: '/b' },
      'https://www.example.com/b': { location: 'https://cdn.example.com/c' },
      'https://cdn.example.com/c': { body: 'done' },
    });
    await fetchWithHostCheck(fetch, 'https://www.example.com/a', {
      headers: new Headers({ Authorization: 'token secret', Cookie: 'a=b', accept: '*/*' }),
    });
    assert.deepStrictEqual(fetch.requests.map((r) => r.opts.headers), [
      { authorization: 'token secret', cookie: 'a=b', accept: '*/*' },
      { authorization: 'token secret', cookie: 'a=b', accept: '*/*' },
      { accept: '*/*' },
    ]);
  });

  it('drops credentials on redirects to a different port or protocol', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: 'http://www.example.com/b' },
      'http://www.example.com/b': { body: 'done' },
    });
    await fetchWithHostCheck(fetch, 'https://www.example.com/a', { headers: { authorization: 'x' } });
    assert.deepStrictEqual(fetch.requests[1].opts.headers, {});
  });

  it('changes method to GET on 303 and for POST on 301/302', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: '/b', status: 303 },
      'https://www.example.com/b': { body: 'done' },
      'https://www.example.com/c': { location: '/b', status: 302 },
      'https://www.example.com/d': { location: '/b', status: 307 },
    });
    const opts = { method: 'put', body: 'data', headers: { 'content-type': 'text/plain', foo: 'bar' } };
    await fetchWithHostCheck(fetch, 'https://www.example.com/a', opts);
    assert.strictEqual(fetch.requests[1].opts.method, 'GET');
    assert.strictEqual(fetch.requests[1].opts.body, undefined);
    assert.deepStrictEqual(fetch.requests[1].opts.headers, { foo: 'bar' });

    await fetchWithHostCheck(fetch, 'https://www.example.com/c', { ...opts, method: 'POST' });
    assert.strictEqual(fetch.requests[3].opts.method, 'GET');

    await fetchWithHostCheck(fetch, 'https://www.example.com/d', { ...opts, method: 'POST' });
    assert.strictEqual(fetch.requests[5].opts.method, 'POST');
    assert.strictEqual(fetch.requests[5].opts.body, 'data');

    await fetchWithHostCheck(fetch, 'https://www.example.com/a', { method: 'HEAD' });
    assert.strictEqual(fetch.requests[7].opts.method, 'HEAD');
  });

  it('allows internal hosts when opted out', async () => {
    const fetch = createFetch({
      'http://localhost:3000/a': { location: 'http://10.0.0.1/b' },
      'http://10.0.0.1/b': { body: 'internal' },
    });
    const res = await fetchWithHostCheck(fetch, 'http://localhost:3000/a', {}, { allowInternalHosts: true });
    assert.strictEqual(await res.text(), 'internal');
  });

  it('applies the host filter on every hop', async () => {
    const fetch = createFetch({
      'https://www.example.com/a': { location: 'https://cdn.example.com/b' },
      'https://cdn.example.com/b': { body: 'done' },
    });
    const hostFilter = sinon.fake(async (url) => url.hostname !== 'cdn.example.com');
    await assertRejected(
      fetchWithHostCheck(fetch, 'https://www.example.com/a', {}, { hostFilter }),
      /cdn.example.com rejected by host filter/,
    );
    assert.strictEqual(hostFilter.callCount, 2);
    assert.strictEqual(fetch.requests.length, 1);
  });

  it('applies the host filter together with the opt-out', async () => {
    const fetch = createFetch({ 'http://localhost/a': { body: 'ok' } });
    await assertRejected(fetchWithHostCheck(fetch, 'http://localhost/a', {}, {
      allowInternalHosts: true,
      hostFilter: () => false,
    }), /rejected by host filter/);
    const res = await fetchWithHostCheck(fetch, 'http://localhost/a', {}, {
      allowInternalHosts: true,
      hostFilter: () => true,
    });
    assert.strictEqual(res.status, 200);
  });
});
