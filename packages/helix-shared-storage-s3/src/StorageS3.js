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

import { Storage } from '@adobe/helix-shared-storage';
import {
  createBackendFactory as createS3BackendFactory,
  parseBackendFactoryEnvOpts,
  pickBackendFactoryOpts,
} from './createDefaultBackendFactory.js';

/**
 * `Storage` subclass pre-wired with the default S3(+R2) `backendFactory`, so existing
 * consumers of `Storage.fromContext()` migrate with a one-line import change:
 *
 * ```diff
 * - import { Storage } from '@adobe/helix-shared-storage';
 * + import { StorageS3 as Storage } from '@adobe/helix-shared-storage-s3';
 * ```
 *
 * No other call site changes are required.
 */
export class StorageS3 extends Storage {
  /**
   * Build the default S3/R2 backend factory for this storage context. Backend options are
   * parsed from `context.env`; any backend option given in `opts` takes precedence, unless it
   * is `undefined`. Keys that aren't backend options are ignored.
   *
   * @param {import('@adobe/helix-shared-storage').StorageContext} context
   * @param {Partial<import('./createDefaultBackendFactory.js').BackendFactoryOpts>} [opts]
   * @returns {function(string, {disableR2?: boolean}=):
   *   import('@adobe/helix-shared-storage').StorageBackend}
   */
  static createBackendFactory(context, opts = {}) {
    return createS3BackendFactory(
      { ...parseBackendFactoryEnvOpts(context.env), ...pickBackendFactoryOpts(opts) },
      { log: context.log },
    );
  }

  /**
   * `opts` is forwarded both to the `Storage` constructor and to
   * {@link StorageS3.createBackendFactory}, so backend options (e.g. `keepAlive`,
   * `connectionTimeout`, `socketTimeout`, `maxAttempts`) can be set in code, overriding the
   * values parsed from `context.env`. Backend options set to `undefined` are ignored.
   *
   * @param {import('@adobe/helix-shared-storage').StorageContext} context
   * @param {Partial<import('@adobe/helix-shared-storage').StorageOptions
   *   & import('./createDefaultBackendFactory.js').BackendFactoryOpts>} [opts]
   * @returns {StorageS3}
   */
  static fromContext(context, opts = {}) {
    return super.fromContext(
      context,
      (ctx) => StorageS3.createBackendFactory(ctx, opts),
      opts,
    );
  }
}
