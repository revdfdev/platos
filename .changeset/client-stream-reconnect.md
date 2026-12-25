---
"@platosdev/client": patch
---

`threads.send()` now uses every reconnect attempt instead of stopping after the first one that fails, and throws when they run out. Before this, a dropped connection could end the stream early with no error.
