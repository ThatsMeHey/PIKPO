<template>
  <div>
    <button class="btn sec small" @click="$router.push(`/groups/${groupId}`)">← К группе</button>
    <p v-if="error" class="err">{{ error }}</p>

    <template v-if="expense && group">
      <div class="card" style="margin-top: 12px">
        <h2>{{ expense.description }}</h2>
        <div class="row"><span class="muted">Сумма</span><b>{{ fmt(expense.amount) }}</b></div>
        <div class="row"><span class="muted">Платил</span><span>{{ memberName(expense.payerId) }}</span></div>
        <div class="row"><span class="muted">Способ деления</span><span>{{ splitLabel(expense.splitType) }}</span></div>
      </div>

      <div v-if="expense.items && expense.items.length" class="card">
        <h3>Позиции чека</h3>
        <div v-for="(it, idx) in expense.items" :key="idx" class="row">
          <span>{{ it.name }}</span>
          <span>{{ fmt(it.total) }}</span>
        </div>
      </div>

      <div class="card">
        <h3>Доли участников</h3>
        <div v-for="(val, uid) in expense.shares" :key="uid" class="row">
          <span>{{ memberName(String(uid)) }}</span>
          <span>{{ fmt(Number(val)) }}</span>
        </div>
      </div>

      <div class="card">
        <button class="btn danger" @click="remove">Удалить трату</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, GroupDetails } from '../api';
import { fmt, splitLabel } from '../util';

const route = useRoute();
const router = useRouter();
const groupId = String(route.params.id);
const expenseId = String(route.params.expenseId);

const group = ref<GroupDetails | null>(null);
const error = ref('');

const expense = computed(() =>
  group.value?.expenses.find((e) => e.id === expenseId) || null
);

function memberName(id: string) {
  return group.value?.members.find((m) => m.id === id)?.name || id;
}

onMounted(async () => {
  try {
    group.value = await api.getGroup(groupId);
  } catch (e: any) {
    error.value = e.message;
  }
});

async function remove() {
  if (!confirm('Удалить трату?')) return;
  try {
    await api.deleteExpense(groupId, expenseId);
    router.push(`/groups/${groupId}`);
  } catch (e: any) {
    error.value = e.message;
  }
}
</script>