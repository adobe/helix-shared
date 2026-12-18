# [@adobe/helix-shared-storage-s3-v2.2.0](https://github.com/adobe/helix-shared/compare/%40adobe%2Fhelix-shared-storage-s3-v2.1.1...%40adobe%2Fhelix-shared-storage-s3-v2.2.0) (2026-12-18)

### Features

* **storage:** add optional etag to put() for conditional writes ([#1352](https://github.com/adobe/helix-shared/issues/1352)) ([34946b4](https://github.com/adobe/helix-shared/commit/34946b4d8d132f43e3d2b2e865ee42c326674db9))

# [@adobe/helix-shared-storage-s3-v2.1.1](https://github.com/adobe/helix-shared/compare/%40adobe%2Fhelix-shared-storage-s3-v2.1.0...%40adobe%2Fhelix-shared-storage-s3-v2.1.1) (2026-12-14)

### Bug Fixes

* trigger release ([7689ffe](https://github.com/adobe/helix-shared/commit/7689ffe8fcde18ad6f6f08052863c90906d8a040))

# [@adobe/helix-shared-storage-s3-v2.1.0](https://github.com/adobe/helix-shared/compare/%40adobe%2Fhelix-shared-storage-s3-v2.0.2...%40adobe%2Fhelix-shared-storage-s3-v2.1.0) (2026-12-14)

### Features

* **storage-s3:** destroy S3 clients on close; forward backend opts in fromContext() ([#1347](https://github.com/adobe/helix-shared/issues/1347)) ([f22cbdf](https://github.com/adobe/helix-shared/commit/f22cbdf1edf58df9c8a2fcd261cf9289664a5e30))

# [@adobe/helix-shared-storage-s3-v2.0.2](https://github.com/adobe/helix-shared/compare/%40adobe%2Fhelix-shared-storage-s3-v2.0.1...%40adobe%2Fhelix-shared-storage-s3-v2.0.2) (2026-12-11)

### Bug Fixes

* **storage:** log S3 operations with debug level ([#1344](https://github.com/adobe/helix-shared/issues/1344)) ([9930b3c](https://github.com/adobe/helix-shared/commit/9930b3cbbcb2cf5b7503a75577de6e990c91c91a))

# [@adobe/helix-shared-storage-s3-v2.0.1](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v2.0.0...@adobe/helix-shared-storage-s3-v2.0.1) (2026-09-17)


### Bug Fixes

* fix versions ([#1285](https://github.com/adobe/helix-shared/issues/1285)) ([ba97f5e](https://github.com/adobe/helix-shared/commit/ba97f5e72237d6cfaafafd1a30bfad7a41292ce3))

# [@adobe/helix-shared-storage-s3-v2.0.0](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v1.4.0...@adobe/helix-shared-storage-s3-v2.0.0) (2026-09-17)


* feat(storage)!: add second argument to lazily create backendFactory ([#1284](https://github.com/adobe/helix-shared/issues/1284)) ([725bc7e](https://github.com/adobe/helix-shared/commit/725bc7e609acb66107eae244339e85e3f0e33273))


### BREAKING CHANGES

* `Storage.fromContext` expects a second non-optional argument

* feat(storage)!: add second argument to lazily create backendFactory

* fix: update Storage implementations

# [@adobe/helix-shared-storage-s3-v1.4.0](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v1.3.0...@adobe/helix-shared-storage-s3-v1.4.0) (2026-09-07)


### Features

* **storage:** add a common StorageError class shared by S3Backend and AzureBackend ([#1267](https://github.com/adobe/helix-shared/issues/1267)) ([2163aaf](https://github.com/adobe/helix-shared/commit/2163aaf878b122fb40564a694fa7f1de407a8948)), closes [#1264](https://github.com/adobe/helix-shared/issues/1264)

# [@adobe/helix-shared-storage-s3-v1.3.0](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v1.2.0...@adobe/helix-shared-storage-s3-v1.3.0) (2026-09-07)


### Features

* **storage:** add streaming putStream() to the storage backend interface ([#1266](https://github.com/adobe/helix-shared/issues/1266)) ([475e287](https://github.com/adobe/helix-shared/commit/475e28786dc129ec98e52185efc791f6a88d4b16))

# [@adobe/helix-shared-storage-s3-v1.2.0](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v1.1.1...@adobe/helix-shared-storage-s3-v1.2.0) (2026-09-07)


### Features

* **storage:** add backend-agnostic conditional-copy support to CopyOptions ([#1265](https://github.com/adobe/helix-shared/issues/1265)) ([99b1151](https://github.com/adobe/helix-shared/commit/99b115178f753c4495289e2a15f6064d45de3376))

# [@adobe/helix-shared-storage-s3-v1.1.1](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v1.1.0...@adobe/helix-shared-storage-s3-v1.1.1) (2026-09-02)


### Bug Fixes

* **storage:** allow parameters to backend to be passed explicitly ([#1262](https://github.com/adobe/helix-shared/issues/1262)) ([bf0768f](https://github.com/adobe/helix-shared/commit/bf0768f0bfa87d4f413691a0d64eba5f274bc7aa))

# [@adobe/helix-shared-storage-s3-v1.1.0](https://github.com/adobe/helix-shared/compare/@adobe/helix-shared-storage-s3-v1.0.0...@adobe/helix-shared-storage-s3-v1.1.0) (2026-09-01)


### Features

* use correct deps ([1441ffe](https://github.com/adobe/helix-shared/commit/1441ffe57804a0c2e354155aacbee264284dfcc8))

# @adobe/helix-shared-storage-s3-v1.0.0 (2026-09-01)


* feat(storage)!: pluggable StorageBackend, extract @adobe/helix-shared-storage-s3 ([b06f628](https://github.com/adobe/helix-shared/commit/b06f628a3b70f9df4ca1e8c99d7006049a8e49a7)), closes [#1258](https://github.com/adobe/helix-shared/issues/1258)


### BREAKING CHANGES

* HelixStorage/HelixStorageS3 renamed to Storage/StorageS3;
Storage now requires an explicit backendFactory; head()/get() metadata use
lowerCamelCase common fields instead of raw S3 field names; putMeta() drops
its opts param; AWS_S3_SYSTEM_HEADERS and Storage.s3() are removed.
