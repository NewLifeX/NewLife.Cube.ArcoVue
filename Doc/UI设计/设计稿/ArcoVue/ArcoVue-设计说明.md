# ArcoVue 皮肤设计说明

> 版本：v1.0 | 日期：2026-12-04
> 设计稿：[ArcoVue-设计稿.html](ArcoVue-设计稿.html)
> 依据：`NewLife.Cube/Doc/UI设计/皮肤功能清单.md`（A-01…J-05）、`NewLife.Cube/Doc/UI设计/设计稿/README.md`（九屏基线）
> 现状依据：本仓库 `Doc/功能清单.md`、`Doc/架构设计.md` 与 `NewLife.Cube.ArcoVue/web/src` 代码核对


> **版本更新（2026-12-04）**：仓库已升级 @arco-design/web-vue **2.59.0**、vue **3.5.47**、vue-router **5.6.1**、pinia **4.1.0**、vite **8.4.1**、@vitejs/plugin-vue **6.1.1**、vue-tsc **3.3.14**、TypeScript **5.9.3**、echarts **6.1.0**、vitest **5.1.2**；设计稿 CDN 已同步为 Arco 2.59.0。业务源码零改动，pnpm build 与 110 个单测通过。

> **版本更新（2026-12-20）**：新增第十屏「用户导航」（`#screen-usernav`），完整定义本人账户（资料 / 账号安全 / 我的租户）与系统管理员查看用户（资料详情 / 关联账号 / 令牌 / OAuth 日志 / 操作日志 / 通知记录）两种上下文；同时将 Arco CSS、FontAwesome 字体、ECharts 本地内联，设计稿离线单文件可打开且不发起外部请求。

## 1. 概述与定位

### 1.1 一句话

ArcoVue 是魔方第三代 SPA 皮肤：浅色侧栏、`#165DFF` 主色、2/4px 圆角、14px 字号、紧凑表格；本设计稿把《皮肤功能清单》的九屏基线落成可评审的静态规格，并优先补齐 ArcoVue 当前代码中的能力缺口。

### 1.2 设计稿要解决什么

本稿不是"从零画一套后台"，而是"按共享包已经做到哪一步，皮肤还差哪一步"来出图。共享包 `@newlifex/cube` 已封装认证、字段映射、列表编排、导入导出、工作台、多标签、图表归一化与 11 语词表；设计稿只画皮肤必须自己实现的页面与浏览器能力。

### 1.3 现有缺口（优先于新样式）

下表是编写本稿前对 `web/src` 的核对结果，均可在代码中定位。它们决定了本稿的重点不是"再美化一遍登录页"，而是把缺口画成可实现的交互。

| 编号 | 现状 | 证据（仓库内） | 本稿对应屏 |
| --- | --- | --- | --- |
| F 通知域 | 完全没有通知页面/铃铛/消息中心/SSE | `web/src/views` 无 `notify` 目录；全仓库 `grep /Notify` 0 命中 | 屏 6 通知 |
| H-02 角色权限树 | 无页面 | 无 `PermissionTree` / `SavePermission` 调用 | 屏 8 系统管理 |
| H-05 文件管理 | 无页面 | 无 `/api/Admin/File` 调用；`views` 无文件管理 | 屏 8 系统管理 |
| H-06 系统工具 | 无页面 | 无 Db / XCode / Lov / 作业 / 部件 / 通知发送入口 | 屏 8 系统管理 |
| C-08 删除全部 | 按钮被常量禁用，点击无行为 | `DynamicPage.vue`：`const canDeleteAll = computed(() => false)`；`handleDeleteAll()` 为空占位 | 屏 3 列表页 |
| A-07 SSO 回跳 | 只有去程，没有回跳取令牌 | `login/index.vue` 只拼 `/Sso/Login/{name}?r=…`，未带 `source=front-end`；`onMounted` 没有解析锚点令牌 | 屏 1 登录与账号 |
| B-06 菜单搜索 | 只按 `name` / `displayName` 过滤 | `utils/menu.ts` 的 `filterMenus` 未使用 `pinYin` / `initials`（`MenuItem` 类型已提供这两个字段） | 屏 2 壳层与导航 |

> 说明：`Doc/功能清单.md` 当前把 18 项前端能力标为 ✅，但其条目是"迁移完成"口径，未覆盖上述页面级缺口；C-08、A-07、B-06 则属于"有代码但能力降级"。建议按本稿落地时同步修订清单状态，不要用"迁移完成"代替"功能可用"。

### 1.4 不做什么

- 不新增后端接口；所有交互只使用现有端点（见 §5.6）。
- 不重画共享包已封装的登录状态机、字段判定、列表编排、图表归一化、11 语词表。
- 不覆盖 MVC 专属能力（视图重载、Razor 局部视图、旧端点兼容）。
- 不把设计稿当实现：HTML 里的 `.mock-modal` / `.mock-drawer` 是静态摆放，真实弹层由 Arco 传送到 `body`。

## 2. 技术栈与版本

| 项 | 版本/选择 | 说明 |
| --- | --- | --- |
| Vue | `^3.5.33` | `<script setup>` + TypeScript；组合式 API |
| Arco Design Vue | 仓库锁定 `^2.56.0`；本稿 CDN 固定 `2.56.0` | 设计稿使用真实 `arco-*` 类名；升级前先看 §6.2 |
| Arco 最新版 | 写作时 `2.59` | 2.56 → 2.59 有 minor 变更；本稿不依赖 2.59 才有的 API |
| Pinia | `^3.0.0` | `stores/app.ts`（主题/折叠/站点配置）、`stores/user.ts`（用户/菜单/权限） |
| Vue Router | `^4.5.0` | `createWebHistory`；登录守卫、`Admin/Index → /home` |
| ECharts | `^5.6.0`（本稿 CDN `6.1.0`） | 设计稿用 6.1 渲染静态图；实现按仓库 5.6 接入，配置项兼容 |
| 共享包 | `@newlifex/cube 0.2.0` | 精确版本 + lockfile；认证/字段/列表/工作台/多标签/词表 |
| 图标 | FontAwesome 6.7.2（本稿） | 仅为设计稿可读性；实现用 Arco 图标（`@arco-design/web-vue/es/icon`）或仓库现有映射 |
| 构建 | Vite 6 + vue-tsc | `pnpm build` = `vite build && vue-tsc --noEmit` |

