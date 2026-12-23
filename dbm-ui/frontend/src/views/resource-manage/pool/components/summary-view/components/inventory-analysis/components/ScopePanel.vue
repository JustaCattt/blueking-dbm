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
  <SearchBox
    ref="searchRef"
    v-model:is-show="isShow"
    advanced-only
    :applied="applied"
    :excluded-fields="['status', 'idle_days', 'label_names']"
    :is-business="false"
    :search="handleSearch"
    @clear-draft="extraDraft = {}"
    @locate-field="handleLocateField">
    <template #fields>
      <div
        ref="extraFieldsRef"
        class="inventory-scope-fields">
        <div
          data-search-field="labels"
          tabindex="-1">
          <div class="inventory-scope-label">{{ t('标签') }}</div>
          <Labels
            :value="arrayValue('labels')"
            @change="(value: string[]) => handleExtraChange('labels', value)" />
        </div>
        <div
          v-for="item in extraFields"
          :key="item.name"
          :data-search-field="item.name"
          tabindex="-1">
          <div class="inventory-scope-label">{{ item.label }}</div>
          <DbTagInput
            mode="free-input"
            :model-value="arrayValue(item.name)"
            multiple
            :placeholder="t('请输入')"
            @change="(value: string[]) => handleExtraChange(item.name, value)" />
        </div>
      </div>
    </template>
  </SearchBox>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n';

  import type { InventoryFilters } from '@services/source/dbresourceResource';

  import SearchBox from '@views/resource-manage/pool/components/host-list/components/search-box/Index.vue';
  import {
    normalizeSearch,
    type SearchParams,
  } from '@views/resource-manage/pool/components/host-list/components/search-box/search';

  import Labels from './Labels.vue';

  interface Props {
    search: (value: InventoryFilters) => Promise<void>;
    value: InventoryFilters;
  }
  type ExtraField = 'labels' | 'bk_cloud_region' | 'bk_cloud_zone_list' | 'subzones';

  const props = defineProps<Props>();
  const isShow = defineModel<boolean>('isShow', { default: false });
  const { t } = useI18n();
  const searchRef = useTemplateRef('searchRef');
  const extraFieldsRef = useTemplateRef('extraFieldsRef');
  const extraDraft = ref<Pick<InventoryFilters, ExtraField>>({});
  const applied = computed(() =>
    normalizeSearch({
      ...props.value,
      agent_status: props.value.agent_status === undefined ? undefined : props.value.agent_status ? '1' : '0',
    }),
  );
  const extraFields = computed<{ label: string; name: ExtraField }[]>(() => [
    { label: t('云地域'), name: 'bk_cloud_region' },
    { label: t('云可用区'), name: 'bk_cloud_zone_list' },
    { label: t('可用区名称'), name: 'subzones' },
  ]);

  watch(isShow, (value) => {
    if (value) {
      extraDraft.value = Object.fromEntries(
        (['labels', 'bk_cloud_region', 'bk_cloud_zone_list', 'subzones'] as const)
          .filter((name) => props.value[name] !== undefined)
          .map((name) => [name, props.value[name]]),
      );
    }
  });

  const arrayValue = (name: ExtraField) => extraDraft.value[name]?.split(',').filter(Boolean) ?? [];
  const handleExtraChange = (name: ExtraField, value: string[]) => {
    const next = { ...extraDraft.value };
    if (value.length) {
      next[name] = value.join(',');
    } else {
      delete next[name];
    }
    if (name === 'bk_cloud_region') {
      delete next.bk_cloud_zone_list;
    }
    extraDraft.value = next;
  };

  const handleSearch = async (value: SearchParams) => {
    // 主机列表的界面辅助字段和状态不属于库存统计筛选协议。
    const params: InventoryFilters = Object.fromEntries(
      Object.entries(value).filter(
        ([name]) =>
          !['agent_status', 'for_biz', 'idle_days', 'label_names', 'spec_id', 'spec_machine_type', 'status'].includes(
            name,
          ),
      ),
    );
    if (value.for_biz !== undefined) params.for_biz = Number(value.for_biz);
    if (value.spec_id !== undefined) params.spec_id = Number(value.spec_id);
    if (value.agent_status !== undefined) params.agent_status = value.agent_status === '1';
    await props.search({ ...params, ...extraDraft.value });
  };

  const handleLocateField = async (field: string) => {
    await nextTick();
    const target = extraFieldsRef.value?.querySelector<HTMLElement>(`[data-search-field="${field}"]`);
    if (!target) return;
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
    const select = target.querySelector<HTMLElement>('.dbm-select:not(.is-disabled) .dbm-select-trigger');
    if (select) {
      select.click();
      return;
    }
    const input = target.querySelector<HTMLInputElement>('input:not(:disabled)');
    (input ?? target).focus({ preventScroll: true });
  };

  const open = (field: keyof InventoryFilters) => searchRef.value?.openSearch(field);
  defineExpose({ open });
</script>

<style lang="less" scoped>
  .inventory-scope-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 16px;
    margin-top: 24px;

    .inventory-scope-label {
      margin-bottom: 8px;
      font-size: 12px;
      color: #63656e;
    }
  }
</style>
