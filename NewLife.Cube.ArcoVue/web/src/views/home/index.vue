<template>
  <div class="home-page">
    <a-spin :loading="loading && !view" style="width: 100%">
      <a-result v-if="error && !view" status="error" :title="t('工作台加载失败')" :subtitle="error">
        <template #extra>
          <a-button type="primary" @click="reload">{{ t('重试') }}</a-button>
        </template>
      </a-result>

      <template v-else>
        <div class="banner">
          <div>
            <h2 class="banner-title">{{ greeting }}，{{ view?.displayName || '-' }}</h2>
            <p class="banner-sub">{{ today }}<span v-if="view?.roleText"> · {{ view.roleText }}</span></p>
          </div>
          <a-space>
            <a-button v-if="!layoutEditing" @click="startLayoutEdit">{{ t('编辑布局') }}</a-button>
            <template v-else>
              <a-button :loading="savingLayout" @click="saveLayoutChanges">{{ t('保存') }}</a-button>
              <a-button :loading="savingLayout" @click="resetLayoutChanges">{{ t('重置') }}</a-button>
              <a-button type="text" @click="cancelLayoutEdit">{{ t('完成') }}</a-button>
            </template>
            <a-button :loading="loading" @click="reload">{{ t('刷新') }}</a-button>
          </a-space>
        </div>

        <a-alert v-if="error" class="banner-alert" type="warning">{{ error }}</a-alert>
        <a-alert v-if="layoutTip" class="banner-alert" type="info">{{ layoutTip }}</a-alert>

        <!-- AI 诊断（E-03）：仅系统管理员可见，SSE 流式报告 -->
        <a-card v-if="aiEnabled" class="diagnose-card" :bordered="false">
          <div class="diagnose-head">
            <div>
              <div class="diagnose-title"><icon-robot class="diagnose-icon" /> {{ t('AI 系统诊断') }}</div>
              <div class="diagnose-desc">{{ t('采集 CPU/内存/进程/24 小时错误数，交给 AI 生成健康度、问题分级与建议。') }}</div>
            </div>
            <a-space>
              <a-button type="primary" :loading="diagnosing" @click="startDiagnose">{{ t('开始诊断') }}</a-button>
              <a-button v-if="diagnoseLog" @click="clearDiagnose">{{ t('清空') }}</a-button>
            </a-space>
          </div>
          <a-alert v-if="diagnoseError" type="error" show-icon :title="diagnoseError" class="diagnose-alert" />
          <div v-if="diagnoseLog" class="diagnose-log">
            <pre>{{ diagnoseLog }}</pre>
          </div>
        </a-card>

        <div v-if="layoutEditing && hiddenWidgets.length" class="hidden-widgets">
          <div class="hidden-title">{{ t('已隐藏的卡片') }}</div>
          <a-space wrap>
            <a-tag v-for="widget in hiddenWidgets" :key="widget.name" class="hidden-tag" @click="restoreWidget(widget.name)">
              {{ widget.title }}{{ t('（点击恢复）') }}
            </a-tag>
          </a-space>
        </div>

        <a-grid v-if="view?.kpis.length" class="kpis" :cols="kpiCols" :col-gap="16" :row-gap="16">
          <a-grid-item v-for="kpi in view.kpis" :key="kpi.name">
            <a-card :class="['kpi', `kpi-${kpi.color}`]" hoverable @click="openKpi(kpi.url)">
              <div class="kpi-top">
                <span class="kpi-label">{{ kpi.label }}</span>
                <span class="kpi-dot" />
              </div>
              <div class="kpi-value">{{ kpi.value }}</div>
              <div v-if="kpi.trend" class="kpi-trend">{{ kpi.trend }}</div>
            </a-card>
          </a-grid-item>
        </a-grid>

        <a-grid v-if="visibleWidgets.length" class="widgets" :cols="12" :col-gap="16" :row-gap="16">
          <a-grid-item
            v-for="widget in visibleWidgets"
            :key="widget.name"
            :span="widgetSpan(widget.cols)"
            :draggable="layoutEditing"
            @dragstart="onDragStart(widget.name)"
            @dragover.prevent
            @drop="onDropOn(widget.name)"
          >
            <a-card :bordered="true" class="widget" :data-widget="widget.name">
              <template #title>
                <div class="widget-header">
                  <span>{{ widget.title }}</span>
                  <a-button v-if="layoutEditing" type="text" size="mini" @click="hideWidget(widget.name)">{{ t('隐藏') }}</a-button>
                </div>
              </template>
              <!-- 监控曲线 -->
              <template v-if="widget.kind === 'monitor'">
                <div v-if="monitorPoints.length" class="monitor">
                  <svg :viewBox="`0 0 ${chart.width} ${chart.height}`" class="monitor-chart" preserveAspectRatio="none">
                    <polyline class="line-cpu" :points="chart.cpuPoints" />
                    <polyline class="line-mem" :points="chart.memPoints" />
                  </svg>
                  <div class="monitor-legend">
                    <span class="legend-cpu">CPU {{ latestMonitor?.cpu ?? 0 }}%</span>
                    <span class="legend-mem">{{ t('内存 {0}%', latestMonitor?.memory ?? 0) }}</span>
                    <span v-if="latestMonitor?.memUsed != null && latestMonitor?.memTotal" class="legend-total">
                      {{ latestMonitor.memUsed }} / {{ latestMonitor.memTotal }} MB
                    </span>
                  </div>
                </div>
                <a-empty v-else :description="t('正在采集监控数据')" />
              </template>

              <!-- 个人信息 -->
              <template v-else-if="widget.kind === 'profile' && widget.profile">
                <div class="profile-head">
                  <a-avatar :size="44" round>{{ widget.profile.initial }}</a-avatar>
                  <div>
                    <div class="profile-name">{{ widget.profile.displayName }}</div>
                    <div class="profile-tags">
                      <a-tag :color="widget.profile.online ? 'green' : 'gray'">
                        {{ widget.profile.online ? t('在线') : t('离线') }}
                      </a-tag>
                      <a-tag v-for="role in widget.profile.roles" :key="role">{{ role }}</a-tag>
                    </div>
                  </div>
                </div>
                <dl class="profile-kv">
                  <template v-for="row in profileRows(widget)" :key="row.label">
                    <dt>{{ row.label }}</dt>
                    <dd>{{ profileText(row.value) }}</dd>
                  </template>
                </dl>
              </template>

              <!-- 快捷入口 -->
              <template v-else-if="widget.kind === 'quickLinks'">
                <div v-if="widget.links?.length" class="links">
                  <router-link v-for="link in widget.links" :key="link.url" :to="link.url" class="link">
                    <component :is="quickIcon(link)" class="link-icon" />
                    <span class="link-text">{{ link.name }}</span>
                  </router-link>
                </div>
                <a-empty v-else :description="t('暂无快捷入口')" />
              </template>

              <!-- 登录与在线 -->
              <template v-else-if="widget.kind === 'loginLog'">
                <div class="loginlog">
                  <section>
                    <h4>{{ t('最近登录') }}</h4>
                    <ul v-if="widget.logins?.length">
                      <li v-for="(item, index) in widget.logins" :key="`login-${index}`">
                        <span>{{ item.title }}</span>
                        <span class="muted">{{ item.subtitle }}</span>
                        <time>{{ item.time }}</time>
                      </li>
                    </ul>
                    <a-empty v-else :description="t('暂无登录记录')" />
                  </section>
                  <section>
                    <h4>{{ t('在线用户') }}</h4>
                    <ul v-if="widget.onlines?.length">
                      <li v-for="(item, index) in widget.onlines" :key="`online-${index}`">
                        <span>{{ item.title }}</span>
                        <span class="muted">{{ item.subtitle }}</span>
                        <time>{{ item.time }}</time>
                      </li>
                    </ul>
                    <a-empty v-else :description="t('暂无在线用户')" />
                  </section>
                </div>
              </template>

              <!-- 键值卡 -->
              <a-descriptions v-else-if="widget.kind === 'kv' && widget.rows?.length" :column="1" size="small" :data="rowData(widget)" />

              <p v-else-if="widget.kind === 'text'" class="text">{{ widget.text }}</p>

              <a-empty v-else :description="t('暂无数据')" />
            </a-card>
          </a-grid-item>
        </a-grid>

        <a-empty v-if="view && !view.hasContent" class="empty" :description="t('暂无工作台数据')" />
      </template>
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue';
import { useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { IconRobot } from '@arco-design/web-vue/es/icon';
import {
  appendMonitorPoint,
  buildMonitorChart,
  buildWorkbenchView,
  buildWidgetLayout,
  createWidgetLayoutLoader,
  createWorkbenchLoader,
  mergeWidgetsWithLayout,
  moveWidget,
  MONITOR_POLL_INTERVAL,
  type MonitorPoint,
  type WidgetLayoutMap,
  type WorkbenchData,
  type WorkbenchLink,
  type WorkbenchWidgetView,
} from '@newlifex/cube';
import api from '@/api';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import { parseSseChunk } from '@/utils/aiChat';
import { resolveIconComponent } from '@/utils/icons';
import { languageHeaders } from '@/utils/language';
import { flattenMenus } from '@/utils/menu';
import { tenantHeaders } from '@/utils/tenant';
import { t } from '@/utils/i18n';

const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();
const loader = createWorkbenchLoader(api);
const layoutLoader = createWidgetLayoutLoader(api);

// ── AI 诊断（E-03） ──
const diagnosing = ref(false);
const diagnoseLog = ref('');
const diagnoseError = ref('');
const aiEnabled = computed(
  () => !!appStore.siteConfig?.features?.ai?.enabled && !!userStore.userInfo?.isSystemAdmin,
);

async function startDiagnose() {
  diagnosing.value = true;
  diagnoseError.value = '';
  diagnoseLog.value = '';
  try {
    const headers: Record<string, string> = { ...languageHeaders(), ...tenantHeaders() };
    const token = api.tokenManager.getToken();
    if (token) headers.Authorization = `bearer ${token}`;
    const resp = await fetch('/api/Admin/Index/AiDiagnose', { headers });
    if (!resp.ok || !resp.body) {
      const text = await resp.text().catch(() => '');
      throw new Error(text || `HTTP ${resp.status}`);
    }
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const parsed = parseSseChunk(buffer, decoder.decode(value, { stream: true }));
      buffer = parsed.buffer;
      for (const event of parsed.events) {
        if (event.type === 'text' && event.content) diagnoseLog.value += event.content;
        else if (event.type === 'error') diagnoseError.value = event.message || t('诊断失败');
      }
    }
    if (!diagnoseLog.value && !diagnoseError.value) diagnoseError.value = t('AI 未返回诊断内容');
  } catch (ex) {
    diagnoseError.value = ex instanceof Error ? ex.message : t('AI 诊断失败');
  } finally {
    diagnosing.value = false;
  }
}

