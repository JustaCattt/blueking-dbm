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
  <Popup
    v-model:visible="visible"
    :overlay-inner-style="{ padding: 0 }"
    placement="bottom-end"
    :show-arrow="false"
    trigger="click"
    @visible-change="handleVisibleChange">
    <button
      :aria-label="t('列设置')"
      class="inventory-settings-trigger"
      type="button">
      <SettingIcon />
    </button>
    <template #content>
      <div class="inventory-column-settings">
        <BkTab
          v-model:active="activeTab"
          type="card">
          <BkTabPanel
            :label="t('字段设置')"
            name="fields">
            <DbInput
              v-model="keyword"
              class="inventory-settings-search"
              clearable
              :placeholder="t('输入关键词')" />
            <div class="inventory-settings-fields">
              <BkCheckbox
                :indeterminate="isSomeChecked(allFields)"
                :model-value="isAllChecked(allFields)"
                @change="(checked: boolean) => checkFields(allFields, checked)">
                {{ t('全选') }}
              </BkCheckbox>
              <div class="inventory-settings-fixed">
                <BkCheckbox
                  disabled
                  :model-value="true">
                  {{ dimensionLabel }}
                </BkCheckbox>
              </div>
              <section
                v-for="group in filteredGroups"
                :key="group.key"
                class="inventory-settings-group">
                <BkCheckbox
                  :indeterminate="isSomeChecked(group.fields)"
                  :model-value="isAllChecked(group.fields)"
                  @change="(checked: boolean) => checkFields(group.fields, checked)">
                  {{ group.label }}
                </BkCheckbox>
                <Vuedraggable
                  :disabled="Boolean(keyword)"
                  handle=".inventory-settings-grip"
                  item-key="field"
                  :list="groupOrders[group.key]"
                  @end="syncOrder">
                  <template #item="{ element: field }">
                    <div
                      v-show="group.fieldKeys.has(field.field)"
                      class="inventory-settings-item">
                      <BkCheckbox
                        :model-value="!draft.hidden.includes(field.field)"
                        @change="(checked: boolean) => checkFields([field], checked)">
                        {{ field.label }}
                      </BkCheckbox>
                      <DbIcon
                        class="inventory-settings-grip"
                        type="drag" />
                    </div>
                  </template>
                </Vuedraggable>
              </section>
              <span v-if="!filteredGroups.length">{{ t('无匹配字段') }}</span>
            </div>
          </BkTabPanel>
          <BkTabPanel
            :label="t('外观设置')"
            name="appearance">
            <div class="inventory-settings-appearance">
              <div>{{ t('字体大小') }}</div>
              <BkRadioGroup
                v-model="draft.fontSize"
                class="mt-8 mb-24">
                <BkRadioButton label="medium">{{ t('标准') }}</BkRadioButton>
                <BkRadioButton label="large">{{ t('偏大') }}</BkRadioButton>
              </BkRadioGroup>
              <div>{{ t('表格行高') }}</div>
              <BkRadioGroup
                v-model="draft.rowSize"
                class="mt-8">
                <BkRadioButton label="mini">{{ t('迷你') }}</BkRadioButton>
                <BkRadioButton label="small">{{ t('小') }}</BkRadioButton>
                <BkRadioButton label="medium">{{ t('标准') }}</BkRadioButton>
                <BkRadioButton label="large">{{ t('大') }}</BkRadioButton>
              </BkRadioGroup>
            </div>
          </BkTabPanel>
        </BkTab>
        <div class="inventory-settings-footer">
          <template v-if="isDiscardConfirm">
            <span>{{ t('列设置尚未保存，是否放弃修改？') }}</span>
            <BkButton
              size="small"
              theme="primary"
              @click="isDiscardConfirm = false">
              {{ t('继续编辑') }}
            </BkButton>
            <BkButton
              size="small"
              @click="close">
              {{ t('放弃修改') }}
            </BkButton>
          </template>
          <template v-else>
            <span v-if="!hasVisibleMetric">{{ t('至少保留一个指标列') }}</span>
            <BkButton
              :disabled="!hasVisibleMetric"
              size="small"
              theme="primary"
              @click="confirm">
              {{ t('确定') }}
            </BkButton>
            <BkButton
              size="small"
              @click="cancel">
              {{ t('取消') }}
            </BkButton>
          </template>
        </div>
      </div>
    </template>
  </Popup>
