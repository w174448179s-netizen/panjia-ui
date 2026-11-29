<template>
  <div class="payroll-batch">
    <el-card class="mb-4">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-lg font-semibold">工资批次管理</h3>
        <div class="flex items-center gap-3">
          <el-date-picker
            v-model="filterPeriod"
            type="month"
            value-format="YYYY-MM"
            placeholder="选择归属月"
            clearable
            @change="loadBatches"
          />
          <el-button type="primary" v-hasPermi="['payroll:batch:add']" @click="showCreate = true">+ 创建批次</el-button>
        </div>
      </div>

      <el-table :data="batches" stripe border>
        <el-table-column label="归属月" prop="period" width="110" />
        <el-table-column label="范围" prop="deptScope" width="90" />
        <el-table-column label="状态" width="150">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)">{{ statusLabel(row.status) }}</el-tag>
            <!-- 工资条发送留痕：已发送的批次员工端「工资查询」可见 -->
            <el-tooltip v-if="row.sendTime" :content="`工资条发送于 ${String(row.sendTime).replace('T', ' ').slice(0, 16)}，操作人：${row.sendBy || '—'}`" placement="top">
              <el-tag type="success" size="small" style="margin-left: 4px">已发送</el-tag>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="人数" prop="employeeCount" width="70" align="center" />
        <el-table-column label="应发合计" prop="grossTotal" width="130" align="right">
          <template #default="{ row }">{{ fmt(row.grossTotal) }}</template>
        </el-table-column>
        <el-table-column label="最终发放" prop="netTotal" width="130" align="right">
          <template #default="{ row }">{{ fmt(row.netTotal) }}</template>
        </el-table-column>
        <el-table-column label="算薪次数" prop="attempt" width="80" align="center" />
        <el-table-column label="创建时间" prop="createTime" width="170" />
        <el-table-column label="操作" width="270" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button link type="primary" @click="viewDetail(row as PayrollBatch)">明细</el-button>
              <!-- 审批通过/驳回/锁定已收敛到「我的待办」（payroll_batch 工作流节点办理），
                   业务页仅保留算薪/提交/发放动作，按状态平铺 -->
              <el-button v-if="canCalc(row.status)" v-hasPermi="['payroll:batch:calculate']" link type="primary" :loading="actingRowId === row.id" :disabled="!!actingRowId && actingRowId !== row.id" @click="doAction(row as PayrollBatch, 'calculate')">算薪</el-button>
              <el-button v-if="row.status === 'CALCULATED'" v-hasPermi="['payroll:batch:submit']" link type="success" :loading="actingRowId === row.id" :disabled="!!actingRowId && actingRowId !== row.id" @click="doAction(row as PayrollBatch, 'submit')">提交审批</el-button>
              <!-- 发送工资条：算薪完成且未锁定可发（后端 canSend 校验）；发送后员工端「工资查询」可见；锁定/发放后不显示 -->
              <el-button v-if="['CALCULATED', 'REVIEWING', 'APPROVED'].includes(row.status)" v-hasPermi="['payroll:batch:release']" link type="success" :loading="actingRowId === row.id" :disabled="!!actingRowId && actingRowId !== row.id" @click="doAction(row as PayrollBatch, 'send')">{{ row.sendTime ? '重发工资条' : '发送工资条' }}</el-button>
              <el-button v-if="row.status === 'LOCKED'" v-hasPermi="['payroll:batch:release']" link type="warning" :loading="actingRowId === row.id" :disabled="!!actingRowId && actingRowId !== row.id" @click="doAction(row as PayrollBatch, 'pay')">标记发放</el-button>
              <!-- 解封（反结账）：仅已锁定批次可解封；解封同时解锁该期间所有 LOCKED 批次
                   （LOCKED → CALCULATED），允许重算薪 + 重审批 + 再锁定。PAID 已发放为资金终态，禁止解封 -->
              <el-button v-if="row.status === 'LOCKED' && checkPermi(['perf:period:reopen'])" link type="danger" :loading="actingRowId === row.id" :disabled="!!actingRowId && actingRowId !== row.id" @click="reopenPeriod(row as PayrollBatch)">解封</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 工资明细弹窗（七 sheet 页：工资表 / 新签业绩 / 结佣业绩 / 店长工资 / 总监工资 / 人事数据 / 绩效和扣款） -->
    <el-dialog
      v-model="detailVisible"
      :title="`工资明细 — ${currentBatch?.period || ''}（${currentBatch ? statusLabel(currentBatch.status) : ''}）`"
      width="96%"
      top="3vh"
      destroy-on-close
      @closed="closeDetail"
    >
      <div v-if="currentBatch" class="detail-toolbar">
        <el-button v-hasPermi="['payroll:batch:export']" :disabled="!details.length" :loading="exporting" @click="exportExcel">
          <el-icon><Download /></el-icon>&nbsp;导出（七 sheet）
        </el-button>
        <!-- 个税回补（外部回补模式）：算薪后在提交审批前，粘贴扣缴端算税结果回补个税 -->
        <el-tooltip
          v-if="canImportTax"
          content="从个税系统（扣缴端）导出 Excel 后复制粘贴，回补算税结果并重算实发"
          placement="top"
        >
          <el-button type="warning" plain v-hasPermi="['payroll:batch:taximport']" :disabled="!details.length" @click="openTaxImport">导入个税</el-button>
        </el-tooltip>
      </div>
      <el-tabs v-model="detailTab" class="detail-tabs" @tab-change="onTabChange">
        <!-- ══════════ 工资表 sheet（32 列，含经纪人 + 店长） ══════════ -->
        <el-tab-pane label="工资表" name="AGENT" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="ag.filter.deptId" width="200px" />
            <EmployeeSelect v-model="ag.filter.employeeId" :dept-id="ag.filter.deptId"
              width="210px" placeholder="员工姓名/工号搜索" />
          </div>
          <el-table :data="ag.paged" stripe border size="small" max-height="600" :summary-method="summaryMethod" show-summary>
            <el-table-column label="门店" prop="deptName" width="110" fixed="left" />
            <el-table-column label="员工编号" prop="employeeCode" width="90" fixed="left" />
            <el-table-column label="姓名" prop="employeeName" width="80" fixed="left" />
            <el-table-column label="职级" prop="levelCode" width="60" />
            <el-table-column label="职位" width="70">
              <template #default="{ row }">{{ roleLabel(row.employeeRole) }}</template>
            </el-table-column>
            <el-table-column label="当月新签业绩" width="120" align="right">
              <template #default="{ row }">{{ num(row.newSignPerformance) }}</template>
            </el-table-column>
            <el-table-column label="新签业绩提成比例" width="130" align="right">
              <template #default="{ row }">{{ row.newSignRate != null ? ratePercent(row.newSignRate) : '' }}</template>
            </el-table-column>
            <el-table-column label="绩效提成扣点" width="110" align="right">
              <template #default="{ row }">{{ row.totalDeduct != null ? ratePercent(row.totalDeduct) : '' }}</template>
            </el-table-column>
            <el-table-column label="个人提点奖励" width="110" align="right">
              <!-- RATE_ADD 模式：伯乐加点比例（计入最终提成比例）；AMOUNT_RATIO 模式为空（金额见伯乐奖励列） -->
              <template #default="{ row }">{{ row.mentorAdd != null ? ratePercent(row.mentorAdd) : '' }}</template>
            </el-table-column>
            <el-table-column label="最终提成比例" width="110" align="right">
              <template #default="{ row }">{{ row.finalRate != null ? ratePercent(row.finalRate) : '' }}</template>
            </el-table-column>
            <el-table-column label="结佣业绩" width="110" align="right">
              <template #default="{ row }">{{ num(row.commissionPerformance) }}</template>
            </el-table-column>
            <el-table-column label="提成比例" width="100" align="right">
              <template #default="{ row }">{{ row.finalRate != null ? ratePercent(row.finalRate) : '' }}</template>
            </el-table-column>
            <el-table-column label="提成金额" prop="commissionIncome" width="110" align="right">
              <template #default="{ row }">{{ num(row.commissionIncome) }}</template>
            </el-table-column>
            <el-table-column label="结佣提成计算过程" width="240" align="left">
              <template #default="{ row }">{{ calcProcessText(row) || '—' }}</template>
            </el-table-column>
            <el-table-column label="伯乐奖励" prop="mentorBonus" width="90" align="right">
              <!-- AMOUNT_RATIO 模式：独立金额；金额为 0（纯 RATE_ADD 月）时留空 -->
              <template #default="{ row }">{{ Number(row.mentorBonus) ? num(row.mentorBonus) : '' }}</template>
            </el-table-column>
            <el-table-column label="底薪" width="90" align="right">
              <template #default="{ row }">{{ num(baseSalaryOf(row)) }}</template>
            </el-table-column>
            <el-table-column label="保底推导" width="240" align="left">
              <template #default="{ row }">{{ guaranteeTraceText(row) || '—' }}</template>
            </el-table-column>
            <el-table-column label="绩效" prop="bonus" width="90" align="right">
              <template #default="{ row }">{{ num(row.bonus) }}</template>
            </el-table-column>
            <el-table-column label="其他收入" prop="otherIncome" width="100" align="right">
              <template #default="{ row }">{{ num(row.otherIncome) }}</template>
            </el-table-column>
            <el-table-column label="考勤扣款" width="90" align="right">
              <template #default="{ row }">{{ neg(row.attendanceFee) }}</template>
            </el-table-column>
            <el-table-column label="积分扣款" prop="pointsFee" width="90" align="right">
              <template #default="{ row }">{{ neg(row.pointsFee) }}</template>
            </el-table-column>
            <el-table-column label="应发工资" prop="gross" width="110" align="right">
              <template #default="{ row }"><b>{{ num(row.gross) }}</b></template>
            </el-table-column>
            <el-table-column label="社保扣款" prop="socialFee" width="90" align="right">
              <template #default="{ row }">{{ neg(row.socialFee) }}</template>
            </el-table-column>
            <el-table-column label="公积金扣款" prop="housingFund" width="100" align="right">
              <template #default="{ row }">{{ neg(row.housingFund) }}</template>
            </el-table-column>
            <el-table-column label="往月负工资" width="100" align="right">
              <template #default="{ row }">{{ neg(Math.abs(Number(row.negativeCarryover) || 0)) }}</template>
            </el-table-column>
            <el-table-column label="商业保险" prop="commercialInsurance" width="90" align="right">
              <template #default="{ row }">{{ neg(row.commercialInsurance) }}</template>
            </el-table-column>
            <el-table-column label="宿舍管理费" prop="dormitoryFee" width="100" align="right">
              <template #default="{ row }">{{ neg(row.dormitoryFee) }}</template>
            </el-table-column>
            <el-table-column label="其他支出" prop="otherDeduct" width="100" align="right">
              <template #default="{ row }">{{ neg(row.otherDeduct) }}</template>
            </el-table-column>
            <el-table-column label="工资合计" width="110" align="right">
              <template #default="{ row }">{{ num((Number(row.gross) || 0) - (Number(row.deduct) || 0)) }}</template>
            </el-table-column>
            <el-table-column label="实发工资" width="110" align="right">
              <template #default="{ row }"><b class="text-primary">{{ num(grossMinusDeduct(row)) }}</b></template>
            </el-table-column>
            <el-table-column label="个税扣除" prop="tax" width="90" align="right">
              <template #default="{ row }">{{ neg(row.tax) }}</template>
            </el-table-column>
            <el-table-column label="最终发放" prop="net" width="120" align="right" fixed="right">
              <template #default="{ row }"><b class="text-primary">{{ num(row.net) }}</b></template>
            </el-table-column>
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="ag.page" v-model:page-size="ag.pageSize"
            :total="ag.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>

        <!-- ══════════ 店长工资 sheet（16 列，底薪计算与补齐依据，对齐天街工资表 店长工资 sheet） ══════════ -->
        <el-tab-pane label="店长" name="MANAGER" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="mf.filter.deptId" width="200px" />
            <EmployeeSelect v-model="mf.filter.employeeId" :dept-id="mf.filter.deptId"
              width="210px" placeholder="员工姓名/工号搜索" />
          </div>
          <el-table :data="mf.paged" stripe border max-height="600" :summary-method="managerSummary" show-summary>
            <el-table-column label="门店" prop="deptName" width="110" fixed="left" />
            <el-table-column label="姓名" prop="employeeName" width="80" fixed="left" />
            <el-table-column label="职级" prop="levelCode" width="60" />
            <el-table-column label="新签团队业绩" prop="deptNewSignTotal" width="120" align="right">
              <template #default="{ row }">{{ num(row.deptNewSignTotal) }}</template>
            </el-table-column>
            <el-table-column label="社保基数" width="120" align="right">
              <template #default="{ row }">{{ num(row.deptSocialStandard) }}</template>
            </el-table-column>
            <el-table-column label="参保人数" prop="deptInsuredCount" width="80" align="center">
              <template #default="{ row }">{{ row.deptInsuredCount ?? 0 }}</template>
            </el-table-column>
            <el-table-column label="社保业绩扣款" prop="deptEmployerSocialTotal" width="120" align="right">
              <template #default="{ row }">{{ neg(row.deptEmployerSocialTotal) }}</template>
            </el-table-column>
            <el-table-column label="新签与结佣差额" prop="deptDiffAmount" width="130" align="right">
              <template #default="{ row }">{{ neg(row.deptDiffAmount) }}</template>
            </el-table-column>
            <el-table-column label="团队计薪业绩" width="120" align="right">
              <template #default="{ row }">{{ num((Number(row.deptNewSignTotal) || 0) - (Number(row.deptEmployerSocialTotal) || 0) - (Number(row.deptDiffAmount) || 0)) }}</template>
            </el-table-column>
            <el-table-column label="提成比例" width="100" align="right">
              <template #default="{ row }">{{ row.teamRate != null ? ratePercent(row.teamRate) : '' }}</template>
            </el-table-column>
            <el-table-column label="团队提成金额" prop="teamIncome" width="120" align="right">
              <template #default="{ row }">{{ num(row.teamIncome) }}</template>
            </el-table-column>
            <el-table-column label="当月个人新签业绩提成" prop="personalNewsignIncome" width="160" align="right">
              <template #default="{ row }">{{ num(row.personalNewsignIncome) }}</template>
            </el-table-column>
            <el-table-column label="合计" width="110" align="right">
              <template #default="{ row }">{{ num((Number(row.teamIncome) || 0) + (Number(row.personalNewsignIncome) || 0)) }}</template>
            </el-table-column>
            <el-table-column label="保底" prop="minSalary" width="90" align="right">
              <template #default="{ row }">{{ num(row.minSalary) }}</template>
            </el-table-column>
            <el-table-column label="补足8000部分" prop="guaranteeFill" width="120" align="right">
              <template #default="{ row }">{{ num(row.guaranteeFill) }}</template>
            </el-table-column>
            <el-table-column label="保底推导" width="240" align="left">
              <template #default="{ row }">{{ guaranteeTraceText(row) || '—' }}</template>
            </el-table-column>
            <el-table-column label="其他扣款" prop="otherDeduct" width="100" align="right">
              <template #default="{ row }">{{ neg(row.otherDeduct) }}</template>
            </el-table-column>
            <el-table-column label="店长工资" prop="gross" width="110" align="right" fixed="right">
              <template #default="{ row }"><b class="text-primary">{{ num(baseSalaryOf(row)) }}</b></template>
            </el-table-column>
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="mf.page" v-model:page-size="mf.pageSize"
            :total="mf.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>

        <!-- ══════════ 总监工资 sheet（19 列，树形可展开：汇总行+门店明细子行，对齐天街工资表 总监工资 sheet） ══════════ -->
        <el-tab-pane label="总监" name="DIRECTOR" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="df.filter.deptId" width="200px" placeholder="全部组别" />
            <EmployeeSelect v-model="df.filter.employeeId" :dept-id="df.filter.deptId"
              width="210px" placeholder="姓名/工号搜索" />
          </div>
          <el-table :data="df.paged" border max-height="600" :summary-method="directorSummary" show-summary
            row-key="_id" :tree-props="{ children: 'children' }" default-expand-all>
            <el-table-column label="姓名" prop="employeeName" width="90" fixed="left" />
            <el-table-column label="组别" prop="deptName" width="120" fixed="left" />
            <el-table-column label="新签业绩" prop="deptNewSignTotal" width="120" align="right">
              <template #default="{ row }">{{ num(row.deptNewSignTotal) }}</template>
            </el-table-column>
            <el-table-column label="社保业绩" prop="deptEmployerSocialTotal" width="110" align="right">
              <template #default="{ row }">{{ neg(row.deptEmployerSocialTotal) }}</template>
            </el-table-column>
            <el-table-column label="新签与结佣差额" prop="deptDiffAmount" width="130" align="right">
              <template #default="{ row }">{{ neg(row.deptDiffAmount) }}</template>
            </el-table-column>
            <el-table-column label="合计" width="110" align="right">
              <template #default="{ row }">{{ num((Number(row.deptNewSignTotal) || 0) - (Number(row.deptEmployerSocialTotal) || 0) - (Number(row.deptDiffAmount) || 0)) }}</template>
            </el-table-column>
            <el-table-column label="提成比例" width="100" align="right">
              <template #default="{ row }">{{ row.storeRate != null ? ratePercent(row.storeRate) : '' }}</template>
            </el-table-column>
            <el-table-column label="提成金额" prop="storeIncome" width="110" align="right">
              <template #default="{ row }">{{ num(row.storeIncome) }}</template>
            </el-table-column>
            <el-table-column label="底薪" prop="baseSalary" width="90" align="right">
              <template #default="{ row }">{{ num(row.baseSalary) }}</template>
            </el-table-column>
            <el-table-column label="绩效" prop="bonus" width="90" align="right">
              <template #default="{ row }">{{ num(row.bonus) }}</template>
            </el-table-column>
            <el-table-column label="结佣业绩" width="110" align="right">
              <template #default="{ row }">{{ num(row.commissionPerformance) }}</template>
            </el-table-column>
            <el-table-column label="业绩提成" prop="commissionIncome" width="110" align="right">
              <template #default="{ row }">{{ num(row.commissionIncome) }}</template>
            </el-table-column>
            <el-table-column label="结佣提成计算过程" width="240" align="left">
              <template #default="{ row }">{{ calcProcessText(row) || '—' }}</template>
            </el-table-column>
            <el-table-column label="伯乐奖励" prop="mentorBonus" width="100" align="right">
              <template #default="{ row }">{{ Number(row.mentorBonus) ? num(row.mentorBonus) : '' }}</template>
            </el-table-column>
            <el-table-column label="社保" prop="socialFee" width="90" align="right">
              <template #default="{ row }">{{ neg(row.socialFee) }}</template>
            </el-table-column>
            <el-table-column label="公积金" prop="housingFund" width="90" align="right">
              <template #default="{ row }">{{ neg(row.housingFund) }}</template>
            </el-table-column>
            <el-table-column label="商业保险" prop="commercialInsurance" width="100" align="right">
              <template #default="{ row }">{{ neg(row.commercialInsurance) }}</template>
            </el-table-column>
            <el-table-column label="应发工资" prop="gross" width="110" align="right">
              <template #default="{ row }"><b>{{ num(row.gross) }}</b></template>
            </el-table-column>
            <el-table-column label="个税" prop="tax" width="90" align="right">
              <template #default="{ row }">{{ neg(row.tax) }}</template>
            </el-table-column>
            <el-table-column label="实发工资" prop="net" width="110" align="right" fixed="right">
              <template #default="{ row }"><b class="text-primary">{{ num(row.net) }}</b></template>
            </el-table-column>
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="df.page" v-model:page-size="df.pageSize"
            :total="df.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>

        <!-- ══════════ 新签业绩 sheet（12 列） ══════════ -->
        <el-tab-pane label="新签业绩" name="NEWSIGN" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="nsf.filter.deptId" width="200px" />
            <EmployeeSelect v-model="nsf.filter.employeeId" :dept-id="nsf.filter.deptId"
              width="210px" placeholder="签约人姓名/工号搜索" />
          </div>
          <el-table v-loading="perfLoading.newsign" :data="nsf.paged" stripe border max-height="600" size="small" :summary-method="newSignSummary" show-summary>
            <el-table-column label="签约/认购日期" width="170" align="center">
              <template #default="{ row }">{{ row.businessDate || '—' }}</template>
            </el-table-column>
            <el-table-column label="合同号/订单号" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">{{ resolveBizNo(row.bizType, row.contractNo, row.orderNo) || '—' }}</template>
            </el-table-column>
            <el-table-column label="类型" prop="bizType" width="100" show-overflow-tooltip />
            <el-table-column label="房源地址" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">{{ row.propertyAddress || '—' }}</template>
            </el-table-column>
            <el-table-column label="门店" prop="deptName" width="110" show-overflow-tooltip />
            <el-table-column label="签约人" prop="employeeName" width="80" align="center" />
            <el-table-column label="签约人工号" prop="employeeCode" width="100" align="center" />
            <el-table-column label="所属角色" prop="roleType" width="100" align="center" />
            <el-table-column label="角色占比" width="90" align="center">
              <template #default="{ row }">{{ row.shareRatio != null ? (Number(row.shareRatio) * 100).toFixed(2) + '%' : '—' }}</template>
            </el-table-column>
            <el-table-column label="85后" align="right" width="130">
              <template #default="{ row }">¥{{ Number(row.convertedAmount ?? row.amount).toFixed(2) }}</template>
            </el-table-column>
            <el-table-column label="是否结算" width="80" align="center">
              <template #default="{ row }">{{ row.status === 'APPROVED' ? '是' : '' }}</template>
            </el-table-column>
            <el-table-column label="结算日期" prop="approvedMonth" width="110" align="center" />
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="nsf.page" v-model:page-size="nsf.pageSize"
            :total="nsf.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>

        <!-- ══════════ 结佣业绩 sheet（12 列） ══════════ -->
        <el-tab-pane label="结佣业绩" name="COMMISSION" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="cf.filter.deptId" width="200px" />
            <EmployeeSelect v-model="cf.filter.employeeId" :dept-id="cf.filter.deptId"
              width="210px" placeholder="签约人姓名/工号搜索" />
          </div>
          <el-table v-loading="perfLoading.commission" :data="cf.paged" stripe border max-height="600" size="small" :summary-method="commissionSummary" show-summary>
            <el-table-column label="签约/认购日期" width="170" align="center">
              <template #default="{ row }">{{ row.businessDate || '—' }}</template>
            </el-table-column>
            <el-table-column label="合同号/订单号" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">{{ resolveBizNo(row.bizType, row.contractNo, row.orderNo) || '—' }}</template>
            </el-table-column>
            <el-table-column label="类型" prop="bizType" width="100" show-overflow-tooltip />
            <el-table-column label="房源地址" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">{{ row.propertyAddress || '—' }}</template>
            </el-table-column>
            <el-table-column label="门店" prop="deptName" width="110" show-overflow-tooltip />
            <el-table-column label="签约人" prop="employeeName" width="80" align="center" />
            <el-table-column label="签约人工号" prop="employeeCode" width="100" align="center" />
            <el-table-column label="所属角色" prop="roleType" width="100" align="center" />
            <el-table-column label="角色占比" width="90" align="center">
              <template #default="{ row }">{{ row.shareRatio != null ? (Number(row.shareRatio) * 100).toFixed(2) + '%' : '—' }}</template>
            </el-table-column>
            <el-table-column label="85后" align="right" width="130">
              <template #default="{ row }">¥{{ Number(row.convertedAmount ?? row.amount).toFixed(2) }}</template>
            </el-table-column>
            <el-table-column label="是否结算" width="80" align="center">
              <template #default="{ row }">{{ row.status === 'APPROVED' ? '是' : '' }}</template>
            </el-table-column>
            <el-table-column label="结算日期" prop="approvedMonth" width="110" align="center" />
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="cf.page" v-model:page-size="cf.pageSize"
            :total="cf.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>

        <!-- ══════════ 人事数据 sheet（18 列） ══════════ -->
        <el-tab-pane label="人事数据" name="HR" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="hf.filter.deptId" width="200px" />
            <EmployeeSelect v-model="hf.filter.employeeId" :dept-id="hf.filter.deptId"
              width="210px" placeholder="员工姓名/工号搜索" />
          </div>
          <el-table :data="hf.paged" stripe border max-height="600" size="small">
            <el-table-column label="门店名称" prop="deptName" width="120" fixed="left" />
            <el-table-column label="姓名" prop="employeeName" width="80" fixed="left" />
            <el-table-column label="职级" prop="levelCode" width="60" />
            <el-table-column label="职位" width="70">
              <template #default="{ row }">{{ roleLabel(row.employeeRole) }}</template>
            </el-table-column>
            <el-table-column label="底薪" align="right" width="90">
              <template #default="{ row }">{{ num(row.baseSalary) }}</template>
            </el-table-column>
            <el-table-column label="考勤扣款" align="right" width="100">
              <template #default="{ row }">{{ neg(row.attendanceFee) }}</template>
            </el-table-column>
            <el-table-column label="社保扣款" align="right" width="100">
              <template #default="{ row }">{{ neg(row.socialFee) }}</template>
            </el-table-column>
            <el-table-column label="公积金扣款" align="right" width="100">
              <template #default="{ row }">{{ neg(row.housingFund) }}</template>
            </el-table-column>
            <el-table-column label="宿舍管理费" align="right" width="100">
              <template #default="{ row }">{{ neg(row.dormitoryFee) }}</template>
            </el-table-column>
            <el-table-column label="积分扣款" align="right" width="90">
              <template #default="{ row }">{{ neg(row.pointsFee) }}</template>
            </el-table-column>
            <el-table-column label="新人绩效" align="right" width="90">
              <template #default="{ row }">{{ num(row.bonus) }}</template>
            </el-table-column>
            <el-table-column label="往月负工资" align="right" width="100">
              <template #default="{ row }">{{ neg(row.negativeCarryover) }}</template>
            </el-table-column>
            <el-table-column label="伯乐奖励" align="right" width="90">
              <template #default="{ row }">{{ Number(row.mentorBonus) ? num(row.mentorBonus) : '' }}</template>
            </el-table-column>
            <el-table-column label="其他扣款" align="right" width="90">
              <template #default="{ row }">{{ neg(row.otherDeduct) }}</template>
            </el-table-column>
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="hf.page" v-model:page-size="hf.pageSize"
            :total="hf.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>

        <!-- ══════════ 绩效和扣款 sheet（19 列） ══════════ -->
        <el-tab-pane label="绩效和扣款" name="PERF" lazy>
          <div class="tab-toolbar">
            <PanjiaDeptSelect v-model="pf.filter.deptId" width="200px" />
            <EmployeeSelect v-model="pf.filter.employeeId" :dept-id="pf.filter.deptId"
              width="210px" placeholder="员工姓名/工号搜索" />
          </div>
          <el-table :data="pf.paged" stripe border max-height="600" size="small">
            <el-table-column label="门店" prop="deptName" width="120" fixed="left" />
            <el-table-column label="姓名" prop="employeeName" width="80" fixed="left" />
            <el-table-column label="绩效方案" width="120" align="center" show-overflow-tooltip>
              <template #default="{ row }">
                <!-- 该批次冻结的实际生效方案；历史批次无溯源 JSON=默认积分绩效 -->
                <span v-if="perfProcess(row)?.schemeName">{{ perfProcess(row)!.schemeName }}</span>
                <span v-else class="zero-val">默认</span>
              </template>
            </el-table-column>
            <el-table-column label="积分扣款" align="right" width="90">
              <template #default="{ row }">{{ neg(row.pointsFee) }}</template>
            </el-table-column>
            <el-table-column label="业绩扣款" align="right" width="90">
              <template #default="{ row }">{{ neg(row.perfDeductFee) }}</template>
            </el-table-column>
            <el-table-column label="其他扣款" align="right" width="90">
              <template #default="{ row }">{{ neg(row.otherDeduct) }}</template>
            </el-table-column>
            <el-table-column label="绩效等级" prop="perfGrade" width="80" align="center">
              <template #default="{ row }">{{ row.perfGrade || '—' }}</template>
            </el-table-column>
            <el-table-column label="绩效提成点" width="100" align="center">
              <template #default="{ row }">{{ row.perfDeduct != null ? (Number(row.perfDeduct) * 100).toFixed(2) + '%' : '' }}</template>
            </el-table-column>
            <el-table-column label="提成点人工调整" width="120" align="center">
              <template #default="{ row }">
                <el-tooltip
                  v-if="row.manualAdjust != null && Number(row.manualAdjust) !== 0"
                  :content="parseRateAdjustJson(row.rateAdjustJson)"
                  placement="top"
                >
                  <span class="deduct-text">{{ (Number(row.manualAdjust) * 100).toFixed(2) }}%</span>
                </el-tooltip>
                <span v-else class="muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="所有扣点合计" width="110" align="center">
              <template #default="{ row }">{{ row.totalDeduct != null ? (Number(row.totalDeduct) * 100).toFixed(2) + '%' : '' }}</template>
            </el-table-column>
          </el-table>
          <el-pagination class="tab-pagination" v-model:current-page="pf.page" v-model:page-size="pf.pageSize"
            :total="pf.filtered.length" :page-sizes="[20, 50, 100]" layout="total, sizes, prev, pager, next" size="small" />
        </el-tab-pane>
      </el-tabs>
    </el-dialog>

    <!-- 创建批次弹窗 -->
    <el-dialog v-model="showCreate" title="创建工资批次" width="420px">
      <el-form label-width="80px">
        <el-form-item label="归属月">
          <el-date-picker v-model="createForm.period" type="month" value-format="YYYY-MM" placeholder="选择月份" style="width:100%" />
        </el-form-item>
        <el-form-item label="范围">
          <span class="scope-text">全部门店</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreate = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="createBatch">创建</el-button>
      </template>
    </el-dialog>

    <!-- 个税回补导入弹窗：粘贴扣缴端导出的「工号/姓名 + 本月个税」，解析匹配后回补 -->
    <el-dialog v-model="taxImportVisible" title="导入个税（外部回补）" width="760px" destroy-on-close>
      <el-alert type="info" :closable="false" show-icon style="margin-bottom: 12px"
        title="在个税系统（扣缴端）算税后，将其导出 Excel 的「工号或姓名 + 本月个税」两列直接复制粘贴到下方。每行一条，支持「工号 税额」「姓名 税额」「工号 姓名 税额」三种格式，导入后自动重算实发。" />
      <el-input v-model="taxPaste" type="textarea" :rows="7"
        placeholder="示例（可直接从 Excel 复制两列粘贴）：