function clearDiagnose() {
  diagnoseLog.value = '';
  diagnoseError.value = '';
}

const raw = ref<WorkbenchData | null>(null);
const loading = ref(false);
const error = ref('');
const monitorPoints = ref<MonitorPoint[]>([]);

// --- 卡片布局：拖动排序 / 隐藏 / 持久化 ---
const layout = ref<WidgetLayoutMap>({});
const visibleWidgets = ref<WorkbenchWidgetView[]>([]);
const hiddenWidgets = ref<WorkbenchWidgetView[]>([]);
const layoutEditing = ref(false);
const savingLayout = ref(false);
const draggingName = ref('');
const layoutTip = ref('');
let timer: ReturnType<typeof setInterval> | null = null;
let polling = false;

const view = computed(() => {
  if (!raw.value) return null;
  // 后端把已隐藏的卡片放在 hiddenWidgets，合并后才能在工作台里恢复
  const hidden = (raw.value as WorkbenchData & { hiddenWidgets?: WorkbenchData['widgets'] }).hiddenWidgets ?? [];
  const data: WorkbenchData = { ...raw.value, widgets: [...(raw.value.widgets ?? []), ...hidden] };
  return buildWorkbenchView(data);
});
const latestMonitor = computed(() => monitorPoints.value[monitorPoints.value.length - 1] ?? null);
const chart = computed(() => buildMonitorChart(monitorPoints.value, 320, 120));
/** KPI 数量不是 4 的整数倍时按 3 列排，避免第二行只剩一两张卡片显得空 */
const kpiCols = computed(() => {
  const count = view.value?.kpis.length ?? 0;
  return count > 4 && count % 4 !== 0
    ? { xs: 1, sm: 2, md: 3, lg: 3 }
    : { xs: 1, sm: 2, md: 4, lg: 4 };
});

