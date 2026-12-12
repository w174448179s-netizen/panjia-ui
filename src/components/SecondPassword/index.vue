<template>
  <el-dialog
    v-model="secondPasswordState.visible"
    :title="secondPasswordState.title"
    width="420px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    :show-close="false"
    center
    destroy-on-close
    append-to-body
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="0" @submit.prevent>
      <el-form-item prop="password">
        <el-input
          v-model="form.password"
          type="password"
          :placeholder="secondPasswordState.hasPassword ? '请输入二次密码' : '请设置二次密码（至少4位）'"
          show-password
          size="large"
          clearable
          @keyup.enter="onConfirm"
        />
      </el-form-item>
      <el-form-item v-if="!secondPasswordState.hasPassword" prop="confirmPassword">
        <el-input
          v-model="form.confirmPassword"
          type="password"
          placeholder="请再次输入密码"
          show-password
          size="large"
          clearable
          @keyup.enter="onConfirm"
        />
      </el-form-item>
    </el-form>
    <div v-if="secondPasswordState.hasPassword" class="pwd-tip">
      忘记密码？请联系管理员在「员工管理」中重置查询密码
    </div>
    <template #footer>
      <el-button size="large" @click="onCancel">取消</el-button>
      <el-button type="primary" size="large" :loading="loading" @click="onConfirm">
        {{ secondPasswordState.hasPassword ? '解锁' : '确认设置' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup name="SecondPassword" lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import { secondPasswordApi } from '@/api/panjia/secondPassword';
import { completeSecondPassword, secondPasswordState } from './state';

const formRef = ref<FormInstance>();
const loading = ref(false);
const form = reactive({ password: '', confirmPassword: '' });

const rules = computed<FormRules>(() => ({
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 4, message: '密码至少 4 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入密码', trigger: 'blur' },
    {
      validator: (_r, value, callback) => {
        if (value !== form.password) callback(new Error('两次密码不一致'));
        else callback();
      },
      trigger: 'blur'
    }
  ]
}));

watch(
  () => secondPasswordState.visible,
  visible => {
    if (visible) {
      form.password = '';
      form.confirmPassword = '';
      formRef.value?.clearValidate();
    }
  }
);

const onConfirm = async () => {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  loading.value = true;
  try {
    if (!secondPasswordState.hasPassword) {
      await secondPasswordApi.set(form.password);
      secondPasswordState.hasPassword = true;
    }
    await secondPasswordApi.verify(form.password);
    completeSecondPassword(true);
  } catch {
    // 请求拦截器已提示错误
  } finally {
    loading.value = false;
  }
};

const onCancel = () => completeSecondPassword(false);
</script>

<style scoped>
.pwd-tip {
  text-align: center;
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
}
</style>
