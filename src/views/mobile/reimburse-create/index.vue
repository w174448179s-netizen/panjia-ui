<template>
  <div class="m-page">
    <div v-if="!canCreate" class="m-empty">无报销发起权限</div>

    <template v-else>
      <div class="m-card">
        <div class="m-card-head"><span>收款信息</span></div>
        <div class="m-radio-row">
          <button
            type="button"
            class="m-radio"
            :class="{ active: form.payeeType === 'SELF' }"
            @click="form.payeeType = 'SELF'"
          >
            本人
          </button>
          <button
            type="button"
            class="m-radio"
            :class="{ active: form.payeeType === 'MANUAL' }"
            @click="form.payeeType = 'MANUAL'"
          >
            手动添加
          </button>
        </div>

        <div v-if="form.payeeType === 'SELF'" class="m-self-card">
          <template v-if="myCard?.bankCardNo">
            <p>户名：{{ myCard.employeeName || '—' }}</p>
            <p>卡号：{{ myCard.bankCardNo }}</p>
            <p>开户行：{{ myCard.bankName || '—' }} {{ myCard.bankBranch || '' }}</p>
          </template>
          <p v-else class="m-warn">未在花名册维护银行卡信息，请先完善或选择手动添加</p>
        </div>

        <template v-else>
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
        </template>
      </div>

      <div class="m-card">
        <div class="m-card-head">
          <span>报销明细</span>
        </div>
        <div v-for="(item, index) in form.items" :key="index" class="m-item">
          <div class="m-item-head">
            <span>明细 {{ index + 1 }}</span>
            <button v-if="form.items.length > 1" type="button" class="m-link-danger" @click="removeItem(index)">
              删除
            </button>
          </div>
          <div class="m-form-row">
            <label>二级科目 <span class="m-required">*</span></label>
            <select v-model="item.subjectL2Id" @change="item.subjectId = null">
              <option :value="null">请选择</option>
              <option v-for="opt in level2Options" :key="opt.id" :value="opt.id">{{ opt.subjectName }}</option>
            </select>
          </div>
          <div class="m-form-row">
            <label>三级科目 <span class="m-required">*</span></label>
            <select v-model="item.subjectId">
              <option :value="null">请选择</option>
              <option v-for="opt in level3Options(item)" :key="opt.id" :value="opt.id">{{ opt.subjectName }}</option>
            </select>
          </div>
          <div class="m-form-row">
            <label>承担店组 <span class="m-required">*</span></label>
            <select v-model="item.deptId">
              <option :value="null">请选择</option>
              <option v-for="opt in deptOptions" :key="opt.id" :value="opt.id">{{ opt.name }}</option>
            </select>
          </div>
          <div class="m-form-row">
            <label>金额（元） <span class="m-required">*</span></label>
            <input v-model.number="item.amount" type="number" step="0.01" inputmode="decimal" placeholder="0.00" />
          </div>
          <div class="m-form-row">
            <label>备注</label>
            <input v-model.trim="item.remark" maxlength="200" placeholder="选填" />
          </div>
        </div>
        <button type="button" class="m-add-btn" @click="addItem">+ 添加明细</button>
      </div>

      <div class="m-card attachment-card">
        <div class="m-card-head"><span>报销附件</span></div>
        <ImageUpload v-model="form.attachmentOssIds" :limit="9" :file-size="10" />
        <p class="m-attach-tip">可上传发票、收据等图片（最多 9 张，单张不超过 10MB）</p>
      </div>

      <div class="m-card">
        <div class="m-form-row">
          <label>备注</label>
          <input v-model.trim="form.remark" maxlength="500" placeholder="选填" />
        </div>
        <div class="m-total">
          合计：<b>{{ formatMoney(totalAmount) }}</b> 元
        </div>
      </div>

      <button type="button" class="m-submit" :disabled="submitting" @click="submit">
        {{ submitting ? '提交中…' : '提交总监审核' }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts" name="MobileReimburseCreate">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { reimburseApi, type LedgerSubjectOption, type MyPayeeCard } from '@/api/panjia/reimburse';
import ImageUpload from '@/components/ImageUpload/index.vue';
import type { DeptNode } from '@/api/panjia/types';
import { useDeptScope } from '@/hooks/useDeptScope';
import { checkPermi } from '@/utils/permission';
import { formatMoney } from '../utils';

interface SubjectRow {
  subjectL2Id: string | number | null;
  subjectId: string | number | null;
  deptId: string | number | null;
  amount?: number;
  remark: string;
}

const router = useRouter();
const canCreate = checkPermi(['ledger:reimburse:add']);

const { deptTreeData, loadDeptTree } = useDeptScope();
const myCard = ref<MyPayeeCard | null>(null);
const subjectOptions = ref<LedgerSubjectOption[]>([]);
const submitting = ref(false);

const form = reactive({
  payeeType: 'SELF' as 'SELF' | 'MANUAL',
  items: [{ subjectL2Id: null, subjectId: null, deptId: null, amount: undefined, remark: '' }] as SubjectRow[],
  payeeName: '',
  payeeAccountNo: '',
  payeeBank: '',
  attachmentOssIds: '',
  remark: ''
});

const level2Options = computed(() => subjectOptions.value.filter((opt) => opt.level === 2));

const level3Options = (row: SubjectRow) =>
  subjectOptions.value.filter(
    (opt) => opt.level === 3 && opt.leaf && String(opt.parentId) === String(row.subjectL2Id)
  );

/** 承担店组：仅叶子节点，按层级缩进 */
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

const totalAmount = computed(() =>
  form.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
);

const addItem = () => {
  form.items.push({ subjectL2Id: null, subjectId: null, deptId: null, amount: undefined, remark: '' });
};

const removeItem = (index: number) => {
  form.items.splice(index, 1);
};

const submit = async () => {
  for (let i = 0; i < form.items.length; i++) {
    const item = form.items[i];
    const rowNo = i + 1;
    if (!item.subjectL2Id) return ElMessage.warning(`请为第 ${rowNo} 行选择二级科目`);
    if (!item.subjectId) return ElMessage.warning(`请为第 ${rowNo} 行选择三级科目`);
    if (!item.deptId) return ElMessage.warning(`请为第 ${rowNo} 行选择承担店组`);
    if (!item.amount || Number(item.amount) <= 0) return ElMessage.warning(`请为第 ${rowNo} 行填写大于 0 的金额`);
  }
  if (form.payeeType === 'SELF' && !myCard.value?.bankCardNo) {
    return ElMessage.warning('未在花名册维护银行卡信息，请先完善或选择手动添加');
  }
  if (form.payeeType === 'MANUAL') {
    if (!form.payeeName) return ElMessage.warning('请填写收款方户名');
    if (!form.payeeAccountNo) return ElMessage.warning('请填写收款方账号');
  }

  submitting.value = true;
  try {
    await reimburseApi.create({
      payeeType: form.payeeType,
      items: form.items.map((item) => ({
        subjectId: item.subjectId!,
        deptId: item.deptId!,
        amount: Number(item.amount),
        remark: item.remark || undefined
      })),
      payeeName: form.payeeType === 'MANUAL' ? form.payeeName : undefined,
      payeeAccountNo: form.payeeType === 'MANUAL' ? form.payeeAccountNo : undefined,
      payeeBank: form.payeeType === 'MANUAL' ? form.payeeBank || undefined : undefined,
      attachmentOssIds: form.attachmentOssIds || undefined,
      remark: form.remark || undefined
    });
    ElMessage.success('报销已提交，等待总监审核');
    router.back();
  } catch (e: any) {
    ElMessage.error(e?.message || '报销提交失败');
  } finally {
    submitting.value = false;
  }
};

onMounted(async () => {
  if (!canCreate) return;
  await Promise.all([
    loadDeptTree(),
    reimburseApi.myCard().then((card) => {
      myCard.value = card;
    }).catch(() => {
      myCard.value = null;
    }),
    reimburseApi.subjectOptions().then((options) => {
      subjectOptions.value = options ?? [];
    }).catch(() => {
      subjectOptions.value = [];
    })
  ]);
});
</script>

<style scoped>
.m-radio-row {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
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

.m-self-card {
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.8;
  color: #303133;
  background: #f5f7fa;
  border-radius: 8px;
}

.m-warn {
  color: #e6a23c;
}

.attachment-card :deep(.el-upload--picture-card),
.attachment-card :deep(.el-upload-list--picture-card .el-upload-list__item) {
  width: 84px;
  height: 84px;
}

.m-attach-tip {
  margin: 8px 0 0;
  font-size: 12px;
  color: #909399;
}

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

.m-required {
  color: #f56c6c;
}

.m-item {
  padding: 10px 0;
  border-bottom: 1px solid #f0f2f5;

  &:last-of-type {
    border-bottom: none;
  }
}

.m-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.m-link-danger {
  padding: 0;
  font-size: 13px;
  color: #f56c6c;
  background: none;
  border: none;
}

.m-add-btn {
  width: 100%;
  height: 36px;
  margin-top: 10px;
  font-size: 14px;
  color: #409eff;
  background: #ecf5ff;
  border: 1px dashed #b3d8ff;
  border-radius: 8px;
}

.m-total {
  font-size: 14px;
  color: #606266;
  text-align: right;

  b {
    font-size: 18px;
    color: #f56c6c;
  }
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
