# Handoff 規格 v0.1（草案）

> 正式版本以英文 [SPEC.md](../SPEC.md) 為準，本文件為繁體中文說明。

Handoff 規格是一種以檔案為基礎的小格式，讓多個 AI（以及它們服務的人）像一間公司一樣共用同一個專案：誰可以做什麼、這個任務是誰的、交接了什麼、做到什麼程度才算完成。

所有內容都放在 Git repo 裡的 `.handoff/` 資料夾。沒有伺服器、沒有資料庫：Git 歷史就是稽核紀錄，Pull Request 就是核准步驟。

| 標準 | 回答的問題 | 與本規格的關係 |
| --- | --- | --- |
| `AGENTS.md` | 這是什麼專案、怎麼建置？ | 不變，可在其中指向 `.handoff/` |
| Agent Skills（`SKILL.md`） | 某件事怎麼做？ | 直接沿用，另加可選的版本與 Token 欄位 |
| MCP | 可以連哪些工具與資料？ | 不在範圍內 |
| A2A | 網路上的 agent 如何互相通訊？ | 不在範圍內；本規格是非同步、以檔案為主 |
| **Handoff 規格** | 誰能做什麼、任務歸誰、交接了什麼、怎樣算完成？ | — |

## 1. 資料夾結構

```
.handoff/
  roles.yaml            # 團隊成員與各自權限
  tasks/                # 任務，一個任務一個檔案
  handoffs/             # 交接紀錄
  skills/               # 選用，Agent Skills 格式
```

## 2. `roles.yaml`：角色與權限

- 每個角色有 `id`、`kind`（`human` 人或 `agent` AI）、`can`（可執行的動作）。
- AI 角色要寫 `runner`：`claude-code`、`codex`、`gemini-cli`、`ollama`、`manual`（手動貼上，例如 ChatGPT 網頁版）。
- 可用 `write_paths`、`deny_paths` 限制能改哪些檔案。

**動作分兩類**

- 可逆：`read` 讀、`write` 寫、`open_pr` 開 PR、`review` 審查、`triage` 分類
- 不可逆：`merge` 合併、`release` 發布、`external_send` 對外發送、`spend` 花錢、`delete` 永久刪除

**規則**

- `irreversible_requires: human`（預設）：AI 角色不得擁有不可逆動作，違反即為錯誤。
- `self_review: false`（預設）：任務的驗收者不能是執行者本人，不能自己驗收自己。
- `write_paths`、`deny_paths` 從放 `.handoff/` 的資料夾算起。`*` 只在同一層，`**` 可以跨層，`?` 是一個字，結尾的 `/` 代表底下全部。
- 比對改動時，規則一定讀主分支那一份。AI 不能改 `.handoff/roles.yaml`。

## 3. 任務：`.handoff/tasks/T-編號-名稱.md`

必填：`id`、`title`、`status`、`acceptance`（驗收條件清單，不可為空）。還留著 `new task` 的範本文字時會提醒，也不能派工。

- 狀態：`open` → `assigned` → `in_progress` → `review` → `done`，另有 `blocked`、`cancelled`。
- 從 `assigned` 起必須有 `owner`；從 `review` 起必須有 `reviewer`。
- `depends_on` 的任務必須存在、不可循環；前置任務未完成，本任務不能標為 `done`。

## 4. 交接紀錄：`.handoff/handoffs/H-編號.md`

每次換手或一段工作結束都要寫。必須包含五個段落且不可空白：

1. `## Goal` 目標
2. `## Done` 完成了什麼
3. `## Verification` 怎麼驗證的
4. `## Open issues` 未解問題（沒有就寫 None）
5. `## Next` 下一位是誰、要做什麼

前置資料：`id`、`task`、`from`、`to`、`date`（YYYY-MM-DD，寫交接的人當地的日期）。單子還沒完成，而編號最大的交接日期比別份早時，`validate` 會提醒，因為這時會把舊的那份當成最新。

## 5. 技能：`.handoff/skills/名稱/SKILL.md`

完全沿用 Agent Skills 格式，另外可在 `metadata` 加：

- `version`：技能的語意化版本，例如 `1.2.0`
- `token_estimate`：載入這份技能大約要用多少 Token

## 6. 檢查

`aihf validate` 會檢查上面所有「必須」的規則，列出檔案、錯誤代碼與說明。有錯誤就回傳失敗，可直接放進 CI。

## 7. 本機派工預覽

`status` 與 `dispatch --dry-run` 共用相同條件。任務要處於 `assigned` 或 `in_progress`，負責人具備寫入權限、前置工作全數為 `done` 且指定技能都在本機，才會產生預覽。即使前置工作已取消，也要先釐清依賴關係。進入複審後，清單的 `next` 會指向驗收者。輪到誰以任務檔為準，最新的交接寫的是別人時，`status` 會提醒（JSON 的 `handed_to`）。

交接只取同一任務最新的一份，先比日期，同日再比編號的數值。檢查器會拒絕連結檔、巢狀權限或依賴清單及無效日期。詳細代碼見[英文規格第六節](../SPEC.md#62-local-previews)。

預覽失敗會回傳 1，不輸出任務內容。省略 `--dry-run` 會回傳 2。兩個指令都不會啟動外部工具。

## 8. 檢查一次改動

`guard --base origin/main` 會把分支改過的檔案和角色的路徑逐一比對。角色依序看 `--role`、`--branch` 斜線前面的名稱、這次新增的交接裡的 `from`。交接寫 `from` 某個人不算數，因為誰都能這樣寫。搬移檔案算成刪一個、加一個。還沒提交的檔案不檢查，只會說有幾個。認不出是哪個 AI，或那個 AI 沒有設定任何路徑限制時，只提醒，不會失敗。代碼見[英文規格 6.3](../SPEC.md#63-checking-a-change)。

`status --stale 7` 會列出 7 天沒有任何提交的進行中和複審中任務。
