<template>
  <div class="dynamic-page">
    <a-spin v-if="initializing" class="page-loading" :tip="t('页面加载中...')" />

    <!-- 元数据不可用：友好降级，避免白屏（H-07） -->
    <a-result v-else-if="metaError" status="warning" :title="t('页面暂不支持')" :subtitle="metaError">
      <template #extra>
        <a-space wrap>
          <a-button type="primary" @click="loadMeta">{{ t('重新加载') }}</a-button>
          <a-button @click="router.push('/home')">{{ t('返回工作台') }}</a-button>
          <a-button @click="openApiList">{{ t('查看接口清单') }}</a-button>
          <a-button @click="copyDiagnostics">{{ diagnosticsCopied ? t('已复制') : t('复制诊断信息') }}</a-button>
        </a-space>
      </template>
      <a-descriptions :column="1" size="small" bordered class="diagnostics">
        <a-descriptions-item :label="t('页面路径')">{{ typePath }}</a-descriptions-item>
        <a-descriptions-item :label="t('说明')">
          {{ t('该页面可能由接口型控制器提供（无列表/表单元数据），或当前后端版本未开放 `/meta`。可从“查看接口清单”确认可用端点。') }}
        </a-descriptions-item>
        <a-descriptions-item :label="t('追踪编号')">{{ traceId }}</a-descriptions-item>
      </a-descriptions>
    </a-result>

    <template v-else>
      <!-- 自定义页面（M3：meta.ui.view 注册的渲染器） -->
      <component :is="customPage" v-if="customPage" />

      <!-- 配置页：ConfigController，无列表，仅字段表单 -->
      <a-card v-else-if="configMode" :title="configTitle" class="config-card">
        <a-alert v-if="configError" type="error" :title="configError" show-icon class="page-alert" />
        <a-spin :loading="configLoading" style="width: 100%">
          <a-form :model="configData" layout="vertical">
            <a-row :gutter="16">
              <a-col v-for="field in configFields" :key="field.name" :xs="24" :sm="isWideField(field) ? 24 : 12">
                <a-form-item :label="field.displayName || field.name" :help="hintOf(field)">
                  <FieldInput
                    :field="field"
                    :value="configData[formKeyOf(field, configData)]"
                    :disabled="!canEdit || field.readOnly === true"
                    :upload-type="typePath"
                    @update:value="(v: any) => setFormValue(configData, field, v)"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <a-space v-if="canEdit">
            <a-button type="primary" :loading="configSaving" @click="saveConfig">{{ t('保存') }}</a-button>
            <a-button :loading="configLoading" @click="loadConfigData">{{ t('重置') }}</a-button>
          </a-space>
          <a-alert v-else type="info" :title="t('当前账号没有修改权限')" show-icon />
        </a-spin>
      </a-card>

      <template v-else>
        <!-- 列表页头（C-01）：菜单名 + 菜单备注（remark），缺失时整块不渲染 -->
        <div v-if="pageTitle" class="page-head">
          <h2 class="page-title" :title="pageTitle">{{ pageTitle }}</h2>
          <p v-if="pageRemark" class="page-desc" :title="pageRemark">{{ pageRemark }}</p>
        </div>

        <!-- 搜索区（C-02：全控件 + 折叠 + 重置） -->
        <SearchBar
          v-if="showSearch && !sharing && searchFields.length"
          v-model="searchForm"
          :fields="searchFields"
          :loading="loading"
          @search="handleSearch"
          @reset="handleReset"
        />

        <a-alert v-if="dataError" type="error" :title="dataError" show-icon class="page-alert">
          <template #action>
            <a-button size="mini" @click="refresh">{{ t('重试') }}</a-button>
          </template>
        </a-alert>

        <!-- 图表视图（SPA-30r）：含地图系列时先注册离线 GeoJSON，加载/失败都有明确提示 -->
        <a-card v-if="viewMode === 'chart'" class="chart-card">
          <div v-if="chartList.length">
            <a-alert v-if="chartMapLoading" type="info" show-icon :title="t('chart.mapLoading')" class="page-alert" />
            <!-- 底图加载失败：持久占位，避免对着未注册的地图画白 -->
            <a-alert
              v-if="chartMapError"
              type="error"
              show-icon
              :title="t('chart.mapUnavailable')"
              :content="chartMapError"
              class="page-alert"
              data-testid="chart-map-error"
            />
            <div v-for="(_, idx) in chartList" :key="idx" class="chart-wrap">
              <!-- 受影响的地图图表用占位说明替换画布 -->
              <div v-if="isChartBlockedByMap(idx)" class="chart-placeholder" data-testid="chart-map-placeholder">
                <a-empty :description="t('chart.mapUnavailable')" />
              </div>
              <div v-else :ref="(el: any) => setChartRef(el as HTMLElement, idx)" class="chart-item" />
            </div>
          </div>
          <a-empty v-else :description="t('暂无图表')" />
        </a-card>

        <!-- 工具栏（C-05 / C-06 / C-07 / C-08 / C-13） -->
        <div class="toolbar">
          <a-space wrap>
            <a-button v-if="showAdd" type="primary" @click="openAdd">
              <template #icon><icon-plus /></template>
              {{ t('新增') }}
            </a-button>
            <a-button
              v-if="showDelete && selectable"
              status="danger"
              :disabled="!selectedKeys.length"
              @click="handleBatchDelete"
            >
              <template #icon><icon-delete /></template>
              {{ t('批量删除') }}
            </a-button>
            <a-button v-if="canToggleEnable && selectable" :disabled="!selectedKeys.length" @click="batchSetEnabled(true)">
              {{ t('批量启用') }}
            </a-button>
            <a-button v-if="canToggleEnable && selectable" :disabled="!selectedKeys.length" @click="batchSetEnabled(false)">
              {{ t('批量停用') }}
            </a-button>
            <a-button @click="refresh">
              <template #icon><icon-refresh /></template>
              {{ t('刷新') }}
            </a-button>
            <a-tooltip :content="canDeleteAll ? t('删除当前查询条件匹配的全部记录') : t('list.deleteAll.needCondition')">
              <a-button v-if="showDelete" status="danger" :disabled="!canDeleteAll" @click="handleDeleteAll">
                <template #icon><icon-delete /></template>
                {{ t('删除全部') }}
              </a-button>
            </a-tooltip>
            <!-- SPA-30r：挂载时探测 /charts，无数据不显示图表入口，避免每个列表多一个空按钮 -->
            <a-button v-if="chartAvailable" @click="toggleView">
              {{ viewMode === 'table' ? t('图表') : t('表格') }}
            </a-button>
            <ColumnSetting
              v-if="allListFields.length"
              v-model="columnPrefs"
              :fields="allListFields"
              @change="onColumnPrefsChange"
            />
            <a-dropdown v-if="showAdvanced" @select="handleAdvanced">
              <a-button data-testid="advanced-menu">
                <template #icon><icon-more /></template>
                {{ t('高级') }}
              </a-button>
              <template #content>
                <a-dgroup v-if="showExport" :title="t('导出')">
                  <a-doption v-for="format in exportFormats" :key="format.key" :value="'export:' + format.key">
                    {{ format.label }}
                  </a-doption>
                </a-dgroup>
                <a-dgroup v-if="showImport || canShare" :title="t('更多操作')">
                  <a-doption v-if="showImport" value="import">{{ t('导入') }}</a-doption>
                  <a-doption v-if="canShare" value="share">{{ t('分享当前查询') }}</a-doption>
                </a-dgroup>
                <a-dgroup v-if="state.canDevelop" :title="t('开发操作')">
                  <a-doption value="Backup">{{ t('备份数据') }}</a-doption>
                  <a-doption value="BackupAndExport">{{ t('备份并导出') }}</a-doption>
                  <a-doption value="Restore">{{ t('还原备份') }}</a-doption>
                  <a-doption value="Clear">{{ t('清空数据表') }}</a-doption>
                  <a-doption value="preset">{{ t('复制页面预设骨架') }}</a-doption>
                </a-dgroup>
              </template>
            </a-dropdown>
          </a-space>

          <a-space wrap>
            <a-button
              v-for="item in customToolbar"
              :key="item.name"
              :type="toolbarButtonType(item)"
              :status="toolbarButtonStatus(item)"
              :disabled="needsSelection(item) && !selectedKeys.length"
              @click="runToolbarItem(item)"
            >
              {{ item.displayName || item.name }}
            </a-button>
            <input ref="importInput" type="file" class="hidden-input" accept=".xls,.xlsx,.csv,.json,.zip" @change="onImportFile" />
            <input ref="actionInput" type="file" class="hidden-input" @change="onActionFile" />
          </a-space>
        </div>

        <!-- 批量操作条（C-10） -->
        <div v-if="selectable && selectedKeys.length" class="batch-bar">
          <span class="batch-text">{{ t('list.toolbar.selected', selectedKeys.length) }}</span>
          <a-space wrap>
            <a-button v-if="isUserPage && showEdit" size="small" @click="openRoleAssign">{{ t('分配角色') }}</a-button>
            <a-button v-for="item in batchToolbar" :key="'batch-' + item.name" size="small" @click="runToolbarItem(item)">
              {{ item.displayName || item.name }}
            </a-button>
            <a-button v-if="showDelete" size="small" status="danger" @click="handleBatchDelete">{{ t('批量删除') }}</a-button>
            <a-link @click="selectedKeys = []">{{ t('list.toolbar.clearSelection') }}</a-link>
          </a-space>
        </div>

        <!-- 数据表格（C-03：ItemType / 超链接 / 虚拟列 / 彩色文字 / 行底色） -->
        <a-table
          v-show="viewMode === 'table'"
          :columns="columns"
          class="data-table"
          :data="tableData"
          :loading="loading"
          :scroll="{ x: tableScrollX }"
          :pagination="treeField ? false : pagination"
          :row-selection="selectable ? { type: 'checkbox', showCheckedAll: true } : undefined"
          :selected-keys="selectedKeys"
          :row-key="rowKey"
          :row-class="rowClassOf"
          :bordered="{ cell: true }"
          :indent-size="16"
          size="small"
          @select="onSelect"
          @select-all="onSelectAll"
          @change="onTableChange"
          @page-change="onPageChange"
          @page-size-change="onPageSizeChange"
          @row-dblclick="onRowDblclick"
        >
          <template v-for="field in layoutFields" :key="field.name" #[field.name]="{ record }">
            <!-- 审计页面：结论列用色标突出成功/失败，其余列按原渲染器 -->
            <span
              v-if="isAuditPage && isOutcomeField({ name: field.name })"
              class="audit-outcome"
            >
              <span
                :class="[
                  'audit-outcome-badge',
                  isAuditSuccess(rawFieldValue(record, field))
                    ? 'audit-outcome-badge--success'
                    : 'audit-outcome-badge--danger',
                ]"
              >
                <icon-check-circle-fill v-if="isAuditSuccess(rawFieldValue(record, field))" />
                <icon-close-circle-fill v-else />
                <span>{{
                  t(
                    isAuditSuccess(rawFieldValue(record, field))
                      ? 'list.import.success'
                      : 'list.import.failedRows'
                  )
                }}</span>
              </span>
            </span>
            <CellValue v-else :value="cellRender({ dataIndex: field.name }, record)" />
          </template>
          <template #operations="{ record }">
            <a-space v-if="!isNarrow" :size="2">
              <a-button type="text" size="mini" @click="openDetail(record)">{{ t('详情') }}</a-button>
              <a-button v-if="showEdit" type="text" size="mini" @click="openEdit(record)">{{ t('编辑') }}</a-button>
              <a-popconfirm
                v-if="showDelete && !isDeletedRow(record)"
                :content="t('确认删除该记录？')"
                @ok="handleDelete(record)"
              >
                <a-button type="text" size="mini" status="danger">{{ t('删除') }}</a-button>
              </a-popconfirm>
              <a-popconfirm v-if="isDeletedRow(record)" :content="t('确认恢复该记录？')" @ok="handleRestore(record)">
                <a-button type="text" size="mini">{{ t('恢复') }}</a-button>
              </a-popconfirm>
            </a-space>
            <a-dropdown v-else trigger="click" @select="(value: unknown) => onRowAction(String(value ?? ''), record)">
              <a-button type="text" size="mini"><icon-more /></a-button>
              <template #content>
                <a-doption value="detail">{{ t('详情') }}</a-doption>
                <a-doption v-if="showEdit" value="edit">{{ t('编辑') }}</a-doption>
                <a-doption v-if="showDelete && !isDeletedRow(record)" value="delete">{{ t('删除') }}</a-doption>
                <a-doption v-if="isDeletedRow(record)" value="restore">{{ t('恢复') }}</a-doption>
              </template>
            </a-dropdown>
          </template>
          <template #empty>
            <div class="table-empty">
              <a-empty :description="t('common.empty')" />
              <a-button size="small" :loading="loading" @click="refresh">{{ t('common.retry') }}</a-button>
            </div>
          </template>
        </a-table>

        <!-- 统计行（C-11：与表格同列格式与对齐） -->
        <div v-if="viewMode === 'table' && showFooter && statData" class="stat-row">
          <div
            v-for="cell in statColumns"
            :key="cell.key"
            class="stat-cell"
            :style="{ width: cell.width ? cell.width + 'px' : undefined, textAlign: cell.align, flex: cell.width ? undefined : 1 }"
          >
            {{ cell.text }}
          </div>
        </div>
      </template>
    </template>

    <!-- 新增 / 编辑弹窗（D-01 / D-02 / D-03 / D-04）：宽屏三列栅格 + 底部固定操作栏 -->
    <a-modal
      v-if="formVisible"
      ref="formModalRef"
      v-model:visible="formVisible"
      :title="isEdit ? t('编辑') : t('新增')"
      modal-class="form-dialog"
      body-class="form-dialog-body"
      :mask-closable="false"
      :on-before-ok="submitForm"
      :on-before-cancel="confirmCloseForm"
    >
      <a-alert v-if="formError" type="error" :title="formError" show-icon class="page-alert" />
      <a-form :model="formData" layout="vertical">
        <a-tabs v-if="groupMode === 'tabs' && groups.length > 1" type="rounded">
          <a-tab-pane v-for="group in formGroups" :key="group.key" :title="group.category">
            <div class="form-grid">
              <div v-for="field in group.fields" :key="field.name" class="form-field" :class="{ 'form-field--wide': isWideField(field) }">
                <a-form-item
                  :label="field.displayName || field.name"
                  :required="isRequired(field)"
                  :validate-status="formErrors[field.name] ? 'error' : undefined"
                  :help="formErrors[field.name] || hintOf(field)"
                >
                  <FieldInput
                    :field="field"
                    :value="formData[formKeyOf(field, formData)]"
                    :disabled="isReadOnlyField(field)"
                    :upload-type="typePath"
                    :record-id="isEdit ? formRecordId : undefined"
                    :parent-value="parentValueOf(field)"
                    @update:value="(v: any) => setFormValue(formData, field, v)"
                  />
                </a-form-item>
              </div>
            </div>
          </a-tab-pane>
        </a-tabs>
        <template v-else>
          <section v-for="group in formGroups" :key="group.key" class="form-section">
            <h3 v-if="groupMode !== 'flat' && groups.length > 1" class="form-section-title">{{ group.category }}</h3>
            <div class="form-grid">
              <div v-for="field in group.fields" :key="field.name" class="form-field" :class="{ 'form-field--wide': isWideField(field) }">
                <a-form-item
                  :label="field.displayName || field.name"
                  :required="isRequired(field)"
                  :validate-status="formErrors[field.name] ? 'error' : undefined"
                  :help="formErrors[field.name] || hintOf(field)"
                >
                  <FieldInput
                    :field="field"
                    :value="formData[formKeyOf(field, formData)]"
                    :disabled="isReadOnlyField(field)"
                    :upload-type="typePath"
                    :record-id="isEdit ? formRecordId : undefined"
                    :parent-value="parentValueOf(field)"
                    @update:value="(v: any) => setFormValue(formData, field, v)"
                  />
                </a-form-item>
              </div>
            </div>
          </section>
        </template>
      </a-form>
      <template #footer>
        <div class="form-footer">
          <span class="form-required-hint">* {{ t('form.requiredHint') }}</span>
          <div class="form-footer-actions">
            <a-button @click="formModalRef?.handleCancel()">{{ t('common.cancel') }}</a-button>
            <a-button type="primary" :loading="formLoading" class="form-submit" @click="formModalRef?.handleOk()">{{ t('common.ok') }}</a-button>
          </div>
        </div>
      </template>
    </a-modal>

    <!-- 详情弹窗 -->
    <a-modal v-if="detailVisible" v-model:visible="detailVisible" :title="t('详情')" :width="760" :footer="false">
      <template v-for="group in detailGroups" :key="group.key">
        <h3 v-if="detailGroups.length > 1" class="detail-group-title">{{ group.category }}</h3>
        <a-descriptions :column="detailColumns" bordered>
          <a-descriptions-item v-for="field in group.fields" :key="field.name" :label="field.displayName || field.name" :span="isWideField(field) ? detailColumns : 1">
            <a-link v-if="detailLink(field)" :href="detailLink(field)!.href" :target="detailLink(field)!.target">
              {{ detailLink(field)!.text }}
            </a-link>
            <template v-else>
              <img
                v-if="isImageField(field) && rawFieldValue(detailData, field)"
                :src="String(rawFieldValue(detailData, field))"
                class="detail-image"
                alt=""
              />
              <a-link
                v-else-if="isFileField(field) && rawFieldValue(detailData, field)"
                :href="String(rawFieldValue(detailData, field))"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ t('下载附件') }}
              </a-link>
              <pre v-else-if="isJsonField(field)" class="detail-json">{{ formatJsonText(rawFieldValue(detailData, field)) }}</pre>
              <span v-else class="detail-value">{{ formatFieldValue(field, rawFieldValue(detailData, field)) || '-' }}</span>
            </template>
          </a-descriptions-item>
        </a-descriptions>
      </template>
    </a-modal>

    <!-- 导入结果（C-07：汇总 + 逐行失败明细） -->
    <a-modal v-model:visible="importVisible" :title="t('list.import.title')" :footer="false" :width="640">
      <a-alert v-if="importResult.error" type="error" :title="importResult.error" show-icon class="page-alert" />
      <template v-else>
        <p class="import-file">{{ importResult.file }}</p>
        <div class="import-summary">
          <div class="import-stat">
            <span class="import-stat__label">{{ t('list.import.total') }}</span>
            <span class="import-stat__value">{{ importResult.report.total }}</span>
          </div>
          <div class="import-stat">
            <span class="import-stat__label">{{ t('list.import.success') }}</span>
            <span class="import-stat__value import-stat__value--success">{{ importResult.report.success }}</span>
          </div>
          <div class="import-stat">
            <span class="import-stat__label">{{ t('list.import.invalid') }}</span>
            <span class="import-stat__value import-stat__value--invalid">{{ importResult.report.invalid }}</span>
          </div>
          <div class="import-stat">
            <span class="import-stat__label">{{ t('list.import.failedRows') }}</span>
            <span class="import-stat__value import-stat__value--failed">{{ importResult.report.failed }}</span>
          </div>
        </div>
        <a-alert
          :type="importResult.report.failed ? 'warning' : 'success'"
          show-icon
          :title="importResult.message"
          class="page-alert"
        />
        <template v-if="importResult.report.errors.length">
          <div class="import-errors-head">
            <span class="import-errors-title">{{ t('list.import.errors', importResult.report.errors.length) }}</span>
            <a-button size="mini" @click="downloadImportErrors">{{ t('list.import.downloadFailed') }}</a-button>
          </div>
          <a-table
            :columns="importErrorColumns"
            :data="importErrorRows"
            :pagination="false"
            :bordered="{ cell: true }"
            :scroll="{ y: 220 }"
            size="mini"
            row-key="key"
          />
        </template>
        <a-alert v-else type="success" show-icon :title="t('list.import.noErrors')" class="page-alert" />
      </template>
      <a-space class="import-actions">
        <a-button type="primary" @click="importVisible = false">{{ t('common.close') }}</a-button>
        <a-button @click="refresh">{{ t('common.refresh') }}</a-button>
      </a-space>
    </a-modal>

    <!-- 用户角色分配（H-03）：主角色 + 角色组 -->
    <a-modal v-model:visible="roleVisible" :title="t('分配角色')" :width="480" :ok-loading="roleSaving" :on-before-ok="saveRoles">
      <a-alert type="info" show-icon :title="t('将对选中的 {0} 个用户生效', selectedKeys.length)" class="page-alert" />
      <a-form :model="roleForm" layout="vertical">
        <a-form-item :label="t('主角色')">
          <a-select v-model="roleForm.roleId" :placeholder="t('请选择主角色')" allow-clear>
            <a-option v-for="role in roleOptions" :key="role.id" :value="role.id">{{ role.name }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item :label="t('角色组')">
          <a-select v-model="roleForm.roleIds" multiple :placeholder="t('可多选')" allow-clear>
            <a-option v-for="role in roleOptions" :key="role.id" :value="role.id">{{ role.name }}</a-option>
          </a-select>
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 列表限时分享（K-01）：生成可复制链接、展示有效期并可撤销 -->
    <a-modal v-model:visible="shareVisible" :title="t('分享当前查询')" :width="560" :footer="false" unmount-on-close>
      <a-spin :loading="shareLoading" style="width: 100%">
        <a-alert v-if="shareError" type="error" show-icon :title="shareError" class="page-alert" />
        <template v-else-if="shareResult">
          <p class="share-expire">{{ t('链接有效期至：{0}', shareResult.expire || '-') }}</p>
          <a-input :model-value="shareResult.url" readonly data-testid="share-url" />
          <a-space wrap style="margin-top: 12px">
            <a-button type="primary" @click="copyShare">{{ t('复制链接') }}</a-button>
            <a-button status="danger" :loading="shareRevoking" @click="revokeShare">{{ t('撤销分享') }}</a-button>
            <a-button @click="shareVisible = false">{{ t('关闭') }}</a-button>
          </a-space>
        </template>
        <a-empty v-else-if="!shareLoading" :description="t('分享链接不可用')" />
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, h, markRaw, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Input, Message, Modal, Switch } from '@arco-design/web-vue';
import {
  IconDelete,
  IconMore,
  IconPlus,
  IconRefresh,
} from '@arco-design/web-vue/es/icon';
import {
  ApiError,
  EXPORT_FORMATS,
  expandPageMeta,
  getPagePreset,
  MaxBatchDelete,
  normalizeChartList,
  PageLogic,
  resolveColumnAlign,
  resolveColumnWidth,
  resolveModelKey,
  resolveWidget,
  shouldDisposeCharts,
  toggleListView,
  type DataField,
  type PageState,
  type ToolbarItem,
} from '@newlifex/cube';
import * as echarts from 'echarts';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import ColumnSetting from '@/components/ColumnSetting.vue';
import CellValue from '@/components/CellValue';
import FieldInput from '@/components/FieldInput.vue';
import SearchBar from '@/components/SearchBar.vue';
import { registerAiFillTarget } from '@/utils/aiFormBridge';
import { resetAiPageContext, setAiPageContext } from '@/utils/aiContext';
import { CHINA_MAP_NAME, hasMapSeries, loadChinaGeoJson, normalizeMapOption, shouldPlaceholderChart } from '@/utils/chinaMap';
import {
  formatFieldValue,
  formatJsonText,
  isColorField,
  isFileField,
  isIconField,
  isImageField,
  isJsonField,
  rawFieldValue,
  resolveFieldLink,
  splitMultiValue,
} from '@/utils/format';
import {
  buildSubmitData,
  formatFieldErrors,
  isFieldRequired,
  isFieldVisible,
  normalizeFieldValue,
  validateFields,
} from '@/utils/form';
import { resolveIconComponent } from '@/utils/icons';
import { t } from '@/utils/i18n';
import { languageHeaders } from '@/utils/language';
import { findPageMenu, menuRemark, menuTitle } from '@/utils/menu';
import { decorateAuditColumns, isAuditPath, isAuditSuccess, isOutcomeField, orderAuditFields } from '@/utils/auditLayout';
import { cellWidthClassOf, resolveColumnWidthRange } from '@/utils/fieldMeta';
import { findModelKey, readRowId } from '@/utils/modelField';
import { applyColumnPrefs, loadColumnPrefs, saveColumnPrefs, type ColumnPrefs } from '@/utils/prefs';
import { getFieldRenderer, getPageRenderer, getToolbarRenderer } from '@/utils/renderers';
import { buildPagePresetSnippet } from '@/utils/pagePreset';
import {
  draftPayload,
  formDraftScope,
  readDraft,
  removeDraft,
  removeSavedDraft,
  writeDraft,
  type FormDraft,
} from '@/utils/formDraft';
import { buildSearchParams, businessSearchParams, describeSearchParams, isSearchableField } from '@/utils/search';
import { tenantHeaders } from '@/utils/tenant';
import {
  createScopedActionSnapshot,
  isTenantUserPath,
  normalizeTenantId,
  stripTenantIdParams,
  TenantScope,
  type ScopedActionSnapshot,
  type TenantScopeSnapshot,
} from '@/utils/tenantScope';
import { buildTreeRows, detectTreeField } from '@/utils/tree';
import { triggerBlobDownload } from '@/utils/download';
import {
  readSharePayload,
  readShareToken,
  stripShareCredentialParams,
  type ListShareResult,
} from '@/utils/share';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const typePath = computed(() => '/' + ((route.params.type as string[]) || []).join('/'));
/** 列表分享凭据（只放 X-Share 请求头）与当前是否为分享接收页 */
const shareToken = computed(() => readShareToken(route.query as Record<string, unknown>));
const sharing = computed(() => !!shareToken.value);

