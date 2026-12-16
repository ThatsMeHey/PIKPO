<template>
  <div>
    <button class="btn sec small" @click="$router.push(`/groups/${groupId}`)">← К группе</button>
    <div class="card" style="margin-top: 12px" v-if="group">
      <h2>Новая трата</h2>

      <label class="f">
        <span>Сумма, ₽ {{ splitType === 'exact' ? '(считается автоматически)' : '*' }}</span>
        <input 
          type="number" 
          step="0.01" 
          v-model.number="amount" 
          placeholder="1500.00" 
          :readonly="splitType === 'exact'"
          :style="splitType === 'exact' ? 'opacity: 0.7; cursor: not-allowed; background: var(--soft);' : ''"
        />
      </label>
      <label class="f">
        <span>Описание *</span>
        <input v-model="description" placeholder="Продукты в Пятёрочке" />
      </label>
      <label class="f">
        <span>Кто платил</span>
        <select v-model="payerId">
          <option v-for="m in group.members" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
      </label>

      <div class="tabs">
        <button
          v-for="t in splitTypes"
          :key="t.value"
          class="tab"
          :class="{ on: splitType === t.value }"
          @click="splitType = t.value"
        >{{ t.label }}</button>
      </div>

      <div v-if="splitType === 'equal'">
        <p class="muted">Сумма делится поровну между отмеченными участниками.</p>
        <label v-for="m in group.members" :key="m.id" class="check">
          <input type="checkbox" v-model="equalSelected[m.id]" /> {{ m.name }}
        </label>
      </div>

      <div v-else>
        <p class="muted" v-if="splitType === 'exact'">Введите точную сумму для каждого участника. Общая сумма посчитается сама.</p>
        <p class="muted" v-else-if="splitType === 'percent'">Сумма процентов должна быть ровно 100%.</p>
        <p class="muted" v-else>Укажите веса — сумма распределится пропорционально.</p>
        <div v-for="m in group.members" :key="m.id" class="row">
          <span>{{ m.name }}</span>
          <span style="width: 150px">
            <input
              type="number"
              step="0.01"
              v-model.number="numericValues[splitType][m.id]"
            />
          </span>
        </div>
      </div>

      <p class="muted">{{ liveHint }}</p>
      <p v-if="error" class="err">{{ error }}</p>
      <div class="bar">
        <button class="btn" @click="submit">Сохранить трату</button>
        <button class="btn sec" @click="$router.push(`/groups/${groupId}`)">Отмена</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, GroupDetails } from '../api';

const route = useRoute();
const router = useRouter();
const groupId = String(route.params.id);

const splitTypes: { value: 'equal' | 'exact' | 'percent' | 'shares'; label: string }[] = [
  { value: 'equal', label: 'поровну' },
  { value: 'exact', label: 'точные суммы' },
  { value: 'percent', label: 'проценты' },
  { value: 'shares', label: 'по долям' },
];

const group = ref<GroupDetails | null>(null);
const amount = ref<number>(0);
const description = ref('');
const payerId = ref('');
const splitType = ref<'equal' | 'exact' | 'percent' | 'shares'>('equal');
const equalSelected = reactive<Record<string, boolean>>({});
const numericValues = reactive<{
  exact: Record<string, number>;
  percent: Record<string, number>;
  shares: Record<string, number>;
}>({
  exact: {},
  percent: {},
  shares: {},
});
const error = ref('');

watch(
  () => numericValues.exact,
  (newVal) => {
    if (splitType.value === 'exact') {
      const sum = Object.values(newVal).reduce((a, b) => a + (Number(b) || 0), 0);
      amount.value = Math.round(sum * 100) / 100;
    }
  },
  { deep: true }
);

const liveHint = computed(() => {
  if (!group.value) return '';
  const total = Number(amount.value) || 0;
  
  if (splitType.value === 'equal') {
    const cnt = group.value.members.filter((m) => equalSelected[m.id]).length;
    return cnt
      ? `Выбрано: ${cnt}. Каждому: ${(total / cnt).toFixed(2)} ₽`
      : 'Не выбран ни один участник.';
  }
  
  if (splitType.value === 'exact') {
    return `Итого по точным суммам: ${total.toFixed(2)} ₽`;
  }
  
  if (splitType.value === 'percent') {
    const sum = Object.values(numericValues.percent).reduce((a, b) => a + (Number(b) || 0), 0);
    return `Сумма процентов: ${sum.toFixed(2)}% (нужно 100%)`;
  }
  
  const sum = Object.values(numericValues.shares).reduce((a, b) => a + (Number(b) || 0), 0);
  return `Сумма весов: ${sum}`;
});

onMounted(async () => {
  try {
    const g = await api.getGroup(groupId);
    group.value = g;
    if (g.members.length) {
      payerId.value = g.members[0].id;
      g.members.forEach((m) => {
        equalSelected[m.id] = true;
        numericValues.exact[m.id] = 0;
        numericValues.percent[m.id] = 0;
        numericValues.shares[m.id] = 1;
      });
    }
  } catch (e: any) {
    error.value = e.message;
  }
});

async function submit() {
  error.value = '';
  if (!group.value) return;
  
  if (splitType.value === 'exact' && amount.value <= 0) {
    error.value = 'Введите суммы для участников';
    return;
  }
  
  const shares: Record<string, number> = {};
  if (splitType.value === 'equal') {
    group.value.members.forEach((m) => {
      if (equalSelected[m.id]) shares[m.id] = 1;
    });
  } else {
    Object.assign(shares, numericValues[splitType.value]);
  }

  try {
    await api.addExpense(groupId, {
      amount: Number(amount.value),
      description: description.value,
      payer_id: payerId.value,
      split_type: splitType.value,
      shares,
    });
    router.push(`/groups/${groupId}`);
  } catch (e: any) {
    error.value = e.message;
  }
}
</script>