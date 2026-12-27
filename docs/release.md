# 0.5.0 发布准备

## GitHub

建议仓库名 TraceLoom。简介可用 “Offline HAR comparison and privacy-aware incident reports for browser DevTools.” 主题可选 har、devtools、privacy、graphql、web-performance。源代码附 MIT 许可。首发前确认所用账号、仓库名、作者信息及联系方式。保留计分起始数据与首次公开链接。

1. 检查拟提交文件，禁止带上真实 HAR、.env、私有配置和测试依赖目录。运行 node build.js、npm test、npm run evaluate、node tools/preflight.js。
2. 提交到本人选定仓库后，确认 GitHub Actions 通过。启用 Issues，建议启用私密安全报告。检查 README、隐私政策及支持页在未登录状态可访问。
3. 创建 v0.5.0 发布草稿，用 CHANGELOG.md 的对应版本内容，附离线页面、扩展 ZIP 和 SHA256SUMS.txt。实际发布由维护者决定。

## 扩展

- 仅上传根目录为 manifest.json 的扩展 ZIP。商店材料 ZIP 单独解压，按 [文案](../store/listing.md) 填写。不能将源码包、隐私说明和宣传图一并塞进扩展 ZIP。
- 使用最终发布账号及开发者联系信息。隐私 URL 使用公开的 PRIVACY.md 页面，支持 URL 使用实际仓库 Issues 页面。核实账号声明、数据访问与处理范围，检查图标、三张演示截图及两种推广图。
- Chrome 和 Edge 已用独立配置验证未打包扩展，详见 context.md。若版本号已占用，统一更新清单、生成器和版本校验后重新打包。
- 审核通过后记录实际商店链接、版本和安装统计。未发布前不使用已上架徽章。

参考 [Chrome 商店图片规范](https://developer.chrome.com/docs/webstore/images) 和 [Edge 发布流程](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)。