function sharedPath(type: string): string {
  const normalized = type.startsWith('/') ? type : `/${type}`;
  return normalized.replace(/\/+$/, '');
}

/** 分享页元数据走匿名接口；凭据只放 X-Share 请求头，链接查询条件不发送 */
async function loadSharedMeta(type: string) {
  const res = await cubeApi.client.get(`/api${sharedPath(type)}/shared/meta`, {
    headers: { 'X-Share': shareToken.value },
  });
  const body = res?.data as { code?: number; message?: string; data?: unknown } | undefined;
  if (!body || body.code !== 0) throw new Error(body?.message || '分享链接无效或已过期');
  return { ...body, data: expandPageMeta((body.data ?? {}) as Record<string, unknown>) };
}

/** 分享页列表只发送分页参数；筛选、租户与凭据均在服务端令牌范围里 */
async function loadSharedList(type: string, params: Record<string, unknown> = {}) {
  const safe: Record<string, unknown> = {};
  const pageIndex = Number(params.pageIndex);
  const pageSize = Number(params.pageSize);
  if (Number.isFinite(pageIndex) && pageIndex > 1) safe.pageIndex = Math.trunc(pageIndex);
  if (Number.isFinite(pageSize) && pageSize > 0 && Math.trunc(pageSize) !== 20) safe.pageSize = Math.trunc(pageSize);
  const res = await cubeApi.client.get(`/api${sharedPath(type)}/shared`, {
    headers: { 'X-Share': shareToken.value },
    params: safe,
  });
  const body = res?.data as { code?: number; message?: string } | undefined;
  if (!body || body.code !== 0) throw new Error(body?.message || '分享链接无效或已过期');
  return body;
}

const logicApi = {
  ...cubeApi,
  page: {
    ...cubeApi.page,
    getPage: (type: string, options?: { refresh?: boolean }) =>
      sharing.value ? loadSharedMeta(type) : cubeApi.page.getPage(type, options),
    getList: (type: string, params: Record<string, unknown> = {}) =>
      sharing.value ? loadSharedList(type, params) : cubeApi.page.getList(type, params),
  },
} as typeof cubeApi;

