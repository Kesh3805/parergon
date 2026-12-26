# 11. Finality and host revision

Accepted

`message.end` sets `status: "complete"` and closes the stream. Further stream events are rejected. `revise(messageId, ops)` is a host-only store method that runs the same validators and is recorded in the replay log as a `host.revise` entry. `resync(messageId, snapshot, nextSeq)` is the recovery path from `resync-required`.
