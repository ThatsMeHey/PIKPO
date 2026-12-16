<template>
  <div>
    <header v-if="user">
      <span>Сплитка | {{ user.name }}&nbsp;</span>
      <button class="btn sec small" @click="toggleTheme">Сменить тему</button>
      <button class="btn sec small" @click="logout">Выйти</button>
    </header>
    <hr v-if="user" />
    <main>
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { getCurrentUser, clearSession, getTheme, setTheme } from './api';

const router = useRouter();
const route = useRoute();
const user = ref(getCurrentUser());
const theme = ref(getTheme());

onMounted(() => {
  setTheme(theme.value);
});

watch(
  () => route.fullPath,
  () => {
    user.value = getCurrentUser();
  }
);

function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
  setTheme(theme.value);
}

function logout() {
  clearSession();
  user.value = null;
  router.push('/login');
}
</script>