### 2.1 为什么不直接按 2.59 设计

设计稿的职责是"结构与交互可映射"，不是"用最新组件炫技"。2.56 已在仓库 lockfile 中稳定运行，且 `Table` 的 `slotName`、`row-key`、`Modal on-before-ok` 等关键行为在 2.56 上有明确结论（见 `Doc/架构设计.md` §7 设计决策）。若直接按 2.59 的新 API 出图，会让实现要么被迫升级、要么设计与代码对不上。

升级到 2.59 时应单独做一次"组件行为回归"：表格列插槽、`row-key` 类型、Modal 关闭时机、Drawer 的 `footer`、Select 多选标签、Tabs 的 DOM 类名。设计稿只承诺公开类名与语义，不承诺内部 DOM 结构。

## 3. 设计令牌

### 3.1 令牌表（`:root`）

| 类别 | 令牌 | 浅色 | 暗色 | 用途 |
| --- | --- | --- | --- | --- |
| 字体 | `--font-sans` | `"PingFang SC", "Microsoft YaHei", system-ui, …` | 同左 | 中文优先的系统字体栈 |
| 字体 | `--font-mono` | `ui-monospace, Consolas, …` | 同左 | 代码、ID、金额小数 |
| 字号 | `--fs-page-title` | 20px | 20px | 页面标题 |
| 字号 | `--fs-card-title` | 16px | 16px | 卡片标题 |
| 字号 | `--fs-body` | 14px | 14px | 正文与表格 |
| 字号 | `--fs-caption` | 12px | 12px | 辅助说明、标签 |
| 间距 | `--sp-1`…`--sp-6` | 4 / 8 / 12 / 16 / 24 / 32 | 同左 | 布局与组件间距 |
| 圆角 | `--radius-sm` | 2px | 2px | 标签、输入、按钮 |
| 圆角 | `--radius` | 4px | 4px | 卡片、弹层 |
| 圆角 | `--radius-lg` | 8px | 8px | 登录卡、抽屉、模态 |
| 阴影 | `--shadow-card` | none（1px 边框分层） | none | 内容卡 |
| 阴影 | `--shadow-pop` | `0 4px 16px rgba(29,33,41,.12)` | `0 6px 20px rgba(0,0,0,.45)` | 下拉、弹层 |
| 主色 | `--brand` | `#165DFF`（rgb 22,93,255） | 同左 | 主按钮、选中态、链接 |
| 主色 | `--brand-hover` / `--brand-active` | `#4080FF` / `#0E42D2` | 同左 | 悬停 / 按下 |
| 语义 | `--success` | `#00B42A` | 同左 | 成功、已完成、在线 |
| 语义 | `--warning` | `#FF7D00` | 同左 | 待处理、告警、高亮 |
| 语义 | `--danger` | `#F53F3F` | 同左 | 删除、危险区、错误 |
| 语义 | `--info` | `#0FC6C2` | 同左 | 信息、次要曲线 |
| 中性 | `--bg-page` | `#F7F8FA` | `#17171A` | 页面底色 |
| 中性 | `--bg-card` | `#FFFFFF` | `#232324` | 卡片 / 弹层 |
| 中性 | `--bg-side` | `#FFFFFF` | `#232324` | 浅色侧栏 |
| 中性 | `--bg-header` | `#FFFFFF` | `#232324` | 顶栏 / 标签条 |
| 中性 | `--border` | `#E5E6EB` | `#333335` | 细边框 |
| 中性 | `--border-strong` | `#C9CDD4` | `#48484A` | 悬停、拖拽边 |
| 中性 | `--text-1` | `#1D2129` | `rgba(255,255,255,.9)` | 主文 |
| 中性 | `--text-2` | `#4E5969` | `rgba(255,255,255,.7)` | 次文 |
| 中性 | `--text-3` | `#86909C` | `rgba(255,255,255,.5)` | 弱文 / 占位 |
| 中性 | `--text-4` | `#C9CDD4` | `rgba(255,255,255,.3)` | 禁用 / 分隔 |
| 尺寸 | `--header-h` | 60px | 60px | 顶栏 |
| 尺寸 | `--side-w` | 228px | 228px | 侧栏展开 |
| 尺寸 | `--side-w-collapsed` | 48px | 48px | 侧栏折叠轨 |
| 尺寸 | `--tab-h` | 40px | 40px | 多标签条 |
| 尺寸 | `--content-pad` | 16px | 16px | 内容区内边距 |

### 3.2 令牌到 Arco 的映射

设计稿把上述令牌同时映射到 Arco 的语义变量，保证"真实组件"和"自绘结构"是同一套色：

```css
--color-bg-1/2/3/4/5
--color-fill-1/2/3/4
--color-border-1/2/3/4
--color-text-1/2/3/4
--color-menu-light-bg
--border-radius-small/medium/large
--font-size-body-3
```

原则：

1. 不新增平行色彩体系；所有颜色先落到令牌，再由令牌映射到 `--color-*`。
2. 语义色只表达语义，不用于装饰；表格行底色、图标底色用 `color-mix()` 生成 8%–14% 的浅色。
3. 卡片优先"细边框"而非阴影；只有弹层、浮层、模态用 `--shadow-pop`。
4. 暗色由 `[data-theme="dark"]` 驱动自绘部分，`body[arco-theme="dark"]` 驱动 Arco 组件；两处取同一组值。
5. 主字号保持 20 / 16 / 14 / 12 四档；表格与表单控件用 13–14px、标签用 11–12px 做密度微调，不做"越小越紧凑"。

### 3.3 密度与栅格

- 表格：`arco-table-size-small` 的 `arco-table-cell` 为 `6px 12px`，行高约 34–36px；数字列右对齐、表头同列对齐。
- 查询区：1440 下 4 列，≤1240 两列，≤640 单列；超过 8 个条件时折叠，保留"已展开/已收起"状态文案。
- 表单：1440 下两列，宽字段（富文本 / Markdown / Json / 备注）通栏；≤640 单列。
- 面板：1440 下 3 列，≤1240 两列，≤640 单列；卡片之间 12px。
- 2K：内容最大宽 1680px，KPI 4 列、面板 3 列；不把表格拉到 2560 全宽（读表距离过长）。

## 4. 屏说明（十屏）

### 4.1 屏 1：登录与账号（`#screen-login`）

覆盖：A-01 ~ A-08、J-01、J-03。

