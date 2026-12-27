import panjiaRequest from './index';
import type { PageQuery, PageResult } from './types';

/** 雪花 ID 可能超出 JS 安全整数范围，统一按字符串/数字透传 */
export type AssetId = string | number;

export interface AssetQuery extends PageQuery {
  keyword?: string;
  storeName?: string;
  category?: string;
  status?: string;
  purchaseDateStart?: string;
  purchaseDateEnd?: string;
}

/** 资产台账行（含后端动态计算的折旧字段） */
export interface AssetRecord {
  id: AssetId;
  assetNo: string;
  storeName: string;
  assetName: string;
  category: string;
  specModel?: string;
  quantity: number;
  unit?: string;
  purchaseDate?: string;
  unitPrice: number;
  originalValue: number;
  usefulLife: number;
  residualRate: number;
  monthlyDepreciation: number;
  depreciatedMonths: number;
  accumulatedDepreciation: number;
  netValue: number;
  netRate: number;
  location?: string;
  keeper?: string;
  status: string;
  supplier?: string;
  warrantyEnd?: string;
  remark?: string;
  createTime?: string;
}

export interface AssetSaveForm {
  assetNo?: string;
  storeName: string;
  assetName: string;
  category: string;
  specModel?: string;
  quantity: number;
  unit?: string;
  purchaseDate?: string;
  unitPrice: number;
  usefulLife: number;
  residualRate: number;
  location?: string;
  keeper?: string;
  status: string;
  supplier?: string;
  warrantyEnd?: string;
  remark?: string;
}

/** 列表跨页汇总 */
export interface AssetSummary {
  itemCount: number;
  quantityTotal: number;
  originalValue: number;
  accumulatedDepreciation: number;
  netValue: number;
  netRate: number;
}

export interface AssetOption {
  id: AssetId;
  assetNo: string;
  assetName: string;
  storeName: string;
  category: string;
  quantity: number;
  unit?: string;
  status: string;
  warrantyEnd?: string;
}

export interface AssetCheckQuery extends PageQuery {
  batchNo?: string;
  storeName?: string;
  keyword?: string;
  checkDateStart?: string;
  checkDateEnd?: string;
}

export interface AssetCheckRecord {
  id: AssetId;
  batchNo: string;
  checkDate: string;
  storeName: string;
  assetNo?: string;
  assetName: string;
  bookQty: number;
  actualQty: number;
  diffQty: number;
  conclusion?: string;
  warrantyStatus?: string;
  disposalOpinion?: string;
  checker?: string;
  reviewer?: string;
  remark?: string;
  createTime?: string;
}

export interface AssetCheckForm {
  batchNo: string;
  checkDate?: string;
  storeName: string;
  assetNo?: string;
  assetName: string;
  bookQty: number;
  actualQty: number;
  conclusion?: string;
  warrantyStatus?: string;
  disposalOpinion?: string;
  checker?: string;
  reviewer?: string;
  remark?: string;
}

/** 参数类型：门店 / 类别 / 状态 / 单位 / 责任人角色 */
export type AssetParamType = 'STORE' | 'CATEGORY' | 'STATUS' | 'UNIT' | 'KEEPER_ROLE';

export interface AssetParam {
  id: AssetId;
  paramType: AssetParamType;
  paramValue: string;
  paramCode?: string;
  sortOrder: number;
  status: string;
  remark?: string;
}

export type AssetParamOptions = Partial<Record<AssetParamType, AssetParam[]>>;

export interface AssetDashboard {
  asOfDate: string;
  itemCount: number;
  quantityTotal: number;
  totalOriginalValue: number;
  totalAccumulatedDepreciation: number;
  totalNetValue: number;
  netRate: number;
  stores: Array<{
    storeName: string;
    itemCount: number;
    quantityTotal: number;
    originalValue: number;
    accumulatedDepreciation: number;
    netValue: number;
    netRate: number;
    overdueCount: number;
  }>;
  categories: Array<{
    category: string;
    itemCount: number;
    quantityTotal: number;
    originalValue: number;
    netValue: number;
    originalRatio: number;
    monthlyDepreciation: number;
  }>;
  statuses: Array<{
    status: string;
    itemCount: number;
    originalValue: number;
    netValue: number;
    ratio: number;
  }>;
  reminders: {
    warrantySoonCount: number;
    warrantyExpiredCount: number;
    overdueInUseCount: number;
    repairingCount: number;
    idleCount: number;
    scrappedCount: number;
    depositTotal: number;
  };
}

/** 统一剥离后端 R 包装（{ code, msg, data }） */
const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const assetApi = {
  // ==================== 资产台账 ====================
  list(query: AssetQuery) {
    return unwrap<PageResult<AssetRecord>>(panjiaRequest.get('/asset/ledger/list', query));
  },
  exportList(query: AssetQuery) {
    return unwrap<AssetRecord[]>(panjiaRequest.get('/asset/ledger/export', query));
  },
  nextAssetNo(storeName: string) {
    return unwrap<string>(panjiaRequest.get('/asset/ledger/next-no', { storeName }));
  },
  assetOptions() {
    return unwrap<AssetOption[]>(panjiaRequest.get('/asset/ledger/options'));
  },
  getAsset(id: AssetId) {
    return unwrap<AssetRecord>(panjiaRequest.get(`/asset/ledger/${id}`));
  },
  createAsset(data: AssetSaveForm) {
    return unwrap<AssetId>(panjiaRequest.post('/asset/ledger', data));
  },
  updateAsset(id: AssetId, data: AssetSaveForm) {
    return unwrap<void>(panjiaRequest.put(`/asset/ledger/${id}`, data));
  },
  removeAsset(ids: AssetId[]) {
    return unwrap<void>(panjiaRequest.delete(`/asset/ledger/${ids.join(',')}`));
  },

  // ==================== 盘点记录 ====================
  listChecks(query: AssetCheckQuery) {
    return unwrap<PageResult<AssetCheckRecord>>(panjiaRequest.get('/asset/check/list', query));
  },
  checkBatches() {
    return unwrap<string[]>(panjiaRequest.get('/asset/check/batches'));
  },
  getCheck(id: AssetId) {
    return unwrap<AssetCheckRecord>(panjiaRequest.get(`/asset/check/${id}`));
  },
  createCheck(data: AssetCheckForm) {
    return unwrap<AssetId>(panjiaRequest.post('/asset/check', data));
  },
  updateCheck(id: AssetId, data: AssetCheckForm) {
    return unwrap<void>(panjiaRequest.put(`/asset/check/${id}`, data));
  },
  removeCheck(ids: AssetId[]) {
    return unwrap<void>(panjiaRequest.delete(`/asset/check/${ids.join(',')}`));
  },

  // ==================== 参数设置 ====================
  listParams(paramType?: AssetParamType) {
    return unwrap<AssetParam[]>(panjiaRequest.get('/asset/param/list', { paramType }));
  },
  paramOptions() {
    return unwrap<AssetParamOptions>(panjiaRequest.get('/asset/param/options'));
  },
  createParam(data: Partial<AssetParam>) {
    return unwrap<AssetId>(panjiaRequest.post('/asset/param', data));
  },
  updateParam(id: AssetId, data: Partial<AssetParam>) {
    return unwrap<void>(panjiaRequest.put(`/asset/param/${id}`, data));
  },
  removeParam(id: AssetId) {
    return unwrap<void>(panjiaRequest.delete(`/asset/param/${id}`));
  },

  // ==================== 资产看板 ====================
  dashboard() {
    return unwrap<AssetDashboard>(panjiaRequest.get('/asset/dashboard'));
  }
};
