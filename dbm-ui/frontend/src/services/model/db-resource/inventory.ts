/*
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
 */

export interface InventoryCounts {
  idle_gt_180: number;
  idle_gt_30: number;
  idle_gt_60: number;
  idle_gt_90: number;
  total: number;
  unused: number;
}

export type InventoryEvent =
  | 'apply_resource'
  | 'hcm_remove'
  | 'hcm_replenish'
  | 'import_resource'
  | 'recycled'
  | 'remove_host'
  | 'return_fault'
  | 'return_offline'
  | 'return_recycle'
  | 'return_terminate'
  | 'to_fault'
  | 'to_recycle'
  | 'undo_import';

export type InventoryIdleMetric = 'idle_gt_30' | 'idle_gt_60' | 'idle_gt_90' | 'idle_gt_180';
export type InventoryRatioMetric = `${InventoryIdleMetric}_ratio`;
export type InventoryMetric = keyof InventoryCounts | InventoryRatioMetric | 'fromOtherPool' | 'incoming' | 'net' | 'other' | 'outgoing' | 'returned' | 'toOtherPool';
export type InventoryGroupData = InventoryCounts & {
  group_value: string;
} & Partial<Record<InventoryEvent | InventoryRatioMetric, number | null>>;

// 缺失或 null 代表未知，不能当成没有记录。
export const sumInventoryValues = (values: (number | null | undefined)[]): number | null => {
  let total = 0;
  for (const value of values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return null;
    }
    total += value;
  }
  return total;
};

export default class Inventory {
  readonly data: InventoryGroupData;

  constructor(payload: InventoryGroupData) {
    this.data = payload;
  }

  get fromOtherPool() {
    return sumInventoryValues([this.data.return_fault, this.data.return_recycle]);
  }

  get group_value() {
    return this.data.group_value;
  }

  get hasUnclassifiedOutgoing() {
    // 待 PEER 确认：新版仍未说明这三项的归类，非零或未知时不能展示漏计总量。
    return [this.data.hcm_remove, this.data.recycled, this.data.remove_host].some((value) => value !== 0);
  }

  get incoming() {
    return sumInventoryValues([this.data.hcm_replenish, this.data.import_resource, this.returned, this.fromOtherPool]);
  }

  get net() {
    return this.incoming === null || this.outgoing === null ? null : this.incoming - this.outgoing;
  }

  get other() {
    return this.data.undo_import ?? null;
  }

  get outgoing() {
    return this.hasUnclassifiedOutgoing ? null : sumInventoryValues([this.data.apply_resource, this.toOtherPool, this.other]);
  }

  get returned() {
    return sumInventoryValues([this.data.return_offline, this.data.return_terminate]);
  }

  get toOtherPool() {
    return sumInventoryValues([this.data.to_fault, this.data.to_recycle]);
  }

  getValue(metric: InventoryMetric | InventoryEvent): number | null {
    if (metric.endsWith('_ratio')) {
      const ratioMetric = metric as InventoryRatioMetric;
      const ratio = this.data[ratioMetric];
      if (ratio !== undefined) {
        return ratio;
      }
      const count = this.data[ratioMetric.slice(0, -6) as InventoryIdleMetric];
      return this.data.unused > 0 ? Math.round((count / this.data.unused) * 1000) / 10 : null;
    }
    if (metric in this.data) {
      return this.data[metric as keyof InventoryCounts | InventoryEvent] ?? null;
    }
    switch (metric) {
      case 'fromOtherPool':
        return this.fromOtherPool;
      case 'incoming':
        return this.incoming;
      case 'net':
        return this.net;
      case 'other':
        return this.other;
      case 'outgoing':
        return this.outgoing;
      case 'returned':
        return this.returned;
      case 'toOtherPool':
        return this.toOtherPool;
      default:
        return null;
    }
  }
}