// ── 租户作用域（仅 /Admin/TenantUser?tenantId=…）：随页面所有请求与危险确认生效 ──
const tenantScope = new TenantScope();
const isTenantUserPage = computed(() => isTenantUserPath(typePath.value));
const routeTenantId = computed(() => (isTenantUserPage.value ? normalizeTenantId(route.query.tenantId) : 0));
tenantScope.setTenant(routeTenantId.value);
/** 租户成员页必须拿到有效 tenantId，否则导出/删除/批处理等危险操作一律禁用 */
const scopedActionsReady = computed(() => !isTenantUserPage.value || routeTenantId.value > 0);

// ── 页头：MenuTree 专用解析，左侧菜单名、右侧 remark ──
const pageMenu = computed(() => findPageMenu(userStore.menus ?? [], typePath.value));
const pageRemark = computed(() => menuRemark(pageMenu.value));

// ── 页面状态（PageLogic 驱动） ──
const state = reactive<PageState>({
  listFields: [],
  searchFields: [],
  addFields: [],
  editFields: [],
  detailFields: [],
  pkField: 'id',
  tableData: [],
  statData: null,
  pagination: { pageIndex: 1, pageSize: 20, totalCount: 0 },
  chartList: [],
  cards: [],
  charts: [],
  loading: false,
  formLoading: false,
  pageSetting: null,
  entity: null,
  toolbar: [],
  ui: {},
  preset: null,
  canAdd: true,
  canEdit: true,
  canDelete: true,
  canExport: true,
  canImport: true,
  canDevelop: false,
});

const logic = new PageLogic({
  api: logicApi,
  update: (partial) => Object.assign(state, partial),
  menuPermissions: () => userStore.getMenuPermission(typePath.value),
  userPermission: () => userStore.userInfo?.permission,
  isSystemAdmin: () => !!userStore.userInfo?.isSystemAdmin,
});
const pageTitle = computed(
  () => menuTitle(pageMenu.value) || (sharing.value ? state.entity?.displayName || state.entity?.name || '' : ''),
);

// ── 元数据 ──
const initializing = ref(true);
const metaError = ref('');
const diagnosticsCopied = ref(false);
const traceId = ref(`local-${Date.now().toString(36)}`);
const allListFields = ref<DataField[]>([]);
const columnPrefs = ref<ColumnPrefs>({ hidden: [], order: [] });
const treeField = ref<string | undefined>();
const statData = ref<Record<string, unknown> | null>(null);

/** 页面呈现配置（preset）：列宽/对齐/固定/隐藏、表单列数与分组方式 */
const preset = computed(() => getPagePreset(typePath.value));

// ── 自定义整页（M3） ──
const customPage = computed(() => {
  const view = (state.ui as { view?: string } | null)?.view;
  const component = getPageRenderer(view);
  return component ? markRaw(component) : null;
});

// ── 配置页 ──
const configMode = ref(false);
const configFields = ref<DataField[]>([]);
const configTitle = ref('');
const configData = reactive<Record<string, unknown>>({});
const configLoading = ref(false);
const configSaving = ref(false);
const configError = ref('');

// ── 表格 ──
const tableData = ref<Record<string, unknown>[]>([]);
const loading = ref(false);
const dataError = ref('');
const selectedKeys = ref<(string | number)[]>([]);
// 列表分享弹窗状态
const shareVisible = ref(false);
const shareLoading = ref(false);
const shareError = ref('');
const shareRevoking = ref(false);
const shareResult = ref<ListShareResult | null>(null);
const pagination = reactive({
  current: 1,
  pageSize: 20,
  total: 0,
  showTotal: true,
  showPageSize: true,
  showJumper: true,
  pageSizeOptions: [10, 20, 50, 100],
});
const viewMode = ref<'table' | 'chart'>('table');
const isNarrow = ref(false);

function syncNarrow() {
  isNarrow.value = typeof window !== 'undefined' && window.innerWidth < 768;
}

// ── 搜索 ──
const searchForm = reactive<Record<string, unknown>>({});
/** 搜索字段：剔除按约定不渲染的项（无数据源无映射的纯数值列），避免搜索区出现空壳条件（SPA-20r） */
const searchFields = computed(() => state.searchFields.map((item) => item.field).filter((field) => isSearchableField(field)));
const showSearch = computed(() => state.pageSetting?.enableNavbar !== false);

// ── 表单 ──
const formVisible = ref(false);
const isEdit = ref(false);
const formLoading = ref(false);
const formError = ref('');
const formDirty = ref(false);
const formData = reactive<Record<string, unknown>>({});
const formErrors = reactive<Record<string, string>>({});
const formRecordId = ref<string | number | undefined>();
/** 弹窗实例：底部自定义操作栏复用 Arco 的 on-before-ok / on-before-cancel 流程 */
const formModalRef = ref<{ handleOk: () => void; handleCancel: () => void }>();

const formFields = computed(() => {
  const mappings = isEdit.value ? state.editFields : state.addFields;
  const fields = mappings.map((item) => item.field);
  return fields.length ? fields : [...state.addFields, ...state.editFields].map((item) => item.field);
});
/** 表单草稿作用域：站点 + 实体 + 租户作用域 + 对象（新增）或主键（编辑） */
const formDraftKey = computed(() =>
  formDraftScope({
    namespace: typeof window !== 'undefined' ? window.location.origin : 'local',
    collection: `${typePath.value}@${routeTenantId.value}`,
    key: isEdit.value ? (formRecordId.value ?? '') : null,
    mode: isEdit.value ? 'edit' : 'add',
  }),
);

/** 按 Category 分组：未分类字段归入默认组并置首，默认组键为空串，避免与同名分类合并 */
function groupByCategory(fields: DataField[], filter?: (field: DataField) => boolean) {
  const map = new Map<string, DataField[]>([['', []]]);
  for (const field of fields) {
    if (filter && !filter(field)) continue;
    const key = field.category?.trim() || '';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(field);
  }
  if (!map.get('')!.length) map.delete('');
  return Array.from(map.entries()).map(([key, groupFields]) => ({ key, category: key || t('基本信息'), fields: groupFields }));
}

const groups = computed(() => groupByCategory(formFields.value, (field) => isFieldVisible(field, formData)));

const groupMode = computed(() => preset.value?.form?.groupBy ?? 'category');
const formGroups = computed(() =>
  groupMode.value === 'flat' ? [{ key: '', category: '', fields: groups.value.flatMap((item) => item.fields) }] : groups.value,
);
const detailColumns = computed(() => (isNarrow.value ? 1 : 2));

// ── 详情 ──
const detailVisible = ref(false);
const detailData = reactive<Record<string, unknown>>({});
const detailFields = computed(() => {
  const fields = state.detailFields.map((item) => item.field);
  return fields.length ? fields : allListFields.value;
});
const detailGroups = computed(() => groupByCategory(detailFields.value));

// ── 图表 ──
const chartList = ref<unknown[]>([]);
const chartInstances = ref<any[]>([]);
let chartTimer: ReturnType<typeof setTimeout> | null = null;
/** 是否渲染地图（含 map 系列时先注册离线 GeoJSON，加载期间显示提示而不是空白） */
const chartMapReady = ref(false);
const chartMapLoading = ref(false);
/** 地图底图加载失败的原因；非空时图表视图显示持久占位，而不是静默白屏 */
const chartMapError = ref('');
/** 本次列表页是否存在可展示的图表数据（SPA-30r） */
const chartAvailable = computed(() => chartList.value.length > 0);

// ── 权限 / 工具栏可见性 ──
const isReadOnly = computed(() => state.pageSetting?.isReadOnly === true);
const canAdd = computed(() => state.canAdd && !isReadOnly.value);
const canEdit = computed(() => state.canEdit && !isReadOnly.value);
const showAdd = computed(() => canAdd.value && state.pageSetting?.enableAdd !== false && scopedActionsReady.value && !sharing.value);
const showEdit = computed(() => canEdit.value && scopedActionsReady.value && !sharing.value);
const showDelete = computed(() => state.canDelete && !isReadOnly.value && scopedActionsReady.value && !sharing.value);
const showExport = computed(() => state.canExport && state.pageSetting?.enableToolbar !== false && scopedActionsReady.value && !sharing.value);
const showImport = computed(() => state.canImport && state.pageSetting?.enableToolbar !== false && scopedActionsReady.value && !sharing.value);
const canShare = computed(() => showExport.value && !configMode.value && !isReadOnly.value);
/** 高级菜单统一收纳导出、导入、分享与开发操作（与最新 Vue 皮肤一致） */
const showAdvanced = computed(() => showExport.value || showImport.value || canShare.value || state.canDevelop === true);
const showFooter = computed(() => state.pageSetting?.enableFooter !== false);
const selectable = computed(() => !sharing.value && state.pageSetting?.enableSelect !== false);
const exportFormats = EXPORT_FORMATS;

/** 工具栏按钮是否要求选中数据：显式声明或提交字段含 keys */
function needsSelection(item: ToolbarItem): boolean {
  return item.requiresSelection === true || (item.include ?? []).some((name) => name.toLowerCase() === 'keys');
}

/** 自定义工具栏：link/request/upload 直接渲染；custom 仅在注册了渲染器时显示；要求选中数据的批量按钮只在批量条出现 */
const customToolbar = computed(() =>
  (state.toolbar ?? []).filter((item) => {
    if (needsSelection(item)) return false;
    return item.kind === 'custom' ? !!getToolbarRenderer(item.renderer || item.name) : true;
  }),
);

/** 批量操作：要求选中数据的自定义按钮（来自 meta.toolbar） */
const batchToolbar = computed(() =>
  (state.toolbar ?? []).filter(
    (item) => needsSelection(item) && (item.kind === 'custom' ? !!getToolbarRenderer(item.renderer || item.name) : true),
  ),
);

/** 是否为可启停的布尔字段：仅 Enable 列，且类型为 Boolean */
function isEnableField(field: DataField): boolean {
  return (field.name ?? '').toLowerCase() === 'enable' && (field.typeName ?? '').toLowerCase() === 'boolean';
}

/** 可批量启停的布尔字段（Enable） */
const enableField = computed(() => allListFields.value.find((field) => isEnableField(field)));

/** 行内启停可用：可编辑、页面非只读、字段非只读、租户作用域已就绪 */
const canToggleEnable = computed(() => canEdit.value && scopedActionsReady.value && !sharing.value && enableField.value?.readOnly !== true);

/** 删除全部：必须有业务查询条件（排序不算），后端也会二次校验 */
const canDeleteAll = computed(() => showDelete.value && Object.keys(businessConditionsOf(currentQuery())).length > 0);

// ── 用户角色分配（H-03） ──
const isUserPage = computed(() => typePath.value.toLowerCase() === '/admin/user');
const roleVisible = ref(false);
const roleSaving = ref(false);
const roleOptions = ref<Array<{ id: number; name: string }>>([]);
const roleForm = reactive<{ roleId?: number; roleIds: number[] }>({ roleId: undefined, roleIds: [] });

async function openRoleAssign() {
  roleVisible.value = true;
  roleForm.roleId = undefined;
  roleForm.roleIds = [];
  if (roleOptions.value.length) return;
  try {
    const res = await cubeApi.page.getList('/Admin/Role', { pageSize: 100 });
    roleOptions.value = ((res.data as unknown as Array<{ id: number; name: string }>) ?? []).map((role) => ({
      id: Number(role.id),
      name: role.name,
    }));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('角色列表加载失败'));
  }
}

async function saveRoles(): Promise<boolean> {
  if (!roleForm.roleId && !roleForm.roleIds.length) {
    Message.warning(t('请选择主角色或角色组'));
    return false;
  }
  roleSaving.value = true;
  let ok = 0;
  let fail = 0;
  try {
    const data: Record<string, unknown> = {};
    if (roleForm.roleId) data.roleId = roleForm.roleId;
    if (roleForm.roleIds.length) data.roleIds = roleForm.roleIds.join(',');
    for (const id of selectedKeys.value) {
      try {
        await cubeApi.page.update(typePath.value, { [state.pkField]: id, ...data }, id);
        ok += 1;
      } catch {
        fail += 1;
      }
    }
    if (fail) Message.warning(t('角色分配：成功 {0} 个，失败 {1} 个', ok, fail));
    else Message.success(t('角色分配完成：{0} 个用户', ok));
    await loadData();
    return true;
  } finally {
    roleSaving.value = false;
  }
}

/** 字段在模型里的读写键：映射字段落到关联键，并兼容 camelCase/PascalCase */
function formKeyOf(field: DataField, model: Record<string, unknown>): string {
  return resolveModelKey(field, model);
}

function setFormValue(model: Record<string, unknown>, field: DataField, value: unknown) {
  model[formKeyOf(field, model)] = value;
  formDirty.value = true;
  saveFormDraft();
}

/** 宽字段（长文本、富文本、JSON 等）占满整行 */
function isWideField(field: DataField): boolean {
  const itemType = (field.itemType ?? '').toLowerCase();
  const widget = field.typeName ?? '';
  return (
    ['textarea', 'html', 'markdown', 'json', 'richtext', 'code', 'cron'].includes(itemType) ||
    (widget === 'String' && (field.length ?? 0) >= 300)
  );
}

/** 字段提示：与标签同义时不重复占位 */
function hintOf(field: DataField): string | undefined {
  const hint = (field.description ?? '').trim();
  if (!hint) return undefined;
  const label = (field.displayName || field.name || '').trim();
  return hint === label ? undefined : hint;
}

function isRequired(field: DataField): boolean {
  return isFieldRequired(field, formData);
}

/** 只读字段：只读标记、主键、映射展示字段在编辑时禁用 */
function isReadOnlyField(field: DataField): boolean {
  if (field.readOnly === true) return true;
  if (isEdit.value && field.primaryKey) return true;
  return false;
}

function parentValueOf(field: DataField): unknown {
  if (!field.parentField) return undefined;
  const key = resolveModelKey({ name: field.parentField }, formData);
  return formData[key] ?? formData[field.parentField];
}

function installColumnPrefs() {
  columnPrefs.value = loadColumnPrefs(typePath.value);
  allListFields.value = state.listFields.map((item) => item.field);
  treeField.value = (state.pageSetting as { tree?: boolean } | null)?.tree
    ? detectTreeField(allListFields.value, state.pkField)
    : undefined;
}