A1001	156.30
张三	0
A1002 李四	88.50" />
      <div v-if="taxRows.length" style="margin: 12px 0 8px; display: flex; align-items: center; gap: 12px;">
        <el-tag :type="taxUnmatched > 0 ? 'warning' : 'success'">
          解析 {{ taxRows.length }} 行：匹配 {{ taxMatchedRows.length }} 人，异常 {{ taxUnmatched }} 行
        </el-tag>
        <span v-if="taxMatchedRows.length && taxMatchedRows.length < details.length" class="tax-tip">
          批次共 {{ details.length }} 人，未导入的员工个税按 0 计
        </span>
      </div>
      <el-table v-if="taxRows.length" :data="taxRows" size="small" max-height="240" border>
        <el-table-column label="解析内容" prop="raw" min-width="150" show-overflow-tooltip />
        <el-table-column label="匹配员工" min-width="130">
          <template #default="{ row }">{{ row.emp ? `${row.emp.employeeCode || ''} ${row.emp.employeeName || ''}` : '—' }}</template>
        </el-table-column>
        <el-table-column label="本月个税" width="100" align="right">
          <template #default="{ row }">{{ row.tax != null ? Number(row.tax).toFixed(2) : '—' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.status === 'ok'" type="success" size="small">匹配</el-tag>
            <el-tag v-else-if="row.status === 'dup'" type="warning" size="small">重名</el-tag>
            <el-tag v-else-if="row.status === 'bad'" type="danger" size="small">未匹配</el-tag>
            <el-tag v-else type="info" size="small">忽略</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="taxImportVisible = false">取消</el-button>
        <el-button type="primary" :loading="taxImporting"
          :disabled="!taxMatchedRows.length || taxUnmatched > 0" @click="submitTaxImport">
          确认导入（{{ taxMatchedRows.length }} 人）
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, reactive, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download } from '@element-plus/icons-vue';
import { payrollApi, orgCommissionTraceApi, type PayrollBatch, type PayrollDetail, type CommissionTraceItem } from '@/api/panjia/payroll';
import { performanceApi } from '@/api/panjia/performance';
import { checkPermi } from '@/utils/permission';
import { useDeptEmpFilter } from '@/hooks/useDeptEmpFilter';
import EmployeeSelect from '@/components/EmployeeSelect/index.vue';
import PanjiaDeptSelect from '@/components/PanjiaDeptSelect/index.vue';
import { attendanceApi } from '@/api/panjia/attendance';
import { scoreApi } from '@/api/panjia/score';
import { exportMultiSheet, parseStoreItems, grossMinusDeduct, calcProcessText, guaranteeTraceText, type ExportExtraData } from '../components/payroll-export';
import { resolveBizNo } from '@/utils/panjiaBiz';
import { useWorkflowRouteOpen } from '@/hooks/workflow/useWorkflowRouteOpen';

