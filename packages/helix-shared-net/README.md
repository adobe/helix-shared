# Helix Shared - Net

Node-only network helpers to protect against SSRF when fetching resources from URLs that are
controlled by users or site configuration (e.g. images in content, markup mountpoints, sitemaps,
bring-your-own-git code sources).

## Installation

```bash
npm install @adobe/helix-shared-net
```

## Usage

```js
import { fetch } from '@adobe/fetch';
import {
  fetchWithHostCheck,
  checkPublicHost,
  isPublicAddress,
  ERR_HOST_REJECTED,
} from '@adobe/helix-shared-net';

try {
  const res = await fetchWithHostCheck(fetch, url, {
    headers: { authorization: `token ${token}` },
  }, {
    hostFilter: (u) => u.hostname !== 'forbidden.example.com',
    onRedirect: (from, to) => log.debug(`redirected ${from} -> ${to}`),
  });
  // ...
} catch (e) {
  if (e.code === ERR_HOST_REJECTED) {
    return new Response('', { status: 400 });
  }
  throw e;
}
```

## API

### isPublicAddress(address)

Returns `true` only for public unicast IP addresses. Private, loopback, link-local, unique-local,
unspecified, multicast and reserved addresses (IPv4 and IPv6, including IPv4-mapped IPv6
addresses like `::ffff:127.0.0.1`) are considered internal. Invalid addresses return `false`.

### checkPublicHost(url)

Resolves the hostname of `url` (`URL` or string) with
`dns.promises.lookup(host, { all: true, verbatim: true })`. Returns `null` if **all** resolved
addresses are public, otherwise a string describing why the host was rejected. Unresolvable hosts
are considered internal.

### fetchWithHostCheck(fetch, url, opts?, options?)

Fetches `url` with the given `fetch` function and `opts`, following redirects manually:

- only `http:` and `https:` urls are allowed
- the host is checked with `checkPublicHost` before **every** request, including each redirect hop
- `301/302/303/307/308` redirects are followed, resolving `location` relative to the current url
- `authorization`, `cookie` and `proxy-authorization` headers are dropped on cross-origin redirects
- `303` (and `301`/`302` for `POST`) changes the method to `GET` and drops the body
- bodies of intermediate redirect responses are drained

Options:

| Name | Default | Description |
|------|---------|-------------|
| `maxRedirects` | `10` | Maximum number of redirects to follow. An error is thrown when exceeded. |
| `allowInternalHosts` | `false` | Skip the internal host check (protocol check and `hostFilter` still apply). Only for tests or development. |
| `hostFilter` | – | `(url: URL) => boolean \| Promise<boolean>`, invoked before every request. Returning `false` rejects the request. |
| `onRedirect` | – | `(from: URL, to: URL, response) => void`, invoked for every redirect followed. |

Rejected hosts throw an error with `code: 'ERR_HOST_REJECTED'` (exported as `ERR_HOST_REJECTED`),
so callers can tell them apart from network errors.

## Limitations

The host is resolved separately from the actual connection made by `fetch`, so DNS rebinding
remains possible unless the resolved IP is pinned.