- 登录卡：密码 / 短信 / 邮箱三种 Tab 由 `LoginConfig.login.*` 控制；图形验证码可点击刷新；租户编码可留空；错误（401）与限流（429）就地提示；记住我、忘记密码、注册、激活入口。
- 品牌区：产品名、四类卖点、版本与版权；文案走词表。
- 下方六张状态卡：MFA（`code=-7` 后 `POST /Mfa/Verify`）、**SSO 回跳（本稿重点）**、OAuth 回跳注册（`GET /Auth/OAuthPendingInfo?token=` 预填）、找回密码两步、账号激活（链接 + 验证码 + 重发）、退出与异常（401/429/网络）。
- SSO 回跳画法：`/Sso/Login/{name}?r={回跳}&source=front-end` → 回跳地址锚点带 `#token=…` → SPA 解析并写 `TokenManager` → `GET /Auth/Info` + `GET /Cube/MenuTree` → 进入 `r`；未绑定则 `/register?category=oauth&token=…`；state 失效回登录并提示。

### 4.2 屏 2：壳层与导航（`#screen-shell`）

覆盖：B-01 ~ B-09、J-02，兼顾 F-01 / I-01 入口。

- 228px 浅色侧栏 + 48px 折叠轨；顶栏 60px；标签条 40px；内容 16px 内边距。
- 菜单：递归分组、当前高亮、图标、`visible` 与权限过滤、`newWindow`；品牌名与租户标签。
- **菜单搜索（B-06 修复）**：同时匹配 `name`、`pinYin`、`initials`；命中分组自动展开；`~` 根菜单作为快捷入口；键盘 ↑↓↵。
- 多标签：工作台不可关；关闭/关闭其它/关闭全部；`sessionStorage` 恢复；当前标签高亮。
- 用户区：头像、昵称、角色、在线、个人资料、安全设置、租户切换（管理后台 / 租户）、退出。
- 主题/布局/语言：浅色/暗色、侧边/顶部/混合、11 语；持久化到 `localStorage`；语言更新 `html lang/dir` 与 `Accept-Language`。
- 通知铃铛（5 条未读）与 AI 助手入口常驻；折叠轨、菜单搜索、用户菜单、主题、铃铛、AI 六个交互拆解卡同屏。

### 4.3 屏 3：列表页（`#screen-list`）

覆盖：C-01 ~ C-12、J-02、J-04。

- 查询区：关键字、枚举多选、数据源单选/多选、LOV、地区级联、日期区间、数值区间、布尔单选；展开 4 个条件并显示"已展开"文案；重置与保存为常用。
- 工具栏：新增、导入、导出（Excel/Csv/Json/Xml/Zip）、刷新、表格/图表切换、列设置、高级（备份/备份导出/还原/清空，仅开发模式 + 系统管理员）、自定义批量按钮；按权限显隐。
- **删除全部（C-08 修复）**：有查询条件时可用；点击弹出二次确认，展示当前条件与影响行数；要求输入"删除全部"确认；请求 `DELETE /{type}?<当前查询参数>`；无条件时按钮禁用并说明"请先设置至少一个查询条件"。
- 表格：订单号链接、客户 Map、状态枚举、金额/折扣右对齐、加急布尔、日期时间、时长、地区、附件、标签多选、评分、颜色、备注省略、操作列固定；横向滚动；统计行与表格同列格式；分页。
- 附加面板：列设置抽屉（显隐/排序/固定/恢复默认/保存）、ECharts 图表视图、加载/空/错误三态、导出与导入结果（成功/失败行）、高级菜单说明。

### 4.4 屏 4：表单与详情（`#screen-form`）

覆盖：D-01 ~ D-06、J-02、J-04。

- 编辑订单：基本信息（订单号只读、客户 Map、状态枚举、加急开关、下单时间、归属销售）+ 金额与时限（金额、折扣错误、LOV 商品、地区级联、时长三段时间）+ 附件与扩展（图片上传预览、文件上传、标签、评分、颜色、图标）+ 内容（备注、富文本、Markdown 双栏、Json 错误）。
- 校验：必填星号、`fieldErrors` 就地标红、只读字段、字段说明、保存失败不关弹窗、未保存离开二次确认。
- 详情预览：只读描述、商品子表、附件下载、审计信息（创建/修改/时间/IP）。
- 单对象配置页（D-06）：5 个单对象（Core / Cube / Star / Sys / XCode）+ 4 个列表型（OAuth 应用、邮件、短信、参数）；`GET /api/Admin/{name}/meta` + `PUT /api/Admin/{name}`。
- 上传限制：图片 5MB、文件 20MB、类型白名单、XSS 清理提示。

### 4.5 屏 5：工作台（`#screen-workbench`）

覆盖：E-01、E-02、E-03、I-01、J-02。

- KPI 4 张：今日订单、待审批、在线用户、系统负载；趋势与说明。
- 卡片：服务器监控曲线（ECharts）、快捷入口、个人信息、登录与在线、系统信息；拖动排序、隐藏/恢复、保存/重置。
- 布局编辑态：虚线卡片、拖拽手柄、隐藏按钮、已隐藏卡片条、保存/重置/完成。
- AI 诊断（E-03）：管理员触发 `GET /api/Admin/Index/AiDiagnose`（SSE），日志展示采集 → 异常 → 报告；报告含健康度、问题分级、建议。
- AI 助手（I-01）：页面上下文、`/Ai/AiChat` SSE 流式消息、工具卡片、快捷指令；右下角悬浮入口。
- 状态：加载骨架 / 空态 / 加载失败重试。

### 4.6 屏 6：通知（`#screen-notify`）

覆盖：F-01 ~ F-04、J-03。

- 铃铛：未读数、最近 5 条、全部已读、查看全部；`GET /Notify/Count` + `GET /Notify/Recent?size=5`。
- 消息中心：分类（全部/系统/审批/告警/业务/关注/设备）、状态（全部/未读/已读/我处理的）、时间区间、关键字；列表含未读点、分类标签、优先级、摘要、时间、处理/标记已读/删除；分页。
- 详情抽屉：标题、分类/优先级/未读、申请人与单据、正文、关联单据、同意/驳回/标记已读/删除。
- 通知偏好：分类 × 渠道矩阵（站内/邮件/短信/钉钉/企微）、免打扰时段、发送频率；`POST /Notify/SavePreferences`。
- 实时流：`POST /Notify/StreamTicket` 取一次性 ticket → `GET /Notify/Stream?ticket=&lastId=`；心跳、事件、断线指数退避、`GET /Notify/Incremental?lastId=` 兜底轮询 60s；页面隐藏暂停。
- 设备：iPhone 已注册 / Pixel 未注册；`RegisterDevice` / `UnregisterDevice`。

