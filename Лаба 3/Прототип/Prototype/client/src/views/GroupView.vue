<template>
  <div>
    <div class="between" style="margin-bottom: 12px">
      <button class="btn sec small" @click="$router.push('/groups')">← К группам</button>
      <div class="bar">
        <button class="btn sec small" @click="$router.push(`/groups/${group?.id}/balances`)">Балансы</button>
      </div>
    </div>

    <p v-if="error" class="err">{{ error }}</p>

    <div v-if="group">
      <div class="card">
        <h2 style="margin: 0 0 10px">{{ group.name }}</h2>
        <div class="bar">
          <button class="btn" @click="$router.push(`/groups/${group.id}/add`)">+ Добавить трату</button>
          <button class="btn sec" @click="$router.push(`/groups/${group.id}/receipt/fns`)">🧾 Чек ФНС</button>
          <button class="btn sec" @click="$router.push(`/groups/${group.id}/receipt/zhkh`)">🏠 Квитанция ЖКХ</button>
          <button class="btn sec" @click="exportCsv">📥 CSV</button>
        </div>
      </div>

      <div class="card">
        <h3>Участники</h3>
        <div v-for="m in group.members" :key="m.id" class="row">
          <span>
            {{ m.name }}
            <span v-if="me && m.id === me.id" class="muted">(вы)</span>
            <span v-else-if="m.role" class="muted">· {{ m.role }}</span>
          </span>
          <span :class="(balances[m.id] || 0) >= 0 ? 'pos' : 'neg'">
            {{ fmtS(balances[m.id] || 0) }}
          </span>
        </div>

        <label class="f" style="margin-top: 14px">
          <span>Пригласительная ссылка</span>
          <input readonly :value="inviteUrl" @click="selectText" />
        </label>
        <div class="bar">
          <button class="btn sec small" @click="copyInvite">Копировать ссылку</button>
        </div>

        <!-- ВОТ ТОТ САМЫЙ БЛОК С QR-КОДОМ -->
        <div v-if="inviteQr" style="margin-top: 14px; text-align: center">
          <img
            :src="inviteQr"
            alt="QR приглашения"
            style="width: 220px; height: 220px; background: #fff; padding: 8px; border-radius: 10px"
          />
          <p class="muted">Отсканируйте телефоном, чтобы присоединиться</p>
        </div>
      </div>

      <div class="card">
        <h3>Траты</h3>
        <p v-if="!group.expenses.length" class="muted">Трат пока нет.</p>
        <div
          v-for="e in [...group.expenses].reverse()"
          :key="e.id"
          class="row"
          style="cursor: pointer"
          @click="$router.push(`/groups/${group!.id}/expense/${e.id}`)"
        >
          <div>
            <b>{{ e.description }}</b><br />
            <span class="muted">Платил {{ memberName(e.payerId) }}</span>
          </div>
          <div style="text-align: right">
            <b>{{ fmt(e.amount) }}</b><br />
            <span class="muted">{{ splitLabel(e.splitType) }}</span>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>Платежи</h3>
        <p v-if="!group.payments.length" class="muted">Платежей пока нет.</p>
        <div v-for="p in [...group.payments].reverse()" :key="p.id" class="row">
          <div>
            <b>{{ memberName(p.fromId) }} → {{ memberName(p.toId) }}</b><br />
            <span class="muted">СБП</span>
          </div>
          <div>{{ fmt(p.amount) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import QRCode from 'qrcode';
import { api, GroupDetails, getCurrentUser } from '../api';
import { fmt, fmtS, splitLabel } from '../util';

const route = useRoute();
const me = getCurrentUser();
const group = ref<GroupDetails | null>(null);
const error = ref('');
const inviteQr = ref('');
let pollTimer: number | null = null;

const inviteUrl = computed(() => {
  if (!group.value) return '';
  return `${window.location.origin}/#/join/${group.value.inviteToken}`;
});

// Генерация QR-кода при изменении ссылки
watch(
  inviteUrl,
  async (url) => {
    if (!url) {
      inviteQr.value = '';
      return;
    }
    try {
      inviteQr.value = await QRCode.toDataURL(url, { width: 400, margin: 2 });
    } catch {
      inviteQr.value = '';
    }
  },
  { immediate: true }
);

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

function memberName(id: string) {
  return group.value?.members.find((m) => m.id === id)?.name || id;
}

function selectText(e: Event) {
  (e.target as HTMLInputElement).select();
}

async function load() {
  try {
    group.value = await api.getGroup(String(route.params.id));
  } catch (e: any) {
    if (!group.value) error.value = e.message; 
  }
}

async function copyInvite() {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(inviteUrl.value);
    alert('Ссылка скопирована');
  }
}

async function exportCsv() {
  if (!group.value) return;
  try {
    await api.downloadCsv(group.value.id, group.value.name);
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