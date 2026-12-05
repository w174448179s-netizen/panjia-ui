import panjiaRequest from './index';
import type { PageQuery, PageResult } from './types';

type CheckId = string | number;

export interface LedgerCheck {
  id: CheckId;
  checkNo: string;
  period: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  corpIncome?: number;
  corpExpense?: number;
  corpMatchedCount?: number;
  corpUnmatchedCount?: number;
  corpUnmatchedAmount?: number;
  ccbIncome?: number;
  ccbExpense?: number;
  ccbMatchedCount?: number;
  ccbUnmatchedCount?: number;
  ccbUnmatchedAmount?: number;
  ccbFeeAmount?: number;
  reimburseCount?: number;
  reimburseAmount?: number;
  referralCount?: number;
  referralAmount?: number;
  missingBankCount?: number;
  submitterName?: string;
  submitTime?: string;
  auditorName?: string;
  auditTime?: string;
  auditRemark?: string;
  createTime?: string;
}

export interface BankRow {
  id: CheckId;
  serialNo?: string;
  transactionTime?: string;
  summary?: string;
  counterpartyName?: string;
  incomeAmount?: number;
  expenseAmount?: number;
  payAccountType?: 'CORP' | 'CCB';
  feeFlag?: boolean;
  matchStatus?: string;
  matchBizType?: string;
  matchBizId?: CheckId;
}

export interface DocRow {
  id: CheckId;
  bizType: 'REIMBURSE' | 'REFERRAL';
  docNo: string;
  amount?: number;
  paymentTime?: string;
  paymentAccountType?: 'CORP' | 'CCB';
  transactionSerialNo?: string;
  bankMatched?: boolean;
}

export interface CheckSummary {
  period: string;
  corp: {
    totalCount: number;
    incomeAmount: number;
    expenseAmount: number;
    matchedCount: number;
    unmatchedCount: number;
    unmatchedAmount: number;
    rows: BankRow[];
  };
  ccb: {
    totalCount: number;
    incomeAmount: number;
    expenseAmount: number;
    matchedCount: number;
    unmatchedCount: number;
    unmatchedAmount: number;
    feeAmount: number;
    feeCount: number;
    rows: BankRow[];
  };
  reimburse: {
    count: number;
    amount: number;
    matchedBankCount: number;
    missingBankCount: number;
    rows: DocRow[];
  };
  referral: {
    count: number;
    amount: number;
    matchedBankCount: number;
    missingBankCount: number;
    rows: DocRow[];
  };
  missingBankCount: number;
}

export interface CheckQuery extends PageQuery {
  period?: string;
  status?: string;
}

const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const checkApi = {
  list(params: CheckQuery) {
    return unwrap<PageResult<LedgerCheck>>(
      panjiaRequest.get('/ledger/check/list', params as Record<string, unknown>)
    );
  },
  summary(period: string) {
    return unwrap<CheckSummary>(panjiaRequest.get('/ledger/check/summary', { period }));
  },
  create(period: string) {
    return unwrap<CheckId>(panjiaRequest.post('/ledger/check/create', undefined, { params: { period } }));
  },
  submit(id: CheckId) {
    return unwrap<void>(panjiaRequest.post(`/ledger/check/${id}/submit`));
  },
  batchAudit(data: { ids: CheckId[]; approve: boolean; remark?: string }) {
    return unwrap<number>(panjiaRequest.post('/ledger/check/batch-audit', data));
  },
  autoMatch(period: string) {
    return unwrap<number>(panjiaRequest.post('/ledger/check/auto-match', undefined, { params: { period } }));
  },
  ccbCandidates(statementId: CheckId) {
    return unwrap<DocRow[]>(panjiaRequest.get('/ledger/check/ccb-candidates', { statementId }));
  },
  ccbMatch(data: { statementId: CheckId; bizType: 'REIMBURSE' | 'REFERRAL'; bizId: CheckId }) {
    return unwrap<void>(panjiaRequest.post('/ledger/check/ccb-match', data));
  }
};