### 4.7 屏 7：个人中心与安全（`#screen-account`）

覆盖：G-01、G-02、G-03、J-02。

- 概要：头像、显示名、角色、在线、登录次数、上次登录时间/IP/归属地、注册时间。
- 个人资料：显示名、昵称、邮箱、手机、性别、生日、常驻地区、签名；保存与取消。
- 安全：改密（强度条 + 规则）、邮箱/手机验证与换绑（验证码）、第三方绑定（微信/GitHub 已绑定、钉钉未绑定，解绑二次确认）、MFA（二维码/密钥/验证码/备用码/关闭）、登录设备（当前设备、可疑设备下线）。
- 关闭账号：危险区 + 二次确认（输入账号名、原因、知晓冻结期）。

### 4.8 屏 8：系统管理（`#screen-admin`）

覆盖：H-01 ~ H-07、J-02。

- 角色权限树（H-02）：菜单树 × 6 个权限位（0x01 ~ 0x20），父级半选、数据范围单选；`GET /api/Admin/Role/PermissionTree?roleId=` + `POST /api/Admin/Role/SavePermission`。
- 用户角色分配（H-03）：主角色 + 角色组 + 数据范围；`PUT /api/Admin/User/{id}`。
- 设置中心（H-04）：5 个单对象 + 4 个列表型配置入口；配置页复用 `DynamicPage` configMode。
- 文件管理（H-05）：路径面包屑、上传/新建文件夹/压缩/解压/复制/移动/删除/下载/刷新、剪贴板提示（粘贴/取消）、文件列表（文件夹/PDF/SVG/Zip/Excel）、大小与修改时间；`/api/Admin/File/*`。
- 系统工具（H-06）：数据库、模型、值集、定时作业、工作台部件、通知发送；服务器变量/进程/程序集/在线用户快捷入口。
- 特殊页降级（H-07）：无 `/meta` 或接口型控制器显示"此控制器没有页面元数据"，给出 TraceId、接口列表 `/Cube/Apis`、返回工作台、复制诊断；不白屏、不 404。

### 4.9 屏 9：状态页（`#screen-status`）

覆盖：B-08、J-02、J-03、J-04。

- 403：无权限、目标路径、所需权限位、TraceId、返回工作台/切换账号/申请权限。
- 404：页面不存在、菜单搜索、返回工作台/通知中心。
- 401：登录过期，清会话后跳 `/login?redirect=…`，3 秒自动跳转。
- 429：按 `Retry-After` 倒计时，按钮禁用。
- 加载 / 空 / 错误：骨架、空态、500 + TraceId + 重试/复制诊断。
- 离线 / SSE 断开：自动重连与补拉提示。
- 操作反馈：成功/失败/警告/信息 Toast；焦点态；危险确认。
- 权限位矩阵：0x01 ~ 0x20 的页面表现与接口拦截。

### 4.10 屏 10：用户导航 UserNav（`#screen-usernav`，2026-12-20 增补）

**目标**：在页签条与页面头之间提供一条单行、可横滚、键盘可达的用户导航，覆盖“本人账户”与“系统管理员查看某个用户”两个互斥上下文。

**入口位置与尺寸**

- 入口在默认壳层多标签条（40px）下方 8px、页面标题/主内容卡片上方 12px；与主内容同宽，桌面左右 16px，≤480px 为 8px。不放入顶栏头像菜单，也不占侧栏。
- 单行容器最小高 44px；项最小高 40px，左右内边距 14px（窄屏 12px），项间距 4px；使用本皮肤 4px 圆角 + `--color-border-2` 1px 边框，不吸顶、不覆盖内容。
- 两种上下文互斥：同一时间只显示一条，不叠加两份导航。

**上下文 A：本人账户**

| 项 | 路由 | 显示 / 激活 |
| --- | --- | --- |
| 资料 | `/account/profile` | 始终显示；`/account/profile` 激活 |
| 账号安全 | `/account/security` | 始终显示；`/account/security` 激活 |
| 我的租户 | `/account/tenants` | 仅 `userInfo.enableTenant === true` 时显示；已在 `/account/tenants` 时即使开关短暂为假也保留，避免刷新闪烁 |

**上下文 B：系统管理员查看某个用户**

显示条件：`userInfo.isSystemAdmin === true`（必须严格等于 true；无此字段按无权限），且当前路径属于下列用户相关路径并解析到正整数目标。

| 项 | 链接 | 激活路径 |
| --- | --- | --- |
| 资料详情 | `/Admin/User/Detail?Id={id}` | `/Admin/User/Detail`、`/Admin/User/Edit`（Edit 激活资料） |
| 关联账号 | `/Admin/UserConnect?userId={id}` | `/Admin/UserConnect` |
| 令牌 | `/Admin/UserToken?userId={id}` | `/Admin/UserToken` |
| OAuth 日志 | `/Admin/OAuthLog?userId={id}` | `/Admin/OAuthLog` |
| 操作日志 | `/Admin/Log?userId={id}` | `/Admin/Log` |
| 通知记录 | `/Admin/NotificationRecord?userId={id}&channel=InApp` | `/Admin/NotificationRecord` |

- 目标 id 解析顺序：路由参数（`/Admin/User/Detail/:id`、`/Admin/User/Edit/:id`）→ `userId` → `Id`/`id`（仅 Detail/Edit 接受这一级）。仅接受正整数（`/^[1-9]\d*$/`），0、负数、小数、`abc`、空串一律视为无目标。
- 非系统管理员永远不能通过 `?userId=` 生成指向他人的导航；无关页面不显示。切换只保留目标 id 与目标页固定参数（例如通知的 `channel=InApp`），不继承来源页的筛选、`tenantId` 等无关查询参数，防止跨用户串数据。
- 链接必须是 SPA router link（站内跳转不整页刷新）。刷新当前页后 URL 保留目标 id，导航与高亮保持可用。
- 目标摘要显示“查看用户 · 用户 #1024”：**不为显示姓名调用用户详情接口**，不读取敏感字段，不写 localStorage。若页面已有获准展示的用户名可增强显示，最多 144px、单行省略并保留 `title` 全文；名称缺失、加载失败或目标不存在时一律回退“用户 #{id}”，不阻塞导航。

