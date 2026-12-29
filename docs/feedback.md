# TraceLoom 试用与反馈

## 给试用者

用 Edge 打开TraceLoom.html，体验约三分钟。可自由退出，不需要提供任何文件或身份信息。只选下面一项，先独立尝试，再记录实际结果。

1. 会话失效与重试。找出从成功转为失败的请求，指出耗时主要增加在哪个阶段。
2. GraphQL 200 暗错。找出业务错误，并解释为何 HTTP 状态码不足以说明操作成功。
3. 脱敏分享。只选择订单请求，预览摘要，核对是否混入其他路由。无需发出摘要。

点右上角「反馈」，选择任务、完成情况、最主要困难和使用场景，核对预览。可以只保存 JSON 后私下交给组织者。若选择公开提交，请手动复制到 GitHub，账号会公开显示。不要提交真实日志、截图或个人信息。用自己的业务任务试用时只反馈固定选项。

## 给维护者

- 记录大家实际遇到的困难。分开统计演示与个人任务，注明构建版本、招募范围和有效表单数。没有样本时标记尚未收集。
- 征得试用者同意后，每人每次任务只收一份。按版本将 JSON 放在仓库外的专用私有目录。不要把原始回复纳入版本控制。汇总完成后按约定删除。
- 在仓库根目录执行 `node tools/feedback-summary.js "反馈目录路径"`。只读该目录下的普通 .json 文件。格式错误、额外字段和超过 2 KiB 的记录均拒收。退出码 1 表示有拒收或没有有效记录，2 表示目录或命令有误。输出不含文件名。
- 以 segments 下的 demo 和 own-task 分组。完成率为 done / forms，部分完成单列。tasks 给出分任务结果，obstacle 给出主要阻碍。无标识表单无法可靠去重，不能当作独立用户数或验证真实身份。
- 对阻碍较多的任务先用合成数据复现，添加回归测试，再邀请自愿参与的用户复测。公开报告只放获同意的汇总，样本过少时避免细分披露。

## English

Try the built-in session demo, identify the failed request and its slowest change, or locate an application error with HTTP 200. Choose **Feedback**, preview the choices, then save JSON privately or copy it manually. Public GitHub submissions show your account. Never share real logs. Maintainers can run `node tools/feedback-summary.js <folder>` on a separate private folder. Results count submissions, not unique users. Demo and own-task results are separate and self-reported.
