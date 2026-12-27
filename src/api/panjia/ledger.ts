import panjiaRequest from './index';
import { download } from '@/utils/request';

/** 收入 / 支出方向 */
export type LedgerDirection = 'INCOME' | 'EXPENSE';

/** 数据来源：手工录入 / 实收明细自动 / 工资应发自动 / 社保费用自动 */
export type LedgerDataSource = 'MANUAL' | 'RECEIVED_DETAIL' | 'PAYROLL_GROSS' | 'PAYROLL_DIRECTOR' | 'PAYROLL_SOCIAL' | 'PAYROLL_COMMERCIAL_INSURANCE' | 'PAYROLL_DORMITORY' | 'PAYROLL_DORMITORY_INCOME';

/** 雪花 ID 由后端以字符串下发，避免 JS 精度丢失 */
type LedgerId = string | number;

export interface LedgerSubject {
  id: LedgerId;
  direction: LedgerDirection;
  parentId: LedgerId;
  subjectCode?: string;
  subjectName: string;
  level: number;
  sortOrder: number;
  dataSource: LedgerDataSource;
  status: string;
  /** 是否「不可叠加」：同科目 + 同部门 + 同期间只允许一条录入（房租等易录重科目） */
  dedupePeriod?: boolean;
  remark?: string;
  createTime?: string;
  updateTime?: string;
  /** 后端回填：是否末级（列表用） */
  leaf?: boolean;
  childrenCount?: number;
}

export interface LedgerEntry {
  id: LedgerId;
  subjectId: LedgerId;
  deptId: LedgerId;
  direction: LedgerDirection;
  amount: number;
  /** yyyy-MM-dd（含当天） */
  startDate: string;
  endDate: string;
  remark?: string;
  /** 记账流水号（手工/导入未填时后端自动生成） */
  sourceSerialNo?: string;
  createBy?: number;
  createTime?: string;
  updateTime?: string;
  /** 后端回填 */
  subjectName?: string;
  subjectPath?: string;
  deptName?: string;
}

export interface LedgerEntryQuery {
  period?: string;
  direction?: LedgerDirection;
  deptId?: LedgerId;
  subjectId?: LedgerId;
}

export interface LedgerReportColumn {
  deptId: LedgerId;
  deptName: string;
}

export interface LedgerReportRow {
  subjectId?: LedgerId;
  subjectName?: string;
  level: number;
  direction?: LedgerDirection;
  dataSource?: LedgerDataSource;
  totalRow: boolean;
  totalLabel?: string;
  /** 四级科目列合并跨度，0=该列被上级合并、不渲染 */
  spans: number[];
  /** 与 columns 等长；父级科目为 null */
  values: (number | null)[] | null;
  total?: number;
}

export interface LedgerReport {
  period: string;
  rootDeptName: string;
  columns: LedgerReportColumn[];
  rows: LedgerReportRow[];
  incomeTotal: number;
  expenseTotal: number;
  profitTotal: number;
}

/** F-031 明细钻取：部门收支表某金额对应的收支登记明细 */
export interface LedgerDrilldownRow {
  id: LedgerId;
  subjectId: LedgerId;
  deptId?: LedgerId;
  deptName?: string;
  direction?: LedgerDirection;
  /** 该月计入金额（房租为月租金，从起租月起按月整笔计入，失效月归下一段期间） */
  amount?: number;
  startDate?: string;
  endDate?: string;
  sourceType?: string;
  sourceLabel?: string;
  sourceSerialNo?: string;
  remark?: string;
  createTime?: string;
}

/** 流动资金管理表：单个账户卡片（CORP 对公 / CCB 建行 / LF 理房通） */
export interface WorkingCapitalAccount {
  accountType: 'CORP' | 'CCB' | 'LF';
  accountName: string;
  income: number;
  expense: number;
  netFlow: number;
  balance: number;
  unmatchedCount: number;
  txCount: number;
}

/** 流动资金管理表：每日进出账 */
export interface DailyFund {
  date: string;
  income: number;
  expense: number;
  netFlow: number;
  openingBalance: number;
  closingBalance: number;
  txCount: number;
}

/** 流动资金管理表：理房通门店汇总 */
export interface LfStoreSummary {
  storeDeptId: LedgerId;
  storeName: string;
  income: number;
  expense: number;
  netFlow: number;
  balance: number;
  txCount: number;
}

/** 流动资金管理表报表 */
export interface WorkingCapitalReport {
  period: string;
  openingBalance: number;
  closingBalance: number;
  incomeTotal: number;
  expenseTotal: number;
  netFlow: number;
  unmatchedCount: number;
  accounts: WorkingCapitalAccount[];
  daily: DailyFund[];
  lfStores: LfStoreSummary[];
}

/** 业务分析看板：门店经营明细 */
export interface BusinessStoreStat {
  deptId: LedgerId;
  storeName: string;
  orderCount: number;
  secondHandCount: number;
  rentCount: number;
  firstHandCount: number;
  performance: number;
  employeeCount: number;
  avgPerformance: number;
  avgOrderValue: number;
  receivedPerformance: number;
  commissionRate: number | null;
  evaluation: string;
}