const displayFields = computed(() =>
  applyColumnPrefs(allListFields.value, columnPrefs.value).filter((field) => field.visible !== false),
);

function onColumnPrefsChange(prefs: ColumnPrefs) {
  columnPrefs.value = prefs;
  saveColumnPrefs(typePath.value, prefs);
}

/**
 * 审计类页面（SPA-66r）：日志页不做千篇一律的增删改查，按审计场景排版。
 *
 * 影响三处：列顺序（时间→结论→其余→详情）、结论列定宽居中加色标、
 * 详情列沿用后端声明的宽度区间（未声明时给足最小宽度）。
 */
const isAuditPage = computed(() => isAuditPath(typePath.value));

/** 审计页面的列字段顺序与普通页面不同 */
const layoutFields = computed(() => (isAuditPage.value ? orderAuditFields(displayFields.value) : displayFields.value));

// ── 表格列 ──
const columns = computed(() => {
  const list = layoutFields.value.map((field) => ({
    title: field.header || field.displayName || field.name,
    dataIndex: field.name,
    // Arco 通过 column.slotName 匹配表格插槽，单元格内容在模板中以动态插槽渲染
    slotName: field.name,
    // 列宽至少 100，避免“编号”这类两字标题被排序图标挤成“编...”
    width: columnWidthOf(field),
    // SPA-21s：声明了最小/最大宽度的列改走自适应（不设固定 width），内容在区间内撑开
    minWidth: columnWidthRangeOf(field)?.minWidth,
    // 超出上限省略并悬浮看全文；未声明区间的列保持原样（整格省略 + 悬浮）
    ellipsis: true,
    tooltip: true,
    align: resolveColumnAlign(field),
    sortable: { sortDirections: ['ascend', 'descend'] as ('ascend' | 'descend')[], sorter: true },
    fixed: field.fixed,
    className: [field.class, cellWidthClassOf(field)].filter(Boolean).join(' ') || undefined,
  }));
  list.push({
    title: t('操作'),
    dataIndex: 'operations',
    slotName: 'operations',
    width: isNarrow.value ? 64 : 170,
    align: 'left',
    ellipsis: false,
    tooltip: false,
    sortable: undefined,
    fixed: 'right',
    className: undefined,
  } as any);
  // 审计页面：结论列定宽居中 + 色标，详情列抬高最小宽度（超出上限仍整格省略并悬浮看全文）
  return isAuditPage.value ? decorateAuditColumns(list) : list;
});

/** 列宽兜底为 100，未指定宽度的列保持自动 */
function withMinColumnWidth(field: DataField): number | undefined {
  const width = resolveColumnWidth(field);
  return width == null ? undefined : Math.max(width, 100);
}

/**
 * 列的宽度区间（SPA-21s）。
 *
 * @param field 列字段元数据
 * @returns 声明了 minWidth / maxWidth 时的区间；未声明返回 null
 */
function columnWidthRangeOf(field: DataField): { minWidth: number; maxWidth: number } | null {
  return resolveColumnWidthRange(field, 100);
}

/**
 * 列宽取值为 Arco 表格的 width。
 *
 * 声明区间的列不设固定宽，交给 minWidth 自适应；未声明的列沿用原有定宽规则。
 *
 * @param field 列字段元数据
 * @returns 固定列宽；自适应列返回 undefined
 */
function columnWidthOf(field: DataField): number | undefined {
  if (columnWidthRangeOf(field)) return undefined;
  return withMinColumnWidth(field);
}

const tableScrollX = computed(() =>
  columns.value.reduce((sum, col) => {
    if (typeof col.width === 'number') return sum + col.width;
    // 自适应列的横向占位按上限估算，保证横向滚动条与实际内容匹配
    const field = allListFields.value.find((item) => item.name === col.dataIndex);
    const range = field ? columnWidthRangeOf(field) : null;
    if (range) return sum + range.maxWidth;
    return sum + (typeof col.minWidth === 'number' ? col.minWidth : 140);
  }, 0),
);

const rowKey = computed(() => {
  const first = tableData.value[0];
  if (!first) return 'id';
  return findModelKey(first, 'Id') ?? state.pkField.charAt(0).toLowerCase() + state.pkField.slice(1);
});

// ── 行底色（C-03）：字段 props.rowColor 声明行样式来源，按值映射成功/警告/危险/信息四色 ──
const rowToneField = computed(() => allListFields.value.find((field) => !!field.props?.rowColor));

function toneOf(field: DataField, value: unknown): '' | 'success' | 'warning' | 'danger' | 'info' {
  if (value === null || value === undefined || value === '') return '';
  const key = String(value);
  const label = field.dataSource?.[key] ?? key;
  const text = `${key} ${label}`.toLowerCase();
  if (/(true|1|yes|success|ok|enable|enabled|正常|启用|成功|通过|有效|在线)/.test(text)) return 'success';
  if (/(warning|pending|wait|待|警告|暂停|草稿|处理中|过期)/.test(text)) return 'warning';
  if (/(false|0|no|error|fail|danger|disable|disabled|异常|失败|拒绝|禁用|删除|离线)/.test(text)) return 'danger';
  return 'info';
}

function rowClassOf(record: Record<string, unknown>): string {
  const field = rowToneField.value;
  if (!field) return '';
  const tone = toneOf(field, rawFieldValue(record, field));
  return tone ? `row-tone-${tone}` : '';
}

// ── 单元格渲染 ──
function cellRender(column: { dataIndex?: string }, record: Record<string, unknown>) {
  const name = String(column.dataIndex ?? '');
  const field = allListFields.value.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!field) {
    const value = record[name] ?? record[name.charAt(0).toLowerCase() + name.slice(1)];
    return h('span', String(value ?? ''));
  }

  const value = rawFieldValue(record, field);

  // 字段渲染器（C-13）：优先使用注册的前端渲染
  const rendererName = (field.props?.renderer as string | undefined) || field.view;
  const renderer = getFieldRenderer(rendererName);
  if (renderer) {
    const rendered = renderer({ field, record, value, text: formatFieldValue(field, value) });
    if (rendered !== null && rendered !== undefined) return rendered;
  }

  const link = resolveFieldLink(field, record);
  if (link) {
    if (field.dataAction) {
      return h(
        'a',
        {
          class: 'cell-link',
          href: link.href,
          onClick: (event: Event) => {
            event.preventDefault();
            void runDataAction(field, record);
          },
        },
        link.text || link.href,
      );
    }
    return h(
      'a',
      { class: 'cell-link', href: link.href, target: link.target, rel: link.target === '_blank' ? 'noopener noreferrer' : undefined },
      link.text || link.href,
    );
  }

  if (isImageField(field) && value) {
    return h('img', { class: 'cell-image', src: String(value), alt: '' });
  }
  if (isFileField(field) && value) {
    return h('a', { class: 'cell-link', href: String(value), target: '_blank', rel: 'noopener noreferrer' }, t('下载'));
  }
  if (isColorField(field) && value) {
    return h('span', { class: 'cell-color-wrap' }, [
      h('span', { class: 'cell-color', style: { background: String(value) } }),
      h('span', { style: { color: String(value) } }, String(value)),
    ]);
  }
  if (isIconField(field) && value) {
    const icon = resolveIconComponent(String(value));
    return h('span', { class: 'cell-icon' }, [icon ? h(icon) : null, h('span', String(value))]);
  }

  // 行内启停：仅 Enable 布尔列渲染为开关，只读/无权限时禁用，其它布尔列保持原展示
  if (isEnableField(field)) {
    return h(Switch, {
      modelValue: value === true || value === 1 || value === '1' || value === 'true' || value === 'True',
      size: 'small',
      disabled: !canToggleEnable.value || readRowId(record) == null || isDeletedRow(record),
      loading: togglingRowKey.value === String(readRowId(record)),
      onChange: (checked: string | number | boolean) => void toggleRowEnabled(record, field, checked === true),
    });
  }

  // 多选（枚举多选 / 数据源多选）：用标签展示
  const widget = resolveWidget(field).widget;
  if (widget === 'lovMulti' || field.multiple === true) {
    const values = splitMultiValue(value);
    if (values.length > 1) {
      return h(
        'span',
        { class: 'cell-tags' },
        values.map((item) => h('span', { class: 'cell-tag' }, field.dataSource?.[item] ?? item)),
      );
    }
  }

  const text = formatFieldValue(field, value);
  const style: Record<string, string> = {};
  const color = field.props?.color;
  if (typeof color === 'string' && color) style.color = color;
  if (field.dataSource && Object.keys(field.dataSource).length > 0 && text) {
    return h('span', { class: 'cell-dict', style }, text);
  }
  return h('span', { class: field.class ?? '', style }, text);
}

// ── 数据加载 ──
async function loadMeta() {
  initializing.value = true;
  metaError.value = '';
  traceId.value = `local-${Date.now().toString(36)}`;
  configMode.value = false;
  try {
    const page = await logicApi.page.getPage(typePath.value);
    const meta = (page.data ?? {}) as Record<string, any>;
    const rawAdd = meta.addForm ?? meta.fields?.form?.addForm;
    const rawEdit = meta.editForm ?? meta.fields?.form?.editForm;
    const isConfig = !Array.isArray(meta.list) && !!(rawEdit?.length || rawAdd?.length);

    if (isConfig) {
      configMode.value = true;
      configFields.value = rawEdit?.length ? rawEdit : rawAdd ?? [];
      configTitle.value = meta.entity?.displayName || meta.entity?.name || t('系统配置');
      // 配置页没有 pageSetting，用菜单权限位判断是否可编辑（无任何权限配置时默认允许）
      const perms = userStore.getMenuPermission(typePath.value);
      const isSystem = !!userStore.userInfo?.isSystemAdmin;
      state.canEdit = isSystem || Object.keys(perms).length === 0 || '4' in perms;
      setAiPageContext({ page: 'form', mode: 'edit', id: 0, query: {} });
      await loadConfigData();
      return;
    }
    if (!Array.isArray(meta.list)) {
      metaError.value = t('页面元数据不完整，当前皮肤暂不支持该页面');
      return;
    }

    // 权限位依赖用户信息（isSystemAdmin / permission），先确保已加载，避免首次进入页面时按钮被误隐藏
    if (!sharing.value && !userStore.userInfo) {
      try {
        await userStore.fetchUserInfo();
      } catch {
        /* 未登录时由路由守卫处理 */
      }
    }

    // 租户平台管理仅系统管理后台可用：普通租户模式直达 URL 也给出明确说明
    if (typePath.value.toLowerCase() === '/admin/tenant' && (userStore.userInfo?.tenantId ?? 0) > 0) {
      metaError.value = t('租户平台管理仅在系统管理后台开放，请先切换到系统管理后台。');
      return;
    }

    await logic.loadFields(typePath.value);
    if (sharing.value) {
      // 分享页强制只读，锁定查询条件由服务端令牌解析
      state.pageSetting = { ...(state.pageSetting ?? {}), isReadOnly: true };
    }
    installColumnPrefs();
    await loadChartData();
    await loadData();
  } catch (ex) {
    metaError.value = sharing.value
      ? ex instanceof Error
        ? t('分享链接不可用：{0}', ex.message)
        : t('分享链接无效或已过期')
      : ex instanceof Error
        ? t('页面元数据加载失败：{0}', ex.message)
        : t('页面元数据加载失败，当前皮肤可能暂不支持该页面');
  } finally {
    initializing.value = false;
  }
}

/** 接口清单：后端 `/Cube/Apis` 列出全部可用接口，帮助确认接口型控制器 */
function openApiList() {
  window.open('/Cube/Apis', '_blank', 'noopener,noreferrer');
}

async function copyDiagnostics() {
  const text = [t('页面元数据不可用'), t('页面路径：{0}', typePath.value), t('错误：{0}', metaError.value), t('追踪编号：{0}', traceId.value), `UA：${navigator.userAgent}`].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    diagnosticsCopied.value = true;
    Message.success(t('诊断信息已复制'));
    setTimeout(() => (diagnosticsCopied.value = false), 2000);
  } catch {
    Message.warning(t('浏览器不支持剪贴板，请手动复制'));
  }
}

/** 行绑定加载时的作用域快照：旧租户的行不能被新租户的删除/编辑/详情复用 */
const rowScopes = new WeakMap<object, TenantScopeSnapshot>();
let dataRequestSeq = 0;

function stampRows(rows: Record<string, unknown>[], snapshot: TenantScopeSnapshot) {
  for (const row of rows) {
    rowScopes.set(row, snapshot);
    const children = (row as { children?: Record<string, unknown>[] }).children;
    if (children?.length) stampRows(children, snapshot);
  }
}

/** 行是否属于当前租户作用域；非租户页不限制 */
function rowBelongsToScope(row: Record<string, unknown>): boolean {
  const snapshot = rowScopes.get(row);
  if (!snapshot) return !isTenantUserPage.value;
  return tenantScope.isCurrent(snapshot);
}

async function loadData() {
  const snapshot = tenantScope.snapshot();
  const seq = ++dataRequestSeq;
  loading.value = true;
  dataError.value = '';
  selectedKeys.value = [];
  try {
    logic.setPagination(pagination.current, pagination.pageSize);
    await logic.loadData(typePath.value, sharing.value ? {} : requestParams(snapshot));
    // 乱序响应与旧租户响应一律丢弃，只有当前代数的最后一次请求可以落 UI
    if (seq !== dataRequestSeq || !tenantScope.isCurrent(snapshot)) return;
    tableData.value = treeField.value
      ? buildTreeRows(state.tableData, state.pkField, treeField.value)
      : [...state.tableData];
    stampRows(tableData.value, snapshot);
    statData.value = (state.statData as Record<string, unknown> | null) ?? null;
    pagination.total = state.pagination.totalCount;
  } catch (ex: any) {
    if (seq !== dataRequestSeq || !tenantScope.isCurrent(snapshot)) return;
    tableData.value = [];
    statData.value = null;
    const status = ex?.response?.status;
    dataError.value = status === 403 ? t('没有查看权限') : ex?.message || t('数据加载失败');
  } finally {
    if (seq === dataRequestSeq) loading.value = false;
    // 查询条件随数据刷新同步给 AI 助手，发送对话时编码为后端 _query
    if (tenantScope.isCurrent(snapshot)) setAiPageContext({ query: currentQuery() });
  }
}

