# TraceLoom · 离线网络故障工作台

[两分钟试用](docs/try.md) · [English](docs/en.md) · [维护计划](docs/roadmap.md) · [反馈问题](https://github.com/Antarctica-1/TraceLoom/issues/new/choose)

开发版 **0.5.3** 支持[增量推断与严格模式](docs/coverage.md)和[部分调用栈缺失时的匹配](docs/partial.md)。[下载源码 ZIP](https://github.com/Antarctica-1/TraceLoom/archive/refs/heads/main.zip)，解压后打开 TraceLoom.html，或在根目录运行 `npm run demo` 查看可执行示例。下方扩展下载仍是 0.5.0。

把两次浏览器操作的 HAR 日志对齐，找出失败请求与耗时回退，再生成适合人工复核的最小故障记录。适用于开发者提 issue、客服向研发交接、学生向助教或 AI 咨询。无需账号、服务器或模型密钥。

[隐私政策](PRIVACY.md) · [贡献指南](CONTRIBUTING.md) · [版本说明](CHANGELOG.md) · [发布检查](docs/release.md)

[下载扩展 ZIP](https://github.com/Antarctica-1/TraceLoom/raw/refs/heads/main/dist/TraceLoom-0.5.0-extension.zip) · [上下文配对实测](docs/context.md) · [查看源码](src/)

**开发版试用**　选择「增量演示」，严格模式保留 3 个候选。示例只增加了一步，可以点击确认按钮，再筛选「增量推断」核对 3 条结果。真实记录不确定是否有多次新增或替换时，请保留严格模式。

点击「乱序演示」，查看基线第 9 条如何配对到故障第 6 条。录制时，在执行每个操作前点击步骤标记，两次录制按同一顺序操作。无法可靠区分的轮询仍需人工复核。

![合成演示](preview.png)

## 0.5.0 快速开始

- **浏览器扩展**　打开 edge://extensions 或 chrome://extensions，启用开发人员模式，选择“加载解压缩的扩展”，指向包含 manifest.json 的 extension 文件夹。重新打开目标页开发者工具，在顶部标签或更多工具里找到 TraceLoom。扩展图标提供操作说明。
- **手动录制**　选择正常基线，开始录制，完成一次操作，待请求结束后结束并导入。接着录制故障，程序应用暂存基线。也能读取 Network 快照，快照可能混有之前的请求。切换项目时点击清空。没有后台持续录制。
- **桌面离线版**　打开 TraceLoom.html 即可试用，不需要扩展和 Node.js。
- **项目适配**　点击导入项目配置，使用 [JSON 示例](examples/project.json) 或含 paths 的 OpenAPI JSON。参见[适配说明](docs/adapters.md)。
- **实验与证据**　查看[评测报告](docs/evaluation.md)、[受控数据](eval/results.md)、[混合实验](eval/mixed-result.json)与[本地集成记录](eval/integration-result.json)。

## 90 秒复现故障

1. 下载后双击 TraceLoom.html。页面默认载入合成数据，示例不代表真实事故。
2. 点击「失败」。订单路由 R006 三次出现 401，期间刷新路由 R007 返回 503。选择 R007 查看正常时的 200 和当前 503，耗时从 90 增至 1120 ms。等待响应增加 1030 ms。相关性不能证明因果。
3. 点击「只选异常及前后各一条」，再点「预览故障摘要」。核对后下载 Markdown，或导出合成 HAR，再从页脚重新验证。单纯筛选不会改变勾选范围。
4. 使用自己的数据时，打开浏览器开发者工具的网络面板，分别录制正常与异常操作。优先选择浏览器自带的脱敏导出。先导入故障日志，再点击「添加基线」。点击请求，在本地查看其原路径。录屏前关闭路径窗口。更换文件或基线会重置选择。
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