/** 窄屏卡片占满一行，中屏两列，宽屏恢复设计稿列宽 */
function widgetSpan(cols: number) {
  return cols <= 4
    ? { xs: 12, sm: 12, md: 12, lg: 6, xl: cols }
    : { xs: 12, sm: 12, md: 12, lg: 12, xl: cols };
}

const today = computed(() =>
  new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }),
);
const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return t('夜深了');
  if (hour < 12) return t('早上好');
  if (hour < 14) return t('中午好');
  if (hour < 18) return t('下午好');
  return t('晚上好');
});

const profileLabels = [t('登录次数'), t('最后登录'), t('登录地址'), t('注册时间')];
function profileRows(widget: WorkbenchWidgetView) {
  return (widget.profile?.rows ?? []).map((row, index) => ({ label: profileLabels[index] || row.key, value: row.text }));
}

/** 空值统一显示为破折号，避免个人信息卡出现半角 "-" */
function profileText(text?: string | null): string {
  const value = (text ?? '').trim();
  return !value || value === '-' ? '—' : value;
}

// ── 快捷入口图标：菜单 icon → 路径语义 → 通用图标 ──
const SEMANTIC_ICON_RULES: Array<[RegExp, string]> = [
  [/tenant/, 'icon-user-group'],
  [/user|account|member/, 'icon-user'],
  [/role|permission|auth/, 'icon-safe'],
  [/menu/, 'icon-menu'],
  [/cron|job|task|schedule/, 'icon-clock-circle'],
  [/file|upload|folder/, 'icon-folder'],
  [/database|xcode|\bdb\b/, 'icon-storage'],
  [/lov|tag/, 'icon-list'],
  [/notify|message|bell/, 'icon-notification'],
  [/log|audit|trace/, 'icon-clock-circle'],
  [/depart|dept|organ/, 'icon-user-group'],
  [/school|student|class|grade/, 'icon-book'],
  [/test/, 'icon-experiment'],
  [/setting|config/, 'icon-settings'],
];