/** 图表配置是否含地图系列（含 map 时才注册离线 GeoJSON） */
function chartHasMapSeries(): boolean {
  return chartList.value.some((item) => {
    const option = (item as { option?: unknown } | undefined)?.option ?? item;
    return hasMapSeries(option);
  });
}

/**
 * 地图图表是否仍不可绘制（底图未注册且加载失败）。
 *
 * 为 true 时不再 init ECharts（对着未注册的 `china` 地图 init 只会得到空白画布），
 * 由模板显示占位说明。
 *
 * @param idx 图表下标
 * @returns 需要显示占位时为 true
 */
function isChartBlockedByMap(idx: number): boolean {
  const item = chartList.value[idx] as { option?: unknown } | undefined;
  return shouldPlaceholderChart(item?.option ?? item, chartMapError.value);
}

/**
 * 注册离线中国地图（SPA-30r）。
 *
 * GeoJSON 随包发布，首次出现地图系列时才异步加载；不做任何在线地图请求。
 * 加载失败时置 `chartMapError`，由模板渲染**持久**占位提示——否则 ECharts 会对着未注册的
 * `china` 地图静默画白，用户既看不到图也看不到原因。
 */
async function ensureChinaMap(): Promise<void> {
  if (chartMapReady.value || chartMapLoading.value || !chartHasMapSeries()) return;
  chartMapLoading.value = true;
  chartMapError.value = '';
  try {
    const geo = await loadChinaGeoJson();
    echarts.registerMap(CHINA_MAP_NAME, geo as Parameters<typeof echarts.registerMap>[1]);
    chartMapReady.value = true;
  } catch (ex) {
    // 离线数据损坏/缺失：保留错误状态，模板改为渲染占位，不再对着空地图重绘
    chartMapReady.value = false;
    chartMapError.value = ex instanceof Error ? ex.message : String(ex);
  } finally {
    chartMapLoading.value = false;
  }
}

async function loadChartData() {
  if (sharing.value) {
    chartList.value = [];
    return;
  }
  const snapshot = tenantScope.snapshot();
  try {
    const list = normalizeChartList(await logic.loadChart(typePath.value));
    if (!tenantScope.isCurrent(snapshot)) return;
    chartList.value = list;
    // 探测到数据后按需预注册地图，切换视图时不等待
    if (list.length) void ensureChinaMap();
  } catch {
    if (tenantScope.isCurrent(snapshot)) chartList.value = [];
  }
}

// ── 配置页 ──
async function loadConfigData() {
  configLoading.value = true;
  configError.value = '';
  try {
    const res = await cubeApi.page.getList(typePath.value, {});
    const data = (res.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : {}) as Record<string, unknown>;
    Object.keys(configData).forEach((key) => delete configData[key]);
    for (const field of configFields.value) {
      const sourceKey = resolveModelKey(field, data);
      if (sourceKey in data) configData[formKeyOf(field, configData)] = data[sourceKey];
    }
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : t('配置加载失败');
  } finally {
    configLoading.value = false;
  }
}

async function saveConfig() {
  configSaving.value = true;
  configError.value = '';
  try {
    // 配置页保存按映射键提交
    const data: Record<string, unknown> = {};
    for (const field of configFields.value) {
      const key = formKeyOf(field, configData);
      if (key in configData) data[field.mapField || field.name] = normalizeFieldValue(field, configData[key]);
    }
    await cubeApi.client.put(typePath.value, data);
    Message.success(t('保存成功'));
    await loadConfigData();
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : t('保存失败');
  } finally {
    configSaving.value = false;
  }
}

// ── 搜索 / 分页 / 排序 ──
function handleSearch() {
  pagination.current = 1;
  void loadData();
}

function handleReset() {
  Object.keys(searchForm).forEach((key) => delete searchForm[key]);
  pagination.current = 1;
  void loadData();
}

function onPageChange(page: number) {
  pagination.current = page;
  void loadData();
}

function onPageSizeChange(size: number) {
  pagination.pageSize = size;
  pagination.current = 1;
  void loadData();
}

function onTableChange(_data: unknown[], extra: { type?: string; sorter?: { field?: string; direction?: 'ascend' | 'descend' } }) {
  if (extra?.type !== 'sorter') return;
  const form = searchForm as Record<string, unknown>;
  const field = extra.sorter?.field;
  const direction = extra.sorter?.direction;
  // 三态排序：取消排序时清掉 sort/desc，避免表格显示未排序但请求仍带旧排序
  if (field && (direction === 'ascend' || direction === 'descend')) {
    form.sort = field;
    form.desc = direction === 'descend';
  } else {
    delete form.sort;
    delete form.desc;
  }
  // 排序变化回到第一页；分页事件只改页码，不触碰排序参数
  pagination.current = 1;
  void loadData();
}

function refresh() {
  void loadData();
}

function toggleView() {
  viewMode.value = toggleListView(viewMode.value);
}

watch(viewMode, (mode) => {
  if (!shouldDisposeCharts(mode)) return;
  for (const instance of chartInstances.value) instance?.dispose();
  chartInstances.value = [];
});

function setChartRef(el: HTMLElement | null, idx: number) {
  if (!el) return;
  // 底图加载失败：不再对着未注册的地图 init，画布交给模板里的占位说明
  if (isChartBlockedByMap(idx)) return;
  if (chartTimer) clearTimeout(chartTimer);
  chartTimer = setTimeout(() => {
    if (chartInstances.value[idx]) chartInstances.value[idx].dispose();
    const instance = markRaw(echarts.init(el));
    const item = chartList.value[idx] as { option?: unknown } | undefined;
    // 地图系列先做省名简称归一，否则 GeoJSON 的简称与数据的全称对不上，整张图没有颜色
    instance.setOption(normalizeMapOption((item?.option ?? item ?? {}) as Record<string, unknown>) as any);
    chartInstances.value[idx] = instance;
    chartTimer = null;
  }, 0);
}

function onChartResize() {
  for (const instance of chartInstances.value) instance?.resize();
}

/**
 * 地图底图注册完成或视图切到图表后重绘一次。
 *
 * Arco 的 itemRef 在列表数据变化后可能拿到同一个 DOM，直接 init 会复用旧实例，
 * 这里统一 dispose 重建，保证地图与普通图表都能拿到最新 option。
 */
function redrawCharts() {
  if (viewMode.value !== 'chart') return;
  for (const instance of chartInstances.value) instance?.dispose();
  chartInstances.value = [];
}

watch(chartMapReady, () => redrawCharts());

// ── 选择 ──
function onSelect(keys: (string | number)[]) {
  selectedKeys.value = keys;
}

function onSelectAll(checked: boolean) {
  selectedKeys.value = checked ? collectTableKeys(tableData.value) : [];
}

function collectTableKeys(rows: Record<string, unknown>[]): (string | number)[] {
  const keys: (string | number)[] = [];
  const walk = (items: Record<string, unknown>[]) => {
    for (const row of items) {
      const id = readRowId(row);
      if (id != null) keys.push(id);
      const children = (row as { children?: Record<string, unknown>[] }).children;
      if (children?.length) walk(children);
    }
  };
  walk(rows);
  return keys;
}

// ── 新增 / 编辑 ──
function clearForm() {
  Object.keys(formData).forEach((key) => delete formData[key]);
  Object.keys(formErrors).forEach((key) => delete formErrors[key]);
  formError.value = '';
  formRecordId.value = undefined;
  formDirty.value = false;
}

function toFormValue(field: DataField, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  const type = (field.typeName ?? '').toLowerCase();
  if (type === 'datetime' || type === 'datetimeoffset') return formatDateTimeValue(value, true);
  if (type === 'date') return formatDateTimeValue(value, false);
  return value;
}

function formatDateTimeValue(value: unknown, withTime: boolean): string {
  const text = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (!match) return text;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  return withTime ? `${date} ${match[4] ?? '00'}:${match[5] ?? '00'}:${match[6] ?? '00'}` : date;
}

/**
 * 新增表单按查询参数预填（SPA-63r）。
 *
 * 典型场景：从租户列表「成员管理」进入租户关系新增，地址带 `?tenantId=…`，
 * 关联键应自动填好，避免用户手抄编号。只填表单里真实存在的字段，且不覆盖已有值。
 *
 * @param fields 新增字段元数据
 */
function applyQueryDefaults(fields: DataField[]) {
  const query = route.query ?? {};
  for (const field of fields) {
    const key = field.mapField || field.name;
    const raw = (query as Record<string, unknown>)[key] ?? (query as Record<string, unknown>)[field.name];
    if (raw === undefined || raw === null || raw === '') continue;
    const value = Array.isArray(raw) ? raw.join(',') : String(raw);
    const modelKey = formKeyOf(field, formData);
    if (formData[modelKey] !== undefined && formData[modelKey] !== null && formData[modelKey] !== '') continue;
    formData[modelKey] = toFormValue(field, value);
  }
}

let formRequestSeq = 0;

/** 表单草稿快照：按字段 name 存可编辑的简单值，不保存对象和只读字段 */
function draftSnapshot(): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of formFields.value) {
    if (isReadOnlyField(field)) continue;
    const value = formData[formKeyOf(field, formData)];
    if (
      value === undefined ||
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      values[field.name] = value;
    } else if (Array.isArray(value) && value.every((item) => ['string', 'number', 'boolean'].includes(typeof item))) {
      values[field.name] = [...value];
    }
  }
  return values;
}

function saveFormDraft(): FormDraft | null {
  if (!formVisible.value || configMode.value) return null;
  try {
    return writeDraft(sessionStorage, formDraftKey.value, draftSnapshot());
  } catch {
    return null;
  }
}

/** 把旧草稿恢复到当前表单；只接受当前仍存在且可编辑的字段 */
function restoreFormDraft(): boolean {
  try {
    const draft = readDraft(sessionStorage, formDraftKey.value);
    if (!draft) return false;
    const restored = draftPayload(
      draft,
      formFields.value.map((field) => ({
        name: field.name,
        hidden: (field as DataField & { hidden?: boolean }).hidden === true,
        isReadOnly: isReadOnlyField(field),
      })),
    );
    if (!Object.keys(restored).length) return false;
    for (const field of formFields.value) {
      if (!(field.name in restored)) continue;
      formData[formKeyOf(field, formData)] = toFormValue(field, restored[field.name]);
    }
    return true;
  } catch {
    return false;
  }
}

function applyEditValues(source: Record<string, unknown>) {
  for (const field of formFields.value) {
    const sourceKey = resolveModelKey(field, source);
    const value = field.mapField ? source[sourceKey] ?? source[field.name] : source[sourceKey];
    if (value !== undefined) formData[formKeyOf(field, formData)] = toFormValue(field, value);
  }
  const id = readRowId(source) ?? formRecordId.value;
  if (id != null) {
    formRecordId.value = id;
    const pkKey = resolveModelKey({ name: state.pkField }, formData);
    formData[pkKey] = id;
  }
}

function openAdd() {
  if (!scopedActionsReady.value) return;
  formRequestSeq += 1;
  formLoading.value = false;
  isEdit.value = false;
  clearForm();
  applyQueryDefaults(formFields.value);
  formVisible.value = true;
  if (restoreFormDraft()) formDirty.value = true;
  setAiPageContext({ page: 'form', mode: 'add', id: 0, query: currentQuery() });
}

async function openEdit(row: Record<string, unknown>) {
  if (!scopedActionsReady.value) return;
  if (!rowBelongsToScope(row)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }
  formRequestSeq += 1;
  const seq = formRequestSeq;
  formLoading.value = false;
  isEdit.value = true;
  clearForm();
  const id = readRowId(row);
  formRecordId.value = id;
  applyEditValues(row);
  formVisible.value = true;
  formDirty.value = false;
  const restored = restoreFormDraft();
  if (restored) formDirty.value = true;
  setAiPageContext({ page: 'form', mode: 'edit', id: id ?? 0, query: currentQuery() });
  if (restored || id == null) return;

  // 列表行可能缺少编辑字段：回源详情；用户已经开始输入或已换页时，迟到响应不得覆盖
  const snapshot = tenantScope.snapshot();
  formLoading.value = true;
  try {
    const res = await cubeApi.page.getDetail(typePath.value, id, tenantParam(snapshot));
    if (seq !== formRequestSeq || !tenantScope.isCurrent(snapshot) || !formVisible.value) return;
    const detail = res?.data;
    if (detail && typeof detail === 'object' && !formDirty.value) applyEditValues(detail);
  } catch {
    /* 详情接口失败时保留列表行字段 */
  } finally {
    if (seq === formRequestSeq) formLoading.value = false;
  }
}

/** AI 填表：把 fill_form 生成的字段值写入当前表单；列表页收到时自动打开新增弹窗 */
function applyAiValues(values: Record<string, unknown>): boolean {
  if (configMode.value) {
    for (const [name, value] of Object.entries(values)) {
      const field = configFields.value.find((item) => item.name.toLowerCase() === name.toLowerCase());
      if (field) configData[formKeyOf(field, configData)] = value;
    }
    return true;
  }

  // 列表页直接触发填表时，先打开新增弹窗再回填
  if (!formVisible.value) {
    if (!showAdd.value) return false;
    openAdd();
  }

  for (const [name, value] of Object.entries(values)) {
    const field = formFields.value.find(
      (item) => item.name.toLowerCase() === name.toLowerCase() || (item.mapField || '').toLowerCase() === name.toLowerCase(),
    );
    if (field) formData[formKeyOf(field, formData)] = toFormValue(field, value);
    else formData[name] = value;
  }
  formDirty.value = true;
  saveFormDraft();
  return true;
}