**状态、溢出与移动端**

- 加载：`userInfo` 未就绪时显示 44px 等高的三格骨架（`aria-busy="true"`），身份就绪后才决定显示本人 / 管理员 / 不显示；高度不变，页面不抖动。
- 无权限、无目标、目标非法、无关页面：整条不渲染且不保留 44px 占位（没有空框）。
- 横向溢出：仅 `.cube-user-nav__track` 设 `overflow-x: auto`、隐藏滚动条、`scroll-padding-inline: 8px`；容器左右渐隐 28px，依据 `has-left` / `has-right` 状态随滚动与 ResizeObserver 切换，端点自动消失，不占布局宽度、不拦截点击。
- 移动端 390：同一单行结构，项高 40px（建议 44px）、左右 12px 内边距；目标摘要最多 132px 并隐藏“查看用户”字样；外层 `min-width: 0; max-width: 100%`，320 宽也可横滚，页面级 `scrollWidth` 必须等于视口宽度。RTL 使用逻辑属性，渐隐镜像。
- 长用户名：摘要 `text-overflow: ellipsis` + `title`，不换行；不因长名字把六项导航挤走。

**键盘与 ARIA**

- `<nav aria-label="用户导航">`（管理员上下文 aria-label 含目标用户 #id）；每项为真实链接，Tab 顺序与视觉顺序一致，Enter 可激活；当前项 `aria-current="page"`；装饰图标 `aria-hidden="true"`。
- `:focus-visible` 2px 外描边 + 2px 偏移（Arco 用 `rgba(var(--primary-6), .38)`），不得移除 outline；hover 仅作辅助，不替代焦点可见。
- 点击区域为整项 40px 高 + 14px 水平内边距，视觉底部指示条只是状态提示，不缩小命中区域。

**主题令牌映射（仅用本皮肤已有令牌）**

| 用途 | 令牌 |
| --- | --- |
| 激活底色 / 文字 / 底部 2px 指示条 | `--color-primary-light-1` / `rgb(var(--primary-6))` |
| 悬停底色 | `--color-fill-2` |
| 容器 / 边框 / 圆角 | `--color-bg-2` / `--color-border-2` / `--border-radius-medium` |
| 文字层级 | `--color-text-1`（激活、目标名）、`--color-text-2`（项）、`--color-text-3`（标签、辅助说明） |
| 骨架 / 焦点 | `--color-fill-3` / `rgba(var(--primary-6), .38)`；`prefers-reduced-motion` 下关闭骨架脉冲 |
| 渐隐 | 由容器底色到 transparent 的渐变，不新增硬编码色值 |

**保留 / 改进 / 新增**

- 保留：`/account/profile`、`/account/security`、`/account/tenants` 三个路由及既有页面能力；顶栏头像下拉中的个人资料 / 安全设置 / 我的租户入口；现有 G-01 / G-02 / G-03 与 401/403/429 处理。
- 改进：把散落在头像下拉里的三项提升为页内一级导航；统一 44px 高、项 40px、8px / 12px 页间距与焦点环；把 hover、激活、焦点、骨架全部映射到既有令牌；移动端只在条内横滚。
- 新增：UserNav 组件及上下文判定（本人 / 管理员 / 不显示）、管理员六项上下文与“用户 #id”摘要、状态矩阵、横滚渐隐、键盘/ARIA 规格，以及离线可打开的设计稿（内联 Arco 2.59.0 CSS、FontAwesome 字体、ECharts 6.1.0，无外链请求）。

**验收点**

1. 1440 与 390 宽度下导航单行显示，页面级无横向溢出；无外部资源请求、无 console error。
2. 本人从资料 → 账号安全 → 我的租户切换，激活态与地址一致；`enableTenant=false` 时不出现我的租户，已在租户页时不闪烁。
3. 系统管理员从 `/Admin/User/Detail?Id=…` 依次进入六个用户页，目标 id 不变、页面加载正常、刷新后仍可用、`/Admin/User/Edit` 激活资料详情。
4. 非系统管理员（含缺少 `isSystemAdmin` 字段）带 `?userId=` 不显示导航；无关页面、无目标、非法目标不渲染且不占高度。
5. Tab 可达、Enter 有效、`aria-current` 正确、`:focus-visible` 可见；390 / 320 宽仅条内横滚，项可点高度 ≥ 40px。

## 5. 落地映射（`web/src` 真实文件）

### 5.1 页面与组件

| 设计屏 | 现有文件 | 需要做什么 |
| --- | --- | --- |
| 登录与账号 | `views/login/index.vue`、`register.vue`、`forgot-password.vue`、`views/activate/index.vue` | A-07：SSO 入口加 `source=front-end`；新增回跳落地处理（解析 `#token`、写 `TokenManager`、拉 Info/MenuTree）；未绑定跳注册并带 token；A-06：注册页读取 `OAuthPendingInfo` 预填；A-05：MFA 弹窗保留 |
| 壳层与导航 | `layouts/default.vue`、`components/MenuTree.vue`、`components/LanguageSwitch.vue`、`utils/menu.ts`、`utils/theme.ts`、`utils/tenant.ts` | B-06：`filterMenus` 增加 `pinYin`/`initials` 匹配；铃铛入口（F-01）；菜单搜索命中分组展开已有，补键盘交互；主题/语言/租户已有，补持久化与状态文案 |
| 列表页 | `views/dynamic/DynamicPage.vue`、`components/SearchBar.vue`、`components/ColumnSetting.vue`、`components/CellValue.vue` | C-08：`canDeleteAll` 改为"有查询条件"判断，`handleDeleteAll` 调 `cubeApi.page.deleteAll(type, params)` + 二次确认；C-04 列设置已有，补固定列与恢复默认；C-12 图表已有，补释放；C-11 统计行已有 |
| 表单与详情 | `views/dynamic/DynamicPage.vue`、`components/FieldInput.vue`、`components/LovSelect.vue`、`components/UploadField.vue`、`components/RichTextField.vue`、`components/JsonField.vue`、`components/IconSelect.vue` | D-06 配置页已有，补 Tab 入口与保存反馈；D-04 必填/fieldErrors 已有，补未保存确认；D-05 上传限制提示；D-03 宽字段与 Markdown 双栏 |
| 工作台 | `views/home/index.vue`、`components/AiAssistant.vue`、`utils/aiChat.ts`、`utils/aiContext.ts`、`utils/aiFormBridge.ts` | E-01/E-02 已有，补拖拽视觉与隐藏恢复；E-03 AI 诊断新增调用 `/api/Admin/Index/AiDiagnose`（SSE）；I-01 已有，补页面上下文 |
| 通知 | **新增** `views/notify/index.vue`、`components/NotifyBell.vue`、`utils/notifyStream.ts` | F-01 ~ F-04；建议用 `cubeApi.client` 封装 `/Notify/*`，不要改共享包；SSE 用一次性 ticket；轮询兜底 |
| 个人中心 | `views/account/profile.vue`、`views/account/security.vue` | G-01 资料已有，补角色/在线/登录次数/IP/注册时间；G-02 已有改密/验证/MFA，补第三方解绑与设备下线；G-03 关闭账号 |
| 系统管理 | **新增** `views/admin/permission.vue`、`views/admin/files.vue`、`views/admin/tools.vue`（或 `dynamic` preset） | H-02 权限树、H-05 文件管理、H-06 工具入口、H-07 降级；H-03 用户角色分配可在用户编辑弹窗内做 |
| 状态页 | `views/error/403.vue`、`views/error/404.vue`、`router/index.ts`、`main.ts` | B-08 已有 403/404，补 401/429 与加载/空/错误组件；`cube:unauthorized` 已统一跳登录 |

