# Cloudflare 自动发布

向 `boardx/dharmagate` 的 `main` 推送会触发 Cloudflare production deployment。GitHub 托管运行器先跑 Web 测试。通过后，生产任务在标签为 `dharmagate-production` 的专用自托管运行器上执行。当前生产 Worker 的旧站兼容包和完整资产配置由原发布环境保管。

## 一次性接入

1. 在有生产部署包及 Wrangler 的发布机器上注册仓库专用自托管运行器，添加 `dharmagate-production` 标签。GitHub 环境 `production` 限定 `main` 分支。仓库公开，生产运行器须专用于受信任的主分支工作流。
2. 在 GitHub 的 `production` 环境中新增 Secret `CLOUDFLARE_API_TOKEN`，并设置变量 `CLOUDFLARE_ACCOUNT_ID`、`DHARMAGATE_RELEASE_SCRIPT`。脚本值填写原发布机器上生产发布入口的绝对路径。凭据和旧站兼容包保存在各自的受保护位置。
3. 发布入口接收检出的仓库根路径及测试通过的 Git SHA 两个参数。它负责用该提交生成完整生产候选，保留现有资源及运行配置，并通过 Wrangler 上传、验证候选及切流。将生产验证结果和回退版本记录到发布端。上传或验证失败时返回非零退出码。GitHub 工作流会把退出状态显示在 Actions 中。
