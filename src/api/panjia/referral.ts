import panjiaRequest from './index';
import type { PageQuery, PageResult } from './types';
import type { MyPayeeCard, ReimbursePayAccount } from './reimburse';

type ReferralId = string | number;

export type ReferralStatus =
  | 'SUBMITTED'
  | 'WAIT_PAY_NODE'
  | 'APPROVED'
  | 'PAID'
  | 'REJECTED'
  | 'CANCELLED'
  | 'VOID_SUBMITTED'
  | 'VOIDED';

export type ReferralPayAccount = 'CORP' | 'CCB';
export type ReferralNodeType = 'TIME' | 'COMMISSION';
export type ReferralReceiverType = 'STORE_MANAGER' | 'OTHER';

export interface ReferralApply {
  id: ReferralId;
  applyNo: string;
  applicantId: ReferralId;
  deptId: ReferralId;
  contractNo: string;
  totalAmount: number;
  payeeName: string;
  payeeAccountNo: string;
  payeeBank?: string;
  receiverType: ReferralReceiverType;
  paymentNodeType: ReferralNodeType;
  paymentNodeTime?: string;
  nodeReachedTime?: string;
  newSignAmount?: number;
  newSignDate?: string;
  newSignDeptId?: ReferralId;
  paymentAccountType?: ReferralPayAccount;
  /** 总监审核指定的具体付款账户（花照天街公户 / 建设银行私卡等） */
  paymentAccountName?: string;
  paymentTime?: string;
  transactionSerialNo?: string;
  voucherOssIds?: string;
  receiptOssIds?: string;
  receiptTime?: string;
  status: ReferralStatus;
  processInstanceId?: string;
  approverId?: ReferralId;
  approveTime?: string;
  remark?: string;
  statusBeforeVoid?: string;
  voidReason?: string;
  voidTime?: string;
  createTime?: string;
  updateTime?: string;
  deptName?: string;
  applicantName?: string;
  newSignDeptName?: string;
  contractMatched?: boolean;
  contractAmount?: number;
  contractDeptName?: string;
  contractSignDate?: string;
  matchedBanks?: {
    bankType: 'CORP' | 'CCB';
    serialNo: string;
    transactionTime?: string;
    amount?: number;
  }[];
}

export interface ReferralQuery extends PageQuery {
  status?: string;
  deptId?: ReferralId;
  month?: string;
  keyword?: string;
}

export interface ReferralContractCheck {
  contractNo?: string;
  exists: boolean;
  amount?: number;
  deptId?: ReferralId;
  deptName?: string;
  signDate?: string;
}

export interface ReferralCreateData {
  contractNo: string;
  totalAmount: number;
  payeeName: string;
  payeeAccountNo: string;
  payeeBank?: string;
  receiverType: ReferralReceiverType;
  paymentNodeType: ReferralNodeType;
  paymentNodeTime?: string;
  newSignAmount?: number;
  newSignDate?: string;
  newSignDeptId?: ReferralId;
  remark?: string;
}

const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const referralApi = {
  list(params: ReferralQuery) {
    return unwrap<PageResult<ReferralApply>>(
      panjiaRequest.get('/ledger/referral/list', params as Record<string, unknown>)
    );
  },
  detail(id: ReferralId) {
    return unwrap<ReferralApply>(panjiaRequest.get(`/ledger/referral/${id}`));
  },
  contractCheck(contractNo: string) {
    return unwrap<ReferralContractCheck>(
      panjiaRequest.get('/ledger/referral/contract-check', { contractNo })
    );
  },
  /** 本人收款账户（花名册工资卡），未维护返回 null */
  myCard() {
    return unwrap<MyPayeeCard | null>(panjiaRequest.get('/ledger/referral/my-card'));
  },
  create(data: ReferralCreateData) {
    return unwrap<ReferralId>(panjiaRequest.post('/ledger/referral', data));
  },
  withdraw(id: ReferralId) {
    return unwrap<void>(panjiaRequest.post(`/ledger/referral/${id}/withdraw`));
  },
  /** 总监审核可选付款账户 */
  payAccounts(id: ReferralId) {
    return unwrap<ReimbursePayAccount[]>(panjiaRequest.get(`/ledger/referral/${id}/pay-accounts`));
  },
  /** 工作流待办审核前仅保存付款账户（审批仍由工作流引擎办理） */
  saveAuditAccount(id: ReferralId, payAccountId: string | number) {
    return unwrap<void>(panjiaRequest.post(`/ledger/referral/${id}/audit-account`, { payAccountId }));
  },
  confirmPaid(
    id: ReferralId,
    data: {
      paymentAccountType: ReferralPayAccount;
      paymentTime?: string;
      transactionSerialNo?: string;
      voucherOssIds?: string;
      remark?: string;
    }
  ) {
    return unwrap<void>(panjiaRequest.post(`/ledger/referral/${id}/paid`, data));
  },
  uploadReceipt(id: ReferralId, receiptOssIds: string) {
    return unwrap<void>(panjiaRequest.post(`/ledger/referral/${id}/receipt`, { receiptOssIds }));
  },
  requestVoid(id: ReferralId, reason: string) {
    return unwrap<void>(panjiaRequest.post(`/ledger/referral/${id}/void`, { reason }));
  },
  claim(id: ReferralId, voidFlow = false) {
    return unwrap<boolean>(
      panjiaRequest.post(`/ledger/referral/${id}/claim`, undefined, { params: { voidFlow } })
    );
  }
};
