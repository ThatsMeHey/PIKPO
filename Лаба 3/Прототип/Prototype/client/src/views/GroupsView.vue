<template>
  <div>
    <div class="between" style="margin-bottom: 14px">
      <div>
        <h1 style="margin: 0">Мои группы</h1>
        <div class="muted">{{ me?.name }}</div>
      </div>
      <div class="bar">
      </div>
    </div>

    <div class="card">
      <div class="bar">
        <button class="btn" @click="$router.push('/groups/new')">+ Создать группу</button>
        <button class="btn sec" @click="loadDemo">Загрузить демо-группу</button>
      </div>
    </div>

    <p v-if="error" class="err">{{ error }}</p>
    <p v-if="loading" class="muted">Загрузка...</p>

    <div v-else-if="!groups.length" class="card">
      <p class="muted">Групп пока нет</p>
    </div>

    <div v-else>
      <div v-for="g in groups" :key="g.id" class="card">
        <div class="between">
          <div>
            <h3 style="margin: 0">{{ g.name }}</h3>
            <div class="muted">{{ g.membersCount }} участн. · {{ g.expensesCount }} трат</div>
          </div>
          <div style="text-align: right">
            <div :class="g.my_balance >= 0 ? 'pos' : 'neg'">{{ fmtS(g.my_balance) }}</div>
            <div class="muted">{{ g.my_balance >= 0 ? 'вам должны' : 'вы должны' }}</div>
          </div>
        </div>
        <div class="bar" style="margin-top: 12px">
          <button class="btn small" @click="$router.push(`/groups/${g.id}`)">Открыть</button>
          <button class="btn sec small" @click="$router.push(`/groups/${g.id}/add`)">+ Трата</button>
          <button class="btn sec small" @click="$router.push(`/groups/${g.id}/balances`)">Балансы</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { api, GroupSummary, getCurrentUser } from '../api';
import { fmtS } from '../util';

const me = getCurrentUser();
const groups = ref<GroupSummary[]>([]);
const loading = ref(false);
const error = ref('');

async function load() {
  loading.value = true;
  error.value = '';
  try {
    groups.value = await api.getGroups();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

async function loadDemo() {
  try {
    const created = await api.createGroup('Поездка в Казань', ['Аня', 'Борис', 'Вика']);
    const details = await api.getGroup(created.id);
    const user = getCurrentUser();
    const payerId = user ? user.id : details.members[0].id;
    const equalShares: Record<string, number> = {};
    details.members.forEach((m) => (equalShares[m.id] = 1));

    await api.addExpense(created.id, {
      amount: 12000,
      description: 'Билеты на поезд',
      payer_id: payerId,
      split_type: 'equal',
      shares: equalShares,
    });
    await load();
  } catch (e: any) {
    error.value = e.message;
  }
}

onMounted(load);
</script>