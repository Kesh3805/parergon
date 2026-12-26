# 15. Atomic data + surface batches

Accepted, 14 December 2026

`surface.patch` may carry `dataOps` (RFC 6902 subset), applied in the same commit as its node ops. Messages carry `dataRevision`, and `data.patch` accepts an optional `baseDataRevision`. **Reason:** prevents frames where layout references data that arrives one event later.
