import panjiaRequest from './index';

/** 付款方式：月付 / 季付 / 半年付 / 年付 */
export type RentPayCycle = 'MONTH' | 'QUARTER' | 'HALF_YEAR' | 'YEAR';
/** 租赁状态：提醒中 / 已结束 / 已退租 */
export type RentStatus = 'ACTIVE' | 'FINISHED' | 'STOPPED';

type RentId = string | number;

export interface RentItem {
  id: RentId;
  deptId: RentId;
  /** 后端回填门店名称 */
  deptName?: string;
  payCycle: RentPayCycle;
  startDate: string;
  endDate?: string | null;
  rentAmount: number;
  remindDays: number;
  nextPayDate?: string | null;
  status: RentStatus;
  lastPaidDate?: string | null;
  remark?: string;
  /** 距下次交租日天数，负数表示逾期 */
  daysLeft?: number | null;
  /** 是否已进入提醒窗口 */
  due?: boolean;
  createTime?: string;
  updateTime?: string;
}

export interface RentSavePayload {
  id?: RentId;
  deptId: RentId | null;
  payCycle: RentPayCycle;
  startDate: string;
  endDate?: string | null;
  rentAmount: number;
  remindDays: number;
  effectiveDate?: string;
  remark?: string;
  status?: RentStatus;
}

export interface RentQuery {
  keyword?: string;
  status?: RentStatus | '';
  deptId?: RentId | null;
}

export interface RentAmountChange {
  id: RentId;
  rentId: RentId;
  effectiveDate: string;
  beforeAmount: number;
  afterAmount: number;
  changeType: 'UP' | 'DOWN';
  reason?: string;
  createTime?: string;
}

export interface RentPayment {
  id: RentId;
  rentId: RentId;
  periodDate: string;
  amount: number;
  paidDate: string;
  remark?: string;
  createTime?: string;
}

export interface RentConfig {
  roleIds: Array<number | string>;
  roleNames?: string;
  /** 已配置角色明细（含已停用角色），用于回显角色名称 */
  roles?: RentRoleOption[];
}

export interface RentRoleOption {
  roleId: number | string;
  roleName: string;
}

/** 统一剥离后端 R 包装（{ code, msg, data }） */
const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const rentApi = {
  list(query: RentQuery) {
    return unwrap<RentItem[]>(panjiaRequest.get('/ledger/rent/list', query));
  },
  due() {
    return unwrap<RentItem[]>(panjiaRequest.get('/ledger/rent/due'));
  },
  create(data: RentSavePayload) {
    return unwrap<RentId>(panjiaRequest.post('/ledger/rent', data));
  },
  update(data: RentSavePayload) {
    return unwrap<void>(panjiaRequest.put('/ledger/rent', data));
  },
  remove(id: RentId) {
    return unwrap<void>(panjiaRequest.delete(`/ledger/rent/${id}`));
  },
  /** 确认本期已交，返回顺延后的下次交租日 */
  confirmPaid(id: RentId, data: { paidDate?: string; amount?: number; remark?: string }) {
    return unwrap<string | null>(panjiaRequest.post(`/ledger/rent/${id}/paid`, data));
  },
  adjust(id: RentId, data: { afterAmount: number; effectiveDate?: string; reason?: string }) {
    return unwrap<void>(panjiaRequest.post(`/ledger/rent/${id}/adjust`, data));
  },
  changes(id: RentId) {
    return unwrap<RentAmountChange[]>(panjiaRequest.get(`/ledger/rent/${id}/changes`));
  },
  payments(id: RentId) {
    return unwrap<RentPayment[]>(panjiaRequest.get(`/ledger/rent/${id}/payments`));
  },
  getConfig() {
    return unwrap<RentConfig>(panjiaRequest.get('/ledger/rent/config'));
  },
  saveConfig(roleIds: Array<number | string>) {
    return unwrap<void>(panjiaRequest.put('/ledger/rent/config', { roleIds }));
  },
  roleOptions() {
    return unwrap<RentRoleOption[]>(panjiaRequest.get('/ledger/rent/role-options'));
  }
};
