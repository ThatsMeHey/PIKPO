<template>
  <div class="card" style="max-width: 460px; margin: 40px auto">
    <h2>Вступление в группу по приглашению</h2>
    <p v-if="error" class="err">{{ error }}</p>
    <p v-else class="muted">Присоединение...</p>
    <button class="btn" @click="$router.push('/groups')">К списку групп</button>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';

const route = useRoute();
const router = useRouter();
const error = ref('');

onMounted(async () => {
  try {
    const res = await api.joinGroup(String(route.params.token));
    router.replace(`/groups/${res.group_id}`);
  } catch (e: any) {
    error.value = e.message;
  }
});
</script>