/** 业务分析看板：业务类型构成 */
export interface BusinessTypeStat {
  bizType: string;
  orderCount: number;
  performance: number;
  ratio: number | null;
}

/** 业务分析看板：月度趋势 */
export interface BusinessTrendPoint {
  period: string;
  orderCount: number;
  performance: number;
  employeeCount: number;
  avgPerformance: number;
}

/** 业务分析看板：经纪人排行 */
export interface BusinessAgentRank {
  employeeId: LedgerId;
  employeeName: string;
  deptName: string;
  mainBizType: string;
  orderCount: number;
  performance: number;
  share: number | null;
}

/** 业务分析看板报表 */
export interface BusinessDashboardReport {
  period: string;
  orderCount: number;
  performance: number;
  receivedPerformance: number;
  employeeCount: number;
  avgPerformance: number;
  avgOrderValue: number;
  commissionRate: number | null;
  performanceMom: number | null;
  orderChange: number;
  stores: BusinessStoreStat[];
  bizTypes: BusinessTypeStat[];
  trend: BusinessTrendPoint[];
  topAgents: BusinessAgentRank[];
  insights: string[];
}

/** 录入导入结果：整批校验通过才落库 */
export interface LedgerImportResult {
  total: number;
  successCount: number;
  failCount: number;
  errors: string[];
}

/** 统一剥离后端 R 包装（{ code, msg, data }），避免页面拿到 R 对象导致渲染报错 */
const unwrap = <T>(promise: Promise<any>): Promise<T> =>
  promise.then((res: any) => (res && 'code' in res ? res.data : res) as T);

export const ledgerApi = {
  listSubjects(direction?: LedgerDirection) {
    return unwrap<LedgerSubject[]>(panjiaRequest.get('/ledger/subject/list', { direction }));
  },
  /** 科目下拉选项（录入页用，权限取 ledger:entry:list，不依赖科目配置管理权限） */
  listSubjectOptions(direction?: LedgerDirection) {
    return unwrap<LedgerSubject[]>(panjiaRequest.get('/ledger/subject/options', { direction }));
  },
  createSubject(data: Partial<LedgerSubject>) {
    return unwrap<LedgerId>(panjiaRequest.post('/ledger/subject', data));
  },
  updateSubject(data: Partial<LedgerSubject>) {
    return unwrap<void>(panjiaRequest.put('/ledger/subject', data));
  },
  deleteSubject(id: LedgerId) {
    return unwrap<void>(panjiaRequest.delete(`/ledger/subject/${id}`));
  },

  listEntries(params: LedgerEntryQuery) {
    return unwrap<LedgerEntry[]>(panjiaRequest.get('/ledger/entry/list', params as Record<string, unknown>));
  },
  createEntry(data: Partial<LedgerEntry>) {
    return unwrap<LedgerId>(panjiaRequest.post('/ledger/entry', data));
  },
  updateEntry(data: Partial<LedgerEntry>) {
    return unwrap<void>(panjiaRequest.put('/ledger/entry', data));
  },
  deleteEntry(id: LedgerId) {
    return unwrap<void>(panjiaRequest.delete(`/ledger/entry/${id}`));
  },

  /** 导入录入 Excel（整批校验通过才写入） */
  importEntries(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return unwrap<LedgerImportResult>(panjiaRequest.post('/ledger/entry/import', formData));
  },
  /** 导出当前查询条件下的录入明细 */
  exportEntries(params: LedgerEntryQuery) {
    return download('/api/panjia/ledger/entry/export', params, '部门收支录入.xlsx');
  },
  /** 下载导入模板 */
  downloadTemplate() {
    return download('/api/panjia/ledger/entry/importTemplate', {}, '部门收支导入模板.xlsx');
  },

  getReport(period: string) {
    return unwrap<LedgerReport>(panjiaRequest.get('/ledger/report', { period }));
  },
  /** 流动资金管理表：对公 / 建行 / 理房通账户余额、每日进出账与门店汇总 */
  getWorkingCapital(period: string) {
    return unwrap<WorkingCapitalReport>(
      panjiaRequest.get('/ledger/report/working-capital', { period })
    );
  },
  /** 业务分析看板：各店单量、业务类型、业绩与人均业绩 */
  getBusinessDashboard(period: string) {
    return unwrap<BusinessDashboardReport>(
      panjiaRequest.get('/ledger/report/business-dashboard', { period })
    );
  },
  /** F-031 明细钻取：deptId 传 -1 表示“未分配”列（非末级部门汇总） */
  getDrilldown(period: string, subjectId: LedgerId, deptId?: LedgerId) {
    return unwrap<LedgerDrilldownRow[]>(
      panjiaRequest.get('/ledger/report/drilldown', { period, subjectId, deptId })
    );
  }
};
