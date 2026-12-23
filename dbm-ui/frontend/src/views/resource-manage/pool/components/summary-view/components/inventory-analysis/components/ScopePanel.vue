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
  <DbSideslider v-model:is-show="isShow" :show-leave-confirm="false" :title="t('调整统计范围')" :width="640">
    <div class="inventory-scope-panel">
      <div :key="renderKey" class="inventory-scope-fields">
        <ComFactory ref="hostsRef" class="inventory-scope-full" :model="draft" name="hosts" @change="handleChange" />
        <div class="inventory-scope-field">
          <div class="inventory-scope-label">{{ t('所属业务') }}</div>
          <DbSelect clearable filterable :model-value="typeof draft.for_biz === 'string' ? draft.for_biz : undefined" @change="(value: string) => handleChange('for_biz', value)">
            <DbOption :label="t('公共资源池')" value="0" />
            <DbOption v-for="item in globalBizsStore.bizs" :key="item.bk_biz_id" :label="`${item.name} (${item.bk_biz_id})`" :value="String(item.bk_biz_id)" />
          </DbSelect>
        </div>
        <ComFactory v-for="name in fields" v-show="showMore || primaryFields.includes(name)" :key="name" ref="fieldRefs" :model="draft" :name="name" @change="handleChange" />
        <div v-show="showMore" class="inventory-scope-field">
          <div class="inventory-scope-label">{{ t('标签') }}</div>
          <Labels :value="arrayValue('labels')" @change="(value: string[]) => handleChange('labels', value)" />
        </div>
        <div v-for="item in extraFields" :key="item.name" v-show="showMore" class="inventory-scope-field">
          <div class="inventory-scope-label">{{ item.label }}</div>
          <DbTagInput :model-value="arrayValue(item.name)" mode="free-input" multiple :placeholder="t('请输入')" @change="(value: string[]) => handleChange(item.name, value)" />
        </div>
      </div>
      <BkButton class="mt-16" text theme="primary" @click="showMore = !showMore">
        {{ showMore ? t('收起条件') : t('更多条件') }}<DbIcon :type="showMore ? 'up-big' : 'down-big'" />
      </BkButton>
    </div>
    <template #footer>
      <BkButton class="w-88" :loading="loading" theme="primary" @click="handleApply">{{ t('确定') }}</BkButton>
      <BkButton class="ml-8 w-88" :disabled="loading" @click="handleClear">{{ t('清空') }}</BkButton>
      <BkButton class="ml-8 w-88" :disabled="loading" @click="isShow = false">{{ t('取消') }}</BkButton>
    </template>
  </DbSideslider>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n';

  import type { InventoryFilters } from '@services/source/dbresourceResource';

  import { useGlobalBizs } from '@stores';

  import ComFactory from '@views/resource-manage/pool/components/host-list/components/search-box/components/com-factory/Index.vue';
  import fieldConfig from '@views/resource-manage/pool/components/host-list/components/search-box/components/field-config';

  import Labels from './Labels.vue';

  interface Props {
    loading: boolean;
    value: InventoryFilters;
  }
  type Emits = (e: 'apply', value: InventoryFilters) => void;

  const props = defineProps<Props>();
  const emits = defineEmits<Emits>();
  const isShow = defineModel<boolean>('isShow', { default: false });
  const { t } = useI18n();
  const globalBizsStore = useGlobalBizs();
  const fieldRefs = useTemplateRef<InstanceType<typeof ComFactory>[]>('fieldRefs');
  const hostsRef = useTemplateRef<InstanceType<typeof ComFactory>>('hostsRef');
  const draft = ref<Record<string, unknown>>({});
  const showMore = ref(false);
  const renderKey = ref(0);
  const primaryFields = ['resource_type', 'city', 'spec_id', 'device_class'];
  const fields = [...primaryFields, 'cpu', 'mem', 'disk', 'disk_type', 'mount_point', 'os_type', 'os_names', 'bk_cloud_ids', 'agent_status'];
  const extraFields = computed<{ label: string; name: keyof InventoryFilters }[]>(() => [
    { label: t('云地域'), name: 'bk_cloud_region' },
    { label: t('云可用区'), name: 'bk_cloud_zone_list' },
    { label: t('可用区名称'), name: 'subzones' },
  ]);
  const arrayValue = (name: keyof InventoryFilters): string[] => {
    const value = draft.value[name];
    return Array.isArray(value) ? value.map(String) : typeof value === 'string' ? value.split(',').filter(Boolean) : [];
  };
  watch(isShow, (value) => {
    if (!value) return;
    draft.value = Object.fromEntries(Object.entries(props.value).map(([name, item]) => {
      if (name === 'agent_status') return [name, item ? 1 : 0];
      if (name === 'for_biz') return [name, String(item)];
      if (name === 'labels' || extraFields.value.some((field) => field.name === name) || fieldConfig[name]?.type === 'array') {
        return [name, String(item).split(',')];
      }
      if (fieldConfig[name]?.type === 'rang') {
        return [name, String(item).split('-').map((endpoint) => endpoint === '' ? '' : Number(endpoint))];
      }
      return [name, item];
    }));
    showMore.value = Object.keys(props.value).some((name) => !['hosts', 'for_biz', 'subzone_ids', ...primaryFields].includes(name));
    renderKey.value += 1;
  });
  const handleChange = (name: string, value: unknown) => {
    if (name === 'city') delete draft.value.subzone_ids;
    if (name === 'resource_type') delete draft.value.spec_id;
    if (name === 'bk_cloud_region') delete draft.value.bk_cloud_zone_list;
    draft.value = { ...draft.value, [name]: value };
  };
  const handleClear = () => {
    draft.value = {};
    renderKey.value += 1;
  };
  const handleApply = async () => {
    if (props.loading) return;
    try {
      await Promise.all([hostsRef.value?.getValue(), ...(fieldRefs.value || []).map((item) => item.getValue())]);
    } catch {
      return;
    }
    const params: Record<string, string | number | boolean> = {};
    Object.entries(draft.value).forEach(([name, value]) => {
      if (value === undefined || value === null || value === '') return;
      if (name === 'agent_status') {
        params[name] = value === 1;
      } else if (name === 'for_biz' || name === 'spec_id') {
        if (Number.isFinite(Number(value))) params[name] = Number(value);
      } else if (Array.isArray(value)) {
        if (!value.some((item) => item !== '' && item !== undefined && item !== null)) return;
        params[name] = value.map((item) => item ?? '').join(fieldConfig[name]?.type === 'rang' ? '-' : ',');
      } else if (typeof value === 'string' || typeof value === 'number') {
        params[name] = String(value);
      }
    });
    emits('apply', params as InventoryFilters);
  };
</script>

<style lang="less" scoped>
  .inventory-scope-panel {
    padding: 24px;

    .inventory-scope-fields {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 24px 16px;
    }

    .inventory-scope-full {
      grid-column: 1 / -1;
    }

    .inventory-scope-field {
      min-width: 0;
      padding: 0 6px;
    }

    .inventory-scope-label {
      margin-bottom: 6px;
      font-size: 12px;
      line-height: 20px;
      color: #63656e;
    }
  }
</style>
