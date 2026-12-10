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

/**
 * Error code of errors thrown when a request to a rejected host is attempted.
 */
export declare const ERR_HOST_REJECTED: 'ERR_HOST_REJECTED';

/**
 * Checks if the given IP address is a public unicast address. Private, loopback, link-local,
 * unique-local, unspecified, multicast, reserved, etc. addresses (IPv4 and IPv6, including
 * IPv4-mapped IPv6 addresses) are considered internal.
 */
export declare function isPublicAddress(address: string): boolean;

/**
 * Checks if the hostname of the given url only resolves to public addresses.
 * Unresolvable hosts are considered internal.
 * @returns `null` if the host is public, or the reason why it was rejected.
 */
export declare function checkPublicHost(url: URL | string): Promise<string | null>;

export declare interface HostCheckOptions {
  /**
   * Maximum number of redirects to follow.
   * @default 10
   */
  maxRedirects?: number;

  /**
   * Skip the internal host check. Only enable this for tests or development.
   * @default false
   */
  allowInternalHosts?: boolean;

  /**
   * Additional host filter, invoked before every request (including each redirect hop).
   * If it returns `false`, the request is rejected.
   */
  hostFilter?: (url: URL) => boolean | Promise<boolean>;

  /**
   * Invoked for every redirect that is followed.
   */
  onRedirect?: (from: URL, to: URL, response: any) => void;
}

/**
 * Fetches the given url, following redirects manually and verifying the host before every
 * request, including each redirect hop.
 *
 * @throws Error with `code === 'ERR_HOST_REJECTED'` if a host is rejected, or an error if
 *         the maximum number of redirects is exceeded.
 */
export declare function fetchWithHostCheck<R = Response>(
  fetch: (url: string, opts?: any) => Promise<R>,
  url: string | URL,
  opts?: Record<string, any>,
  options?: HostCheckOptions,
): Promise<R>;
