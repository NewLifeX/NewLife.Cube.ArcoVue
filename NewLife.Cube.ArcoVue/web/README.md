# NewLife.Cube.ArcoVue/web

魔方 ArcoVue 皮肤前端，基于 Vue 3 + Arco Design Vue + Vite。

## 开发

```bash
pnpm install
pnpm dev
```

开发服务器默认 http://localhost:5183，`/Admin`、`/Cube`、`/Sso`、`/api` 请求代理到 http://localhost:7116。

## 构建

```bash
pnpm build
```

产物输出到 `../wwwroot`，由 `NewLife.Cube.ArcoVue.csproj` 嵌入 DLL。

## 共享包

默认使用 npm 包 `@newlifex/cube`（精确版本，lockfile 固定）。本地联调：

```bash
# 在 ../NewLife.Cube 中先构建
pnpm --filter @newlifex/cube build

# 在 web 目录链接本地包
pnpm link:local

# 恢复发布版
pnpm unlink:local
```

## 检查

```bash
pnpm test:unit
pnpm build
```
