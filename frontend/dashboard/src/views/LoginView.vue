<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Password from "primevue/password";
import MIcon from "@/components/common/MIcon.vue";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const router = useRouter();

const username = ref("docente");
const password = ref("docente123");

async function onSubmit(): Promise<void> {
  const ok = await auth.login(username.value.trim(), password.value);
  if (ok) {
    await router.push("/evolution");
  }
}
</script>

<template>
  <div class="login-shell">
    <div class="login-card">
      <div class="login-brand">
        <div class="brand-mark">
          <MIcon name="insights" :size="24" />
        </div>
        <div>
          <h1 style="margin: 0; font-size: 1.2rem; font-weight: 700">EPM-Stream Insights</h1>
          <p class="hint-text">Analítica interpretable de aprendizaje en LMS</p>
        </div>
      </div>

      <form class="login-form" @submit.prevent="onSubmit">
        <Message v-if="auth.error" severity="error" :closable="false">
          {{ auth.error }}
        </Message>

        <div class="field">
          <label for="username">Usuario</label>
          <InputText id="username" v-model="username" class="w-full" required />
        </div>

        <div class="field">
          <label for="password">Contraseña</label>
          <Password
            id="password"
            v-model="password"
            :feedback="false"
            toggle-mask
            fluid
            required
          />
        </div>

        <Button type="submit" label="Ingresar al tablero" :loading="auth.loading">
          <template #icon>
            <MIcon name="login" :size="18" />
          </template>
        </Button>

        <p class="hint-text">
          Acceso de demostración: <code>docente / docente123</code> ·
          <code>admin / admin123</code>
        </p>
      </form>
    </div>
  </div>
</template>
