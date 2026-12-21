# AI Handoff Framework

把任務、驗收條件和最近一次交接留在 Git。接手的人或 AI 可以直接看出誰在等複審、什麼工作能先做，以及上次驗證到了哪裡。

[English](README.md) · [中文規格](docs/SPEC.zh-TW.md) · [咖啡店範例](examples/demo-cafe-website) · [參與開發](CONTRIBUTING.md)

**v0.1 alpha** · Node.js 20 以上 · Apache-2.0

## 先試跑一間虛構咖啡店

npm 套件尚未發布，請從原始碼建置。範例不需要模型帳號或 API 金鑰。

```sh
git clone https://github.com/pkkfearyyyy-del/ai-handoff-framework.git
cd ai-handoff-framework
npm ci
npm test
node dist/cli.js status examples/demo-cafe-website
```

| 任務 | 現況 | 下一步 |
| --- | --- | --- |
| T-0001 網站架構 | 已完成 | 作為其他頁面的基礎 |
| T-0002 營業時間 | 等待複審 | Claude 逐項核對營業時間 |
| T-0003 開幕公告 | 等待前置工作 | 營業時間通過驗收後才可開始 |
| T-0004 無障礙入口指引 | 可接手 | Codex 補上頁面導覽，再交給 Claude |

試著預覽最後一張單。

```sh
node dist/cli.js dispatch T-0004 --dry-run --dir examples/demo-cafe-website
```

你會看到驗收條件、指定的 `static-page` 技能和這張單最新的交接。把編號改成 `T-0003`，就能看到前置工作還在複審。預覽只在本機輸出文字，不會啟動 AI、改動任務或傳送資料。

## 建立自己的專案

在框架目錄下執行以下指令，將 `../my-project` 換成新專案的位置。

```sh
node dist/cli.js init ../my-project
node dist/cli.js new task "新增聯絡頁" --dir ../my-project --owner codex --reviewer claude
node dist/cli.js status ../my-project --json
```

打開新任務，把預設驗收文字改成可操作的條件，例如「每頁的聯絡連結都能開啟聯絡頁」。接著預覽工作，完成工作後再建立交接。

```sh
node dist/cli.js dispatch T-0002 --dry-run --dir ../my-project
node dist/cli.js new handoff --task T-0002 --from codex --to claude --dir ../my-project
```

填好目標、完成內容、驗證結果、未解問題與下一步，再把任務改成 `review`。用 `node dist/cli.js validate ../my-project --strict` 檢查。交接段落留白會驗證失敗。

## 團隊怎麼接手

在專案的 `AGENTS.md` 提醒成員先讀 `.handoff/`。權限寫在 `roles.yaml`，任務放在 `tasks/`，交接放在 `handoffs/`，可重複使用的做法放在 `skills/`。預設由不同角色執行和驗收。合併、發布、對外發送、付款與刪除留給人決定。

- `status --json` 會列出每張單的下一位負責人和不能開始的原因。待辦都卡住時，仍能查看整份有效清單。
- `dispatch` 只支援 `--dry-run`。預覽遭拒會回傳 1，省略預覽參數會回傳 2。加上 `--json` 可取得穩定的錯誤代碼。
- 工作記錄可能含敏感內容。轉交前請先讀過預覽。實際執行權限仍須透過 GitHub 和執行環境控管。

後續規劃包含[串接各執行工具](.handoff/tasks/T-0003-cli-runners.md)、[可重用的 GitHub Action](.handoff/tasks/T-0004-github-action.md)及[技能版本檢查](.handoff/tasks/T-0005-skill-versions-and-tokens.md)。

[更新紀錄](CHANGELOG.md) · [安全政策](SECURITY.md) · [授權條款](LICENSE)