</template>

<script setup lang="ts">
  import { SettingIcon } from 'tdesign-icons-vue-next';
  import { Popup } from 'tdesign-vue-next';
  import { useI18n } from 'vue-i18n';
  import Vuedraggable from 'vuedraggable';

  import type { BkUiSettingsChangePayload, BkUiSettingsField } from '@components/tdesign-ui/table';

  interface Group {
    fields: BkUiSettingsField[];
    key: string;
    label: string;
  }
  interface Props {
    dimensionLabel: string;
    groups: Group[];
    value: BkUiSettingsChangePayload;
  }
  type Emits = (e: 'confirm', value: BkUiSettingsChangePayload) => void;

  const props = defineProps<Props>();
  const emits = defineEmits<Emits>();
  const { t } = useI18n();
  const visible = ref(false);
  const activeTab = ref('fields');
  const keyword = ref('');
  const isDiscardConfirm = ref(false);
  const draft = ref<BkUiSettingsChangePayload>({
    ...props.value,
    hidden: [...props.value.hidden],
    order: [...props.value.order],
  });
  const groupOrders = ref<Record<string, BkUiSettingsField[]>>({});
  const snapshot = ref('');

  const filteredGroups = computed(() => {
    const word = keyword.value.trim().toLowerCase();
    return props.groups
      .map((group) => {
        const fields = (groupOrders.value[group.key] || group.fields).filter(
          (field) => group.label.toLowerCase().includes(word) || field.label.toLowerCase().includes(word),
        );
        return { ...group, fieldKeys: new Set(fields.map((field) => field.field)), fields };
      })
      .filter((group) => group.fields.length);
  });
  const allFields = computed(() => filteredGroups.value.flatMap((group) => group.fields));
  const hasVisibleMetric = computed(() =>
    props.groups.some((group) => group.fields.some((field) => !draft.value.hidden.includes(field.field))),
  );
  const isDirty = computed(() => JSON.stringify(draft.value) !== snapshot.value);
  const isAllChecked = (fields: BkUiSettingsField[]) =>
    fields.length > 0 && fields.every((field) => !draft.value.hidden.includes(field.field));
  const isSomeChecked = (fields: BkUiSettingsField[]) =>
    !isAllChecked(fields) && fields.some((field) => !draft.value.hidden.includes(field.field));
  const checkFields = (fields: BkUiSettingsField[], checked: boolean) => {
    const hidden = new Set(draft.value.hidden);
    fields.forEach((field) => {
      if (checked) hidden.delete(field.field);
      else hidden.add(field.field);
    });
    draft.value.hidden = [...hidden];
  };
  const syncOrder = () => {
    draft.value.order = props.groups.flatMap((group) =>
      (groupOrders.value[group.key] || []).map((field) => field.field),
    );
  };
  const handleVisibleChange = (nextVisible: boolean) => {
    if (!nextVisible) {
      if (isDirty.value) {
        visible.value = true;
        isDiscardConfirm.value = true;
      }
      return;
    }
    if (isDiscardConfirm.value) return;
    keyword.value = '';
    activeTab.value = 'fields';
    draft.value = { ...props.value, hidden: [...props.value.hidden], order: [...props.value.order] };
    const fieldOrder = new Map(props.value.order.map((field, index) => [field, index]));
    groupOrders.value = Object.fromEntries(
      props.groups.map((group) => [
        group.key,
        [...group.fields].sort(
          (left, right) =>
            (fieldOrder.get(left.field) ?? props.value.order.length) -
            (fieldOrder.get(right.field) ?? props.value.order.length),
        ),
      ]),
    );
    snapshot.value = JSON.stringify(draft.value);
  };
  const close = () => {
    snapshot.value = JSON.stringify(draft.value);
    isDiscardConfirm.value = false;
    visible.value = false;
  };
  const cancel = () => {
    if (isDirty.value) isDiscardConfirm.value = true;
    else close();
  };
  const confirm = () => {
    if (!hasVisibleMetric.value) return;
    if (!isDirty.value) {
      close();
      return;
    }
    syncOrder();
    emits('confirm', {
      ...draft.value,
      columns: ['group_value', ...draft.value.order.filter((key) => !draft.value.hidden.includes(key))],
      hidden: [...draft.value.hidden],
      order: [...draft.value.order],
    });
    close();
  };
