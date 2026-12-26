# 3. Core has zero runtime dependencies

Accepted

Core is the part every consumer pays for and the part with the strictest determinism requirements. It contains a JSON Pointer implementation (~60 lines), an RFC 6902 subset (~80 lines) and canonical JSON (~30 lines) instead of pulling in packages. **Consequence:** we own these, so they get property tests.
