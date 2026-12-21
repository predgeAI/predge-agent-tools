# Changelog

`@predge/ai-sdk` and `@predge/langchain` share one version.

## 0.2.1 — 2026-12-21

### Fixed
- Signed records and response bodies in signature version 2 (`predge-attest-v2`, `predge-body-v2`) now
  verify. The API has signed with it since 26 November 2026, so 0.2.0 reports `valid: false` for every
  current record. The records themselves were fine.
- The current signing key `998912866a4361a5` is trusted by default. Records signed by the retired key
  `3b6551a6439b9bda` stay valid; the key revoked on 21 October 2026 is still refused.
- The version is read from the record and enforced: a v1 signature never passes as v2 or the reverse, and
  an unknown version fails.
