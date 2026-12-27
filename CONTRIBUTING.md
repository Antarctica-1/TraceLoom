# 参与 TraceLoom

请使用虚构域名和数据，不上传原始 HAR、客户信息、Cookie 或密钥。注明版本、平台、预期配对、实际配对和判定依据。

在 Node.js 22.14 以上环境从 src 修改源码，运行 node build.js、npm test 和 npm run evaluate。生成的 HTML 及 extension/panel 文件和源码一起提交。新增规则应提供正例、拒绝用例与隐私标记测试。保留历史基线和既有评测种子，新增样本独立列出。

浏览器验证需要 Edge 和 eval 下的独立依赖，详见[评测说明](docs/evaluation.md)。扩展不应引入远程代码、后台采集或与用户操作无关的权限。
