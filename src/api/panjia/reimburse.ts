import panjiaRequest from './index';
import type { PageQuery, PageResult } from './types';
import type { BankMatchCandidate } from './bank';

type ReimburseId = string | number;

export type ReimburseStatus =
  | 'SUBMITTED'
  | 'APPROVED'
  | 'PAID'
  | 'REJECTED'
  | 'CANCELLED'
  | 'VOID_SUBMITTED'
  | 'VOIDED';

export interface ReimburseItem {
  id: ReimburseId;
  applyId: ReimburseId;
  subjectId: ReimburseId;
  deptId: ReimburseId;
  amount: number;
  sortOrder?: number;
  remark?: string;
  subjectName?: string;
  subjectPath?: string;
  deptName?: string;
}

export interface ReimburseApply {
  id: ReimburseId;
  applyNo: string;
  applicantId: ReimburseId;
  deptId: ReimburseId;
  totalAmount: number;
  payeeName: string;
  payeeAccountNo: string;
  payeeBank?: string;
  paymentAccountType?: 'CORP' | 'CCB';
  /** 总监审核指定的具体付款账户（花照天街公户 / 建设银行私卡等） */
  paymentAccountName?: string;
  paymentTime?: string;
  transactionSerialNo?: string;
  voucherOssIds?: string;
  status: ReimburseStatus;
  processInstanceId?: string;
  approverId?: ReimburseId;
  approveTime?: string;
  remark?: string;
  statusBeforeVoid?: string;
  voidReason?: string;
  voidTime?: string;
  createTime?: string;
  updateTime?: string;
  deptName?: string;
  applicantName?: string;
  itemSummary?: string;
  items?: ReimburseItem[];
  matchedBanks?: {
    bankType: 'CORP' | 'CCB';
    serialNo: string;
    transactionTime?: string;
    amount?: number;
  }[];
}

export interface ReimburseQuery extends PageQuery {
  status?: string;
  deptId?: ReimburseId;
  month?: string;
  keyword?: string;
}

export interface LedgerSubjectOption {
  id: ReimburseId;
  subjectName: string;
  subjectCode?: string;
  parentId?: ReimburseId;
  level?: number;
  dataSource?: string;
  status?: string;
  leaf?: boolean;
}

export interface MyPayeeCard {
  employeeName?: string;
  bankCardNo?: string;
  bankName?: string;
  bankBranch?: string;
}

/** 总监审核可选付款账户 */
export interface ReimbursePayAccount {
  id: ReimburseId;
  accountType: 'CORP' | 'CCB';
  accountName: string;
  /** 申请门店对应的默认账户 */
  defaultAccount?: boolean;
}

export interface ReimburseAuditData {
  action: 'PASS' | 'REJECT';
  payAccountId?: ReimburseId;
  comment?: string;
}

export interface ReimburseCreateData {
  /** SELF=本人花名册卡 / MANUAL=手动填写 */
  payeeType: 'SELF' | 'MANUAL';
  items: { subjectId: ReimburseId; deptId: ReimburseId; amount: number; remark?: string }[];
  payeeName?: string;
  payeeAccountNo?: string;
  payeeBank?: string;
  remark?: string;
}

const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const reimburseApi = {
  subjectOptions() {
    return unwrap<LedgerSubjectOption[]>(panjiaRequest.get('/ledger/reimburse/subject-options'));
  },
  myCard() {
    return unwrap<MyPayeeCard | null>(panjiaRequest.get('/ledger/reimburse/my-card'));
  },
  list(params: ReimburseQuery) {
    return unwrap<PageResult<ReimburseApply>>(
      panjiaRequest.get('/ledger/reimburse/list', params as Record<string, unknown>)
    );
  },
  detail(id: ReimburseId) {
    return unwrap<ReimburseApply>(panjiaRequest.get(`/ledger/reimburse/${id}`));
  },
  create(data: ReimburseCreateData) {
    return unwrap<ReimburseId>(panjiaRequest.post('/ledger/reimburse', data));
  },
  withdraw(id: ReimburseId) {
    return unwrap<void>(panjiaRequest.post(`/ledger/reimburse/${id}/withdraw`));
  },
  /** 总监审核可选付款账户 */
  payAccounts(id: ReimburseId) {
    return unwrap<ReimbursePayAccount[]>(panjiaRequest.get(`/ledger/reimburse/${id}/pay-accounts`));
  },
  /** 总监审核（通过时必须指定付款账户） */
  audit(id: ReimburseId, data: ReimburseAuditData) {
    return unwrap<void>(panjiaRequest.post(`/ledger/reimburse/${id}/audit`, data));
  },
  /** 工作流待办审核前仅保存付款账户（审批仍由工作流引擎办理） */
  saveAuditAccount(id: ReimburseId, payAccountId: ReimburseId) {
    return unwrap<void>(panjiaRequest.post(`/ledger/reimburse/${id}/audit-account`, { payAccountId }));
  },
  confirmPaid(
    id: ReimburseId,
    data: {
      paymentAccountType: 'CORP' | 'CCB';
      paymentTime?: string;
      transactionSerialNo?: string;
      voucherOssIds?: string;
      remark?: string;
    }
  ) {
    return unwrap<void>(panjiaRequest.post(`/ledger/reimburse/${id}/paid`, data));
  },
  requestVoid(id: ReimburseId, reason: string) {
    return unwrap<void>(panjiaRequest.post(`/ledger/reimburse/${id}/void`, { reason }));
  },
  claim(id: ReimburseId, voidFlow = false) {
    return unwrap<boolean>(
      panjiaRequest.post(`/ledger/reimburse/${id}/claim`, undefined, { params: { voidFlow } })
    );
  },
  matchCandidates(params: { amount?: number; date?: string; keyword?: string }) {
    return unwrap<BankMatchCandidate[]>(
      panjiaRequest.get('/ledger/reimburse/match-candidates', params as Record<string, unknown>)
    );
  }
};
