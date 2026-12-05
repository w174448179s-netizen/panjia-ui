import panjiaRequest from './index';

export type PayAccountId = string | number;

/** 付款账户配置（总监审核报销时的付款账户选项） */
export interface LedgerPayAccount {
  id?: PayAccountId;
  /** 归属门店部门；为空表示全部门店可选 */
  deptId?: PayAccountId | null;
  deptName?: string;
  /** CORP=对公账户 / CCB=建行私卡 */
  accountType: 'CORP' | 'CCB';
  accountName: string;
  sortOrder?: number;
  /** 0=启用 / 1=停用 */
  status?: string;
  createTime?: string;
  updateTime?: string;
}

const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const payAccountApi = {
  list() {
    return unwrap<LedgerPayAccount[]>(panjiaRequest.get('/ledger/pay-account/list'));
  },
  create(data: Partial<LedgerPayAccount>) {
    return unwrap<PayAccountId>(panjiaRequest.post('/ledger/pay-account', data));
  },
  update(data: Partial<LedgerPayAccount>) {
    return unwrap<void>(panjiaRequest.put('/ledger/pay-account', data));
  },
  remove(id: PayAccountId) {
    return unwrap<void>(panjiaRequest.delete(`/ledger/pay-account/${id}`));
  }
};
