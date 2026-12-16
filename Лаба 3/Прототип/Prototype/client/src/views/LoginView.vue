<template>
  <div style="max-width: 800px; margin: 40px auto; display: flex; gap: 20px; flex-wrap: wrap; justify-content: center;">
    
    <!-- РЕГИСТРАЦИЯ (Слева) -->
    <div class="card" style="flex: 1; min-width: 300px; margin: 0;">
      <h2>Регистрация</h2>
      <p class="muted" style="margin-bottom: 20px;">Создайте новый профиль по номеру телефона</p>
      
      <label class="f">
        <span>Имя</span>
        <input v-model="regName" maxlength="40" placeholder="Ваше имя"/>
      </label>
      
      <label class="f">
        <span>Телефон</span>
        <input v-model="regPhone" maxlength="20" placeholder="+7 999 000-00-00"/>
      </label>
      
      <p v-if="regError" class="err">{{ regError }}</p>
      
      <button class="btn" style="width: 100%" @click="submitRegister" :disabled="loading">
        Зарегистрироваться
      </button>
    </div>

    <!-- ВХОД (Справа) -->
    <div class="card" style="flex: 1; min-width: 300px; margin: 0;">
      <h2>Вход</h2>
      <p class="muted" style="margin-bottom: 20px;">Войдите в существующий профиль</p>
      
      <label class="f">
        <span>Телефон</span>
        <input v-model="loginPhone" maxlength="20" placeholder="+7 999 000-00-00"/>
      </label>
      
      <p v-if="loginError" class="err">{{ loginError }}</p>
      
      <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 42px;">
        <button class="btn" style="width: 100%" @click="submitLogin" :disabled="loading">
          Войти
        </button>
        <button 
          class="btn" 
          style="width: 100%; background: #0077FF; border-color: #0077FF;" 
          @click="submitVk" 
          :disabled="loading"
        >
          Войти по VK ID
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { api, saveSession } from '../api';

const router = useRouter();
const route = useRoute();

const regName = ref('');
const regPhone = ref('');
const regError = ref('');

const loginPhone = ref('');
const loginError = ref('');

const loading = ref(false);

onMounted(async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const code = urlParams.get('code');
  const state = urlParams.get('state');
  const savedState = localStorage.getItem('vk_state');

  if (code && state && state === savedState) {
    loading.value = true;
    try {
      const res = await api.loginVk(code, 'Пользователь ВК', '+79990000000');
      saveSession(res.access_token, res.user);
      localStorage.removeItem('vk_state');
      window.history.replaceState({}, document.title, window.location.pathname);
      router.push('/groups');
    } catch (e: any) {
      loginError.value = e.message;
    } finally {
      loading.value = false;
    }
  }
});

async function submitRegister() {
  regError.value = '';
  loginError.value = '';
  if (!regName.value.trim()) {
    regError.value = 'Введите имя';
    return;
  }
  if (!regPhone.value.trim()) {
    regError.value = 'Введите телефон';
    return;
  }
  
  loading.value = true;
  try {
    const res = await api.registerPhone(regPhone.value, regName.value);
    saveSession(res.access_token, res.user);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/groups';
    router.push(redirect);
  } catch (e: any) {
    regError.value = e.message;
  } finally {
    loading.value = false;
  }
}

async function submitLogin() {
  regError.value = '';
  loginError.value = '';
  if (!loginPhone.value.trim()) {
    loginError.value = 'Введите телефон';
    return;
  }
  
  loading.value = true;
  try {
    const res = await api.loginPhone(loginPhone.value);
    saveSession(res.access_token, res.user);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/groups';
    router.push(redirect);
  } catch (e: any) {
    loginError.value = e.message;
  } finally {
    loading.value = false;
  }
}

async function submitVk() {
  const clientId = import.meta.env.VITE_VK_CLIENT_ID;
  
  if (clientId) {
    const redirectUri = encodeURIComponent(window.location.origin + '/login');
    const state = Math.random().toString(36).substring(7);
    localStorage.setItem('vk_state', state);
    window.location.href = `https://id.vk.com/authorize?response_type=code&client_id=${clientId}&redirect_uri=${redirectUri}&state=${state}&scope=email`;
  } else {
    // МОК VK ID (Игнорирует введенные данные и всегда логинит тестового юзера)
    loginError.value = '';
    loading.value = true;
    try {
      const code = 'mock_default_vk_user';
      const nameToUse = 'Пользователь ВК';
      const phoneToUse = '+79990000000';
      
      const res = await api.loginVk(code, nameToUse, phoneToUse);
      saveSession(res.access_token, res.user);
      const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/groups';
      router.push(redirect);
    } catch (e: any) {
      loginError.value = e.message;
    } finally {
      loading.value = false;
    }
  }
}
</script>