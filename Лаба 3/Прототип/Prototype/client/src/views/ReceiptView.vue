<template>
  <div>
    <button class="btn sec small" @click="$router.push(`/groups/${groupId}`)">← К группе</button>

    <div class="card" style="margin-top: 12px">
      <h2>{{ kind === 'fns' ? 'Сканирование чека ФНС' : 'Сканирование квитанции ЖКХ' }}</h2>

      <template v-if="!items.length">
        <div v-if="!cameraActive" class="bar">
          <button class="btn" @click="startCamera">📷 Включить камеру</button>
          <button class="btn sec" @click="fillDemo">Демо-данные</button>
        </div>

        <div v-else style="position: relative">
          <video
            ref="videoEl"
            autoplay
            playsinline
            muted
            style="width: 100%; border-radius: 10px; background: #000"
          ></video>
          <canvas ref="canvasEl" style="display: none"></canvas>
          <div class="bar" style="margin-top: 10px">
            <span class="muted">Наведите камеру на QR-код…</span>
            <button class="btn sec" @click="stopCamera">Остановить</button>
          </div>
        </div>

        <details v-if="!cameraActive" style="margin-top: 12px">
          <summary class="muted">Ввести QR вручную</summary>
          <label class="f" style="margin-top: 8px">
            <span>Данные QR-кода</span>
            <textarea
              v-model="qrRaw"
              style="min-height: 100px; font-family: ui-monospace, monospace; font-size: 12px"
            ></textarea>
          </label>
          <button class="btn" @click="scan">Распознать</button>
        </details>

        <p v-if="error" class="err">{{ error }}</p>
      </template>

      <template v-else-if="group">
        <h3>Распознанные позиции</h3>
        <p class="muted">
          Отметьте, кто участвует в каждой позиции. Итог по каждому участнику считается автоматически.
        </p>

        <div v-for="(it, idx) in items" :key="idx" class="item">
          <div class="between">
            <b>{{ it.name }}</b>
            <b>{{ fmt(it.total) }}</b>
          </div>
          <label v-for="m in group.members" :key="m.id" class="check">
            <input
              type="checkbox"
              :checked="it.assignees.includes(m.id)"
              @change="toggleAssignee(idx, m.id)"
            />
            {{ m.name }}
          </label>
        </div>

        <label class="f">
          <span>Кто платил</span>
          <select v-model="payerId">
            <option v-for="m in group.members" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select>
        </label>

        <div class="card plain">
          <h3>Итог по участникам</h3>
          <div v-for="m in group.members" :key="m.id" class="row">
            <span>{{ m.name }}</span>
            <span>{{ fmt(personTotals[m.id] || 0) }}</span>
          </div>
          <div class="row"><b>Всего</b><b>{{ fmt(totalAmount) }}</b></div>
        </div>

        <p v-if="error" class="err">{{ error }}</p>
        <div class="bar">
          <button class="btn" @click="saveExpense">Сохранить как трату</button>
          <button class="btn sec" @click="reset">Назад к QR</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import jsQR from 'jsqr';
import { api, GroupDetails, ExpenseItem } from '../api';
import { fmt } from '../util';

const route = useRoute();
const router = useRouter();
const groupId = String(route.params.id);
const kind = computed(() => (route.params.kind === 'zhkh' ? 'zhkh' : 'fns'));

const group = ref<GroupDetails | null>(null);
const qrRaw = ref('');
const items = ref<ExpenseItem[]>([]);
const payerId = ref('');
const error = ref('');

const videoEl = ref<HTMLVideoElement | null>(null);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const cameraActive = ref(false);
let stream: MediaStream | null = null;
let rafId: number | null = null;

async function startCamera() {
  error.value = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    error.value = 'Браузер не поддерживает доступ к камере';
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 } },
    });
    cameraActive.value = true;
    await new Promise((r) => setTimeout(r, 60));
    if (videoEl.value) {
      videoEl.value.srcObject = stream;
      await videoEl.value.play();
      tick();
    }
  } catch (e: any) {
    error.value = 'Не удалось получить доступ к камере: ' + (e?.message || e);
    cameraActive.value = false;
  }
}

function stopCamera() {
  cameraActive.value = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
}

function tick() {
  if (!cameraActive.value || !videoEl.value || !canvasEl.value) return;
  const video = videoEl.value;
  const canvas = canvasEl.value;

  if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });
      if (code?.data) {
        qrRaw.value = code.data;
        stopCamera();
        scan();
        return;
      }
    }
  }
  rafId = requestAnimationFrame(tick);
}

onBeforeUnmount(() => stopCamera());

onMounted(async () => {
  try {
    const g = await api.getGroup(groupId);
    group.value = g;
    if (g.members.length) payerId.value = g.members[0].id;
  } catch (e: any) {
    error.value = e.message;
  }
});

function fillDemo() {
  const demo =
    kind.value === 'fns'
      ? {
          items: [
            { name: 'Молоко 3,2%', total: 89.9 },
            { name: 'Хлеб Бородинский', total: 65.0 },
            { name: 'Сыр Российский', total: 249.5 },
          ],
        }
      : {
          items: [
            { name: 'Холодная вода', total: 312.45 },
            { name: 'Горячая вода', total: 780.2 },
            { name: 'Электроэнергия', total: 1245.6 },
          ],
        };
  qrRaw.value = JSON.stringify(demo, null, 2);
  scan();
}

async function scan() {
  error.value = '';
  if (!group.value || !qrRaw.value.trim()) return;
  try {
    const res =
      kind.value === 'fns'
        ? await api.scanFns(qrRaw.value)
        : await api.scanZhkh(qrRaw.value);
    const allIds = group.value.members.map((m) => m.id);
    items.value = res.items.map((it) => ({
      name: it.name,
      total: it.total,
      assignees: [...allIds],
    }));
  } catch (e: any) {
    error.value = e.message;
  }
}

function reset() {
  items.value = [];
  qrRaw.value = '';
  error.value = '';
}

function toggleAssignee(idx: number, userId: string) {
  const list = items.value[idx].assignees;
  const pos = list.indexOf(userId);
  if (pos >= 0) list.splice(pos, 1);
  else list.push(userId);
}

const totalAmount = computed(
  () => Math.round(items.value.reduce((s, it) => s + it.total, 0) * 100) / 100
);

const personTotals = computed(() => {
  const map: Record<string, number> = {};
  for (const it of items.value) {
    if (!it.assignees.length) continue;
    const per = Math.round((it.total / it.assignees.length) * 100) / 100;
    for (const uid of it.assignees) {
      map[uid] = Math.round(((map[uid] || 0) + per) * 100) / 100;
    }
  }
  return map;
});

async function saveExpense() {
  error.value = '';
  try {
    await api.addExpense(groupId, {
      amount: totalAmount.value,
      description: `${kind.value === 'fns' ? 'Чек ФНС' : 'Квитанция ЖКХ'}: ${items.value.length} поз.`,
      payer_id: payerId.value,
      split_type: 'items',
      items: items.value,
    });
    router.push(`/groups/${groupId}`);
  } catch (e: any) {
    error.value = e.message;
  }
}
</script>