# ai-handoff-framework

**讓你的多個 AI 像一間小公司一樣運作：角色清楚、交接有紀錄、成果由別人驗收。**

[English](README.md) · [規格（中文說明）](docs/SPEC.zh-TW.md) · [範例](examples/demo-cafe-website)

> 狀態：**v0.1 alpha**。規格與 `init`、`validate`、`new` 指令已可使用；自動派工是下一階段。

## 為什麼要做這個

現在很多人同一個專案會用好幾個 AI：Claude Code 寫程式、Codex 審查、Gemini 查資料、ChatGPT 幫忙規劃。但每個 AI 各記各的，換手就要重講一次專案；也沒有地方記錄誰被允許做什麼、成果到底有沒有人檢查過。

現有開放標準各管一塊：

- **`AGENTS.md`**：這個專案是什麼
- **Agent Skills（`SKILL.md`）**：某件事怎麼做
- **MCP**：AI 可以連哪些工具

但沒有一個標準管 **「誰能做什麼、任務歸誰、交接了什麼、做到什麼程度才算完成」**。這個專案就補上這一塊：一份小而開放、以檔案為主的規格，加上一個檢查工具。

## 長什麼樣子

```
.handoff/
  roles.yaml       # 負責人（人類）、claude、codex、gemini、chatgpt，以及各自權限
  tasks/           # 任務：執行者、驗收者、驗收條件
  handoffs/        # 交接：目標・完成內容・驗證方式・未解問題・下一步
  skills/          # Agent Skills 技能，加上版本與 Token 成本
```

全部是放在 Git 裡的 Markdown 與 YAML。Git 歷史就是稽核紀錄，Pull Request 就是核准步驟。不用伺服器、不用資料庫、**不用 API key**，直接用你已經訂閱的 AI。

內建規則（可在 `roles.yaml` 調整）：

- **AI 不能擁有不可逆動作**：合併、發布、對外發訊息、花錢、永久刪除都只給人類。
- **不能自己驗收自己**：任務的驗收者必須和執行者不同。
- **每份交接都要填滿五個段落**，下一位不用看之前的對話也能接手。

## 快速開始

需要 Node.js 20 以上。

```bash
npx ai-handoff-framework init          # 建立 .handoff/ 與預設團隊
npx ai-handoff-framework validate      # 依規格檢查
npx ai-handoff-framework new task "新增聯絡頁" --owner codex --reviewer claude
npx ai-handoff-framework new handoff --task T-0002 --from codex --to claude
```

> npm 套件尚未發布。發布前請 clone 本 repo 後執行 `npm install && npm run build && node dist/cli.js <指令>`。

再在 `AGENTS.md` 加一行：

```markdown
Read .handoff/ before starting work, and write a handoff (see the write-handoff skill) before stopping.
```

把 `aihf validate` 放進 CI，交接不完整、或 AI 偷偷給自己合併權限的 PR 就會檢查失敗。

## 路線圖

| 階段 | 時間 | 內容 | 出口條件 |
| --- | --- | --- | --- |
| 0 規格 | 第 1–2 週 | 規格 v0.1、`init`、`validate`、`new`、範例 | 規格可在 CI 自動檢查 |
| 1 派工 | 第 3–6 週 | `aihf dispatch` 支援 Claude Code、Codex CLI、Gemini CLI；GitHub Action 巡查 | 發布 v0.1.0，維護者每天實際使用 |
| 2 技能 | 第 7–12 週 | 技能版本與 Token 量測；結案檢討轉技能 | v0.3，有外部使用者 |
| 3 本地 | 第 4–6 個月 | Ollama、手機狀態頁、A2A／MCP 相容說明 | 規格 1.0 |

本 repo 也用自己的 [`.handoff/`](.handoff) 資料夾管理開發。

## 授權

[Apache-2.0](LICENSE)