</script>

<style lang="less">
  .inventory-settings-trigger {
    padding: 0;
    color: #63656e;
    cursor: pointer;
    background: transparent;
    border: none;
  }

  .inventory-column-settings {
    display: flex;
    width: 360px;
    max-height: 500px;
    overflow: hidden;
    font-size: 12px;
    font-weight: normal;
    color: #63656e;
    text-align: left;
    white-space: normal;
    border-radius: 2px;
    flex-direction: column;

    .bk-tab {
      flex: 1;
      min-height: 0;
    }

    .bk-tab-header {
      height: 42px;
      border: none;
      flex-shrink: 0;
    }

    .bk-tab-header-nav {
      flex: 1;
      margin-bottom: 0;
      border: none;
    }

    .bk-tab-header-item {
      flex: 1;
      height: 42px;
      color: #63656e;
      background: #f0f1f5;
      border: none;

      &.bk-tab-header--active {
        color: #3a84ff;
        background: #fff;
      }
    }

    .bk-checkbox {
      font-size: 12px;
      justify-content: flex-start;
    }

    .bk-tab-content {
      max-height: 360px;
      min-height: 220px;
      padding: 16px 0 0;
      overflow-y: auto;
      box-sizing: border-box;
    }

    .inventory-settings-search {
      width: calc(100% - 32px);
      margin: 0 16px 8px;
      border-color: #dcdee5;
      border-width: 0 0 1px;
      border-radius: 0;
    }

    .inventory-settings-fields {
      padding: 0 16px 16px;
      box-sizing: border-box;

      > .bk-checkbox {
        display: flex;
        width: 100%;
        min-height: 32px;
        align-items: center;
        justify-content: flex-start;
        justify-self: start;
      }
    }

    .inventory-settings-fixed {
      display: flex;
      min-height: 32px;
      align-items: center;
    }

    .inventory-settings-group {
      padding-top: 8px;
      margin-top: 8px;
      border-top: 1px solid #dcdee5;

      > .bk-checkbox {
        display: flex;
        width: 100%;
        min-height: 32px;
        font-weight: bold;
        align-items: center;
        justify-content: flex-start;
        justify-self: start;
      }
    }

    .inventory-settings-item {
      display: flex;
      min-height: 32px;
      padding: 0 8px 0 24px;
      border-radius: 2px;
      align-items: center;
      gap: 8px;

      &:hover {
        background: #f5f7fa;
      }

      > .bk-checkbox {
        flex: 1;
        min-width: 0;
      }
    }

    .inventory-settings-grip {
      flex-shrink: 0;
      margin-left: auto;
      color: #979ba5;
      cursor: move;
    }

    .inventory-settings-appearance {
      padding: 0 16px 24px;
    }

    .inventory-settings-footer {
      display: flex;
      padding: 16px;
      border-top: 1px solid #dcdee5;
      justify-content: flex-end;
      flex-wrap: wrap;
      flex-shrink: 0;
      gap: 8px;

      > .bk-button {
        min-width: 88px;
      }

      span {
        width: 100%;
      }
    }
  }
</style>
