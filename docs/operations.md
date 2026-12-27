# Playwright 操作标记与 CI

两次运行各用一个新的 recorder。把原有的 Playwright 操作包在 step 中，传入稳定且不含用户数据的操作名。让回调等待该步骤的网络操作完成。以下片段在已创建 browser 的 Node.js ES 模块中执行，output 和 rawPath 要指向私有临时目录的不同文件。

```js
import {readFile, writeFile} from 'node:fs/promises'
import {operationRecorder} from './tools/operations.js'
const marks = operationRecorder()
const ctx = await browser.newContext({recordHar:{path:rawPath, content:'omit'}})
const page = await ctx.newPage()
await marks.step('catalog', () => page.goto(appURL))
await marks.step('orders', async () => {
  await Promise.all([page.waitForResponse(r => r.url().includes('/orders')),
    page.getByRole('button',{name:'Orders'}).click()])
})
await ctx.close()
const har = JSON.parse(await readFile(rawPath,'utf8'))
await writeFile(output, JSON.stringify(marks.annotate(har)), {flag:'wx'})
```

按请求开始时间归入半开区间。不要并行标记或在时钟不一致的远程环境使用。后台流量也可能落在操作区间内。缺失的调用栈或请求关系不会凭空补出，步骤本身不能保证自动配对。省略正文会限制 GraphQL 判断。

```sh
node src/cli.js report incident.har report.md baseline.har
node src/cli.js gate incident.har gate.md baseline.har
```

gate 发现失败或变慢时返回 1。原文件和标记后的 HAR 都可能含敏感信息，禁止公开上传。报告需要人工复核。