/** 后端菜单常直接存 Element Plus 图标名（User/Avatar/Timer…），先归一化再走统一映射 */
const VENDOR_ICON_ALIASES: Record<string, string> = {
  user: 'icon-user',
  avatar: 'icon-user-group',
  userfilled: 'icon-user-group',
  circleplus: 'icon-plus',
  menu: 'icon-menu',
  operation: 'icon-list',
  timer: 'icon-clock-circle',
  databoard: 'icon-storage',
  dataanalysis: 'icon-bar-chart',
  setting: 'icon-settings',
  tools: 'icon-tool',
  files: 'icon-folder',
  folder: 'icon-folder',
  bell: 'icon-notification',
  message: 'icon-message',
  house: 'icon-home',
  document: 'icon-file',
  lock: 'icon-lock',
};

function normalizeQuickUrl(url?: string): string {
  const text = (url ?? '').trim().replace(/^~+/, '');
  if (!text) return '';
  return (text.startsWith('/') ? text : `/${text}`).replace(/\/+$/, '').toLowerCase();
}

/** 后端图标可能是 "fa-solid fa-user" 这类多 class 字符串，逐个 token 解析 */
function resolveQuickIcon(raw?: string): Component | undefined {
  const text = (raw ?? '').trim().toLowerCase();
  if (!text) return undefined;
  const alias = VENDOR_ICON_ALIASES[text.replace(/[\s_-]+/g, '')];
  if (alias) return resolveIconComponent(alias);
  const parts = text.split(/\s+/).filter(Boolean);
  for (const part of [...parts].reverse()) {
    const icon = resolveIconComponent(part);
    if (icon) return icon;
  }
  return undefined;
}

const menuIcons = computed(() => {
  const map = new Map<string, string>();
  for (const item of flattenMenus(userStore.menus ?? [])) {
    const url = normalizeQuickUrl(item.url);
    if (url && item.icon) map.set(url, item.icon);
  }
  return map;
});

function quickIcon(link: WorkbenchLink): Component {
  const semantic = SEMANTIC_ICON_RULES.find(([pattern]) => pattern.test(normalizeQuickUrl(link.url)))?.[1];
  return (
    resolveQuickIcon(semantic) ??
    resolveQuickIcon(link.icon) ??
    resolveQuickIcon(menuIcons.value.get(normalizeQuickUrl(link.url))) ??
    resolveIconComponent('icon-link')!
  );
}

