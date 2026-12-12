<template>
  <div class="m-page">
    <div v-if="!canCreate" class="m-empty">无老客户推荐奖发起权限</div>

    <template v-else>
      <div class="m-card">
        <div class="m-card-head"><span>新签业绩</span></div>
        <div class="m-form-row">
          <label>合同号 <span class="m-required">*</span></label>
          <div class="m-inline">
            <input
              v-model.trim="form.contractNo"
              maxlength="80"
              placeholder="请输入合同号"
              @blur="handleContractCheck"
            />
            <button type="button" class="m-check-btn" :disabled="checking" @click="handleContractCheck">
              {{ checking ? '校验中…' : '校验' }}
            </button>
          </div>
        </div>

        <div v-if="contractCheck" class="m-check-result" :class="contractCheck.exists ? 'ok' : 'warn'">
          <template v-if="contractCheck.exists">
            已在新签业绩中：业绩金额 {{ formatMoney(contractCheck.amount) }} 元
            <span v-if="contractCheck.deptName">｜{{ contractCheck.deptName }}</span>
            <span v-if="contractCheck.signDate">｜签约 {{ contractCheck.signDate }}</span>
          </template>
          <template v-else>未查询到该合同的新签业绩，请先补录新签业绩信息后再提交总监。</template>
        </div>

        <template v-if="contractCheck && !contractCheck.exists">
          <div class="m-form-row">
            <label>新签业绩金额 <span class="m-required">*</span></label>
            <input v-model.number="form.newSignAmount" type="number" step="0.01" inputmode="decimal" placeholder="0.00" />
          </div>
          <div class="m-form-row">
            <label>新签签约日期 <span class="m-required">*</span></label>
            <input v-model="form.newSignDate" type="date" />
          </div>
          <div class="m-form-row">
            <label>业绩归属门店 <span class="m-required">*</span></label>
            <select v-model="form.newSignDeptId">
              <option :value="null">请选择</option>
              <option v-for="opt in deptOptions" :key="opt.id" :value="opt.id">{{ opt.name }}</option>
            </select>
          </div>
        </template>
      </div>

      <div class="m-card">
        <div class="m-card-head"><span>支出与收款</span></div>
        <div class="m-form-row">
          <label>支出总金额（元） <span class="m-required">*</span></label>
          <input v-model.number="form.totalAmount" type="number" step="0.01" inputmode="decimal" placeholder="0.00" />
        </div>
        <div class="m-form-row">
          <label>收款对象 <span class="m-required">*</span></label>
          <div class="m-radio-row">
            <button
              type="button"
              class="m-radio"
              :class="{ active: form.receiverType === 'STORE_MANAGER' }"
              @click="selectReceiverType('STORE_MANAGER')"
            >
              本人
            </button>
            <button
              type="button"
              class="m-radio"
              :class="{ active: form.receiverType === 'OTHER' }"
              @click="selectReceiverType('OTHER')"
            >
              其他
            </button>
          </div>
        </div>
        <div class="m-form-row">
          <label>收款方户名 <span class="m-required">*</span></label>
          <input v-model.trim="form.payeeName" maxlength="80" placeholder="请输入收款方户名" />
        </div>
        <div class="m-form-row">
          <label>收款方账号 <span class="m-required">*</span></label>
          <input v-model.trim="form.payeeAccountNo" maxlength="64" placeholder="请输入收款方账号" />
        </div>
        <div class="m-form-row">
          <label>开户行</label>
          <input v-model.trim="form.payeeBank" maxlength="120" placeholder="选填" />
        </div>
        <p v-if="form.receiverType === 'STORE_MANAGER' && myCard?.bankCardNo" class="m-tip">
          已从花名册同步本人收款卡，可按需修改。
        </p>
        <p v-else-if="form.receiverType === 'STORE_MANAGER'" class="m-tip warn">
          未在花名册维护银行卡信息，请先到花名册完善，或直接手动填写。
        </p>
      </div>

      <div class="m-card">
        <div class="m-card-head"><span>支付节点</span></div>
        <div class="m-radio-row">
          <button
            type="button"
            class="m-radio"
            :class="{ active: form.paymentNodeType === 'TIME' }"
            @click="form.paymentNodeType = 'TIME'"
          >
            指定时间
          </button>
          <button
            type="button"
            class="m-radio"
            :class="{ active: form.paymentNodeType === 'COMMISSION' }"
            @click="form.paymentNodeType = 'COMMISSION'"
          >
            结佣审批通过
          </button>
        </div>
        <div v-if="form.paymentNodeType === 'TIME'" class="m-form-row">
          <label>具体支付时间 <span class="m-required">*</span></label>
          <input v-model="form.paymentNodeTime" type="datetime-local" />
        </div>
        <p v-else class="m-tip">合同结佣审批通过后，系统自动推送出纳转账。</p>

        <div class="m-form-row">
          <label>备注</label>
          <input v-model.trim="form.remark" maxlength="500" placeholder="选填" />
        </div>
      </div>

      <button type="button" class="m-submit" :disabled="submitting" @click="submit">
        {{ submitting ? '提交中…' : '提交总监审核' }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts" name="MobileReferralCreate">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { referralApi, type ReferralContractCheck } from '@/api/panjia/referral';
import type { MyPayeeCard } from '@/api/panjia/reimburse';
import type { DeptNode } from '@/api/panjia/types';
import { useDeptScope } from '@/hooks/useDeptScope';
import { checkPermi } from '@/utils/permission';
import { formatMoney } from '../utils';

const router = useRouter();
const canCreate = checkPermi(['ledger:referral:add']);

const { deptTreeData, loadDeptTree } = useDeptScope();
const checking = ref(false);
const submitting = ref(false);
const contractCheck = ref<ReferralContractCheck | null>(null);
const checkedContractNo = ref('');
const myCard = ref<MyPayeeCard | null>(null);

const form = reactive({
  contractNo: '',
  totalAmount: undefined as number | undefined,
  receiverType: 'STORE_MANAGER' as 'STORE_MANAGER' | 'OTHER',
  payeeName: '',
  payeeAccountNo: '',
  payeeBank: '',
  paymentNodeType: 'TIME' as 'TIME' | 'COMMISSION',
  paymentNodeTime: '',
  newSignAmount: undefined as number | undefined,
  newSignDate: '',
  newSignDeptId: null as string | number | null,
  remark: ''
});

const deptOptions = computed(() => {
  const result: { id: string | number; name: string }[] = [];
  const walk = (nodes: DeptNode[], depth: number) => {
    nodes.forEach((node) => {
      const children = node.children ?? [];
      if (!children.length) {
        result.push({ id: node.deptId, name: `${'　'.repeat(depth)}${node.deptName}` });
      } else {
        walk(children, depth + 1);
      }
    });
  };
  walk(deptTreeData.value ?? [], 0);
  return result;
});

const formatMyCardBank = (card?: MyPayeeCard | null) => {
  if (!card?.bankName) return '';
  return card.bankBranch ? `${card.bankName} ${card.bankBranch}` : card.bankName;
};

const loadMyCard = async () => {
  try {
    myCard.value = await referralApi.myCard();
  } catch {
    myCard.value = null;
  }
};

const applyMyCard = () => {
  if (!myCard.value?.bankCardNo) return;
  form.payeeName = myCard.value.employeeName ?? '';
  form.payeeAccountNo = myCard.value.bankCardNo;
  form.payeeBank = formatMyCardBank(myCard.value);
};

const selectReceiverType = async (type: 'STORE_MANAGER' | 'OTHER') => {
  form.receiverType = type;
  if (type === 'STORE_MANAGER') {
    if (!myCard.value) {
      await loadMyCard();
    }
    applyMyCard();
    return;
  }
  form.payeeName = '';
  form.payeeAccountNo = '';
  form.payeeBank = '';
};

const handleContractCheck = async () => {
  if (!form.contractNo) {
    contractCheck.value = null;
    checkedContractNo.value = '';
    return;
  }
  checking.value = true;
  try {
    const result = await referralApi.contractCheck(form.contractNo);
    contractCheck.value = result;
    checkedContractNo.value = form.contractNo;
  } catch (e: any) {
    contractCheck.value = null;
    ElMessage.error(e?.message || '合同校验失败');
  } finally {
    checking.value = false;
  }
};

const submit = async () => {
  if (!form.contractNo) return ElMessage.warning('请填写合同号');
  if (!contractCheck.value || checkedContractNo.value !== form.contractNo) {
    await handleContractCheck();
  }
  if (!contractCheck.value) return ElMessage.warning('请先完成合同校验');
  if (!contractCheck.value.exists) {
    if (!form.newSignAmount || Number(form.newSignAmount) <= 0) return ElMessage.warning('请补录新签业绩金额');
    if (!form.newSignDate) return ElMessage.warning('请补录新签签约日期');
    if (!form.newSignDeptId) return ElMessage.warning('请选择新签业绩归属门店');
  }
  if (!form.totalAmount || Number(form.totalAmount) <= 0) return ElMessage.warning('请填写支出总金额');
  if (!form.payeeName) return ElMessage.warning('请填写收款方户名');
  if (!form.payeeAccountNo) return ElMessage.warning('请填写收款方账号');
  if (form.paymentNodeType === 'TIME' && !form.paymentNodeTime) return ElMessage.warning('请选择具体支付时间');

  const paymentNodeTime =
    form.paymentNodeTime && form.paymentNodeTime.length === 16 ? `${form.paymentNodeTime}:00` : form.paymentNodeTime;

  submitting.value = true;
  try {
    await referralApi.create({
      contractNo: form.contractNo,
      totalAmount: Number(form.totalAmount),
      payeeName: form.payeeName,
      payeeAccountNo: form.payeeAccountNo,
      payeeBank: form.payeeBank || undefined,
      receiverType: form.receiverType,
      paymentNodeType: form.paymentNodeType,
      paymentNodeTime: form.paymentNodeType === 'TIME' ? paymentNodeTime : undefined,
      newSignAmount: contractCheck.value.exists ? undefined : Number(form.newSignAmount),
      newSignDate: contractCheck.value.exists ? undefined : form.newSignDate || undefined,
      newSignDeptId: contractCheck.value.exists ? undefined : form.newSignDeptId ?? undefined,
      remark: form.remark || undefined
    });
    ElMessage.success('推荐奖已提交，等待总监审核');
    router.back();
  } catch (e: any) {
    ElMessage.error(e?.message || '推荐奖提交失败');
  } finally {
    submitting.value = false;
  }
};

onMounted(async () => {
  if (!canCreate) return;
  await loadDeptTree();
  await loadMyCard();
  applyMyCard();
});
</script>

<style scoped>
.m-form-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;

  label {
    font-size: 13px;
    color: #606266;
  }

  input,
  select {
    height: 36px;
    padding: 0 10px;
    font-size: 14px;
    color: #303133;
    background: #f5f7fa;
    border: 1px solid #e4e7ed;
    border-radius: 8px;
    box-sizing: border-box;
    outline: none;
  }
}

