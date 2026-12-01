<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { RouterLink, RouterView, useRouter } from "vue-router";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import MIcon from "@/components/common/MIcon.vue";
import { useAnalyticsStore } from "@/stores/analytics";
import { useAuthStore } from "@/stores/auth";
import { formatWindowShort } from "@/utils/pedagogy";

const auth = useAuthStore();
const store = useAnalyticsStore();
const router = useRouter();

const mobileOpen = ref(false);
const showGuide = ref(false);

onMounted(async () => {
  if (auth.isAuthenticated) {
    await store.initialize();
  }
});

watch(
  () => auth.isAuthenticated,
  async (loggedIn) => {
    if (loggedIn) {
      await store.initialize();
    } else {
      store.disconnectWebSocket();
    }
  },
);

function closeMobileNav(): void {
  mobileOpen.value = false;
}

function logout(): void {
  store.disconnectWebSocket();
  auth.logout();
  void router.push("/login");
}
</script>

<template>
  <div v-if="!auth.isAuthenticated" class="app-shell">
    <RouterView />
  </div>

  <div v-else class="app-layout">
    <div
      class="sidebar-backdrop"
      :class="{ open: mobileOpen }"
      @click="closeMobileNav"
    />

    <aside class="sidebar" :class="{ open: mobileOpen }">
      <div class="sidebar-top">
        <div class="brand-box">
          <div class="brand-mark">
            <MIcon name="insights" :size="22" />
          </div>
          <div>
            <div class="brand-title">EPM-Stream Insights</div>
            <div class="brand-subtitle">Analítica Docente</div>
          </div>
        </div>

        <nav class="sidebar-nav" aria-label="Navegación principal">
          <RouterLink class="nav-item" to="/evolution" @click="closeMobileNav">
            <MIcon name="dashboard" :size="20" />
            <span>Vista Macroscópica</span>
          </RouterLink>

          <RouterLink class="nav-item" to="/process" @click="closeMobileNav">
            <MIcon name="conversion_path" :size="20" />
            <span>Rutas Empíricas</span>
          </RouterLink>

          <RouterLink class="nav-item" to="/student" @click="closeMobileNav">
            <MIcon name="person" :size="20" />
            <span>Perfil Individual</span>
          </RouterLink>

          <div class="nav-section-label">Investigación</div>

          <RouterLink class="nav-item nav-item-sub" to="/metrics" @click="closeMobileNav">
            <MIcon name="query_stats" :size="19" />
            <span>Validación Técnica</span>
          </RouterLink>
        </nav>
      </div>

      <div class="sidebar-bottom">
        <div class="live-status-card">
          <div class="live-status-row">
            <span>Flujo Continuo</span>
            <span class="status-pill" :class="store.wsConnected ? 'online' : 'offline'">
              <span class="status-dot" />
              {{ store.wsConnected ? "En Vivo" : "En espera" }}
            </span>
          </div>
          <div class="live-status-meta">
            <template v-if="store.lastLiveEvent">
              Última actualización: {{ formatWindowShort(store.lastLiveEvent.window_id) }}
            </template>
            <template v-else>
              Actualización automática activa
            </template>
          </div>
        </div>

        <Button
          label="Guía rápida docente"
          size="small"
          outlined
          severity="secondary"
          class="w-full"
          @click="showGuide = true"
        >
          <template #icon>
            <MIcon name="help" :size="17" />
          </template>
        </Button>

        <div class="user-card">
          <div class="user-info">
            <div class="user-avatar">
              <MIcon name="school" :size="18" />
            </div>
            <div>
              <div class="user-name">{{ auth.user?.username }}</div>
              <div class="user-role">
                {{ auth.user?.role === "admin" ? "Administrador" : "Docente" }}
              </div>
            </div>
          </div>
          <button
            type="button"
            class="icon-btn"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            @click="logout"
          >
            <MIcon name="logout" :size="18" />
          </button>
        </div>
      </div>
    </aside>

    <div class="main-area">
      <header class="mobile-topbar">
        <button
          type="button"
          class="icon-btn"
          aria-label="Abrir menú"
          @click="mobileOpen = true"
        >
          <MIcon name="menu" :size="20" />
        </button>
        <strong>EPM-Stream Insights</strong>
        <span class="status-pill" :class="store.wsConnected ? 'online' : 'offline'">
          <span class="status-dot" />
          {{ store.wsConnected ? "En Vivo" : "En espera" }}
        </span>
      </header>

      <main class="main-content">
        <Message v-if="store.error" severity="error" :closable="false">
          {{ store.error }}
        </Message>
        <RouterView />
      </main>
    </div>

    <Dialog
      v-model:visible="showGuide"
      modal
      header="Guía rápida para docentes"
      :style="{ width: 'min(540px, 94vw)' }"
    >
      <div class="guide-list">
        <div class="guide-item">
          <MIcon name="dashboard" :size="22" style="color: #18529d" />
          <div>
            <h4>1. Vista Macroscópica</h4>
            <p>
              Muestra cómo se agrupan los estudiantes del curso según sus hábitos en la plataforma y
              quiénes cambiaron de grupo entre periodos.
            </p>
          </div>
        </div>
        <div class="guide-item">
          <MIcon name="conversion_path" :size="22" style="color: #28ad56" />
          <div>
            <h4>2. Rutas Empíricas</h4>
            <p>
              Reconstruye el orden real de actividades de un grupo. Puedes cambiar el algoritmo, la
              temporalidad y simplificar flechas o actividades poco frecuentes.
            </p>
          </div>
        </div>
        <div class="guide-item">
          <MIcon name="person" :size="22" style="color: #18529d" />
          <div>
            <h4>3. Perfil Individual (Vista Microscópica)</h4>
            <p>
              Compara la ruta de un estudiante frente a su grupo, identifica actividades omitidas y
              muestra su tendencia conductual de aprendizaje.
            </p>
          </div>
        </div>
      </div>
    </Dialog>
  </div>
</template>
