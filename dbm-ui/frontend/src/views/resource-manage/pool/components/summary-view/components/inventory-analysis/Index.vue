<!--
 * TencentBlueKing is pleased to support the open source community by making 蓝鲸智云-DB管理系统(BlueKing-BK-DBM) available.
 *
 * Copyright (C) 2017-2023 THL A29 Limited, a Tencent company. All rights reserved.
 *
 * Licensed under the MIT License (the "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at https://opensource.org/licenses/MIT
 *
 * Unless required by applicable law or agreed to in writing, software distributed under the License is distributed
 * on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for
 * the specific language governing permissions and limitations under the License.
-->

<template>
  <div class="inventory-analysis">
    <div class="inventory-scope">
      <div class="inventory-scope-controls">
        <span>{{ t('统计范围') }}：{{ scopeTags.length ? '' : t('全部') }}</span>
        <div
          v-if="scopeTags.length"
          class="inventory-scope-tags">
          <DbTag
            v-for="item in scopeTags.slice(0, 3)"
            :key="item.name"
            closable
            @close="removeFilter(item.name)">
            <button
              class="inventory-scope-edit"
              :disabled="loading"
              :title="item.text"
              type="button"
              @click.stop="scopeRef?.open(item.name)">
              {{ item.text }}
            </button>
          </DbTag>
          <details
            v-if="scopeTags.length > 3"
            class="inventory-scope-overflow">
            <summary>
              <DbTag>+{{ scopeTags.length - 3 }}</DbTag>
            </summary>
            <div class="inventory-scope-more">
              <DbTag
                v-for="item in scopeTags.slice(3)"
                :key="item.name"
                closable
                @close="removeFilter(item.name)">
                <button
                  class="inventory-scope-edit"
                  :disabled="loading"
                  :title="item.text"
                  type="button"
                  @click.stop="scopeRef?.open(item.name)">
                  {{ item.text }}
                </button>
              </DbTag>
            </div>
          </details>
        </div>
        <BkButton
          :disabled="loading"
          text
          theme="primary"
          @click="isScopeShow = true">
          {{ t('调整范围') }}
        </BkButton>
        <BkButton
          v-if="scopeTags.length"
          :disabled="loading"
          text
          theme="primary"
          @click="fetchData({})">
          {{ t('清空') }}
        </BkButton>
      </div>
      <div class="inventory-scope-status">
        <span class="inventory-stat-time">{{ t('统计时间') }}：{{ statTime || '--' }}</span>
        <BkButton
          :disabled="loading"
          text
          theme="primary"
          @click="fetchData(filters)">
          <DbIcon
            class="mr-4"
            type="refresh" />{{ t('刷新数据') }}
        </BkButton>
      </div>
    </div>
    <div class="inventory-overview">
      <div class="inventory-card inventory-total">
        <div class="inventory-card-title">{{ t('主机总数') }}</div>
        <div class="inventory-card-value">
          <strong>{{ overview?.total ?? '--' }}</strong>
          <span>{{ t('台') }}</span>
        </div>
      </div>
      <div class="inventory-card inventory-unused">
        <div class="inventory-card-title">{{ t('可申领主机') }}</div>
        <div class="inventory-unused-metrics">
          <div class="inventory-overview-metric">
            <div>{{ t('总数') }}</div>
            <div class="inventory-card-value">
              <strong>{{ overview?.unused ?? '--' }}</strong>
              <span>{{ t('台') }}</span>
            </div>
          </div>
          <div
            v-for="days in idleDays"
            :key="days"
            class="inventory-overview-metric">
            <div>{{ t('闲置超过n天', { n: days }) }}</div>
            <div
              class="inventory-card-value"
              :class="days >= 90 ? 'inventory-idle-danger' : 'inventory-idle-warning'">
              <strong>{{ overview?.[idleKey(days)] ?? '--' }}</strong>
              <span class="inventory-ratio">{{ formatRatio(overviewRatio(days)) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="inventory-table-panel">
      <div class="inventory-toolbar">
        <span>{{ t('分析维度') }}</span>
        <BkTab
          :active="groupBy"
          class="inventory-dimension-tabs"
          type="card"
          @change="changeGroup">
          <BkTabPanel
            v-for="item in dimensions"
            :key="item.value"
            :disabled="loading"
            :label="item.label"
            :name="item.value" />
        </BkTab>
        <div class="inventory-period">
          <span
            v-if="hasUnclassifiedOutgoing"
            v-bk-tooltips="t('库存出池归类待确认提示')"
            class="inventory-flow-notice">
            {{ t('部分出池统计待确认') }}
          </span>
          <span>{{ t('进出统计时间') }}</span>
          <DbSelect
            :disabled="loading"
            :model-value="timeRange"
            @change="changeTimeRange">
            <DbOption
              v-for="days in timeRanges"
              :key="days"
              :label="t('近 n 天', { n: days })"
              :value="days" />
          </DbSelect>
        </div>
      </div>
      <BkLoading :loading="loading">
        <PrimaryTable
          class="inventory-table"
          :class="{ 'inventory-font-large': settings.fontSize === 'large' }"
          :columns="columns"
          :data="sortedRows"
          :foot-data="rows.length ? [{}] : []"
          row-key="group_value"
          :size="settings.rowSize === 'large' ? undefined : settings.rowSize"
          :sort="sort"
          @sort-change="handleSort">
          <template #empty>
            <EmptyStatus
              :is-anomalies="failed"
              :is-searching="scopeTags.length > 0"
              @clear-search="fetchData({})"
              @refresh="fetchData(filters)" />
          </template>
        </PrimaryTable>
      </BkLoading>
    </div>
    <ScopePanel
      ref="scopeRef"
      v-model:is-show="isScopeShow"
      :search="applyScope"
      :value="filters" />
  </div>
</template>

<script setup lang="ts">
  import BkLoading from 'bkui-vue/lib/loading';
  import dayjs from 'dayjs';
  import { useI18n } from 'vue-i18n';

  import DbResourceModel from '@services/model/db-resource/DbResource';
  import InventoryModel, {
    type InventoryEvent,
    type InventoryIdleMetric,
    type InventoryMetric,
    sumInventoryValues,
  } from '@services/model/db-resource/inventory';
  import {
    getInventoryGroups,
    getInventoryOverview,
    type InventoryFilters,
    type InventoryGroupBy,
    type InventoryTimeRange,
  } from '@services/source/dbresourceResource';

  import { useTableSettings } from '@hooks';

  import { readResourceDbTypes, specialOptionLabelMap, SpecialOptions } from '@common/const';

  import EmptyStatus from '@components/empty-status/EmptyStatus.vue';
  import type { BkUiSettingsChangePayload, BkUiTableCol } from '@components/tdesign-ui/table';

  import fieldLabels from '@views/resource-manage/pool/components/host-list/components/search-box/components/field-labels';

  import ColumnSettings from './components/ColumnSettings.vue';
  import ScopePanel from './components/ScopePanel.vue';

  interface MetricDefinition {
    group: 'inventory' | 'flow' | 'incoming' | 'outgoing';
    key: InventoryMetric | InventoryEvent;
    label: string;
  }
  type IdleDays = 30 | 60 | 90 | 180;
  type MetricSort = { descending: boolean; sortBy: string };

  const { t } = useI18n();
  const router = useRouter();
  const filters = ref<InventoryFilters>({});
  const groupBy = ref<InventoryGroupBy>('resource_type');
  const timeRange = ref<InventoryTimeRange>(30);
  const overview = shallowRef<ServiceReturnType<typeof getInventoryOverview>>();
  const rows = shallowRef<InventoryModel[]>([]);
  const statTime = ref('');
  const loading = ref(false);
  const failed = ref(false);
  const isScopeShow = ref(false);
  const scopeRef = useTemplateRef('scopeRef');
  const sort = ref<MetricSort>({ descending: true, sortBy: 'idle_gt_30' });
  let requestId = 0;

  const idleDays: IdleDays[] = [30, 60, 90, 180];
  const timeRanges: InventoryTimeRange[] = [7, 30, 90];
  const idleKey = (days: IdleDays): InventoryIdleMetric => `idle_gt_${days}`;
  const formatRatio = (value: number | null | undefined) =>
    typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)}%` : '--';
  const overviewRatio = (days: IdleDays) =>
    overview.value && overview.value.unused > 0
      ? Math.round((overview.value[idleKey(days)] / overview.value.unused) * 1000) / 10
      : null;
  const dimensions = computed<{ label: string; value: InventoryGroupBy }[]>(() => [
    { label: t('所属DB类型'), value: 'resource_type' },
    { label: t('地域'), value: 'city' },
    { label: t('可用区'), value: 'sub_zone' },
    { label: t('机型'), value: 'device_class' },
    { label: t('云地域'), value: 'bk_cloud_region' },
    { label: t('云可用区'), value: 'bk_cloud_zone' },
  ]);
  const metricGroups = computed(() => [
    { key: 'inventory', label: t('当前库存') },
    { key: 'flow', label: t('进出统计') },
    { key: 'incoming', label: t('入池来源') },
    { key: 'outgoing', label: t('出池去向') },
  ]);
  const metrics = computed<MetricDefinition[]>(() => [
    { group: 'inventory', key: 'total', label: t('主机总数') },
    { group: 'inventory', key: 'unused', label: t('可申领') },
    ...idleDays.map((days): MetricDefinition => ({
      group: 'inventory',
      key: idleKey(days),
      label: t('闲置超过n天', { n: days }),
    })),
    { group: 'flow', key: 'net', label: t('净增减') },
    { group: 'flow', key: 'incoming', label: t('入池') },
    { group: 'flow', key: 'outgoing', label: t('出池') },
    { group: 'incoming', key: 'hcm_replenish', label: t('补货') },
    { group: 'incoming', key: 'returned', label: t('归还') },
    { group: 'incoming', key: 'fromOtherPool', label: t('其他池转入') },
    { group: 'incoming', key: 'import_resource', label: t('外部导入') },
    { group: 'outgoing', key: 'apply_resource', label: t('业务申领') },
    { group: 'outgoing', key: 'toOtherPool', label: t('转至其他池') },
    { group: 'outgoing', key: 'other', label: t('其他') },
  ]);
  const { settings, updateTableSettings } = useTableSettings('RESOURCE_POOL_INVENTORY_SETTINGS', {
    disabled: ['group_value'],
    hidden: ['hcm_replenish', 'returned', 'fromOtherPool', 'import_resource', 'apply_resource', 'toOtherPool', 'other'],
    rowSize: 'medium',
  });
  const hasUnclassifiedOutgoing = computed(() => rows.value.some((row) => row.hasUnclassifiedOutgoing));
  const scopeTags = computed(() => {
    const labels: Record<string, string> = {
      bk_cloud_region: t('云地域'),
      bk_cloud_zone_list: t('云可用区'),
      labels: t('标签'),
      subzones: t('可用区'),
    };
    return Object.entries(filters.value).map(([name, value]) => ({
      name: name as keyof InventoryFilters,
      text: `${labels[name] || fieldLabels[name] || name}：${name === 'agent_status' ? t(value ? '正常' : '异常') : name === 'for_biz' && value === 0 ? t('公共资源池') : String(value).replaceAll(',', ' | ')}`,
    }));
  });
  const groupName = (value: string) => {
    if (groupBy.value === 'resource_type') {
      return value === '' || value === 'PUBLIC'
        ? specialOptionLabelMap[SpecialOptions.PUBLIC]
        : readResourceDbTypes.find((item) => item.value === value)?.label || value;
    }
    return value || t('未知');
  };
  const visibleMetrics = computed(() => {
    const order = settings.value.order || metrics.value.map((item) => item.key);
    const fieldOrder = new Map(order.map((key, index) => [key, index]));
    const groupOrder = new Map(metricGroups.value.map((item, index) => [item.key, index]));
    // 组顺序固定，只应用组内的个人排序。
    return metrics.value
      .filter((item) => !settings.value.hidden?.includes(item.key))
      .sort(
        (left, right) =>
          (groupOrder.get(left.group) ?? 0) - (groupOrder.get(right.group) ?? 0) ||
          (fieldOrder.get(left.key) ?? order.length) - (fieldOrder.get(right.key) ?? order.length),
      );
  });
  watch(visibleMetrics, (items) => {
    if (!items.some((item) => item.key === sort.value.sortBy)) {
      sort.value = {
        descending: true,
        sortBy: items.some((item) => item.key === 'idle_gt_30') ? 'idle_gt_30' : items[0]?.key || 'total',
      };
    }
  });
  const sortedRows = computed(() =>
    [...rows.value].sort((left, right) => {
      const a = left.getValue(sort.value.sortBy as InventoryMetric);
      const b = right.getValue(sort.value.sortBy as InventoryMetric);
      if (a === null && b !== null) return 1;
      if (b === null && a !== null) return -1;
      const diff = (a ?? 0) - (b ?? 0);
      if (diff) return diff * (sort.value.descending ? -1 : 1);
      if (sort.value.sortBy === 'idle_gt_30') {
        const unusedDiff = right.data.unused - left.data.unused;
        if (unusedDiff) return unusedDiff;
      }
      return right.group_value.localeCompare(left.group_value);
    }),
  );
  const totals = computed(
    () =>
      new Map(metrics.value.map(({ key }) => [key, sumInventoryValues(rows.value.map((row) => row.getValue(key)))])),
  );
  const formatValue = (value: number | null, key: string) =>
    value === null ? '--' : key === 'net' && value > 0 ? `+${value}` : String(value);
  // 主机列表尚不支持云维度、可用区名称和标签 ID，不生成丢条件的链接。
  const canDrillScope = computed(
    () =>
      ['city', 'device_class', 'resource_type'].includes(groupBy.value) &&
      !filters.value.bk_cloud_region &&
      !filters.value.bk_cloud_zone_list &&
      !filters.value.subzones &&
      !filters.value.labels,
  );
  const canDrillRow = (row: InventoryModel, value: number | null) =>
    canDrillScope.value &&
    value !== null &&
    Number.isFinite(value) &&
    value !== 0 &&
    (row.group_value !== '' || groupBy.value === 'resource_type');

  const drillDown = (row: InventoryModel, key: string) => {
    const query = Object.fromEntries(Object.entries(filters.value).map(([name, value]) => [name, String(value)]));
    query[groupBy.value] = row.group_value || 'PUBLIC';
    const days = idleDays.find((value) => idleKey(value) === key);
    query.status =
      key === 'unused' || days !== undefined
        ? DbResourceModel.ResourceStatus.UNUSED
        : [
            DbResourceModel.ResourceStatus.UNUSED,
            DbResourceModel.ResourceStatus.USED_BY_OTHER,
            DbResourceModel.ResourceStatus.FAULT_HAZARD,
            DbResourceModel.ResourceStatus.DISSOLVED,
          ].join(',');
    if (days !== undefined) query.idle_days = String(days);
    if (query.agent_status !== undefined) query.agent_status = filters.value.agent_status ? '1' : '0';
    // 进出字段按用户约定查看同组当前主机，不把历史台次伪装成主机列表筛选条件。
    const route = router.resolve({ name: 'resourcePool', params: { page: 'host-list' }, query });
    window.open(route.href, '_blank', 'noopener,noreferrer');
  };
  const metricColumn = (metric: MetricDefinition): BkUiTableCol => ({
    align: 'right',
    cell: (_createElement, { row }) => {
      const inventoryRow = row as InventoryModel;
      const value = inventoryRow.getValue(metric.key);
      const canDrill = canDrillRow(inventoryRow, value);
      const count = h(
        canDrill ? 'button' : 'span',
        {
          class: {
            'inventory-count-link': canDrill,
            'inventory-negative': metric.key === 'net' && value !== null && value < 0,
            'inventory-positive': metric.key === 'net' && value !== null && value > 0,
          },
          ...(canDrill ? { onClick: () => drillDown(inventoryRow, metric.key), type: 'button' } : {}),
        },
        formatValue(value, metric.key),
      );
      return h('div', { class: 'inventory-cell-value' }, [
        count,
        metric.key.startsWith('idle_gt_')
          ? h(
              'span',
              { class: 'inventory-ratio' },
              formatRatio(inventoryRow.getValue(`${metric.key}_ratio` as InventoryMetric)),
            )
          : null,
      ]);
    },
    colKey: metric.key,
    foot: () => {
      const value = totals.value.get(metric.key) ?? null;
      const unused = totals.value.get('unused');
      return h('div', { class: 'inventory-cell-value' }, [
        h('strong', formatValue(value, metric.key)),
        metric.key.startsWith('idle_gt_')
          ? h(
              'span',
              { class: 'inventory-ratio' },
              formatRatio(value !== null && unused ? Math.round((value / unused) * 1000) / 10 : null),
            )
          : null,
      ]);
    },
    minWidth: metric.key.startsWith('idle_gt_')
      ? 150
      : ['fromOtherPool', 'toOtherPool'].includes(metric.key)
        ? 140
        : 100,
    sorter: true,
    title: `${metric.group === 'incoming' ? '+ ' : metric.group === 'outgoing' ? '− ' : ''}${metric.label}`,
  });
  const saveSettings = (payload: BkUiSettingsChangePayload) => updateTableSettings(payload);
  const columns = computed<BkUiTableCol[]>(() => {
    const inventoryColumns = visibleMetrics.value.filter((item) => item.group === 'inventory').map(metricColumn);
    const flowColumns = visibleMetrics.value.filter((item) => item.group !== 'inventory').map(metricColumn);
    const settingsColumn: BkUiTableCol = {
      cell: () => '',
      colKey: 'settings',
      fixed: 'right',
      foot: () => '',
      resizable: false,
      title: () =>
        h(ColumnSettings, {
          dimensionLabel: dimensions.value.find((item) => item.value === groupBy.value)?.label || '',
          groups: metricGroups.value.map((group) => ({
            ...group,
            fields: metrics.value
              .filter((item) => item.group === group.key)
              .map((item) => ({ field: item.key, label: item.label })),
          })),
          onConfirm: saveSettings,
          value: {
            columns: ['group_value', ...visibleMetrics.value.map((item) => item.key)],
            fontSize: settings.value.fontSize || 'medium',
            hidden: settings.value.hidden || [],
            order: settings.value.order || metrics.value.map((item) => item.key),
            rowSize: settings.value.rowSize || 'medium',
          },
        }),
      width: 30,
    };
    const groups: BkUiTableCol[] = [];
    if (inventoryColumns.length)
      groups.push({ children: inventoryColumns, colKey: 'inventory', title: t('当前库存（台）') });
    if (flowColumns.length)
      groups.push({ children: [...flowColumns, settingsColumn], colKey: 'flow', title: t('进出统计（台次）') });
    else if (groups[0]?.children) groups[0].children.push(settingsColumn);
    return [
      {
        cell: (_createElement, { row }) => groupName((row as InventoryModel).group_value),
        colKey: 'group_value',
        fixed: 'left',
        foot: () => t('合计'),
        minWidth: 150,
        title: dimensions.value.find((item) => item.value === groupBy.value)?.label,
      },
      ...groups,
    ];
  });

  // 所有请求成功后才提交条件和结果，切换维度或时段不重新请求当前库存。
  const fetchData = async (
    params: InventoryFilters,
    dimension = groupBy.value,
    period = timeRange.value,
    refreshOverview = true,
  ) => {
    const id = ++requestId;
    loading.value = true;
    try {
      const [nextOverview, nextGroups] = await Promise.all([
        refreshOverview ? getInventoryOverview(params) : Promise.resolve(overview.value),
        getInventoryGroups({ ...params, group_by: dimension, time_range: period }),
      ]);
      if (id !== requestId) return false;
      overview.value = nextOverview;
      rows.value = nextGroups.groups;
      filters.value = { ...params };
      groupBy.value = dimension;
      timeRange.value = period;
      statTime.value = dayjs(nextGroups.stat_time).format('YYYY-MM-DD HH:mm:ss');
      failed.value = false;
      return true;
    } catch {
      if (id === requestId) failed.value = true;
      return false;
    } finally {
      if (id === requestId) loading.value = false;
    }
  };
  const applyScope = async (value: InventoryFilters) => {
    if (!(await fetchData(value))) {
      throw new Error('Inventory scope query failed');
    }
  };
  const removeFilter = (name: keyof InventoryFilters) => {
    if (loading.value) return;
    const next = { ...filters.value };
    delete next[name];
    if (name === 'city') delete next.subzone_ids;
    if (name === 'bk_cloud_region') delete next.bk_cloud_zone_list;
    fetchData(next);
  };
  const changeGroup = (value: string | number) => {
    if (loading.value || !dimensions.value.some((item) => item.value === value) || value === groupBy.value) return;
    fetchData(filters.value, value as InventoryGroupBy, timeRange.value, false);
  };
  const changeTimeRange = (value: number) => {
    if (loading.value || !timeRanges.includes(value as InventoryTimeRange) || value === timeRange.value) return;
    fetchData(filters.value, groupBy.value, value as InventoryTimeRange, false);
  };
  const handleSort = (value: MetricSort | MetricSort[] | undefined) => {
    sort.value = (Array.isArray(value) ? value[0] : value) || { descending: true, sortBy: 'idle_gt_30' };
  };
  onMounted(() => fetchData(filters.value));
  onBeforeUnmount(() => {
    requestId += 1;
  });
</script>

<style lang="less">
  .inventory-analysis {
    font-size: 12px;
    color: #63656e;
    background: #fff;

    .inventory-scope {
      display: flex;
      padding: 16px 24px;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px 16px;
    }

    .inventory-scope-controls {
      display: flex;
      min-width: 0;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;

      > span,
      > .bk-button {
        flex-shrink: 0;
      }
    }

    .inventory-scope-status {
      display: flex;
      margin-left: auto;
      align-items: center;
      flex-shrink: 0;
      gap: 8px;
    }

    .inventory-scope-tags {
      display: flex;
      min-width: 0;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;

      .dbm-tag span {
        max-width: 180px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .inventory-scope-edit {
      max-width: 180px;
      padding: 0;
      overflow: hidden;
      font: inherit;
      color: inherit;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
      background: transparent;
      border: none;

      &:hover,
      &:focus-visible {
        color: #3a84ff;
      }

      &:disabled {
        cursor: not-allowed;
      }
    }

    .inventory-scope-overflow {
      position: relative;

      summary {
        list-style: none;
        cursor: pointer;
      }
    }

    .inventory-scope-more {
      position: absolute;
      top: 100%;
      left: 0;
      z-index: 10;
      display: flex;
      max-width: 400px;
      padding: 16px;
      background: #fff;
      border: 1px solid #dcdee5;
      border-radius: 2px;
      flex-wrap: wrap;
      gap: 8px;
    }

    .inventory-overview {
      display: flex;
      padding: 0 24px 16px;
      gap: 16px;
    }

    .inventory-card {
      min-width: 0;
      padding: 16px 20px;
      border: 1px solid #dcdee5;
      border-radius: 2px;
    }

    .inventory-total {
      display: flex;
      flex: 1;
      flex-direction: column;
      justify-content: space-between;
    }

    .inventory-unused {
      flex: 4;
    }

    .inventory-card-title {
      margin-bottom: 16px;
      font-size: 14px;
      color: #313238;
    }

    .inventory-unused-metrics {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }

    .inventory-overview-metric {
      padding: 0 16px;

      &:first-child {
        padding-left: 0;
      }

      & + .inventory-overview-metric {
        border-left: 1px solid #dcdee5;
      }
    }

    .inventory-card-value {
      display: flex;
      margin-top: 8px;
      color: #313238;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;

      strong {
        font-size: 16px;
      }
    }

    .inventory-idle-warning strong {
      color: #ff9c01;
    }

    .inventory-idle-danger strong {
      color: #ea3636;
    }

    .inventory-ratio {
      font-size: 12px;
      font-weight: normal;
      color: #979ba5;
    }

    .inventory-table-panel {
      padding: 16px 24px;
    }

    .inventory-toolbar {
      display: flex;
      margin-bottom: 16px;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px 16px;
    }

    .inventory-dimension-tabs {
      .bk-tab-content {
        display: none;
      }
    }

    .inventory-period {
      display: flex;
      margin-left: auto;
      align-items: center;
      gap: 8px;

      .dbm-select {
        width: 120px;
      }
    }

    .inventory-flow-notice {
      color: #ff9c01;
    }

    .inventory-stat-time {
      margin-left: auto;
      color: #979ba5;
      white-space: nowrap;
    }

    .inventory-cell-value {
      display: flex;
      justify-content: flex-end;
      align-items: baseline;
      gap: 8px;
    }

    .inventory-count-link {
      padding: 0;
      font: inherit;
      color: #3a84ff;
      cursor: pointer;
      background: none;
      border: none;
    }

    .inventory-positive {
      color: #3a84ff;
    }

    .inventory-negative {
      color: #ff9c01;
    }

    .inventory-font-large .t-table {
      font-size: 14px;
    }

    .t-table__footer {
      font-weight: bold;
      background: #f5f7fa;
    }
  }
</style>
