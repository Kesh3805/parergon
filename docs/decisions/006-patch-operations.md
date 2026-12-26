# 6. Typed node operations for surfaces; RFC 6902 subset for data

Accepted

`surface.patch.ops`: `upsert` (whole node), `remove` (node id), `setRoot`. `data.patch.ops`: RFC 6902 `add | replace | remove | test`. `move` and `copy` are excluded (rarely produced; they complicate path validation). **Why split:** surface ops map 1:1 to graph validation and state release; data patches must interoperate with AG-UI `STATE_DELTA` and A2UI `updateDataModel`.
