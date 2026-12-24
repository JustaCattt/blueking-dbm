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
  <DbSelect
    collapse-tags
    filterable
    :model-value="value"
    multiple
    multiple-mode="tag"
    :remote-method="search"
    :scroll-loading="loading"
    @change="(items: string[]) => emits('change', items)"
    @scroll-end="loadMore">
    <DbOption
      v-for="item in options"
      :key="item.id"
      :label="item.value"
      :value="String(item.id)" />
  </DbSelect>
</template>

<script setup lang="ts">
  import { listTag } from '@services/source/tag';

  interface Props {
    value: string[];
  }
  type Emits = (e: 'change', value: string[]) => void;

  const props = defineProps<Props>();
  const emits = defineEmits<Emits>();
  const options = shallowRef<ServiceReturnType<typeof listTag>['results']>([]);
  const loading = ref(false);
  const keyword = ref('');
  let offset = 0;
  let count = 0;
  let requestId = 0;
  const limit = 20;

  const fetchOptions = async (reset: boolean) => {
    const id = ++requestId;
    loading.value = true;
    const nextOffset = reset ? 0 : offset + limit;
    try {
      const data = await listTag({ limit, offset: nextOffset, type: 'resource', value: keyword.value });
      if (id !== requestId) return;
      const preserved = reset ? options.value.filter((item) => props.value.includes(String(item.id))) : options.value;
      options.value = [...new Map([...preserved, ...data.results].map((item) => [item.id, item])).values()];
      offset = nextOffset;
      count = data.count;
    } catch {
      // 请求层统一提示错误；保留已选标签，允许重试。
    } finally {
      if (id === requestId) loading.value = false;
    }
  };
  const search = (value: string) => {
    keyword.value = value;
    fetchOptions(true);
  };
  const loadMore = () => {
    if (!loading.value && offset + limit < count) fetchOptions(false);
  };
  watch(
    () => props.value.join(','),
    async (_ids, _previousIds, onCleanup) => {
      const loadedIds = new Set(options.value.map((item) => String(item.id)));
      const ids = props.value.filter((id) => !loadedIds.has(id)).join(',');
      if (!ids) return;
      let active = true;
      onCleanup(() => { active = false; });
      try {
        const data = await listTag({ ids, type: 'resource' });
        if (!active) return;
        const selected = data.results.filter((item) => props.value.includes(String(item.id)));
        options.value = [...new Map([...options.value, ...selected].map((item) => [item.id, item])).values()];
      } catch {
        // 回显失败不清空已选 ID。
      }
    },
    { immediate: true },
  );
  onMounted(() => fetchOptions(true));
  onBeforeUnmount(() => {
    requestId += 1;
  });
</script>