async function submitForm(): Promise<boolean> {
  if (!scopedActionsReady.value || formLoading.value) return false;
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  formError.value = '';
  const errors = validateFields(formFields.value, formData);
  Object.keys(formErrors).forEach((key) => delete formErrors[key]);
  if (errors.length) {
    for (const item of errors) formErrors[item.field] = item.message;
    formError.value = formatFieldErrors(errors);
    Message.warning(formError.value);
    return false;
  }

  let attempted: FormDraft | null = null;
  const draftScope = formDraftKey.value;
  try {
    attempted = saveFormDraft();
  } catch {
    /* 会话存储不可用时仍允许正常提交 */
  }
  formLoading.value = true;
  try {
    if (!tenantScope.isCurrent(snapshot)) return false;
    const data = buildSubmitData(formFields.value, formData, state.pkField, isEdit.value);
    if (isEdit.value) await logic.update_(type, data);
    else await logic.add(type, data);
    // 提交期间切换租户：旧租户的保存结果不再提示、不再刷新新租户列表
    if (!tenantScope.isCurrent(snapshot)) return false;
    Message.success(isEdit.value ? t('编辑成功') : t('新增成功'));
    formDirty.value = false;
    if (attempted) {
      try {
        removeSavedDraft(sessionStorage, draftScope, attempted.revision);
      } catch {
        /* ignore */
      }
    }
    await loadData();
    return true;
  } catch (ex) {
    if (!tenantScope.isCurrent(snapshot)) return false;
    if (ex instanceof ApiError) {
      for (const item of ex.fieldErrors ?? []) formErrors[item.field] = item.message;
      formError.value = ex.message || t('操作失败');
    } else {
      formError.value = ex instanceof Error ? ex.message : t('操作失败');
    }
    Message.error(formError.value);
    return false;
  } finally {
    formLoading.value = false;
  }
}

/** 未保存离开确认（D-04）：Arco 的 on-before-cancel 只接受同步返回值，确认后手动关闭弹窗 */
function confirmCloseForm(): boolean {
  if (!formDirty.value) return true;
  const modal = Modal.confirm({
    title: t('未保存的修改'),
    content: t('form.unsaved'),
    okText: t('放弃修改'),
    cancelText: t('继续编辑'),
    onOk: () => {
      formRequestSeq += 1;
      formLoading.value = false;
      formDirty.value = false;
      try {
        removeDraft(sessionStorage, formDraftKey.value);
      } catch {
        /* ignore */
      }
      formVisible.value = false;
    },
  });
  trackConfirmModal(modal);
  return false;
}

// ── 详情 ──
let detailRequestSeq = 0;

/** 作用域参数：租户成员页的详情、导出、删除等请求都带上 tenantId */
function tenantParam(snapshot: TenantScopeSnapshot): Record<string, number> | undefined {
  return snapshot.tenantId > 0 ? { tenantId: snapshot.tenantId } : undefined;
}

