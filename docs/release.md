# 发布检查

## GitHub

从 0.7.0 起，主分支通过检查后部署 Pages。发布仅由 v 开头的标签触发，标签必须与 package.json、扩展清单一致。仅在主分支检查通过后给同一提交打版本标签，发布文件包含 HTML、扩展 ZIP 和 SHA256SUMS.txt。npm 保留 private 保护，CI 不执行 npm publish。

在独立工作区检出候选提交。核对 package.json、扩展清单和导出文件中的版本，检查 MIT 许可和更新日志。保留已发布版本及摘要。新版本通过测试后再更新公开下载入口。

1. 检查拟提交文件，禁止带上真实 HAR、.env、私有配置和测试依赖目录。运行 node build.js、npm test、npm run evaluate、node tools/preflight.js、node tools/check-pack.js。最后一项仅打包到临时目录，核对文件清单并运行解包后的 CLI。
2. 提交到本人选定仓库后，确认 GitHub Actions 通过。启用 Issues，建议启用私密安全报告。检查 README、隐私政策及支持页在未登录状态可访问。
3. 在 Windows 运行 `pwsh -File tools/package.ps1`。解压新包并以临时浏览器配置复核，按更新日志创建对应版本发布草稿，附离线页面、扩展 ZIP 和 SHA256SUMS.txt。核实散列值和安装步骤后再发布。

## 扩展

- 仅上传根目录为 manifest.json 的扩展 ZIP。商店材料 ZIP 单独解压，按 [文案](../store/listing.md) 填写。不能将源码包、隐私说明和宣传图一并塞进扩展 ZIP。
- 使用最终发布账号及开发者联系信息。隐私 URL 使用公开的 PRIVACY.md 页面，支持 URL 使用实际仓库 Issues 页面。核实账号声明、数据访问与处理范围，检查图标、四张演示截图及两种推广图。
- Chrome 和 Edge 已用独立配置验证未打包扩展，详见 context.md。若版本号已占用，统一更新清单、生成器和版本校验后重新打包。
- 审核通过后记录实际商店链接、版本和安装统计。未发布前不使用已上架徽章。

参考 [Chrome 商店图片规范](https://developer.chrome.com/docs/webstore/images) 和 [Edge 发布流程](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)。
