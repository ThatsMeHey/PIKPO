<template>
  <div>
    <button class="btn sec small" @click="$router.push(`/groups/${groupId}`)">← К группе</button>
    <p v-if="error" class="err">{{ error }}</p>

    <div v-if="group">
      <div class="card" style="margin-top: 12px">
        <h2>Балансы: {{ group.name }}</h2>
        <div v-for="m in group.members" :key="m.id" class="row">
          <span>
            {{ m.name }}
            <span v-if="me && m.id === me.id" class="muted">(вы)</span>
          </span>
          <span :class="(balances[m.id] || 0) >= 0 ? 'pos' : 'neg'">
            {{ fmtS(balances[m.id] || 0) }}
          </span>
        </div>
      </div>

      <div class="card">
        <h3>Долги «как есть»: {{ pairwise.length }}</h3>
        <p v-if="!pairwise.length" class="muted">Долгов нет.</p>
        <div v-for="(d, idx) in pairwise" :key="idx" class="row">
          <span>{{ memberName(d.fromId) }} → {{ memberName(d.toId) }}</span>
          <span>{{ fmt(d.amount) }}</span>
        </div>
      </div>

      <div class="card">
        <h3>После минимизации: {{ minimized.length }}</h3>
        <p v-if="!minimized.length" class="muted">Переводов не требуется.</p>
        <div v-for="(d, idx) in minimized" :key="idx" class="row">
          <span>
            {{ memberName(d.fromId) }} → {{ memberName(d.toId) }}<br />
            <b>{{ fmt(d.amount) }}</b>
          </span>
          <span>
            <button
              v-if="me && d.fromId === me.id"
              class="btn small"
              @click="startPay(d)"
            >Оплатить через СБП</button>
            <button
              v-else-if="me && d.toId === me.id"
              class="btn sec small"
              @click="startPay(d)"
            >Отметить полученным</button>
          </span>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="payModal" class="overlay" @click.self="payModal = null">
        <div class="modal">
          <h3>Оплата долга через СБП</h3>
          <div class="row"><span class="muted">От</span><span>{{ memberName(payModal.fromId) }}</span></div>
          <div class="row"><span class="muted">Кому</span><span>{{ memberName(payModal.toId) }}</span></div>
          <div class="row"><span class="muted">Сумма</span><b>{{ fmt(payModal.amount) }}</b></div>
          <p class="muted" style="margin-top: 10px">
            Ссылка для приложения банка (имитация):
          </p>
          <div class="linkbox">
            <a :href="payModal.sbpLink" target="_blank">{{ payModal.sbpLink }}</a>
          </div>
          
          <div class="bar" style="margin-top: 12px">
            <a 
              v-if="me && payModal.fromId === me.id" 
              class="btn" 
              :href="payModal.sbpLink" 
              target="_blank"
            >Открыть СБП</a>
            
            <button 
              v-if="me && payModal.toId === me.id" 
              class="btn" 
              @click="confirmPay"
            >Подтвердить оплату</button>
            
            <button class="btn sec" @click="payModal = null">Отмена</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { api, GroupDetails, DebtTransfer, getCurrentUser } from '../api';
import { fmt, fmtS } from '../util';

const route = useRoute();
const groupId = String(route.params.id);
const me = getCurrentUser();

const group = ref<GroupDetails | null>(null);
const pairwise = ref<DebtTransfer[]>([]);
const minimized = ref<DebtTransfer[]>([]);
const payModal = ref<(DebtTransfer & { sbpLink: string }) | null>(null);
const error = ref('');
let pollTimer: number | null = null;

function memberName(id: string) {
  return group.value?.members.find((m) => m.id === id)?.name || id;
}

const balances = computed(() => {
  const bal: Record<string, number> = {};
  if (!group.value) return bal;
  group.value.members.forEach((m) => (bal[m.id] = 0));
  group.value.expenses.forEach((e) => {
    bal[e.payerId] = (bal[e.payerId] || 0) + e.amount;
    Object.entries(e.shares).forEach(([uid, s]) => {
      bal[uid] = (bal[uid] || 0) - s;
    });
  });
  group.value.payments.forEach((p) => {
    bal[p.fromId] = (bal[p.fromId] || 0) + p.amount;
    bal[p.toId] = (bal[p.toId] || 0) - p.amount;
  });
  return bal;
});

async function load() {
  try {
    group.value = await api.getGroup(groupId);
    const debts = await api.getDebts(groupId);
    pairwise.value = debts.pairwise;
    minimized.value = debts.minimized;
  } catch (e: any) {
    if (!group.value) error.value = e.message;
  }
}

async function startPay(debt: DebtTransfer) {
  error.value = '';
  try {
    const res = await api.createPayLink(groupId, debt.fromId, debt.toId, debt.amount);
    payModal.value = { ...debt, sbpLink: res.sbp_link };
  } catch (e: any) {
    error.value = e.message;
  }
}

async function confirmPay() {
  if (!payModal.value) return;
  try {
    await api.confirmPayment(
      groupId,
      payModal.value.fromId,
      payModal.value.toId,
      payModal.value.amount,
      payModal.value.sbpLink
    );
    payModal.value = null;
    await load();
  } catch (e: any) {
    error.value = e.message;
  }
}

onMounted(() => {
  load();
  pollTimer = window.setInterval(load, 4000);
});

onUnmounted(() => {
  if (pollTimer) window.clearInterval(pollTimer);
});
</script>