### 5.2 路由

| 路由 | 状态 | 说明 |
| --- | --- | --- |
| `/login` | 已有 | 增加 SSO 回跳参数处理（或在 `onMounted` 解析 `location.hash`） |
| `/register` | 已有 | 接收 `category=oauth&token=…`，预填 |
| `/forgot-password`、`/activate` | 已有 | 保持 |
| `/home`、`/account/profile`、`/account/security` | 已有 | 保持 |
| `/:type+` → `DynamicPage` | 已有 | 实体页与配置页统一入口 |
| `/notify` | **新增** | 消息中心；菜单「通知中心」指向 |
| `/admin/permission` | **新增** | 角色权限树（或做成 `/Admin/Role` 的自定义页 preset） |
| `/admin/files` | **新增** | 文件管理；受 `CubeSetting.EnableFileManager` 控制 |
| `/sso-callback`（可选） | **新增** | 若不想污染 `/login`，单独做回跳落地页；只解析 `#token` 后 `replace` 到 `r` |

### 5.3 Store / 工具

| 文件 | 现状 | 设计稿要求 |
| --- | --- | --- |
| `stores/app.ts` | 折叠、暗色、站点配置 | 补布局（侧边/顶部/混合）与主题持久化；铃铛未读数可放这里或独立 notify store |
| `stores/user.ts` | `createPiniaAuthStore` | 不改；SSO 回跳后调用其 refresh/info 方法 |
| `utils/menu.ts` | 名称过滤、面包屑、图标映射 | B-06 增加拼音/首字母；保留祖先链与分组展开 |
| `utils/theme.ts` | `localStorage` + `body[arco-theme]` | 保持；设计稿同步 `html[data-theme]` 供自绘部分使用 |
| `utils/prefs.ts` | 列偏好等 | 列设置持久化；设计与 `POST /Cube/SaveLayout` 的服务端同步区分 |
| `utils/redirect.ts` | 登录回跳安全校验 | 保持；SSO 的 `r` 也要走同一校验 |
| `utils/tenant.ts` | `X-Tenant` | 保持；切换租户后刷新菜单与工作台 |
| `utils/language.ts` | `Accept-Language` | 保持；切换后刷新元数据 |
| `utils/aiChat.ts` | SSE 对话 | 复用其 SSE 解析思路到通知流；不要复制两份实现 |

### 5.4 样式

- 新增 `web/src/styles/tokens.css`（或 `App.vue` 全局样式）承载 §3 令牌与 `body[arco-theme=dark]` 覆盖；不要在页面里散落十六进制色。
- 组件样式优先用 Arco 的 `:deep(.arco-*)` 做局部覆盖；全局只改令牌与密度（`--border-radius-*`、表格 cell padding）。
- 图标：设计稿用 FontAwesome 仅为可读性；实现用 `components/MenuTree.vue` 的 `resolveMenuIcon` 或 Arco 图标，避免新增 FA 依赖。

### 5.5 共享包边界

不要为了通知/文件/权限树去改 `@newlifex/cube`。这三块共享包未封装，属于皮肤职责：

- 通知：`/Notify/*` 全部是普通 REST + 一条 SSE；用 `cubeApi.client` 或项目请求层即可。
- 文件：`/api/Admin/File/*` 是 Admin 控制器，返回 HTML/JSON/文件流；按现有 `ApiError` 处理。
- 权限树：`/api/Admin/Role/PermissionTree` 与 `SavePermission` 是 Role 控制器扩展；不要把它塞进 `PageLogic`。

### 5.6 本稿使用的端点（均为现有）