const route = useRoute();

// 大列表数据为纯只读表格行，整体替换引用即可驱动渲染；
// 使用 shallowRef 避免对数千行 × 几十个字段做深度 reactive 代理（打开弹窗卡顿主因之一）
const batches = shallowRef<PayrollBatch[]>([]);
const details = shallowRef<PayrollDetail[]>([]);
const currentBatch = ref<PayrollBatch | null>(null);
const detailVisible = ref(false);
const detailTab = ref<'AGENT' | 'MANAGER' | 'DIRECTOR' | 'NEWSIGN' | 'COMMISSION' | 'HR' | 'PERF'>('AGENT');
const filterPeriod = ref('');
// 业绩明细数据（新签/结佣，切到对应 tab 时才懒加载；导出前按需补齐）
const newSignItems = shallowRef<CommissionTraceItem[]>([]);
const commissionItems = shallowRef<CommissionTraceItem[]>([]);
// 懒加载状态（普通对象即可：只作为请求去重开关，无需响应式；loading 需驱动表格 v-loading）
const perfLoaded = { newsign: false, commission: false };
const perfLoading = ref({ newsign: false, commission: false });
const showCreate = ref(false);
const creating = ref(false);
const createForm = ref({ period: '', deptScope: 'ALL' });
// 行级操作防抖：算薪/提交/发放期间锁定该行按钮，防止连点产生并发请求
const actingRowId = ref<string | number>('');

