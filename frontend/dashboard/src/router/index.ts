import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "@/stores/auth";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", name: "login", component: () => import("@/views/LoginView.vue") },
    { path: "/", redirect: "/evolution" },
    {
      path: "/evolution",
      name: "evolution",
      component: () => import("@/views/ClusterEvolutionView.vue"),
    },
    {
      path: "/process",
      name: "process",
      component: () => import("@/views/ProcessGraphView.vue"),
    },
    {
      path: "/student",
      name: "student",
      component: () => import("@/views/StudentProfileView.vue"),
    },
    { path: "/metrics", name: "metrics", component: () => import("@/views/MetricsView.vue") },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (to.path !== "/login" && !auth.isAuthenticated) {
    return "/login";
  }
  if (to.path === "/login" && auth.isAuthenticated) {
    return "/evolution";
  }
  return true;
});

export default router;