async function openDetail(row: Record<string, unknown>) {
  if (!rowBelongsToScope(row)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  const seq = ++detailRequestSeq;
  Object.keys(detailData).forEach((key) => delete detailData[key]);
  Object.assign(detailData, row);
  detailVisible.value = true;
  const id = readRowId(row);
  setAiPageContext({ page: 'detail', mode: 'edit', id: id ?? 0, query: currentQuery() });
  if (id == null) return;
  try {
    const res = await cubeApi.page.getDetail(type, id, tenantParam(snapshot));
    // 延迟详情：租户已切换、已有更新的详情请求或弹窗已关闭时，旧响应不得回填
    if (seq !== detailRequestSeq || !tenantScope.isCurrent(snapshot) || !detailVisible.value) return;
    const detail = res?.data;
    if (detail && typeof detail === 'object') Object.assign(detailData, detail);
  } catch {
    // 详情接口失败时保留行数据
  }
}

function detailLink(field: DataField) {
  return resolveFieldLink(field, detailData);
}

// ── 删除 / 恢复 ──
const softDeleteField = computed(() =>
  allListFields.value.find((field) => ['deleted', 'isdeleted'].includes((field.name ?? '').toLowerCase()))?.name,
);

function isDeletedRow(row: Record<string, unknown>): boolean {
  const name = softDeleteField.value;
  if (!name) return false;
  const value = rawFieldValue(row, { name } as DataField);
  return value === true || value === 1 || value === '1' || value === 'True' || value === 'true';
}

/** 记录 Modal.confirm 返回实例，租户切换/离页时统一关闭旧确认框 */
const openConfirmModals = new Set<{ close?: () => void }>();

function trackConfirmModal(modal: unknown) {
  const instance = modal as { close?: () => void } | null | undefined;
  if (typeof instance?.close === 'function') openConfirmModals.add(instance as { close: () => void });
}

function closeConfirmModals() {
  for (const modal of openConfirmModals) {
    try {
      modal.close?.();
    } catch {
      /* 已经关闭 */
    }
  }
  openConfirmModals.clear();
}

async function handleDelete(row: Record<string, unknown>) {
  if (!scopedActionsReady.value) return;
  if (!rowBelongsToScope(row)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }
  const id = readRowId(row);
  if (id == null) return;
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  try {
    await cubeApi.client.request({
      url: `${type}/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: tenantParam(snapshot) ?? {},
    });
    if (!tenantScope.isCurrent(snapshot)) return;
    Message.success(t('删除成功'));
    await loadData();
  } catch (ex) {
    if (tenantScope.isCurrent(snapshot)) Message.error(ex instanceof Error ? ex.message : t('删除失败'));
  }
}

async function handleRestore(row: Record<string, unknown>) {
  if (!scopedActionsReady.value) return;
  if (!rowBelongsToScope(row)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }
  const id = readRowId(row);
  if (id == null) return;
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  try {
    await cubeApi.client.request({
      url: `${type}/${encodeURIComponent(String(id))}`,
      method: 'delete',
      params: { restore: true, ...(tenantParam(snapshot) ?? {}) },
    });
    if (!tenantScope.isCurrent(snapshot)) return;
    Message.success(t('恢复成功'));
    await loadData();
  } catch (ex) {
    if (tenantScope.isCurrent(snapshot)) Message.error(ex instanceof Error ? ex.message : t('恢复失败'));
  }
}

/** 分批删除：每批请求前重新校验作用域，切换租户后剩余批次不再发出 */
async function deleteScopedRows(captured: ScopedActionSnapshot): Promise<void> {
  if (!scopedActionsReady.value) return;
  const size = Math.max(1, Number(MaxBatchDelete) || 100);
  for (let index = 0; index < captured.keys.length; index += size) {
    if (!tenantScope.isCurrent(captured)) return;
    const ids = captured.keys.slice(index, index + size).join(',');
    await cubeApi.client.request({
      url: captured.type,
      method: 'delete',
      params: { ids, ...(tenantParam(captured) ?? {}) },
    });
  }
}

function handleBatchDelete() {
  if (!scopedActionsReady.value) return;
  if (!selectedKeys.value.length) return;
  // 确认前快照筛选、选中项与租户代数；执行时不再读取实时状态
  const captured = createScopedAction(selectedKeys.value);
  const modal = Modal.confirm({
    title: t('批量删除'),
    content: t('确认删除选中的 {0} 条记录？', captured.keys.length),
    okButtonProps: { status: 'danger' },
    onBeforeOk: async () => {
      if (!tenantScope.isCurrent(captured)) return false;
      try {
        await deleteScopedRows(captured);
        if (!tenantScope.isCurrent(captured)) return false;
        Message.success(t('批量删除成功'));
        selectedKeys.value = [];
        await loadData();
        return true;
      } catch (ex) {
        Message.error(ex instanceof Error ? ex.message : t('批量删除失败'));
        return false;
      }
    },
  });
  trackConfirmModal(modal);
}

/** 行内启停：只 PUT 主键 + Enable，成功后刷新列表 */
const togglingRowKey = ref<string>('');

async function toggleRowEnabled(row: Record<string, unknown>, field: DataField, enabled: boolean) {
  if (!canToggleEnable.value) return;
  if (!rowBelongsToScope(row)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }
  const id = readRowId(row);
  if (id == null) return;
  const rowKey = String(id);
  if (togglingRowKey.value) return;
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  togglingRowKey.value = rowKey;
  try {
    await cubeApi.client.request({
      url: `${type}/${encodeURIComponent(rowKey)}`,
      method: 'put',
      data: { [state.pkField]: id, [field.name]: enabled },
      params: tenantParam(snapshot) ?? {},
    });
    if (!tenantScope.isCurrent(snapshot)) return;
    Message.success(enabled ? t('启用成功') : t('停用成功'));
    await loadData();
  } catch (ex) {
    if (tenantScope.isCurrent(snapshot)) Message.error(ex instanceof Error ? ex.message : t('操作失败'));
  } finally {
    if (togglingRowKey.value === rowKey) togglingRowKey.value = '';
  }
}

/** 批量启用/停用：一次 POST {type}/enableSelect|disableSelect，keys 为逗号分隔主键 */
async function batchSetEnabled(enabled: boolean) {
  if (!scopedActionsReady.value) return;
  const field = enableField.value;
  if (!field || !selectedKeys.value.length) return;
  const captured = createScopedAction(selectedKeys.value);
  const label = enabled ? t('启用') : t('停用');
  const modal = Modal.confirm({
    title: t('批量{0}', label),
    content: t('确认{0}选中的 {1} 条记录？', label, captured.keys.length),
    onBeforeOk: async () => {
      if (!tenantScope.isCurrent(captured)) return false;
      try {
        const res = await cubeApi.client.request({
          url: `${captured.type}/${enabled ? 'enableSelect' : 'disableSelect'}`,
          method: 'post',
          data: { keys: captured.keys.join(',') },
          params: tenantParam(captured) ?? {},
        });
        if (!tenantScope.isCurrent(captured)) return false;
        Message.success(res.data?.message || t('{0}完成：{1} 条', label, captured.keys.length));
        selectedKeys.value = [];
        await loadData();
        return true;
      } catch (ex) {
        if (!tenantScope.isCurrent(captured)) return false;
        Message.error(ex instanceof Error ? ex.message : t('{0}失败：共 {1} 条', label, captured.keys.length));
        return false;
      }
    },
  });
  trackConfirmModal(modal);
}

/** 删除全部：必须携带业务查询条件；确认前快照筛选，执行前重新校验租户作用域 */
function handleDeleteAll() {
  if (!scopedActionsReady.value) return;
  const captured = createScopedAction([]);
  const business = businessConditionsOf(captured.params);
  if (!Object.keys(business).length) {
    Message.warning(t('list.deleteAll.needCondition'));
    return;
  }
  const conditions = describeSearchParams(business, searchFields.value);
  const phrase = ref('');
  const modal = Modal.confirm({
    title: t('list.deleteAll.confirmTitle'),
    content: () =>
      h('div', { class: 'delete-all-confirm' }, [
        h('p', t('list.deleteAll.confirmText')),
        h('p', { class: 'delete-all-conditions' }, t('当前条件：{0}', conditions)),
        h('p', { class: 'delete-all-conditions' }, t('影响行数：{0}', captured.total)),
        h(Input, {
          modelValue: phrase.value,
          placeholder: t('list.deleteAll.phrase'),
          'onUpdate:modelValue': (value: string) => (phrase.value = value),
        }),
      ]),
    okText: t('list.deleteAll.phrase'),
    okButtonProps: { status: 'danger' },
    onBeforeOk: async () => {
      if (!tenantScope.isCurrent(captured)) return false;
      if (phrase.value.trim() !== t('list.deleteAll.phrase')) {
        Message.warning(t('请输入「{0}」确认', t('list.deleteAll.phrase')));
        return false;
      }
      try {
        // 使用确认时的筛选快照，而不是执行时的实时表单
        const params = businessConditionsOf(captured.params);
        if (!Object.keys(params).length) return false;
        if (captured.tenantId > 0) params.tenantId = captured.tenantId;
        await logic.deleteAll(captured.type, params);
        if (!tenantScope.isCurrent(captured)) return false;
        Message.success(t('list.deleteAll.done'));
        pagination.current = 1;
        await loadData();
        return true;
      } catch (ex) {
        Message.error(ex instanceof Error ? ex.message : t('删除失败'));
        return false;
      }
    },
  });
  trackConfirmModal(modal);
}

// ── 导出 / 导入 ──
const importInput = ref<HTMLInputElement | null>(null);
const actionInput = ref<HTMLInputElement | null>(null);
const importVisible = ref(false);

/** 导入失败行（后端 C-07 逐行明细） */
interface ImportRowError {
  row: number;
  message: string;
  sheet: string;
}

interface ImportReport {
  total: number;
  success: number;
  invalid: number;
  failed: number;
  errors: ImportRowError[];
}

/** 归一化后端导入报告，缺失字段按 0/空处理，兼容旧版只回 message 的响应 */
function normalizeImportReport(data: unknown): ImportReport {
  const source = (data ?? {}) as Record<string, unknown>;
  const errors = Array.isArray(source.errors) ? (source.errors as Array<Record<string, unknown>>) : [];
  return {
    total: Number(source.total ?? 0) || 0,
    success: Number(source.success ?? 0) || 0,
    invalid: Number(source.invalid ?? 0) || 0,
    failed: Number(source.failed ?? errors.length ?? 0) || 0,
    errors: errors.map((item) => ({
      row: Number(item.row ?? 0) || 0,
      message: String(item.message ?? ''),
      sheet: item.sheet == null ? '' : String(item.sheet),
    })),
  };
}

const importResult = reactive({
  file: '',
  message: '',
  error: '',
  report: normalizeImportReport(null),
});

const importErrorColumns = computed(() => [
  { title: t('list.import.row'), dataIndex: 'rowLabel', width: 84, align: 'center' as const },
  { title: t('list.import.sheet'), dataIndex: 'sheet', width: 160, ellipsis: true, tooltip: true },
  { title: t('list.import.reason'), dataIndex: 'message', ellipsis: true, tooltip: true },
]);

const importErrorRows = computed(() =>
  importResult.report.errors.map((item, index) => ({
    ...item,
    key: String(index),
    rowLabel: item.row > 0 ? String(item.row) : t('list.import.batch'),
  })),
);

/** 单元格转 Csv：含逗号/引号/换行时加引号并转义 */
function csvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 下载失败行 Csv（带 BOM，便于 Excel 打开） */
function downloadImportErrors() {
  const errors = importResult.report.errors;
  if (!errors.length) return;
  const header = [t('list.import.row'), t('list.import.sheet'), t('list.import.reason')].map(csvCell).join(',');
  const lines = errors.map((item) => [item.row, item.sheet, item.message].map(csvCell).join(','));
  const blob = new Blob([`\uFEFF${[header, ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${importResult.file.replace(/\.[^.]+$/, '') || 'import'}_errors.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** 导出：走文件流下载，失败时提示（C-06）；地址与查询条件使用确认时的租户快照 */
async function handleExport(format: string) {
  if (!scopedActionsReady.value) return;
  if (!format) return;
  const captured = createScopedAction([]);
  // typePath 带前导斜杠，直接拼会得到协议相对地址（//Admin/User/export 会被解析成主机 http://admin/User）；
  // 去掉前导斜杠后由共享客户端补全 /api 前缀，确保导出地址是同源单斜杠路径
  const url = cubeApi.page.getExportUrl(captured.type.replace(/^\/+/, ''), format);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(captured.params)) {
    if (value === null || value === undefined || value === '') continue;
    params.set(key, String(value));
  }
  const search = params.toString();
  const exportUrl = search ? `${url}&${search}` : url;
  if (!tenantScope.isCurrent(captured)) return;
  try {
    const resp = await fetch(exportUrl, {
      credentials: 'include',
      headers: {
        ...languageHeaders(),
        ...tenantHeaders(),
        ...(cubeApi.tokenManager.getToken() ? { Authorization: `bearer ${cubeApi.tokenManager.getToken()}` } : {}),
      },
    });
    // 切换租户后旧导出请求即使成功也不触发下载，避免把旧租户数据留给当前页面
    if (!tenantScope.isCurrent(captured)) return;
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    if (!tenantScope.isCurrent(captured)) return;
    const name = fileNameFrom(resp.headers.get('content-disposition')) || `${entityName()}_${dateStamp()}.${extensionOfFormat(format)}`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  } catch {
    if (tenantScope.isCurrent(captured)) Message.error(t('list.export.failed'));
  }
}

function fileNameFrom(disposition: string | null): string {
  if (!disposition) return '';
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return utf8[1];
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain ? plain[1] : '';
}

function extensionOfFormat(format: string): string {
  const map: Record<string, string> = { Excel: 'xlsx', Csv: 'csv', Json: 'json', Xml: 'xml', Zip: 'zip' };
  return map[format] ?? 'dat';
}

/** 高级菜单：导出、导入、分享与开发操作的唯一入口 */
async function handleAdvanced(value: unknown) {
  const key = String(value ?? '');
  if (!key) return;
  if (key.startsWith('export:')) {
    await handleExport(key.slice(7));
    return;
  }
  if (key === 'import') {
    chooseImport();
    return;
  }
  if (key === 'share') {
    await openShare();
    return;
  }
  if (key === 'preset') {
    await copyPreset();
    return;
  }
  handleDevelop(key);
}

/** 复制当前页面的 preset 扩展骨架；只写剪贴板，不修改代码或请求后端 */
async function copyPreset() {
  try {
    await navigator.clipboard.writeText(buildPagePresetSnippet(typePath.value));
    Message.success(t('页面预设骨架已复制'));
  } catch {
    Message.warning(t('浏览器不支持剪贴板，请手动复制'));
  }
}

/** 按当前查询生成限时分享链接；凭据不进 URL 查询，不把登录令牌写入分享范围 */
async function openShare() {
  if (!canShare.value || sharing.value) return;
  shareVisible.value = true;
  shareLoading.value = true;
  shareError.value = '';
  shareResult.value = null;
  const captured = createScopedAction([]);
  try {
    const params = stripShareCredentialParams(captured.params);
    const res = await cubeApi.client.get(`/api${sharedPath(captured.type)}/share`, { params });
    if (!tenantScope.isCurrent(captured)) return;
    const body = res?.data as { code?: number; message?: string; data?: unknown } | undefined;
    if (!body || body.code !== 0) throw new Error(body?.message || t('list.share.failed'));
    const result = readSharePayload(body, window.location.origin);
    if (!result) throw new Error(t('list.share.failed'));
    shareResult.value = result;
  } catch (ex) {
    shareError.value = ex instanceof Error ? ex.message : t('list.share.failed');
  } finally {
    shareLoading.value = false;
  }
}

async function copyShare() {
  const url = shareResult.value?.url ?? '';
  if (!url) {
    shareError.value = t('list.share.empty');
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    Message.success(t('list.share.copied'));
  } catch {
    shareError.value = t('list.share.copyFailed');
    Message.error(shareError.value);
  }
}

async function revokeShare() {
  const token = shareResult.value?.token;
  if (!token || shareRevoking.value) return;
  shareRevoking.value = true;
  try {
    const res = await cubeApi.client.post(`/api${sharedPath(typePath.value)}/share/revoke`, { token });
    const body = res?.data as { code?: number; message?: string } | undefined;
    if (!body || body.code !== 0) throw new Error(body?.message || t('list.share.revokeFailed'));
    shareResult.value = null;
    shareVisible.value = false;
    Message.success(t('list.share.revoked'));
  } catch (ex) {
    shareError.value = ex instanceof Error ? ex.message : t('list.share.revokeFailed');
  } finally {
    shareRevoking.value = false;
  }
}

function entityName(): string {
  return state.entity?.displayName || state.entity?.name || 'export';
}

function dateStamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

function chooseImport() {
  importInput.value?.click();
}

async function onImportFile(event: Event) {
  if (!scopedActionsReady.value) return;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  Object.assign(importResult, { file: file.name, message: '', error: '', report: normalizeImportReport(null) });
  try {
    const form = new FormData();
    form.append('file', file);
    const res = await cubeApi.client.request({
      url: `${type}/import`,
      method: 'post',
      data: form,
      params: tenantParam(snapshot) ?? {},
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!tenantScope.isCurrent(snapshot)) return;
    importResult.message = res.data?.message || t('导入成功');
    importResult.report = normalizeImportReport(res.data?.data);
    importVisible.value = true;
    await loadData();
  } catch (ex) {
    if (!tenantScope.isCurrent(snapshot)) return;
    importResult.error = ex instanceof Error ? ex.message : t('list.import.failed');
    importVisible.value = true;
  }
}

// ── 自定义工具栏（C-13） ──
function toolbarButtonType(item: ToolbarItem): 'primary' | 'secondary' | 'outline' {
  const type = (item.type ?? '').toLowerCase();
  if (type === 'primary') return 'primary';
  if (type === 'outline') return 'outline';
  return 'secondary';
}

function toolbarButtonStatus(item: ToolbarItem): 'success' | 'warning' | 'danger' | 'normal' | undefined {
  const type = (item.type ?? '').toLowerCase();
  if (type === 'success' || type === 'warning' || type === 'danger') return type;
  return undefined;
}

/** 危险操作快照：确认前固定租户代数、目标路径、筛选条件、选中项与行数 */
function createScopedAction(keys: (string | number)[] = selectedKeys.value): ScopedActionSnapshot {
  return createScopedActionSnapshot(tenantScope, typePath.value, requestParams(), keys, pagination.total, isTenantUserPage.value);
}

/** 业务查询条件（剔除排序与租户作用域参数，避免只凭 tenantId 就允许删除全部） */
function businessConditionsOf(params: Record<string, unknown>): Record<string, unknown> {
  const business = businessSearchParams(params);
  // 租户成员页：TenantId 的任何大小写变体都不算业务筛选，删除全部必须另有真实条件
  return isTenantUserPage.value ? stripTenantIdParams(business) : business;
}

function currentQuery(): Record<string, unknown> {
  return requestParams();
}

/** 请求参数：搜索条件 + 服务端排序（sort/desc）+ 当前租户作用域 */
function requestParams(snapshot: TenantScopeSnapshot = tenantScope.snapshot()): Record<string, unknown> {
  const params = buildSearchParams(searchFields.value, searchForm) as Record<string, unknown>;
  if (searchForm.sort) {
    params.sort = searchForm.sort;
    if (searchForm.desc === true) params.desc = true;
  }
  return tenantScope.withTenant(params, snapshot.tenantId, isTenantUserPage.value);
}

function withSelectedParams(item: ToolbarItem, captured: ScopedActionSnapshot = createScopedAction()): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const name of item.include ?? []) {
    if (name.toLowerCase() === 'keys') {
      // 后端约定：keys 为选中行主键的逗号串（MenuController.RefreshName 等）
      params.keys = captured.keys.join(',');
    } else {
      // 只取确认时的筛选快照，避免实时表单变化串入旧确认
      if (captured.params[name] !== undefined) params[name] = captured.params[name];
    }
  }
  return tenantScope.withTenant(params, captured.tenantId, isTenantUserPage.value);
}

function runDataAction(field: DataField, record: Record<string, unknown>) {
  if (!scopedActionsReady.value) return;
  if (!rowBelongsToScope(record)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }
  const snapshot = tenantScope.snapshot();
  const type = typePath.value;
  const id = readRowId(record);
  const action = field.dataAction ?? '';
  if (!action) return;
  const params = { ...(id == null ? {} : { id }), ...(tenantParam(snapshot) ?? {}) };
  return cubeApi.client
    .request({ url: `${type}/${action}`, method: 'POST', params })
    .then(() => {
      if (!tenantScope.isCurrent(snapshot)) return;
      Message.success(t('操作成功'));
      return loadData();
    })
    .catch((ex) => {
      if (tenantScope.isCurrent(snapshot)) Message.error(ex instanceof Error ? ex.message : t('操作失败'));
    });
}

function runToolbarItem(item: ToolbarItem) {
  if (!scopedActionsReady.value) return;
  if (needsSelection(item) && !selectedKeys.value.length) {
    Message.warning(t('请先选择数据'));
    return;
  }

  // 点击即快照：确认框打开后即使筛选或选择变化，也按点击时的租户与条件执行
  const captured = createScopedAction();
  if (!tenantScope.isCurrent(captured)) {
    Message.warning(t('list.scopeChanged'));
    return;
  }

  // 自定义渲染器：由皮肤注册，拿到完整上下文
  if (item.kind === 'custom') {
    const renderer = getToolbarRenderer(item.renderer || item.name);
    if (!renderer) return;
    void Promise.resolve(renderer(item, { selectedKeys: captured.keys, query: captured.params, type: captured.type })).catch(
      (ex) => Message.error(ex instanceof Error ? ex.message : t('操作失败')),
    );
    return;
  }

  const exec = async () => {
    if (!tenantScope.isCurrent(captured)) return;
    if (item.kind === 'link') {
      const url = item.url ?? '';
      const query = item.appendQuery ? new URLSearchParams(captured.params as any).toString() : '';
      const target = url + (query ? (url.includes('?') ? '&' : '?') + query : '');
      window.open(target, item.target || '_self');
      return;
    }
    if (item.kind === 'upload') {
      pendingAction.value = item;
      uploadSnapshot = captured;
      actionInput.value?.click();
      return;
    }
    const params = withSelectedParams(item, captured);
    const method = (item.method || 'GET').toUpperCase();
    try {
      await cubeApi.client.request({
        url: `${captured.type}/${item.action}`,
        method,
        params: method === 'GET' ? params : undefined,
        data: method === 'GET' ? undefined : params,
      });
      if (!tenantScope.isCurrent(captured)) return;
      Message.success(t('操作成功'));
      await loadData();
    } catch (ex) {
      if (tenantScope.isCurrent(captured)) Message.error(ex instanceof Error ? ex.message : t('操作失败'));
    }
  };

  if (item.confirm) {
    const modal = Modal.confirm({
      title: item.displayName || item.name,
      content: item.confirm,
      onBeforeOk: async () => {
        if (!tenantScope.isCurrent(captured)) return false;
        await exec();
        return true;
      },
    });
    trackConfirmModal(modal);
  } else {
    void exec();
  }
}

const pendingAction = ref<ToolbarItem | null>(null);
let uploadSnapshot: ScopedActionSnapshot | null = null;

async function onActionFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  const item = pendingAction.value;
  const captured = uploadSnapshot;
  pendingAction.value = null;
  uploadSnapshot = null;
  if (!file || !item || !captured || !tenantScope.isCurrent(captured)) return;
  const form = new FormData();
  form.append('file', file);
  try {
    await cubeApi.client.request({
      url: `${captured.type}/${item.action}`,
      method: 'POST',
      data: form,
      params: tenantParam(captured) ?? {},
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!tenantScope.isCurrent(captured)) return;
    Message.success(t('上传成功'));
    await loadData();
  } catch (ex) {
    if (tenantScope.isCurrent(captured)) Message.error(ex instanceof Error ? ex.message : t('上传失败'));
  }
}

// ── 开发操作（高级菜单中，仅开发模式 + 系统管理员可见） ──
function handleDevelop(action: unknown) {
  if (!scopedActionsReady.value) return;
  const act = String(action ?? '');
  if (!act) return;
  const labels: Record<string, string> = {
    Backup: t('备份数据'),
    BackupAndExport: t('备份并导出'),
    Restore: t('还原备份'),
    Clear: t('清空数据表'),
  };
  const captured = createScopedAction([]);
  const modal = Modal.confirm({
    title: labels[act] ?? act,
    content: act === 'Clear' ? t('将清空当前实体全部数据，且不可恢复，确认继续？') : t('确认执行「{0}」？', labels[act] ?? act),
    okButtonProps: { status: act === 'Clear' ? 'danger' : 'normal' },
    onBeforeOk: async () => {
      if (!tenantScope.isCurrent(captured)) return false;
      try {
        const url = `/api${sharedPath(captured.type)}/Develop`;
        if (act === 'BackupAndExport') {
          const res = await cubeApi.client.get(url, {
            params: { act, ...(tenantParam(captured) ?? {}) },
            responseType: 'blob',
          });
          if (!tenantScope.isCurrent(captured)) return false;
          const body = res && typeof res === 'object' && 'data' in res ? (res as { data?: unknown }).data : res;
          if (!(body instanceof Blob) || body.size === 0) throw new Error(t('备份文件为空'));
          const disposition = String((res as { headers?: Record<string, unknown> })?.headers?.['content-disposition'] ?? '');
          triggerBlobDownload(body, fileNameFrom(disposition) || `${entityName()}_${dateStamp()}.gz`);
          Message.success(t('操作成功'));
          return true;
        }
        const res = await cubeApi.client.get(url, { params: { act, ...(tenantParam(captured) ?? {}) } });
        if (!tenantScope.isCurrent(captured)) return false;
        Message.success(res.data?.message || t('操作成功'));
        if (act === 'Restore' || act === 'Clear') await loadData();
        return true;
      } catch (ex) {
        Message.error(ex instanceof Error ? ex.message : t('操作失败'));
        return false;
      }
    },
  });
  trackConfirmModal(modal);
}

function onRowDblclick(record: Record<string, unknown>) {
  if (state.pageSetting?.enableTableDoubleClick === false) return;
  if (canEdit.value) openEdit(record);
  else void openDetail(record);
}

/** 窄屏操作列的“更多”菜单 */
function onRowAction(action: string, record: Record<string, unknown>) {
  if (action === 'detail') void openDetail(record);
  else if (action === 'edit') openEdit(record);
  else if (action === 'delete') void handleDelete(record);
  else if (action === 'restore') void handleRestore(record);
}

// ── 统计行（C-11） ──
function statValue(field: DataField): string {
  if (!statData.value) return '';
  const value = rawFieldValue(statData.value, field);
  if (value === null || value === undefined || value === '') return '';
  return formatFieldValue(field, value);
}

/** 统计行：主键列显示“总计”，其余按列宽与对齐渲染 */
const statColumns = computed(() => {
  const result = displayFields.value.map((field) => ({
    key: field.name,
    width: withMinColumnWidth(field),
    align: resolveColumnAlign(field),
    text: field.primaryKey ? t('list.summary.total') : statValue(field),
  }));
  if (!result.some((_, index) => displayFields.value[index]?.primaryKey)) {
    result.unshift({ key: '__total', width: 100, align: 'left' as const, text: t('list.summary.total') });
  }
  result.push({ key: '__ops', width: isNarrow.value ? 64 : 170, align: 'left' as const, text: '' });
  return result;
});

// ── AI 助手上下文与填表桥接 ──
let unregisterAiFill: (() => void) | null = null;

// AI 填表目标常驻注册：表单弹窗打开时直接回填；列表页收到时自动打开新增弹窗
watch([formVisible, detailVisible], ([form, detail]) => {
  if (!form && !detail && !configMode.value) setAiPageContext({ page: 'list', mode: 'add', id: 0, query: currentQuery() });
});

// ── 生命周期 ──
/** 租户切换/离页时关闭旧弹窗、清空旧表单与选择，旧确认不得继续操作新租户 */
function resetTransientUi() {
  closeConfirmModals();
  formRequestSeq += 1;
  formLoading.value = false;
  formVisible.value = false;
  formDirty.value = false;
  detailVisible.value = false;
  roleVisible.value = false;
  importVisible.value = false;
  shareVisible.value = false;
  shareResult.value = null;
  shareError.value = '';
  shareLoading.value = false;
  pendingAction.value = null;
  uploadSnapshot = null;
  Object.keys(detailData).forEach((key) => delete detailData[key]);
  clearForm();
  selectedKeys.value = [];
}

watch(
  [typePath, routeTenantId, shareToken],
  ([path, tenantId, token], previous) => {
    const pathChanged = !previous || previous[0] !== path;
    const tenantChanged = !previous || previous[1] !== tenantId;
    const shareChanged = !previous || previous[2] !== token;
    if (!pathChanged && !tenantChanged && !shareChanged) return;

    // 路径变化本身也要作废旧页面在途请求；再按新路由推进租户代数（覆盖 A→B→A）
    if (pathChanged) tenantScope.invalidate();
    tenantScope.setTenant(tenantId);
    resetTransientUi();

    if (pathChanged || shareChanged) {
      pagination.current = 1;
      Object.keys(searchForm).forEach((key) => delete searchForm[key]);
      state.listFields = [];
      state.searchFields = [];
      state.addFields = [];
      state.editFields = [];
      state.detailFields = [];
      state.tableData = [];
      state.pageSetting = null;
      state.entity = null;
      state.toolbar = [];
      state.ui = {};
      allListFields.value = [];
      tableData.value = [];
      statData.value = null;
      pagination.total = 0;
      chartList.value = [];
      chartMapReady.value = false;
      chartMapError.value = '';
      viewMode.value = 'table';
      resetAiPageContext();
      void loadMeta();
      return;
    }

    // 同路由换租户：保留元数据，清空旧筛选与列表后按新 tenantId 重新拉取
    Object.keys(searchForm).forEach((key) => delete searchForm[key]);
    pagination.current = 1;
    pagination.total = 0;
    state.tableData = [];
    tableData.value = [];
    statData.value = null;
    dataError.value = '';
    void loadData();
  },
);

onMounted(() => {
  unregisterAiFill = registerAiFillTarget(applyAiValues);
  syncNarrow();
  void loadMeta();
  window.addEventListener('resize', onChartResize);
  window.addEventListener('resize', syncNarrow);
});

onBeforeUnmount(() => {
  tenantScope.invalidate();
  closeConfirmModals();
  unregisterAiFill?.();
  resetAiPageContext();
  window.removeEventListener('resize', onChartResize);
  window.removeEventListener('resize', syncNarrow);
  if (chartTimer) clearTimeout(chartTimer);
  for (const instance of chartInstances.value) instance?.dispose();
});
</script>

<style scoped>
.dynamic-page {
  padding: 0 16px 16px;
}

/* 列表页头（C-01）：左侧菜单名，右侧菜单备注；长文本省略，窄屏纵向排列 */
.page-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 16px;
  min-width: 0;
  margin-bottom: 12px;
}
.page-title {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--color-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.page-desc {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 60%;
  margin: 0;
  font-size: 12px;
  color: var(--color-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 767px) {
  .page-head {
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
  }
  .page-desc {
    max-width: 100%;
  }
}

.page-loading {
  display: block;
  padding: 48px 0;
}

.page-alert {
  margin-bottom: 12px;
}
.share-expire {
  margin: 0 0 12px;
  color: var(--color-text-2);
  font-size: 13px;
}

.table-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px 0;
}

/* 表单弹窗：宽屏三列、中屏两列、窄屏单列（D-01）；高度受限时仅内容滚动，底部操作栏固定 */
:global(.arco-modal.form-dialog) {
  top: 24px;
  display: flex;
  flex-direction: column;
  width: min(1040px, 92vw);
  max-height: calc(100vh - 48px);
  overflow: hidden;
}
:global(.form-dialog .arco-modal-body) {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}
.form-section + .form-section {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--color-neutral-3);
}
.form-section-title {
  margin: 0 0 12px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--color-text-3);
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 20px;
  align-items: start;
}
.form-field {
  min-width: 0;
}
.form-field--wide {
  grid-column: 1 / -1;
}
.form-grid :deep(.arco-form-item) {
  margin-bottom: 0;
}
.form-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.form-required-hint {
  font-size: 12px;
  color: var(--color-text-3);
}
.form-footer-actions {
  display: flex;
  gap: 12px;
}
@media (max-width: 1199.98px) {
  :global(.arco-modal.form-dialog) {
    width: min(880px, 94vw);
  }
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 959.98px) {
  :global(.arco-modal.form-dialog) {
    top: 0;
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    margin: 0;
    border-radius: 0;
  }
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.config-card {
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.batch-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 8px 12px;
  margin-bottom: 8px;
  border-radius: 4px;
  background: var(--color-primary-light-1);
  border: 1px solid var(--color-primary-light-3);
}
.batch-text {
  font-weight: 600;
  color: rgb(var(--primary-6));
}

.chart-card {
  margin-bottom: 16px;
}

.chart-item {
  width: 100%;
  height: 400px;
}

/* 地图底图不可用时的占位：与画布同高，避免布局跳动 */
.chart-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 400px;
  border: 1px dashed var(--color-border-2);
  border-radius: var(--border-radius-medium);
  background: var(--color-fill-1);
}

.stat-row {
  display: flex;
  align-items: center;
  padding: 8px 0;
  background: var(--color-fill-2);
  border: 1px solid var(--color-border-2);
  border-top: none;
  border-radius: 0 0 4px 4px;
  overflow: hidden;
}

.stat-cell {
  padding: 0 12px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 提示文字独占一行，避免被 Arco 表单项的 flex 行压缩成竖排 */
:deep(.arco-form-item-content-flex) {
  flex-wrap: wrap;
}

.detail-value {
  white-space: pre-wrap;
  word-break: break-all;
}

.detail-json {
  max-height: 320px;
  overflow: auto;
  margin: 0;
  padding: 8px;
  border: 1px solid var(--color-border-2, #e5e6eb);
  border-radius: 4px;
  background: var(--color-fill-1, #f7f8fa);
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}

.detail-group-title {
  margin: 16px 0 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--color-text-3);
}

.detail-group-title:first-child {
  margin-top: 0;
}

.detail-image {
  max-width: 160px;
  max-height: 120px;
  border-radius: 4px;
  border: 1px solid var(--color-border-2);
}

.diagnostics {
  max-width: 640px;
  margin: 0 auto;
  text-align: left;
}

.hidden-input {
  display: none;
}

.cell-image {
  max-width: 64px;
  max-height: 40px;
  border-radius: 4px;
}

.cell-color-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.cell-color {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1px solid var(--color-border-2);
}

.cell-icon {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.cell-dict {
  color: var(--color-text-1);
}

.cell-tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cell-tag {
  display: inline-block;
  padding: 0 6px;
  border-radius: 2px;
  border: 1px solid var(--color-border-2);
  background: var(--color-fill-2);
  font-size: 12px;
  line-height: 18px;
}

.delete-all-conditions {
  color: var(--color-text-3);
  word-break: break-all;
}

.import-actions {
  margin-top: 12px;
}

.import-file {
  margin: 0 0 12px;
  color: var(--color-text-3);
  font-size: 13px;
  word-break: break-all;
}

.import-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.import-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--color-border-2);
  border-radius: var(--border-radius-medium);
  background: var(--color-fill-1);
}

.import-stat__label {
  color: var(--color-text-3);
  font-size: 12px;
}

.import-stat__value {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.2;
}

.import-stat__value--success {
  color: rgb(var(--success-6));
}

.import-stat__value--invalid {
  color: rgb(var(--warning-6));
}

.import-stat__value--failed {
  color: rgb(var(--danger-6));
}

.import-errors-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.import-errors-title {
  color: var(--color-text-2);
  font-size: 13px;
  font-weight: 600;
}

/* 审计页面（SPA-66r）：结论列改为带状态图标的柔和胶囊，扫读更快 */
.audit-outcome {
  display: inline-flex;
}
.audit-outcome-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 11px 2px 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-weight: 600;
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
}
.audit-outcome-badge--success {
  color: #047857;
  border-color: #a7f3d0;
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
}
.audit-outcome-badge--danger {
  color: #b91c1c;
  border-color: #fecaca;
  background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
}
.cell-audit-success {
  color: rgb(var(--success-6));
}
.cell-audit-warning {
  color: rgb(var(--warning-6));
}
.cell-audit-danger {
  color: rgb(var(--danger-6));
}
.cell-audit-info {
  color: rgb(var(--primary-6));
}

/* 列宽上限（SPA-21s）：Arco 的 colgroup 只认 width/minWidth，上限必须落到单元格上。
   后端下发的上限值集中在 80~640（TraceId 160、Action 220、Remark 640 等），
   这里给出常用档位；未列出的档位由下方「通用省略规则」兜底，不产生布局跳动。 */
.data-table :deep(.arco-table-td.cube-col-max-80),
.data-table :deep(.arco-table-th.cube-col-max-80) {
  max-width: 80px;
}
.data-table :deep(.arco-table-td.cube-col-max-120),
.data-table :deep(.arco-table-th.cube-col-max-120) {
  max-width: 120px;
}
.data-table :deep(.arco-table-td.cube-col-max-160),
.data-table :deep(.arco-table-th.cube-col-max-160) {
  max-width: 160px;
}
.data-table :deep(.arco-table-td.cube-col-max-220),
.data-table :deep(.arco-table-th.cube-col-max-220) {
  max-width: 220px;
}
.data-table :deep(.arco-table-td.cube-col-max-320),
.data-table :deep(.arco-table-th.cube-col-max-320) {
  max-width: 320px;
}
.data-table :deep(.arco-table-td.cube-col-max-480),
.data-table :deep(.arco-table-th.cube-col-max-480) {
  max-width: 480px;
}
.data-table :deep(.arco-table-td.cube-col-max-640),
.data-table :deep(.arco-table-th.cube-col-max-640) {
  max-width: 640px;
}
/* 后端声明了区间、但上限不在常用档位时的兜底：省略与悬浮照常生效，宽度由表格分配 */
.data-table :deep(.arco-table-td[class*='cube-col-max-']),
.data-table :deep(.arco-table-th[class*='cube-col-max-']) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 单元格内容同样省略，保证超长文本不会把行撑高 */
.data-table :deep(.arco-table-td[class*='cube-col-max-']) .arco-table-cell,
.data-table :deep(.arco-table-th[class*='cube-col-max-']) .arco-table-cell {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 行底色（C-03）：由 props.rowColor 声明的字段值决定 */
:deep(.row-tone-success td) {
  background: var(--color-success-light-1);
}
:deep(.row-tone-warning td) {
  background: var(--color-warning-light-1);
}
:deep(.row-tone-danger td) {
  background: var(--color-danger-light-1);
}
:deep(.row-tone-info td) {
  background: var(--color-primary-light-1);
}

@media (max-width: 767px) {
  :deep(.arco-table-pagination),
  :deep(.arco-pagination) {
    flex-wrap: wrap;
    justify-content: flex-start;
    row-gap: 8px;
  }

  :deep(.arco-pagination-jumper) {
    display: none;
  }
}
</style>
