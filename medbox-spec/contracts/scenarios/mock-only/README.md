# mock-only 场景

这里放**只在 Mock 上跑**的场景：后端接口尚未落地，或真后端种子没有对应数据。

runner 在 `--profile real` 时会跳过本目录。当前没有必须放入的场景：AI 问答（`/ai/chat`、`/ai/chat/stream`、`/ai/transcribe`）接口已落地，但**契约场景尚未编写**（`scenarios/core` 现为 12 条，不含 AI）。
