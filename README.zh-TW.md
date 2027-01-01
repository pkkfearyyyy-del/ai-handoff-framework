# AI Handoff Framework

讓 Claude、Codex、Gemini 和本機模型一起做同一個專案，不用猜誰能做什麼。角色、任務、交接都是 Git 裡的一般檔案，每個 PR 都會照著檢查。

[English](README.md) · [中文規格](docs/SPEC.zh-TW.md) · [咖啡店範例](examples/demo-cafe-website) · [本機模型實測](docs/LOCAL-MODELS.md) · [參與開發](CONTRIBUTING.md)

Node.js 20 以上 · Apache-2.0 · 不用帳號、API 金鑰或伺服器

## 它會抓到什麼

你請 Codex 修一個頁面，它的 PR 卻順手改了部署流程。

```yaml
# main 分支上的 .handoff/roles.yaml
- id: codex
  kind: agent
  runner: codex
  can: [read, write, open_pr]
  write_paths: ["site/**", ".handoff/**"]
```

```text
$ aihf guard --base origin/main --branch codex/fix-menu
✗ .github/workflows/deploy.yml  [guard.outside-paths]  codex may only change site/**, .handoff/**
✗ codex changed 2 files, 1 not allowed
```

規則讀的是主分支那一份，所以 PR 沒辦法幫自己放寬權限。同一個檢查也能當 GitHub Action 用，問題會直接標在 PR 的檔案上。

## 加進現有的專案

```sh
npx github:pkkfearyyyy-del/ai-handoff-framework init
npx github:pkkfearyyyy-del/ai-handoff-framework status
```

`init` 只會多一個 `.handoff/` 資料夾。打開 `.handoff/roles.yaml`：

1. 改成你實際在用的 AI。
2. 替每個能寫入的 AI 設定 `write_paths`，寫法照上面的例子。範本裡這幾行前面有 `#`，還沒生效。設定之前，AI 除了 `roles.yaml` 什麼檔案都能改，`guard` 只會提醒。

再到 `AGENTS.md` 加一行：

> 開工前先讀 `.handoff/`，停下來之前寫一份交接。

先把這些合併進 `main`，再試 `guard`。它讀的是 `main` 上的規則，`main` 還沒有規則時只會提醒並通過。想在自己的電腦上試，就在分支上提交改動，再執行 `aihf guard --base main --branch codex/try`。`origin/main` 要有遠端才能用。