.m-inline {
  display: flex;
  gap: 8px;

  input {
    flex: 1;
    min-width: 0;
  }
}

.m-check-btn {
  flex: 0 0 72px;
  height: 36px;
  font-size: 14px;
  color: #409eff;
  background: #ecf5ff;
  border: 1px solid #b3d8ff;
  border-radius: 8px;
}

.m-check-result {
  padding: 8px 10px;
  margin-bottom: 12px;
  font-size: 12px;
  line-height: 1.6;
  border-radius: 8px;
}

.m-check-result.ok {
  color: #67c23a;
  background: #f0f9eb;
}

.m-check-result.warn {
  color: #e6a23c;
  background: #fdf6ec;
}

.m-radio-row {
  display: flex;
  gap: 10px;
}

.m-radio {
  flex: 1;
  height: 36px;
  font-size: 14px;
  color: #606266;
  background: #f5f7fa;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
}

.m-radio.active {
  color: #409eff;
  background: #ecf5ff;
  border-color: #409eff;
}

.m-required {
  color: #f56c6c;
}

.m-tip.warn {
  color: #e6a23c;
}

.m-submit {
  width: 100%;
  height: 44px;
  margin: 6px 0 calc(20px + env(safe-area-inset-bottom));
  font-size: 16px;
  color: #fff;
  background: #409eff;
  border: none;
  border-radius: 22px;
}

.m-submit:disabled {
  opacity: 0.6;
}
</style>
