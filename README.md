# 模型增强

为 DeepSeek Harness 提供三项模型增强：GPT-6.2 Responses 主会话指令历史兼容、提供方默认推理强度，以及模型卡片上的原生工具路由开关。

## 功能

### GPT-6.2 Responses 指令历史

在已经验证的宿主版本上，GPT-6.2 Responses 主会话使用历史内系统消息更新，保持指令前缀稳定。补丁只处理具有 `sessionId` 且没有 `purpose` 的主会话调用，辅助模型调用继续走原有流程；流式发送时不会改变原有工具追加布局。

该功能仅对 DSH `0.2.2-rc.5`、`0.2.3-alpha.2` 及其构建元数据版本启用。其它版本不安装补丁。Loader 没有公开原始 `prepareCall` 运行时访问口，因此实现沿用 Cordis 原始服务解包和 `loader.patch.method`，宿主内部接口变化时不会自动兼容。

### 提供方默认推理强度

自定义提供方表单在「API 协议」附近显示「默认推理强度」，支持 `off`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max`。选择随提供方的保存或创建提交，写入 `llm-pi-ai.providers.<id>.reasoning`；选择「使用模型默认值」会删除该字段并恢复继承。

并发修改使用设置 revision 检测并重试。该默认值作用于提供方，包括主会话和复用该提供方的辅助调用。

### 模型卡片原生工具路由

模型设置中展开模型卡片，可勾选「启用原生工具路由」。勾选在提供方保存成功后写入 `@dsh-plugin/dsh-dynamic-tools` 的 `responses.overrides`，精确选择优先于 `responses.routes` 通配规则。取消、离页或提供方保存失败不会写入；路由保存失败时可独立重试或放弃。

此开关需要安装并启用 `@dsh-plugin/dsh-dynamic-tools`。Responses 执行器、`additional_tools` 历史记录和配置文件仍由该插件所有，配置路径保持 `<profile>/config/dsh-dynamic-tools/config.json`。配置不可读取时开关禁用并显示提示。

## 安装与构建

需要 Node.js `>=24.9.0` 和 `@dsh-plugin/dsh-loader`。安装本插件及需要的配套插件：

```powershell
dsh plugin --profile <PROFILE> add @dsh-plugin/dsh-loader@next @dsh-plugin/dsh-dynamic-tools@next @dsh-plugin/dsh-llm-enhancement@next
```

本地开发：

```powershell
npm install --ignore-scripts --legacy-peer-deps
npm run typecheck
npm run build
npm test
npm pack --dry-run
```

仓库跟踪 `lib/` 构建产物。修改源码后必须重新构建；以目录链接安装时，重启测试实例后新会话才会加载新的 Host 模块。
