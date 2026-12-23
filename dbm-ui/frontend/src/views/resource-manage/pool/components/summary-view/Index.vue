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
  <div>
    <BkTab v-model:active="activeTab" class="summary-analysis-tabs" type="unborder-card">
      <BkTabPanel :label="t('资源分布统计')" name="distribution" />
      <BkTabPanel :label="t('库存与闲置分析')" name="inventory" />
    </BkTab>
    <KeepAlive>
      <List v-if="activeTab === 'distribution'" />
      <InventoryAnalysis v-else />
    </KeepAlive>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n';

  import InventoryAnalysis from './components/inventory-analysis/Index.vue';
  import List from './components/list/Index.vue';

  const { t } = useI18n();
  const activeTab = ref('distribution');
</script>

<style lang="less" scoped>
  .summary-analysis-tabs {
    margin-bottom: 16px;
    background: #fff;

    :deep(.bk-tab-content) { display: none; }
  }
</style>
