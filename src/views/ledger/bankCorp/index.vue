<template>
  <BankStatementPage bank-type="CORP" />
</template>

<script setup lang="ts">
import BankStatementPage from '../bank/BankStatementPage.vue';

defineOptions({ name: 'LedgerBankCorp' });
</script>
