# TraceLoom · 离线网络故障工作台

**同一个操作，昨天只用 90 ms，今天为什么等了 1120 ms 还报错？** 把两次浏览器日志放在一起，比较状态码、耗时和重复请求。要请同事或 AI 帮忙时，先把接口地址换成编号，再复制带排查问题的摘要。

[立即体验 · 中文](https://antarctica-1.github.io/TraceLoom/?lang=zh) · [Live demo](https://antarctica-1.github.io/TraceLoom/) · [下载单文件 HTML](https://github.com/Antarctica-1/TraceLoom/raw/refs/heads/main/TraceLoom.html) · [English guide](docs/en.md) · [反馈问题](https://github.com/Antarctica-1/TraceLoom/issues/new/choose) · [![Checks including synthetic secret tests](https://github.com/Antarctica-1/TraceLoom/actions/workflows/test.yml/badge.svg)](https://github.com/Antarctica-1/TraceLoom/actions/workflows/test.yml)

![Search an order path, mask identifiers and copy the AI brief](docs/walkthrough.gif)

**0.8.0 免安装试用**　保存 HTML 后用 Edge 打开，点右上角「中文」。内置合成日志，不用提供自己的数据。搜索 /orders，点「切换脱敏预览」，再点「预览 AI 摘要」。也可以试试「GraphQL 200 暗错」，看看为什么请求成功却没拿到数据。

**本地排查流程**　一起拖入两份 HAR，指定故障日志。顺序选反时点「互换基线与故障」，确认后会清除选择和人工配对。点击顶部异常可跳到一条代表请求。搜索 `#7` 可直达第 7 条，聚焦路径后按 ↑ ↓ 切换。分段的「—」表示没有可用数据，0 表示按 10 ms 取整后为零。

**仅分享部分请求**　搜索或筛选后点「只选筛选结果」，留意「分享前检查」中的范围提示。表头勾选框作用于所有匹配行，包括尚未展开的行。可以撤销最近一次选择。勾选附加数据会同时影响 Markdown 和脱敏 HAR，时序可能暴露业务特征。

在线演示由 GitHub Pages 托管，打开网页会访问 GitHub。请用合成示例体验。处理真实日志时，建议下载并核对 [Release 校验和](https://github.com/Antarctica-1/TraceLoom/releases/latest)，在可信设备上离线打开。

**分享前**　本机视图会显示真实路径。切换脱敏预览后再截图。全选时摘要包含基线独有请求与重复组，部分勾选时只输出所选请求。对照表 DO-NOT-SHARE.local.json 含真实地址，仅留在自己电脑。时序和行为仍可能识别业务，复制后请检查再发送。工具不会直接调用 AI。

[源码 ZIP](https://github.com/Antarctica-1/TraceLoom/archive/refs/heads/main.zip) · [两分钟试用](docs/try.md) · [Playwright / CI](docs/operations.md) · [匹配评测](docs/coverage.md) · [部分调用栈](docs/partial.md)

[隐私政策](PRIVACY.md) · [贡献指南](CONTRIBUTING.md) · [版本说明](CHANGELOG.md) · [发布检查](docs/release.md)

[历史版本扩展 ZIP · 0.5.0](https://github.com/Antarctica-1/TraceLoom/raw/refs/heads/main/dist/TraceLoom-0.5.0-extension.zip) · [上下文配对实测](docs/context.md) · [查看源码](src/)

**试用**　选择「步骤增加」，严格模式保留 3 个候选。示例只增加了一步，可以点击确认按钮，再筛选「增量推断」核对 3 条结果。真实记录不确定是否有多次新增或替换时，请保留严格模式。

点击「请求乱序」，查看基线第 9 条如何配对到故障第 6 条。录制时，在执行每个操作前点击步骤标记，两次录制按同一顺序操作。无法可靠区分的轮询仍需人工复核。

[中文界面预览](preview.png)

## 0.8.0 快速开始

- **浏览器扩展**　打开 edge://extensions 或 chrome://extensions，启用开发人员模式，选择“加载解压缩的扩展”，指向包含 manifest.json 的 extension 文件夹。重新打开目标页开发者工具，在顶部标签或更多工具里找到 TraceLoom。扩展图标提供操作说明。
- **手动录制**　选择正常基线，开始录制，完成一次操作，待请求结束后结束并导入。接着录制故障，程序应用暂存基线。也能读取 Network 快照，快照可能混有之前的请求。切换项目时点击清空。没有后台持续录制。
- **桌面离线版**　打开 TraceLoom.html 即可试用，不需要扩展和 Node.js。
- **项目适配**　点击导入项目配置，使用 [JSON 示例](examples/project.json) 或含 paths 的 OpenAPI JSON。参见[适配说明](docs/adapters.md)。
- **实验与证据**　查看[评测报告](docs/evaluation.md)、[受控数据](eval/results.md)、[混合实验](eval/mixed-result.json)与[本地集成记录](eval/integration-result.json)。

## 把故障交给同事

打开本地 HTML，在「首次体验」依次定位 503、只选并脱敏、预览工单。可随时收起。点「会话失效与重试」可从头体验，会替换当前数据。

- [团队工单示例](examples/ticket.md) 列出最多五组优先核查项和复测清单，可复制到工单系统。每组显示一条代表请求，× 表示组内数量。请在团队系统内补充负责人、复现条件和复测结论。
- [完整报告示例](examples/diagnosis.md) 包含选中请求的明细和排查提示。阅读视图最多显示 90 个非空内容行，Markdown、复制和下载保留全文。分享前检查全部内容。
- 点击阅读视图中的证据编号可定位原请求。编号按选中请求的时间顺序分配，重新选择或分析后会变化。需要本机追溯时，同一次选择下保存私密对照表，禁止分享该文件。使用CLI 生成工单可执行 `node src/cli.js report examples/baseline.har examples/incident.har --ticket`。

## 先看这次才出现的失败

加载基线后，点「转为失败」筛选此前成功、当前失败的配对。「持续失败」表示两次都失败，「已恢复」表示相反方向的变化。GraphQL 缺少可判读正文时可能标为「结果未明」。未配对和待复核请求不参加这四项统计。结果变化依赖配对是否正确，不能直接推断根因。

按 / 聚焦搜索，输入 5xx 查询服务端错误，Esc 清除筛选。选择重复请求后可在详情中查看同一方法和路由的其他记录。它会重置原筛选和排序，可能包含不同参数或资源，不能据此确定发生了重试。

点右上角「反馈」即可预览四项选择。可离线保存或复制后手动分享。[试用任务与本机汇总方法](docs/feedback.md)

## 大日志和自动检查

单份上限仍为 32 MiB、20,000 条。一次最多绘制 100 行，表头选择、摘要和导出覆盖所有符合条件的页。搜索 `#20000` 可直接定位原始记录。可分别筛选 GraphQL、OPTIONS 和 SSE。OPTIONS 包括普通 OPTIONS 请求，SSE 只识别资源类型或响应 MIME，无法显示逐条事件。

对 /graphql 的 JSON 批量响应，任一子操作存在非空 errors 数组即计一次业务失败。批次不会自动配对到单个操作。没有正文时无法判断业务错误。

```sh
node src/cli.js gate examples/baseline.har examples/incident.har --max-errors 4 --max-slow 3 --max-p95-ms 1120 --max-missing 0 --json
```

示例阈值刚好通过，改成 1119 ms 即超限。失败和变慢是当前记录的绝对数量，默认上限均为 0。P95 为当前全部请求的 95 分位耗时，按 10 ms 取整。仅基线出现的请求计入 missing，后两项默认不设限。退出码 0 表示通过、1 表示超限、2 表示输入或配置错误。将 `--json` 换成 `--summary` 可查看紧凑表格。完整命令和复测方法见[本地开发验证](docs/developer-checks.md)。

## 新版自动化

使用 Node.js 22 或更高版本。运行 `node src/cli.js report examples/baseline.har examples/incident.har` 在标准输出查看摘要。将 report 换为 gate，失败或变慢时退出码为 1，输入错误为 2。npm 包尚未发布。参见 [GitHub Action 示例](README.md#ci)。

## 90 秒复现故障

1. 下载后双击 TraceLoom.html。页面默认载入合成数据，示例不代表真实事故。
2. 点击「失败」。订单路由 R006 三次出现 401，期间刷新路由 R007 返回 503。选择 R007 查看正常时的 200 和当前 503，耗时从 90 增至 1120 ms。等待响应增加 1030 ms。相关性不能证明因果。
3. 点击「只选异常及相邻请求」，再点「预览 AI 摘要」。核对后下载 Markdown，或导出合成 HAR，再从页脚重新验证。单纯筛选不会改变勾选范围。
4. 使用自己的数据时，打开浏览器开发者工具的网络面板，分别录制正常与异常操作。优先选择浏览器自带的脱敏导出。先导入故障日志，再点击「添加基线」。点击请求，在本地查看其原路径。录屏前切换脱敏预览。更换文件或基线会重置选择。
5. 桌面显示时间瀑布，窄屏以耗时数字为主。点击清空后关闭标签页。请自行保管浏览器原始记录。

[Chrome 的导出说明](https://developer.chrome.com/docs/devtools/network/reference/#save-as-har)提到默认排除部分敏感头。TraceLoom 进一步放弃原始文本，以保留状态变化、相对时序与重复关系为目标。若必须检查原文、重放请求或精确分析网络协议，请在受信任环境使用原始记录。

## 开发与自动化

运行单文件无需安装依赖。构建和命令行建议 Node.js 22.14 以上。以下命令在项目根目录执行，输出路径必须尚不存在。

```sh
node build.js
npm test
npm run bench
npm run evaluate
node src/cli.js clean examples/incident.har safe.har
node src/cli.js verify safe.har
node src/cli.js report examples/incident.har review.md examples/baseline.har --config examples/project.json
node src/cli.js gate examples/incident.har gate.md examples/baseline.har
```

clean 生成合成 HAR，report 生成 Markdown，gate 生成同类报告，存在失败或明显变慢时返回 1，适合接入 CI。缺失和新增单独不触发。verify 兼容 0.2 至 0.5 的合成格式。处理成功返回 0，参数、文件、结构错误返回 2。示例 gate 预期返回 1。请在 CI 中只保留复核过的输出，避免上传原始数据。

src/core.js 为比较、投影和校验引擎，src/ui.js 负责交互，src/cli.js 提供文件接口。修改 src 后重新构建。可选集成测试需要 Edge。执行 npm ci --prefix eval --ignore-scripts 后运行 npm run integration 和 node eval/extension.cjs。

## 算法与边界

- 每份 1 至 20000 条请求、最多 32 MiB、跨度不超过 24 小时，输入为 UTF-8 JSON。按起始时间排序。编号仅在同次分析内有效，不同导出间不能直接按编号匹配。
- 同一服务、路径模板、请求方法及操作名分组。先匹配具体路径、查询字段、JSON、表单和 GraphQL 变量，再使用明确标注的路由推断。待复核候选默认不参与基线判断，可在详情中手动确认。加载配置、切换基线或文件将重算并清除手工确认。
- 状态 0、≥400 或 GraphQL 非空错误数组计失败。耗时按 10 ms 取整，未知值 -1 计 0。耗时达到基线的 1.5 倍且增加至少 200 ms 计变慢。P95 使用最近秩法。分段只比较两侧都有的非负值，TLS 不另加。最大分段增幅仅作排查线索。
- 排序和 P95 计算为 O(n log n)，分组匹配平均 O(n)，内存随输入增长。大文件在浏览器主线程处理，可能短暂停顿。桌面端优先。
- [安全边界与验证](SECURITY.md)介绍可分享字段和剩余风险。[样例摘要](examples/diagnosis.md)及[本机测试记录](benchmark.txt)可复核。评测使用合成或本机受控流量。

## 贡献

复现问题请仅使用最小合成样例，注明浏览器与预期结果。新增可导出字段须补充标记清除和结构校验测试。项目采用 MIT 许可。初版设计、代码、测试与说明由 OpenAI Codex 根据用户需求生成。