function rowData(widget: WorkbenchWidgetView) {
  return (widget.rows ?? []).map((row) => ({ label: row.key, value: row.link ? row.link.text : row.text }));
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const result = await loader.load();
    if (result.data) {
      raw.value = result.data;
      if (!layoutEditing.value) {
        layout.value = await layoutLoader.load();
        // 使用合并 hiddenWidgets 后的视图，保证隐藏卡片可在编辑模式下恢复
        applyLayout(view.value?.widgets ?? []);
      }
    } else error.value = result.error || t('工作台加载失败');
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : String(ex);
  } finally {
    loading.value = false;
  }
}

async function pollMonitor(): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    monitorPoints.value = appendMonitorPoint(monitorPoints.value, await loader.pollMonitor());
  } catch {
    // 监控曲线属于增强信息，单次失败不打断工作台主流程
  } finally {
    polling = false;
  }
}

function startPolling(): void {
  if (timer) return;
  void pollMonitor();
  timer = setInterval(() => void pollMonitor(), MONITOR_POLL_INTERVAL);
}

function stopPolling(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

async function reload(): Promise<void> {
  await load();
  if (view.value?.hasChartWidget) startPolling();
  else stopPolling();
  if (error.value) Message.warning(error.value);
}

// --- 卡片布局 ---
function applyLayout(widgets: WorkbenchWidgetView[]): void {
  const merged = mergeWidgetsWithLayout(widgets, layout.value);
  visibleWidgets.value = merged.visible;
  hiddenWidgets.value = merged.hidden;
}

function startLayoutEdit(): void {
  layoutEditing.value = true;
  layoutTip.value = t('拖动卡片调整顺序，点击隐藏图标可隐藏卡片');
}

function cancelLayoutEdit(): void {
  layoutEditing.value = false;
  layoutTip.value = '';
  if (view.value) applyLayout(view.value.widgets);
}

function onDragStart(name: string): void {
  draggingName.value = name;
}

function onDropOn(target: string): void {
  if (!layoutEditing.value || !draggingName.value) return;
  visibleWidgets.value = moveWidget(visibleWidgets.value, draggingName.value, target);
  draggingName.value = '';
}

function hideWidget(name: string): void {
  const index = visibleWidgets.value.findIndex((item) => item.name === name);
  if (index < 0) return;
  const [widget] = visibleWidgets.value.splice(index, 1);
  hiddenWidgets.value.push(widget);
}

function restoreWidget(name: string): void {
  const index = hiddenWidgets.value.findIndex((item) => item.name === name);
  if (index < 0) return;
  const [widget] = hiddenWidgets.value.splice(index, 1);
  visibleWidgets.value.push(widget);
}

async function saveLayoutChanges(): Promise<void> {
  savingLayout.value = true;
  try {
    const map = buildWidgetLayout(visibleWidgets.value, hiddenWidgets.value);
    if (await layoutLoader.save(map)) {
      layout.value = map;
      layoutTip.value = t('布局已保存');
    } else {
      layoutTip.value = t('布局保存失败');
    }
  } finally {
    savingLayout.value = false;
  }
}

async function resetLayoutChanges(): Promise<void> {
  savingLayout.value = true;
  try {
    if (await layoutLoader.reset()) {
      layout.value = {};
      layoutTip.value = t('布局已重置');
      if (view.value) applyLayout(view.value.widgets);
    } else {
      layoutTip.value = t('布局重置失败');
    }
  } finally {
    savingLayout.value = false;
  }
}

function openKpi(url?: string): void {
  if (url) void router.push(url);
}

onMounted(async () => {
  await load();
  if (view.value?.hasChartWidget) startPolling();
});

onBeforeUnmount(stopPolling);
</script>

<style scoped>
.diagnose-card {
  margin-bottom: 16px;
  border: 1px solid var(--color-border-2);
}
.diagnose-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.diagnose-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}
.diagnose-icon {
  color: rgb(var(--primary-6));
}
.diagnose-desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-3);
}
.diagnose-alert {
  margin-top: 12px;
}
.diagnose-log {
  margin-top: 12px;
  max-height: 320px;
  overflow: auto;
  padding: 12px;
  border-radius: 4px;
  background: var(--color-fill-2);
}
.diagnose-log pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.6;
}

.home-page {
  padding: 0 16px 16px;
}

.banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  padding: 18px 20px;
  background: var(--color-bg-2, #fff);
  border: 1px solid var(--color-border-2, #e5e6eb);
  border-radius: 4px;
}

.banner-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.banner-sub {
  margin: 4px 0 0;
  color: var(--color-text-3);
  font-size: 13px;
}

.banner-alert {
  margin-bottom: 16px;
}

.kpis,
.widgets {
  margin-bottom: 16px;
}

.kpi {
  cursor: default;
  position: relative;
  overflow: hidden;
  border: 1px solid var(--color-border-2, #e5e6eb);
}

.kpi::after {
  content: '';
  position: absolute;
  inset-inline-end: -18px;
  inset-block-start: -18px;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: rgba(22, 93, 255, 0.08);
  pointer-events: none;
}

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.kpi-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #165dff;
  box-shadow: 0 0 0 4px rgba(22, 93, 255, 0.12);
}

.kpi-label {
  color: var(--color-text-3);
  font-size: 13px;
}

.kpi-value {
  margin-top: 10px;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.kpi-trend {
  margin-top: 6px;
  font-size: 12px;
  color: var(--color-text-3);
}

.kpi-blue .kpi-dot {
  background: #165dff;
  box-shadow: 0 0 0 4px rgba(22, 93, 255, 0.12);
}

.kpi-green .kpi-dot {
  background: #00b42a;
  box-shadow: 0 0 0 4px rgba(0, 180, 42, 0.12);
}

.kpi-cyan .kpi-dot {
  background: #0fc6c2;
  box-shadow: 0 0 0 4px rgba(15, 198, 194, 0.12);
}

.kpi-orange .kpi-dot {
  background: #ff7d00;
  box-shadow: 0 0 0 4px rgba(255, 125, 0, 0.12);
}

.kpi-red .kpi-dot {
  background: #f53f3f;
  box-shadow: 0 0 0 4px rgba(245, 63, 63, 0.12);
}

.kpi-purple .kpi-dot {
  background: #722ed1;
  box-shadow: 0 0 0 4px rgba(114, 46, 209, 0.12);
}

.kpi-grey .kpi-dot {
  background: #86909c;
  box-shadow: 0 0 0 4px rgba(134, 144, 156, 0.12);
}

.monitor-chart {
  width: 100%;
  height: 120px;
}

.line-cpu,
.line-mem {
  fill: none;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.line-cpu {
  stroke: #165dff;
}

.line-mem {
  stroke: #00b42a;
}

.monitor-legend {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: var(--color-text-3);
}

.legend-cpu::before,
.legend-mem::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  margin-right: 4px;
}

.legend-cpu::before {
  background: #165dff;
}

.legend-mem::before {
  background: #00b42a;
}

.profile-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.profile-name {
  font-weight: 600;
}

.profile-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.profile-kv {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  gap: 8px 12px;
  margin: 0;
  font-size: 13px;
}

.profile-kv dt {
  color: var(--color-text-3);
  line-height: 1.5;
}

.profile-kv dd {
  min-width: 0;
  margin: 0;
  color: var(--color-text-1);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.link {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  padding: 6px 12px;
  border: 1px solid var(--color-border-2);
  border-radius: var(--border-radius-medium, 4px);
  background: var(--color-bg-2);
  color: var(--color-text-2);
  font-size: 13px;
  line-height: 1.35;
  text-decoration: none;
  transition: color 0.2s, border-color 0.2s, background 0.2s;
}

.link:hover {
  color: rgb(var(--primary-6));
  border-color: rgb(var(--primary-3));
  background: var(--color-primary-light-1);
}

.link-icon {
  flex: 0 0 auto;
  font-size: 16px;
}

.link-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 640px) {
  .links {
    grid-template-columns: 1fr;
  }
}

.loginlog {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
}

.loginlog h4 {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--color-text-3);
}

.loginlog ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.loginlog li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  font-size: 13px;
  border-bottom: 1px dashed var(--color-border);
}

.loginlog .muted {
  color: var(--color-text-3);
}

.text {
  margin: 0;
  font-size: 13px;
}

.empty {
  padding: 32px 0;
}

.hidden-widgets {
  margin-bottom: 16px;
}
.hidden-title {
  margin-bottom: 8px;
  color: var(--text-secondary, #666);
  font-size: 13px;
}
.hidden-tag {
  cursor: pointer;
}
.widget-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