const STATUS_LABEL: Record<string, string> = {
  DRAFT: '草稿', CALCULATING: '计算中', CALCULATED: '已计算', FAILED: '失败',
  REVIEWING: '待审核', APPROVED: '已确认', LOCKED: '已锁定', PAID: '已发放',
};
type TagType = 'primary' | 'success' | 'info' | 'warning' | 'danger';
const STATUS_TAG: Record<string, TagType> = {
  DRAFT: 'info', CALCULATING: 'warning', CALCULATED: 'primary', FAILED: 'danger',
  REVIEWING: 'warning', APPROVED: 'success', LOCKED: 'success', PAID: 'success',
};

const statusLabel = (s: string) => STATUS_LABEL[s] || s;
const statusTag = (s: string): TagType => STATUS_TAG[s] || 'info';
const canCalc = (s: string) => ['DRAFT', 'CALCULATED', 'FAILED', 'REVIEWING'].includes(s);
const roleLabel = (r: string) => ({ AGENT: '经纪人', MANAGER: '店长', DIRECTOR: '总监' }[r] || r);

/** 解析后端 rate_adjust_json：[{"type","rate","reason","source"}...]，生成「类型：原因 -X%」友好文本供 tooltip 显示 */
const parseRateAdjustJson = (raw: string | null | undefined): string => {
  if (!raw) return '';
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || !arr.length) return '';
    const typeFallback: Record<string, string> = {
      NO_SOCIAL: '未买社保扣点',
      PHONE_CHECK: '电话考核扣点',
      PERSONAL: '个人调整扣点',
    };
    return arr
      .map((it: any) => {
        const type = typeFallback[it.type] ?? it.type ?? '人工扣点';
        const rate = it.rate != null ? (Number(it.rate) * 100).toFixed(2) + '%' : '';
        const reason = it.reason ? `：${it.reason}` : '';
        const sign = Number(it.rate) >= 0 ? '+' : '';
        return `${type}${reason} ${sign}${rate}`;
      })
      .join('\n');
  } catch {
    return raw;
  }
};
const fmt = (n: number | null) => (n == null ? '0.00' : Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const num = (v: any) => (v == null || v === '' ? '' : Number(v).toFixed(2));
const neg = (v: any) => {
  const n = Number(v) || 0;
  return n === 0 ? '' : (-n).toFixed(2);
};
const ratePercent = (v: any) => {
  if (v == null || v === '') return '';
  const n = Number(v);
  if (Number.isNaN(n)) return '';
  return `${(n * 100).toFixed(2)}%`;
};

/** 解析绩效方案计算过程 JSON（引擎落地，未触发也落；历史批次无此字段返回 null=默认方案） */
const perfProcess = (row: any): { schemeName?: string; schemeType?: string } | null => {
  try {
    const p = JSON.parse(row?.perfCalcProcess || 'null');
    return p && typeof p === 'object' ? p : null;
  } catch {
    return null;
  }
};

/** 底薪：经纪人取 baseSalary，店长取 teamIncome + guaranteeFill（保底补足） */
const baseSalaryOf = (row: any): number => {
  if (row.employeeRole === 'MANAGER') {
    return (Number(row.teamIncome) || 0) + (Number(row.guaranteeFill) || 0);
  }
  return Number(row.baseSalary) || 0;
};

// 按角色分流到三 sheet（工资表含经纪人 + 店长，店长工资 sheet 仅用于底薪计算补齐）
const salaryDetails = computed(() => details.value.filter((r) => r.employeeRole === 'AGENT' || r.employeeRole === 'MANAGER'));
const managerDetails = computed(() => details.value.filter((r) => r.employeeRole === 'MANAGER'));
const directorDetails = computed(() => details.value.filter((r) => r.employeeRole === 'DIRECTOR'));

// 总监树形数据：汇总行 + 门店明细子行（可展开收起）
interface DirectorTreeNode extends PayrollDetail {
  children?: PayrollDetail[];
  _id: string;
  _isSummary?: boolean;
}
const directorTreeData = computed<DirectorTreeNode[]>(() => {
  return directorDetails.value.map((dir) => {
    const items = parseStoreItems(dir);
    const children = items.map((it) => ({
      ...dir,
      _id: `${dir.employeeId}-${it.deptId}`,
      employeeName: '',
      deptName: it.deptName || dir.deptName || '',
      deptNewSignTotal: Number(it.newSign) || 0,
      deptEmployerSocialTotal: Number(it.social) || 0,
      deptDiffAmount: Number(it.diff) || 0,
      storeRate: Number(it.rate) || 0,
      storeIncome: Number(it.income) || 0,
      baseSalary: undefined,
      bonus: undefined,
      commissionPerformance: undefined,
      commissionIncome: undefined,
      mentorBonus: undefined,
      socialFee: undefined,
      housingFund: undefined,
      commercialInsurance: undefined,
      gross: undefined,
      tax: undefined,
      net: undefined,
    } as DirectorTreeNode));
    return {
      ...dir,
      _id: `${dir.employeeId}`,
      _isSummary: true,
      deptName: items.length > 0 ? '汇总' : (dir.deptName || ''),
      children: children.length > 0 ? children : undefined,
    } as DirectorTreeNode;
  });
});

const loadBatches = async () => {
  const res = await payrollApi.listBatches(filterPeriod.value || undefined);
  batches.value = (res as any).data ?? [];
};

/* ───────────── tab 通用：统一门店/员工公共组件过滤 + 前端分页 ─────────────
 * 门店/组别用 PanjiaDeptSelect，员工用 EmployeeSelect（组件内部各自加载数据）；
 * collectDeptIds 用于「选中门店时含其下子组别」的过滤匹配；
 * 数据已全量在内存，过滤分页纯前端，避免全量渲染卡顿。
 */
const { collectDeptIds } = useDeptEmpFilter();

/** 统一过滤匹配：门店（含子部门）+ 员工（employeeId 精确），全部 tab 共用 */
const matchByDeptEmp = (r: any, f: Record<string, any>) => {
  if (f.deptId && !collectDeptIds(f.deptId).has(String(r.deptId ?? ''))) return false;
  if (f.employeeId != null && f.employeeId !== '' && String(r.employeeId ?? '') !== String(f.employeeId)) return false;
  return true;
};

function pagedTable<T extends Record<string, any>>(source: () => T[], initialPageSize = 20) {
  const filter = ref<Record<string, any>>({ deptId: '', employeeId: '' });
  const page = ref(1);
  const pageSize = ref(initialPageSize);
  const filtered = computed(() => {
    const f = filter.value;
    const hasFilter = (f.deptId !== '' && f.deptId != null) || (f.employeeId !== '' && f.employeeId != null);
    return hasFilter ? source().filter((r) => matchByDeptEmp(r, f)) : source();
  });
  const paged = computed(() => {
    const start = (page.value - 1) * pageSize.value;
    return filtered.value.slice(start, start + pageSize.value);
  });
  // 过滤条件或数据源变化时回到第一页（关闭弹窗清空数据后自动复位）
  watch([filter, () => source().length], () => { page.value = 1; }, { deep: true });
  return reactive({
    filter, page, pageSize, filtered, paged,
    reset: () => { filter.value.deptId = ''; filter.value.employeeId = ''; page.value = 1; },
  });
}

// 所有 sheet 统一默认每页 20 行，可在分页器切换 50/100
const ag = pagedTable(() => salaryDetails.value);
const mf = pagedTable(() => managerDetails.value);
const df = pagedTable(() => directorTreeData.value);
const nsf = pagedTable(() => newSignItems.value);
const cf = pagedTable(() => commissionItems.value);
const hf = pagedTable(() => details.value);
const pf = pagedTable(() => details.value);

const createBatch = async () => {
  if (!createForm.value.period) {
    ElMessage.warning('请选择归属月');
    return;
  }
  creating.value = true;
  try {
    // 无考勤/无积分确认：该月无记录时对应扣款/扣点按默认值（考勤扣款 0、积分默认 A 不扣点），
    // 防人事漏导考勤或积分日报导致算薪口径失真
    const approvalRes: any = await attendanceApi.getApproval(createForm.value.period);
    if (approvalRes.data?.dataExists === false) {
      const confirmed = await ElMessageBox.confirm(
        `${createForm.value.period} 无考勤数据，考勤扣款将为 0。可能是人事漏导考勤，确认继续创建批次？`,
        '无考勤确认',
        { type: 'warning', confirmButtonText: '继续创建', cancelButtonText: '取消' }
      ).then(() => true).catch(() => false);
      if (!confirmed) return;
    }
    const scoreRes: any = await scoreApi.getApproval(createForm.value.period);
    if (scoreRes.data?.dataExists === false) {
      const confirmed = await ElMessageBox.confirm(
        `${createForm.value.period} 无积分数据，绩效等级将默认 A（不扣点）。可能是人事漏导积分日报，确认继续创建批次？`,
        '无积分确认',
        { type: 'warning', confirmButtonText: '继续创建', cancelButtonText: '取消' }
      ).then(() => true).catch(() => false);
      if (!confirmed) return;
    }
    await payrollApi.createBatch(createForm.value);
    showCreate.value = false;
    createForm.value = { period: '', deptScope: 'ALL' };
    ElMessage.success('批次已创建');
    loadBatches();
  } finally {
    creating.value = false;
  }
};

const doAction = async (row: PayrollBatch, action: string) => {
  if (actingRowId.value) return;
  const labelMap: Record<string, string> = { calculate: '算薪', submit: '提交审核', send: '发送工资条', pay: '标记发放' };
  const label = labelMap[action];
  if (action === 'pay' || action === 'send') {
    const tip = action === 'send'
      ? `确认发送批次「${row.period}」工资条？发送后员工在「综合查询 → 工资查询」即可查看本人工资`
      : `确认${label}批次「${row.period}」？`;
    try {
      await ElMessageBox.confirm(tip, '提示', { type: 'warning' });
    } catch {
      return;
    }
  }
  actingRowId.value = row.id;
  try {
    await (payrollApi as any)[action](row.id);
    ElMessage.success(`${label}成功`);
    await loadBatches();
    if (currentBatch.value?.id === row.id && detailVisible.value) viewDetail(row);
  } catch (e) {
    /* 拦截器处理 */
  } finally {
    actingRowId.value = '';
  }
};

// 解封（反结账）：解封该批次归属期间，同时解锁该期间所有 LOCKED 工资批次
// （LOCKED → CALCULATED），允许重新算薪 → 重新审批 → 再次锁定。
// 原因必填并随操作留痕审计。PAID 已发放批次不在此显示解封按钮（资金终态）。
const reopenPeriod = async (row: PayrollBatch) => {
  const period = row.period;
  if (!period) return;
  let reason = '';
  try {
    const res = await ElMessageBox.prompt(
      `确认解封「${period}」期间？\n\n` +
      `解封将同时解锁该期间所有已锁定工资批次（已锁定 → 已计算），解封后：\n` +
      `  · 该期间业绩与结佣可重新调整 / 作废；\n` +
      `  · 工资批次可重新算薪、重新走审批并再次锁定。\n\n` +
      `请确认已与财务核对，避免影响已发放数据。`,
      `解封 ${period}`,
      {
        confirmButtonText: '确认解封',
        cancelButtonText: '取消',
        type: 'warning',
        inputType: 'textarea',
        inputPlaceholder: '请输入解封原因（必填，留痕审计）',
        inputValidator: (v: string) => (!!v && !!v.trim()) || '解封原因必填',
      },
    );
    reason = res.value || '';
  } catch {
    return;
  }
  actingRowId.value = row.id;
  try {
    await performanceApi.reopenPeriod(period, reason.trim());
    ElMessage.success('已解封，工资批次已解锁，可重新算薪');
    await loadBatches();
    if (currentBatch.value?.id === row.id && detailVisible.value) viewDetail(row);
  } catch {
    /* 拦截器处理 */
  } finally {
    actingRowId.value = '';
  }
};

const viewDetail = async (row: PayrollBatch) => {
  currentBatch.value = row;
  detailVisible.value = true;
  // 重入（算薪/解封后不关闭弹窗直接刷新）时让业绩懒加载缓存失效，
  // 下次切到新签/结佣 tab 会重新拉取，避免看到解封前的旧明细
  perfLoaded.newsign = false;
  perfLoaded.commission = false;
  // 弹窗打开只加载工资明细；新签/结佣全月明细数据量大，改为切到对应 tab 时再懒加载
  // （两个 all-* 接口原本就是「导出用」全量口径，首屏加载会导致弹窗明显卡顿）
  const res = await payrollApi.getDetails(row.id);
  details.value = (res as any).data ?? [];
};

/* ───────────── 个税回补导入（外部个税系统算税后粘贴回填） ─────────────
 * 外部回补模式下算薪个税记 0；本弹窗粘贴扣缴端导出的「工号/姓名 + 税额」，
 * 前端解析匹配（工号精确 → 姓名唯一）后提交 employeeId → 税额，后端覆盖 tax、
 * 重算 net、重汇总批次。须在提交审批/锁定/发放前完成。 */
const canImportTax = computed(
  () => !!currentBatch.value && ['CALCULATED', 'REVIEWING'].includes(currentBatch.value.status),
);
const taxImportVisible = ref(false);
const taxPaste = ref('');
const taxImporting = ref(false);
interface TaxPasteRow {
  raw: string;
  tax: number | null;
  status: 'ok' | 'dup' | 'bad' | 'skip';
  emp?: PayrollDetail;
}

const parseTaxPaste = (text: string): TaxPasteRow[] => {
  if (!text?.trim()) return [];
  return text
    .split(/\r?\n/)
    .map((line): TaxPasteRow | null => {
      const raw = line.trim();
      if (!raw) return null;
      const tokens = raw.split(/[\t,，;；|\s]+/).filter(Boolean);
      // 最后一个数值列 = 税额；首 token = 工号或姓名（中间列忽略，兼容「工号 姓名 税额」）
      const taxRaw = tokens[tokens.length - 1]?.replace(/[¥￥元\s]/g, '');
      const tax = taxRaw && /^-?\d+(\.\d+)?$/.test(taxRaw) ? Number(taxRaw) : null;
      if (tax == null || tokens.length < 2) {
        return { raw, tax, status: 'skip' }; // 表头/空行/无税额行
      }
      const key = tokens[0];
      const byCode = details.value.filter((d) => d.employeeCode && String(d.employeeCode) === key);
      if (byCode.length === 1) {
        return { raw, tax, status: 'ok', emp: byCode[0] };
      }
      const byName = details.value.filter((d) => d.employeeName === key);
      if (byName.length === 1) {
        return { raw, tax, status: 'ok', emp: byName[0] };
      }
      // 重名必须用工号区分；完全未匹配多为复制了非本批次员工
      return { raw, tax, status: byName.length > 1 ? 'dup' : 'bad' };
    })
    .filter((r): r is TaxPasteRow => r !== null);
};

const taxRows = computed(() => parseTaxPaste(taxPaste.value));
const taxMatchedRows = computed(() => taxRows.value.filter((r) => r.status === 'ok' && r.emp && r.tax != null));
const taxUnmatched = computed(() => taxRows.value.filter((r) => r.status === 'dup' || r.status === 'bad').length);

const openTaxImport = () => {
  taxPaste.value = '';
  taxImportVisible.value = true;
};

const submitTaxImport = async () => {
  if (!currentBatch.value || !taxMatchedRows.value.length) return;
  const payload: Record<string, number> = {};
  taxMatchedRows.value.forEach((r) => { payload[String(r.emp!.employeeId)] = r.tax as number; });
  taxImporting.value = true;
  try {
    await payrollApi.importTax(currentBatch.value.id, payload);
    ElMessage.success(`个税已回补（${Object.keys(payload).length} 人），实发已重算`);
    taxImportVisible.value = false;
    await loadBatches();
    // 明细弹窗仍开着：静默刷新明细与批次合计
    await viewDetail(currentBatch.value);
  } catch {
    /* 拦截器处理 */
  } finally {
    taxImporting.value = false;
  }
};

/* ───────────── 新签/结佣全月明细懒加载（首屏不拉，切 tab/导出时按需加载） ───────────── */
const ensurePerfData = async (kind: 'newsign' | 'commission') => {
  if (perfLoaded[kind] || perfLoading.value[kind] || !currentBatch.value) return;
  perfLoading.value[kind] = true;
  try {
    const period = currentBatch.value.period;
    if (kind === 'newsign') {
      const res = await orgCommissionTraceApi.allNewSign(period).catch(() => ({ data: [] }));
      newSignItems.value = (res as any).data ?? [];
    } else {
      const res = await orgCommissionTraceApi.allCommission(period).catch(() => ({ data: [] }));
      commissionItems.value = (res as any).data ?? [];
    }
    perfLoaded[kind] = true;
  } finally {
    perfLoading.value[kind] = false;
  }
};

const onTabChange = (name: string | number) => {
  if (name === 'NEWSIGN') void ensurePerfData('newsign');
  else if (name === 'COMMISSION') void ensurePerfData('commission');
};

const closeDetail = () => {
  detailVisible.value = false;
  currentBatch.value = null;
  details.value = [];
  newSignItems.value = [];
  commissionItems.value = [];
  perfLoaded.newsign = false;
  perfLoaded.commission = false;
  [ag, mf, df, nsf, cf, hf, pf].forEach((t) => t.reset());
};

// 工作流跳转：查看态加载批次与明细（审批办理已改为「我的待办」原地弹窗）
const openFromWorkflow = async () => {
  const id = route.query.id as string;
  const type = route.query.type as string;
  if (!id || !type) return;
  try {
    const res: any = await payrollApi.getBatch(Number(id));
    currentBatch.value = res.data;
    const detRes = await payrollApi.getDetails(Number(id));
    details.value = (detRes as any).data ?? [];
    detailVisible.value = true;
  } catch {
    ElMessage.error('加载批次失败');
  }
};

/* ───────────── 合计行：computed 一次预算，summaryMethod 仅做 O(列数) 查找 ─────────────
 * el-table 主表 + fixed 列表会多次调用 summary-method，原实现每次对十几个金额列各做一次
 * 全量 reduce（约 14N 次/调用），滚动/重渲染都可能触发；改为 computed 遍历一次并缓存，
 * 数据引用不变就不重算。口径：合计跟随当前门店/员工筛选后的查询结果（与新签/结佣一致），
 * 不再按批次全量汇总；分页仅影响当前页展示，合计仍取筛选后的全部行。
 */
const SALARY_MONEY_PROPS = ['commissionIncome', 'mentorBonus', 'bonus', 'otherIncome', 'pointsFee', 'gross', 'socialFee', 'housingFund', 'commercialInsurance', 'dormitoryFee', 'otherDeduct', 'net', 'tax'];
const SALARY_DEDUCT = new Set(['pointsFee', 'socialFee', 'housingFund', 'commercialInsurance', 'dormitoryFee', 'otherDeduct', 'tax']);
const salaryTotals = computed<Record<string, number>>(() => {
  const t: Record<string, number> = {};
  for (const r of ag.filtered) {
    for (const p of SALARY_MONEY_PROPS) t[p] = (t[p] || 0) + (Number((r as any)[p]) || 0);
    t.baseSalaryTotal = (t.baseSalaryTotal || 0) + baseSalaryOf(r);
    t.grossDeductTotal = (t.grossDeductTotal || 0) + grossMinusDeduct(r);
  }
  return t;
});

const summaryMethod = ({ columns }: any) => {
  const sums: string[] = [];
  // 合计取筛选后的全部行（分页后 data 只是当前页，不参与合计），与列表查询结果一致
  const t = salaryTotals.value;
  columns.forEach((col: any, idx: number) => {
    if (idx === 0) {
      sums[idx] = '合计';
      return;
    }
    const prop = col.property;
    if (prop && SALARY_MONEY_PROPS.includes(prop)) {
      sums[idx] = SALARY_DEDUCT.has(prop) ? neg(t[prop] || 0) : fmt(t[prop] || 0);
    } else if (col.label === '底薪') {
      sums[idx] = fmt(t.baseSalaryTotal || 0);
    } else if (col.label === '工资合计' || col.label === '实发工资') {
      sums[idx] = fmt(t.grossDeductTotal || 0);
    } else {
      sums[idx] = '';
    }
  });
  return sums;
};

/** 新签/结佣 tab 合计行：末行汇总「85后」金额（按当前筛选口径，随门店/员工筛选联动），预算缓存 */
const newSignTotal = computed(() =>
  nsf.filtered.reduce((s, it) => s + (Number(it.convertedAmount ?? it.amount) || 0), 0));
const commissionTotal = computed(() =>
  cf.filtered.reduce((s, it) => s + (Number(it.convertedAmount ?? it.amount) || 0), 0));
const perfSummary = (total: () => number) => ({ columns }: any) => {
  const sums: string[] = [];
  const v = total();
  columns.forEach((col: any, idx: number) => {
    if (idx === 0) { sums[idx] = '合计'; return; }
    sums[idx] = col.label === '85后' ? fmt(v) : '';
  });
  return sums;
};
const newSignSummary = perfSummary(() => newSignTotal.value);
const commissionSummary = perfSummary(() => commissionTotal.value);

const MANAGER_MONEY_PROPS = ['deptNewSignTotal', 'deptEmployerSocialTotal', 'deptInsuredCount', 'deptDiffAmount', 'teamIncome', 'personalNewsignIncome', 'minSalary', 'guaranteeFill', 'otherDeduct'];
const MANAGER_DEDUCT = new Set(['deptEmployerSocialTotal', 'deptDiffAmount', 'otherDeduct']);
const managerTotals = computed<Record<string, number>>(() => {
  const t: Record<string, number> = {};
  for (const r of mf.filtered) {
    for (const p of MANAGER_MONEY_PROPS) t[p] = (t[p] || 0) + (Number((r as any)[p]) || 0);
  }
  return t;
});

const managerSummary = ({ columns }: any) => {
  const sums: string[] = [];
  // 店长工资 = teamIncome + guaranteeFill（保底补足），不含结佣提成和个人新签递延；合计随门店/员工筛选联动
  const t = managerTotals.value;
  columns.forEach((col: any, idx: number) => {
    if (idx === 0) {
      sums[idx] = '合计';
      return;
    }
    const prop = col.property;
    if (prop === 'gross') {
      sums[idx] = fmt((t.teamIncome || 0) + (t.guaranteeFill || 0));
    } else if (prop === 'deptInsuredCount') {
      sums[idx] = String(Math.round(t.deptInsuredCount || 0));
    } else if (prop && MANAGER_MONEY_PROPS.includes(prop)) {
      sums[idx] = MANAGER_DEDUCT.has(prop) ? neg(t[prop] || 0) : fmt(t[prop] || 0);
    } else {
      sums[idx] = '';
    }
  });
  return sums;
};

const DIRECTOR_MONEY_PROPS = ['deptNewSignTotal', 'deptEmployerSocialTotal', 'deptDiffAmount', 'storeIncome', 'baseSalary', 'bonus', 'commissionPerformance', 'commissionIncome', 'mentorBonus', 'socialFee', 'housingFund', 'commercialInsurance', 'gross', 'tax', 'net'];
const DIRECTOR_DEDUCT = new Set(['deptEmployerSocialTotal', 'deptDiffAmount', 'socialFee', 'housingFund', 'commercialInsurance', 'tax']);
const directorTotals = computed<Record<string, number>>(() => {
  // 只汇总筛选后的顶层汇总行，避免树形子行 double-count；合计随门店/员工筛选联动
  const t: Record<string, number> = {};
  for (const r of df.filtered) {
    if ((r as DirectorTreeNode)._isSummary !== true) continue;
    for (const p of DIRECTOR_MONEY_PROPS) t[p] = (t[p] || 0) + (Number((r as any)[p]) || 0);
  }
  return t;
});

const directorSummary = ({ columns }: any) => {
  const sums: string[] = [];
  const t = directorTotals.value;
  columns.forEach((col: any, idx: number) => {
    if (idx === 0) {
      sums[idx] = '合计';
      return;
    }
    const prop = col.property;
    if (prop && DIRECTOR_MONEY_PROPS.includes(prop)) {
      sums[idx] = DIRECTOR_DEDUCT.has(prop) ? neg(t[prop] || 0) : fmt(t[prop] || 0);
    } else {
      sums[idx] = '';
    }
  });
  return sums;
};

/* ───────────── 导出（xlsx 七 sheet：工资表/新签业绩/结佣业绩/店长/总监/人事/绩效） ───────────── */
const exporting = ref(false);
const exportExcel = async () => {
  if (!details.value.length || exporting.value) return;
  exporting.value = true;
  try {
    // 导出需要七 sheet 全量数据：新签/结佣若未按 tab 懒加载过，此处补齐
    await Promise.all([ensurePerfData('newsign'), ensurePerfData('commission')]);
    const extra: ExportExtraData = {
      newSignItems: newSignItems.value,
      commissionItems: commissionItems.value,
    };
    exportMultiSheet(details.value, currentBatch.value?.period || '', undefined, extra);
    ElMessage.success('导出成功');
  } finally {
    exporting.value = false;
  }
};

// 页签缓存复用场景下补开单据（详见 useWorkflowRouteOpen 注释）
useWorkflowRouteOpen('/payroll/batch', openFromWorkflow);

onMounted(() => {
  loadBatches();
});
</script>

<style scoped>
.payroll-batch { padding: 12px; }

.deduct-text {
  color: #c0392b;
  font-weight: 600;
}
.muted {
  color: var(--el-text-color-placeholder);
}

.table-actions {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.scope-text {
  color: var(--el-text-color-regular);
}

.detail-toolbar {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-bottom: 12px;
}
.tax-tip {
  color: #909399;
  font-size: 12px;
}

.tab-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.tab-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

.text-primary {
  color: var(--el-color-primary);
}
</style>