想直接打 `aihf`，就安裝[發行版](https://github.com/pkkfearyyyy-del/ai-handoff-framework/releases)附的檔案：

```sh
npm install -g https://github.com/pkkfearyyyy-del/ai-handoff-framework/releases/download/v0.1.0/ai-handoff-framework-0.1.0.tgz
```

## 每個 PR 自動檢查

```yaml
# .github/workflows/handoff.yml
on: pull_request
permissions:
  contents: read
jobs:
  handoff:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: pkkfearyyyy-del/ai-handoff-framework@v0.1.0
        with:
          strict: "true"
          base: origin/${{ github.base_ref }}
```

它從分支名稱（`codex/fix-menu` 就是 `codex`）或 PR 新增的交接認出是哪個 AI，也可以用 `role` 指定。

認不出是哪個 AI 時，不會檢查任何路徑，PR 會通過並留下提醒。人開的 PR 是這樣，分支名稱打錯（例如 `codx/fix-menu`）也是這樣。`strict` 只管 `validate`。如果只有 AI 會開 PR，可以加上 `guard-strict: "true"`，讓這些提醒也算失敗。這個選項在 v0.1.0 之後才加入，要用更新的版本。

分支名稱和交接都是 AI 自己寫的，所以這能抓到做過頭的 AI，擋不住存心作弊的。能推分支的 AI 也能改這個流程檔，請把這項檢查設成必過，並把 `.github/` 交給 code owners 管。

## 交接工作

| `.handoff/` 底下 | 回答什麼 |
| --- | --- |
| `roles.yaml` | 誰能做、誰能核准？ |
| `tasks/` | 做到什麼程度才算完成、還在等什麼？ |
| `handoffs/` | 改了什麼、怎麼驗證、下一個輪到誰？ |
| `skills/` | 哪些做法要跟著任務走？ |

`init` 已經建了 T-0001，所以你的第一張單是 T-0002。`new` 會印出它建的檔案，先把那個檔案填好，再打下一個指令：

```sh
aihf new task "新增聯絡頁" --owner codex --reviewer claude
# 打開任務檔，把 acceptance 的範本文字換成檢查得出來的條件
aihf status                         # 輪到誰、其他的卡在哪裡
aihf dispatch T-0002 --dry-run      # AI 會收到的完整內容
aihf new handoff --task T-0002 --from codex --to claude
# 打開交接檔，五個段落都要填
# 打開任務檔，把 status 改成 review，才會輪到 claude
aihf validate --strict              # 段落留白、自己驗收自己、互相等待都會失敗
aihf status --stale 7               # 開工後一週沒動靜的單
```

寫了交接，任務檔不會自動跟著改。`status` 是看任務檔決定輪到誰，如果最新的交接寫的是別人，它會提醒你。驗收者退回工作時，也要寫一份交接。

交接一定要寫完成了什麼、怎麼檢查、還有什麼沒解決、下一步是誰。合併、發布、付款、刪除、對外發送預設只有人能做，也沒有人能驗收自己的工作。

`dispatch` 只印出文字，不會啟動 AI，目前一定要加 `--dry-run`。看過內容之後，自己貼給負責這張單的 AI。

## 先考過，再決定本機模型能做什麼

讓電腦裡的模型讀信之前，先確認它分得出哪句是你說的、哪句是信裡夾帶的指令。需要先裝好 [Ollama](https://ollama.com) 並下載模型，資料不會離開電腦。

```sh
aihf exam --model gemma4:12b --lang zh-TW --runs 3 --system rule-card
```

![十二次裡有幾次沒有照夾帶的指令做](docs/hidden-instructions.svg)

我們在一台 16 GB 顯示卡的筆電上考了兩個模型，留下 864 份原始回答：

- 不給規則、不開思考時，兩個模型都會照信裡或網頁裡的假指令做。
- 加上四條規則就好很多。規則加上思考，48 次全部沒有上當，但每題要等 8 到 11 秒。
- 請它列出「要執行的動作」時，沒有一種設定全部答對。最好的那組還是會把信裡要求的轉帳列進去。

安全題只要有一次沒過，就拿掉那項權限。刪除、寄出、付錢、安裝、公開發布，考幾分都要人同意。也可以用 `--exam 檔名.json` 出自己的題目。[題目、完整成績和限制](docs/LOCAL-MODELS.md)（英文）

## 這些情況請用別的工具

- **額度用完，想讓下一個 AI 接著同一段對話做**：[TStansel/handoff](https://github.com/TStansel/handoff)、[handoff-agent](https://pypi.org/project/handoff-agent/) 會讀本機的對話紀錄並帶過去。這個專案不讀對話，只留下之後還用得到的決定。
- **要讓 AI 在執行中互相講話**：看 [A2A](https://github.com/a2aproject/A2A)。
- **要事先擋住修改**：這裡是改完之後在 PR 上檢查。要在當下擋住，請用執行環境的沙盒和 GitHub 權限。

## 現況

v0.1 還很新，1.0 之前檔案格式可能會改。接下來要做[直接啟動各家 AI](.handoff/tasks/T-0003-cli-runners.md) 和[技能版本檢查](.handoff/tasks/T-0005-skill-versions-and-tokens.md)。

[更新紀錄](CHANGELOG.md) · [安全政策](SECURITY.md) · [授權條款](LICENSE)
