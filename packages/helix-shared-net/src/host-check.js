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
import dns from 'node:dns';
import ipaddr from 'ipaddr.js';

/**
 * Checks if the given IP address is a public unicast address. Private, loopback, link-local,
 * unique-local, unspecified, multicast, reserved, etc. addresses (IPv4 and IPv6, including
 * IPv4-mapped IPv6 addresses) are considered internal.
 *
 * @param {string} address IP address
 * @returns {boolean} `true` if the address is public.
 */
export function isPublicAddress(address) {
  try {
    // `process()` converts IPv4-mapped IPv6 addresses to IPv4
    return ipaddr.process(address).range() === 'unicast';
  } catch {
    return false;
  }
}

/**
 * Checks if the hostname of the given url only resolves to public addresses.
 * Unresolvable hosts are considered internal.
 *
 * @param {URL|string} url the url to check
 * @returns {Promise<string|null>} `null` if the host is public, or the reason why it
 *          was rejected.
 */
export async function checkPublicHost(url) {
  // strip brackets of IPv6 literals
  const hostname = new URL(url).hostname.replace(/^\[(.*)\]$/, '$1');
  let addresses;
  try {
    addresses = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  } catch (e) {
    return `unable to resolve ${hostname}: ${e.message}`;
  }
  if (!addresses.length) {
    return `unable to resolve ${hostname}`;
  }
  const internal = addresses.find(({ address }) => !isPublicAddress(address));
  if (internal) {
    return `${hostname} resolves to internal address ${internal.address}`;
  }
  return null;
}
