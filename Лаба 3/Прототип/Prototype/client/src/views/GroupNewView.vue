<template>
  <div>
    <button class="btn sec small" @click="$router.push('/groups')">← К группам</button>
    <div class="card" style="margin-top: 12px">
      <h2>Новая группа</h2>
      <label class="f">
        <span>Название группы (2–50 символов)</span>
        <input v-model="name" maxlength="50" placeholder="Например: Поездка в Казань" />
      </label>
      <p class="muted">
        Участники присоединяются по пригласительной ссылке или QR-коду —
        они появятся на странице группы после создания.
      </p>
      <p v-if="error" class="err">{{ error }}</p>
      <div class="bar">
        <button class="btn" @click="submit">Создать</button>
        <button class="btn sec" @click="$router.push('/groups')">Отмена</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';

const router = useRouter();
const name = ref('');
const error = ref('');

async function submit() {
  error.value = '';
  try {
    const created = await api.createGroup(name.value);
    router.push(`/groups/${created.id}`);
  } catch (e: any) {
    error.value = e.message;
  }
}
</script>