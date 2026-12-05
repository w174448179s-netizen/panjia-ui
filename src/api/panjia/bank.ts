import panjiaRequest from './index';
import { download } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

type BankId = string | number;

/** 对公账户流水（民生银行，交易流水号唯一） */
export interface BankCorpStatement {
  id: BankId;
  statementNo: string;
  storeDeptId?: BankId;
  storeName?: string;
  transactionTime: string;
  period?: string;
  category?: string;
  voucherNo?: string;
  summary?: string;
  counterpartyAccount?: string;
  counterpartyName?: string;
  counterpartyBank?: string;
  incomeAmount: number;
  expenseAmount: number;
  balanceAmount?: number;
  remark?: string;
  matchStatus: 'UNMATCHED' | 'MATCHED' | 'IGNORED';
  matchBizType?: string;
  matchBizId?: BankId;
  matchBizName?: string;
  matchTime?: string;
  batchId?: BankId;
  rawRowNo?: number;
  createTime?: string;
}

/** 建行私卡流水（系统生成 JH-yyyyMMdd-seq 记账流水号） */
export interface BankCcbStatement {
  id: BankId;
  serialNo: string;
  bookDate?: string;
  transactionTime?: string;
  period?: string;
  expenseAmount: number;
  incomeAmount: number;
  balanceAmount?: number;
  currency?: string;
  summary?: string;
  counterpartyAccount?: string;
  counterpartyName?: string;
  location?: string;
  feeFlag?: boolean;
  feeOfSerialNo?: string;
  matchStatus: 'UNMATCHED' | 'MATCHED' | 'IGNORED';
  matchBizType?: string;
  matchBizId?: BankId;
  matchBizName?: string;
  matchTime?: string;
  rawRowNo?: number;
  createTime?: string;
}

export interface BankStatementQuery extends PageQuery {
  period?: string;
  storeDeptId?: BankId;
  keyword?: string;
  matchStatus?: string;
  matchBizType?: string;
}

export interface BankImportResult {
  batchId: string;
  total: number;
  inserted: number;
  updated: number;
  skipped: number;
  skippedDetails: string[];
  failCount: number;
  errors: string[];
}

/** 建行人工匹配候选（报销单） */
export interface BankMatchCandidate {
  id: string;
  applyNo: string;
  totalAmount: number;
  deptName?: string;
  payeeName?: string;
  payeeAccountNo?: string;
  status: string;
  paymentTime?: string;
  transactionSerialNo?: string;
  amountDiff: number;
}

const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const bankApi = {
  importCorp(file: File, storeDeptId: BankId) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('storeDeptId', String(storeDeptId));
    return unwrap<BankImportResult>(panjiaRequest.post('/ledger/bank/corp/import', formData));
  },
  importCcb(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return unwrap<BankImportResult>(panjiaRequest.post('/ledger/bank/ccb/import', formData));
  },
  corpTemplate() {
    return download('/api/panjia/ledger/bank/corp/importTemplate', {}, '对公账户流水导入模板.xlsx');
  },
  ccbTemplate() {
    return download('/api/panjia/ledger/bank/ccb/importTemplate', {}, '建行私卡流水导入模板.xlsx');
  },
  listCorp(params: BankStatementQuery) {
    return unwrap<PageResult<BankCorpStatement>>(
      panjiaRequest.get('/ledger/bank/corp/list', params as Record<string, unknown>)
    );
  },
  listCcb(params: BankStatementQuery) {
    return unwrap<PageResult<BankCcbStatement>>(
      panjiaRequest.get('/ledger/bank/ccb/list', params as Record<string, unknown>)
    );
  },
  matchCandidates(params: { amount?: number; date?: string; keyword?: string }) {
    return unwrap<BankMatchCandidate[]>(
      panjiaRequest.get('/ledger/bank/match/candidates', params as Record<string, unknown>)
    );
  },
  match(data: { bankType: 'CORP' | 'CCB'; ids: BankId[]; bizType?: string; bizId?: BankId }) {
    return unwrap<void>(panjiaRequest.post('/ledger/bank/match', data));
  },
  unmatch(data: { bankType: 'CORP' | 'CCB'; ids: BankId[] }) {
    return unwrap<void>(panjiaRequest.post('/ledger/bank/unmatch', data));
  },
  feeLink(data: { ids: BankId[]; transferSerialNo: string; reimburseId?: BankId }) {
    return unwrap<void>(panjiaRequest.post('/ledger/bank/fee/link', data));
  }
};
