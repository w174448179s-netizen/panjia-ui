<template>
  <BankStatementPage bank-type="CCB" />
</template>

<script setup lang="ts">
import BankStatementPage from '../bank/BankStatementPage.vue';

defineOptions({ name: 'LedgerBankCcb' });
</script>
