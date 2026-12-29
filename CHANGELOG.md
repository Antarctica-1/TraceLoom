# 版本记录

## 0.8.0

- Compare two captures by drag and drop, inspect changed outcomes and navigate large traces in pages.
- Use the guided sample, evidence links and masked team tickets. Feedback is optional and stays local.
- Check four CI budgets and generate JSON or a job summary. Compare original captures only.
- 双文件拖放、方向互换、分段耗时和分页浏览。区分新增失败、持续失败、已恢复和证据不足。
- 新增引导演示、团队工单、证据定位和自愿反馈预览。反馈不会自动发送。
- 自动检查支持四项阈值和结构化摘要。禁止跨文件对比脱敏编号，兼容既有脱敏文件校验。

## 0.7.0

- Keep paths in sync with masking, reduce crowded time ticks and show import stages.
- Compare two HAR files from stdout, use the composite Action and verify release tags.
- Add compatibility fixtures and CLI regressions. No npm or store publication.

## 0.6.0

- Search local paths, mask for screenshots, filter resources and compare aligned durations.
- Copy bilingual reports, inspect all incident groups and opt into rounded phase and size details.
- Add OpenAPI server prefixes, Swagger base paths, Playwright markers and secret canary tests.

## 0.5.3 · 开发版

- 增加单次新增调用的上下文推断，默认保持严格模式，确认条件后可手动启用增量推断。
- 新增 [四个开源客户端的 Edge 验证与多种子评测](docs/coverage.md)，保留旧样本与独立对照。

## 0.5.1 · 开发版

- 对调用栈缺失的重复请求，检查操作与来源或父请求是否双向唯一。任何共有线索冲突时放弃自动配对。
- 新增 [Edge 三框架实验](docs/partial.md)、可执行的乱序示例和[试用反馈流程](docs/try.md)。

## 0.5.0

- 引入发起来源、异步栈、父请求关系和手动操作标记。仅对可唯一辨认且有业务依据的重复请求使用上下文自动配对。
- 乱序演示展示基线及故障请求的原始序号。无法确认的请求保留人工复核。
- [Chrome 与 Edge 的本机验证及上下文实验](docs/context.md)。

## 0.4.0

- 使用查询字段、JSON 对象、表单和 GraphQL 变量区分乱序请求。数组和同名参数保留顺序。
- 为重复请求增加次数、失败数、P50 耗时对照。不同标识且无匹配依据的单例也需要复核。
- **隐私变化**　开发者工具现在会在内存中处理可用的普通请求正文。请仅在授权环境使用。
- **配置变化**　默认使用更多查询参数。已有 queryKeys 列表仍覆盖默认策略。验证器兼容 0.2 和 0.3 生成的文件。
- 新增 Fastify、Hono、Vite 本地验证和混合样本新旧算法回归测试。参见[评测报告](docs/evaluation.md)。

## 0.3.0

开发者工具面板、跨环境来源映射、路径模板、GraphQL 业务错误检查和候选人工确认。

## 0.2.0

本地 HAR 对比、重建式脱敏、Markdown 导出、命令行及结构校验。