| 分组 | 端点 |
| --- | --- |
| 认证 | `GET /Auth/LoginConfig`、`GET /Auth/Challenge`、`POST /Auth/Login`、`GET /Auth/Captcha`、`POST /Auth/SendCode`、`POST /Auth/ResetPassword`、`GET/POST /Auth/Activate`、`POST /Auth/SendActivateCode`、`GET /Auth/OAuthPendingInfo`、`POST /Auth/Register`、`GET /Auth/Info`、`POST /Auth/Logout`、`POST /Auth/SwitchTenant`、`POST /Mfa/Verify`、`POST /Admin/User/ChangePassword`、`GET /Admin/User/Binds` |
| SSO | `GET /Sso/Login/{name}`、`GET /Sso/LoginInfo/{id}`、`GET /Sso/Bind/{name}`、`GET /Sso/UnBind/{name}` |
| 公共 | `GET /Cube/Site`、`GET /Cube/MenuTree`、`GET /Cube/Image`、`GET /Cube/File`、`GET /Cube/Apis`、`POST /Cube/SaveLayout` |
| 实体页 | `GET /{type}/meta`、`GET /{type}`、`GET /{type}/{id}`、`POST /{type}`、`PUT /{type}/{id}`、`DELETE /{type}?ids=`、`DELETE /{type}?<条件>`、`GET /{type}/charts`、`GET /{type}/export?format=`、`POST /{type}/import`、`POST /{type}/attachments` |
| 通知 | `GET /Notify/Count`、`GET /Notify/Recent`、`GET /Notify/List`、`GET /Notify/Detail`、`POST /Notify/Read`、`POST /Notify/ReadAll`、`POST /Notify/Handle`、`POST /Notify/Delete`、`GET /Notify/Incremental`、`POST /Notify/StreamTicket`、`GET /Notify/Stream`、`GET /Notify/Preferences`、`POST /Notify/SavePreferences`、`POST /Notify/RegisterDevice`、`POST /Notify/UnregisterDevice` |
| 系统 | `GET /api/Admin/Index/Dashboard`、`GET /api/Admin/Index/MonitorData`、`GET /api/Admin/Index/GetWidgetLayout`、`POST SaveWidgetLayout`、`POST ResetWidgetLayout`、`GET /api/Admin/Index/AiDiagnose`、`GET /api/Admin/Role/PermissionTree`、`POST /api/Admin/Role/SavePermission`、`PUT /api/Admin/User/{id}`、`GET/POST /api/Admin/File/*`、`/api/Admin/Core`、`Cube`、`Star`、`Sys`、`XCode`、`GET /api/Admin/Index/ServerVarList`、`ProcessList`、`AssemblyList` |
| AI | `/Ai/AiChat`、`/Ai/OperationResult` |

## 6. 迁移与风险

### 6.1 主题与暗色

- **双开关**：设计稿用 `html[data-theme=dark]` 控制自绘结构，用 `body[arco-theme=dark]` 控制 Arco 组件；实现时必须同时设置，否则会出现"卡片黑了、组件还是白的"。
- **令牌同源**：不要在两个选择器里各写一套十六进制；暗色只覆盖令牌值，Arco 的 `--color-*` 映射自动跟随。
- **图表重绘**：ECharts 在主题切换后要 `dispose()` 再 `init()`，否则坐标轴/文字仍是旧色；设计稿的 `refreshCharts()` 就是这个策略。
- **对比度**：暗色下 `--text-3` 为 50% 白，只用于辅助信息；表单标签、表格正文必须用 `--text-1/2`。
- **风险**：设计稿大量使用 `color-mix()` 生成浅色底，要求 Chrome 111+ / 现代 WebView；若目标环境更老，改为预计算的 `*-light` 色值。

### 6.2 Arco 2.56 → 2.59

- 本稿固定 2.56.0 CDN；仓库 lockfile 也是 `^2.56.0`。升级 2.59 时先跑 `pnpm build` + 单元/E2E，重点回归：`Table` 的 `slotName` 与 `row-key`、`Modal` 的 `on-before-ok`、`Drawer` 的 `footer`、`Select` 多选标签、`Tabs` 的 DOM 类名、`Menu` 折叠态。
- 设计稿只依赖公开类名（`arco-layout` / `arco-menu` / `arco-table` / `arco-form` / `arco-modal` / `arco-drawer` / `arco-card`）与 CSS 变量，不依赖内部结构；但静态页里的 `mock-*` 覆盖不能直接搬进生产，否则会和组件内部样式打架。
- **风险**：2.59 若改变 `--color-*` 默认值或表格 cell padding，设计稿的密度会漂移；升级时以本稿令牌表为准，不让组件默认值"悄悄接管"。

### 6.3 布局与响应式

- 设计稿的 `.stage` 用 `overflow: hidden` 仅为了把 2560/390 的演示收在画布里；生产环境**不要**在 `.app-content` 上用 `overflow: hidden` 裁掉弹层。真实弹层用 Arco 的传送（Teleport）到 `body`，列表横向滚动只包表格容器。
- 表格横向滚动：`table-layout: auto` + `min-width` 只加在订单表（`table-wide`）；文件表、权限表、详情子表不要共享同一个 `min-width`，否则列会被裁掉（本稿调试中踩过）。
- 移动端：≤992px 侧栏应收为 `layouts/default.vue` 已有的 `a-drawer`；设计稿在 1440 展示 48px 折叠轨，≤992 直接隐藏轨道，由顶栏汉堡打开抽屉，与实现一致。
- 390px 的操作列收敛为"更多（⋯）"；桌面保留"详情/编辑/删除"。
- 2K：内容最大宽 1680px，居中；表格不强行铺满 2560。

### 6.4 业务与安全

- **删除全部**：只允许在有查询条件时可用；前端确认框展示条件与行数，后端仍会校验条件为空则拒绝。绝不能在前端拼 `base64` 条件或"无条件删全表"。
- **SSO 令牌**：回跳令牌在 URL 锚点（`#token`），不会发给服务端；SPA 读取后立即 `history.replaceState` 清掉，再写 `TokenManager`；不要打日志、不要放 localStorage 之外的持久层。
- **OAuth 未绑定**：带 token 跳注册页，注册成功后用 `category=oauth` 绑定；token 过期回登录并提示。
- **通知 SSE**：`EventSource` 不能带 `Authorization`，所以先 `POST /Notify/StreamTicket` 换一次性 ticket；ticket 60 秒有效、只用于本次连接；页面卸载/切换账号时 `close()`；断线指数退避，恢复可见立即补拉。
- **文件管理**：路径参数由后端 `FileController` 约束在根目录内；前端只传相对路径，不做字符串拼接越权；删除/压缩/解压/移动均二次确认或操作结果提示。
- **权限树**：`PermissionTree` 一次返回整棵菜单树；保存时提交角色 + 菜单权限位；父级勾选联动子级、半选态必须与后端一致；大菜单量时避免每次勾选都请求。
- **AI 诊断**：仅系统管理员可见；SSE 报告不落库；失败时降级为普通错误提示，不阻塞工作台。
- **XSS**：富文本/Markdown/Json 渲染前清理；设计稿的 `contenteditable` 只是静态示意。

### 6.5 取舍记录（自主决策）

| 取舍 | 选择 | 理由 |
| --- | --- | --- |
| 设计稿尺寸 | 1440 基准 + 2560/390 示意 | 与 README 九屏基线一致；2560 用横向滚动展示，不压缩字号 |
| 舞台裁切 | `.stage { overflow: hidden }` | 防止演示内容撑破页面；生产按 §6.3 调整 |
| 弹层呈现 | `.mock-modal` / `.mock-drawer` 静态摆放 | 设计稿要同屏评审多个状态，不能互相遮挡；实现用 Arco 传送 |
| 图标 | FontAwesome（设计稿） | 跨皮肤识别度高；实现用 Arco 图标，避免新增依赖 |
| 权限树 | 表格（菜单 × 权限位） | 比 Tree 组件更适合横向对比 6 个权限位；与 Cube MVC 习惯一致 |
| 菜单搜索 | name + pinYin + initials | `MenuItem` 类型已提供后两者，后端已计算，前端不用引拼音库 |
| 删除全部 | 条件展示 + 输入"删除全部"确认 | 危险操作要可复核；仅禁用按钮不足以防止误操作 |
| 移动端操作列 | 收敛为"⋯" | 390px 下横向空间不足；桌面保留完整操作 |
| Arco 版本 | 2.56.0（不追 2.59） | 仓库 lockfile 与现有实现稳定；升级单独回归 |
| 跨仓库文档 | 纯文本路径，不做相对链接 | 设计说明在 ArcoVue 仓库，共享规范在 NewLife.Cube 仓库，相对链接会失效 |

## 7. 验收清单

### 7.1 设计稿静态检查

- [x] 单文件、UTF-8 无 BOM、`lang="zh-CN"`、`meta description`、标题"ArcoVue 皮肤设计稿 - 魔方"。
- [x] `<section class="screen">` 10 个、`</section>` 10 个；10 个 id：`screen-login|shell|list|form|workbench|notify|account|admin|status|usernav`。
- [x] `.spec-bar` 10 个，每屏含功能编号 + 标题 + 用途。
- [x] 无重复 id；无 `lorem` / `TODO` / 占位文本；真实中文数据。
- [x] 顶部工具条：10 屏切换 + 明暗 + 宽度 1440/2560/390；切屏同步 `#screen-*`；刷新按 hash 恢复。
- [x] `:root` 令牌逐项注释；`[data-theme=dark]` / `body[arco-theme=dark]` 覆盖。
- [x] 真实 Arco 类名：`arco-layout`、`arco-menu`、`arco-table`、`arco-form`、`arco-modal`、`arco-drawer`、`arco-card`；注释标注 `[编号]`。
- [x] SPA 专属：多标签、侧栏折叠、菜单搜索（拼音/首字母）、面包屑、表格/图表、列设置抽屉、主题/语言、租户切换、AI 助手/诊断。
- [x] 重点补齐：删除全部可用、SSO 回跳取令牌、OAuth 回跳注册、通知铃铛/消息中心/SSE、角色权限树/文件管理/系统工具、搜索多选/LOV/地区/折叠。
- [x] 危险操作二次确认（删除全部、解绑、关闭账号）；`aria-label`；`:focus-visible`。
- [x] 响应式：≤992px 抽屉侧栏/单列/表格横滚；1440 与 2560 不畸形。

### 7.2 浏览器抽检（编写本稿时已执行）

| 项 | 方法 | 结果 |
| --- | --- | --- |
| 1440 宽 | 无头 Chrome，逐屏切 `#screen-*` | `documentElement` 无横向溢出；表格仅在自己的滚动容器内横向滚动 |
| 390 宽 | 无头 Chrome，宽度按钮切 390 | 无横向溢出；单列、操作列收敛为"⋯" |
| 控制台 | `Runtime.consoleAPICalled` / `exceptionThrown` / `Log.entryAdded` | 0 error / 0 exception |
| 图表 | 列表页、工作台各 1 个 ECharts canvas | 正常渲染；CDN 不可用时保留内联 SVG |
| 暗色 | 切暗色后核对登录/壳层/列表/通知/系统管理 | 令牌与 Arco 组件同源；无明显低对比 |
| hash | 点击 10 屏按钮后刷新 | 恢复对应屏；非法 hash 回登录屏 |
| 用户导航（2026-12-20） | 离线 `file://` 打开 `#screen-usernav`，1440 / 390 切换本人账户 / 管理员上下文 | 10 屏、10 个切换按钮；无 console error、无页面级横向溢出；上下文切换与 `aria-current` 正常；0 个外链 `src`/`href`；HTML 内 0 个重复 id |

### 7.3 实现验收（落地后逐项勾）

- [ ] A-07：登录页 SSO 入口带 `source=front-end`；回跳解析 `#token`；已绑定直接进工作台；未绑定进注册预填；state 失效提示。
- [ ] B-06：菜单搜索匹配 `name` / `pinYin` / `initials`；命中分组展开；`~` 快捷入口。
- [ ] C-08：有查询条件时"删除全部"可用；确认框展示条件与行数；请求带当前查询参数；无条件时禁用且后端拒绝。
- [ ] C-04 / C-11 / C-12：列设置持久化、统计行格式、图表切换与释放。
- [ ] D-06：设置中心 5 个单对象 + 4 个列表型配置可读写。
- [ ] F-01 ~ F-04：铃铛、消息中心、偏好、SSE + 轮询兜底、设备注册/注销。
- [ ] G-03：MFA 开启/关闭/备用码；关闭账号二次确认。
- [ ] H-02：权限树父子联动、半选、数据范围、保存。
- [ ] H-05：文件浏览/上传/下载/压缩/解压/复制/粘贴/移动/删除。
- [ ] H-06：六个系统工具入口可达。
- [ ] H-07：无 `/meta` 控制器显示说明页，不白屏、不 404。
- [ ] J-02 / J-03：401/403/429 分流、令牌只走 Authorization、SSE 一次性 ticket。
- [ ] 构建：`pnpm build`（含 `vue-tsc --noEmit`）通过；相关单测/E2E 通过。
- [ ] 文档：`Doc/功能清单.md` 增加 F / H-02 / H-05 / H-06 条目，并修正 C-08 / A-07 / B-06 状态；`Doc/架构设计.md` 补通知流、SSO 回跳、文件管理路由。

### 7.4 评审建议

1. 先评审屏 1（SSO 回跳）与屏 6（通知域），这两块是"没有就不可用"的缺口。
2. 再评审屏 3（删除全部）与屏 8（权限树/文件管理），确认危险操作与权限边界。
3. 最后统一样式：令牌、表格密度、暗色、390 操作列。

---

（完）
